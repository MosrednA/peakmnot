"""The high-score logic on top of db.py: runs and their rolling nonces, splits, verdicts and replays, players, the
board and the Hall of Shame. No HTTP here (that's api.py), and no physics (verify.py, downhill.py).

A Store is one game's (games.py; for_game() gives another's): its runs, its board, its shame and showcase. The
players are everyone's, so a name is the same in every game.

The board: one entry per player, their best climb. Faster time wins; on the same time (to the millisecond) fewer
falls; then whoever got there first. Dents are shown, not ranked: they pop out at every checkpoint anyway. The house
records (games.py, put in by house()) are players too, marked house: nobody can claim, improve or take the name
of one, in any game.
In a points game (games.py) more is better: its number is kept negative in time_ms, so the same order and the same
queries hold for every game, and it's points again in everything that goes out (shown()).
A showcased climb (migration 3) is the other way round: its replay plays by link, but it's never on the board.
"""
import gzip
import hashlib
import hmac
import json
import secrets
import time
import zlib

RUN_TTL = 3 * 3600              # a run must finish within this many seconds of starting
CLAIM_TTL = 3600                # and be claimed (named) within this many seconds of finishing
KEEP_RUNS = 7 * 86400           # unfinished and unclaimed runs are forgotten after a week
KEEP_REPLAYS = 30 * 86400       # replays that aren't on the board, the shame list or showcased, after a month

# a game's board, ranked; the query goes on with "AND ..." or "ORDER BY ..."
BOARD_SELECT = (
    "SELECT s.player_id, s.time_ms, s.falls, s.dents, s.achieved, p.name, p.house, p.quip, "
    "CASE WHEN p.house = 0 AND r.id IS NOT NULL AND rp.run_id IS NOT NULL THEN s.run_id END AS replay_id, "
    "RANK() OVER (ORDER BY s.time_ms, s.falls, s.achieved) AS rank "
    "FROM scores s JOIN players p ON p.id = s.player_id "
    "LEFT JOIN runs r ON r.id = s.run_id AND r.player_id = s.player_id AND r.state = 'claimed' "
    "AND r.verdict = 'ok' AND r.time_ms = s.time_ms AND r.falls = s.falls AND r.dents = s.dents "
    "LEFT JOIN replays rp ON rp.run_id = s.run_id AND rp.verdict = 'ok' "
    "WHERE s.game = ? "
)


def token(n=18):
    return secrets.token_urlsafe(n)


def body_hash(raw):
    return hashlib.sha256(raw).hexdigest()


class Store:
    def __init__(self, db, keys, clock=time.time, game="peak", points=False):
        """keys: the server's secret keys, newest first (an older one only checks player secrets during a
        rotation; see README). game: whose runs and board these are, points: whether more is better
        (games.py)."""
        self.db = db
        self.keys = [k if isinstance(k, bytes) else k.encode() for k in keys]
        self.clock = clock
        self.game, self.points = game, points

    def for_game(self, game, points=False):
        """The same database and keys, for another game's runs and board."""
        return Store(self.db, self.keys, self.clock, game, points)

    def shown(self, value):
        """A board's number as it's kept (time_ms), made the number that's shown, and the other way round."""
        return -value if self.points else value

    def mac(self, purpose, value, key=None):
        return hmac.new(key or self.keys[0], f"{purpose}:{value}".encode(), hashlib.sha256).hexdigest()

    def ip_hash(self, ip):
        return self.mac("ip", ip)[:20]

    # ------------------------------------------------------------------ runs

    def new_run(self, ip_hash, t0):
        run_id, nonce, now = token(12), token(18), self.clock()
        with self.db.tx() as c:
            c.execute("INSERT INTO runs (id, nonce, ip_hash, created, t0, state, game) "
                      "VALUES (?, ?, ?, ?, ?, 'open', ?)", (run_id, nonce, ip_hash, now, t0, self.game))
        return run_id, nonce

    def run(self, run_id):
        return self.db.one("SELECT * FROM runs WHERE id = ? AND game = ?", (run_id, self.game))

    def expired(self, run):
        now = self.clock()
        if run["state"] in ("open",):
            return now - run["created"] > RUN_TTL
        if run["state"] in ("verified", "shadow"):
            return now - (run["finished"] or run["created"]) > CLAIM_TTL
        return False

    def reply(self, c, run_id, raw, status, response):
        """Swap the nonce for a fresh one and remember this answer, so a retry of the same request (with the nonce
        it was signed with) gets the same answer. Inside the request's transaction."""
        nonce = token(18)
        response = dict(response, nonce=nonce)
        text = json.dumps(response, separators=(",", ":"))
        c.execute("UPDATE runs SET prev_nonce = nonce, nonce = ?, last_hash = ?, last_status = ?, last_response = ? "
                  "WHERE id = ?", (nonce, body_hash(raw), status, text, run_id))
        return status, response

    def burn(self, run_id):
        with self.db.tx() as c:
            # the nonce stays, so whoever sends the next request with it hears that the run is burned
            c.execute("UPDATE runs SET state = 'burned', prev_nonce = NULL WHERE id = ?", (run_id,))

    def add_split(self, run, raw, cp, t):
        splits = json.loads(run["splits"])
        splits.append([cp, t, round((self.clock() - run["created"]) * 1000)])
        with self.db.tx() as c:
            c.execute("UPDATE runs SET splits = ? WHERE id = ?", (json.dumps(splits), run["id"]))
            return self.reply(c, run["id"], raw, 200, {"ok": True})

    def finish(self, run, raw, claim, verdict, details, replay_gz, response):
        """Store the climb's verdict and its replay; verdict is 'ok' or the reason it was turned down."""
        now = self.clock()
        state = "verified" if verdict == "ok" else "shadow"
        with self.db.tx() as c:
            c.execute("UPDATE runs SET state = ?, time_ms = ?, falls = ?, dents = ?, verdict = ?, finished = ? "
                      "WHERE id = ?", (state, self.shown(claim["time"]), claim["falls"], claim["dents"], verdict, now, run["id"]))
            c.execute("INSERT OR REPLACE INTO replays (run_id, data, verdict, details, created) VALUES (?, ?, ?, ?, ?)",
                      (run["id"], replay_gz, verdict, details, now))
            return self.reply(c, run["id"], raw, 200, response)

    # ------------------------------------------------------------------ runs that wait for their check (checkqueue.py)

    def queue(self, run, raw, claim, replay_gz, response):
        """Keep a finished run until it's checked, as finish() keeps a checked one."""
        now = self.clock()
        with self.db.tx() as c:
            c.execute("UPDATE runs SET state = 'checking', time_ms = ?, falls = ?, dents = ?, finished = ? WHERE id = ?",
                      (self.shown(claim["time"]), claim["falls"], claim["dents"], now, run["id"]))
            c.execute("INSERT OR REPLACE INTO replays (run_id, data, verdict, details, created) "
                      "VALUES (?, ?, 'checking', ?, ?)", (run["id"], replay_gz, json.dumps({"claim": claim}), now))
            return self.reply(c, run["id"], raw, 200, response)

    def queued(self):
        """The ids of the runs that still wait, first come first."""
        return [row["id"] for row in self.db.all("SELECT id FROM runs WHERE game = ? AND state = 'checking' "
                                                 "ORDER BY finished", (self.game,))]

    def claim_queued(self, run, raw, player_id, name):
        """A name on a run that still waits: settle() puts it on the board. None when its check came through just
        now, so it's claim()'s or shame()'s after all."""
        with self.db.tx() as c:
            if not c.execute("SELECT 1 FROM runs WHERE id = ? AND state = 'checking'", (run["id"],)).fetchone():
                return None
            player_id, new_secret = self.sign_in(c, player_id, name)
            c.execute("UPDATE runs SET player_id = ? WHERE id = ?", (player_id, run["id"]))
            best = self.best(player_id)
            improved = best is None or (run["time_ms"], run["falls"]) < (self.shown(best["time"]), best["falls"])
            if improved:
                best = {"time": self.shown(run["time_ms"]), "falls": run["falls"], "dents": run["dents"]}
            rank = self.rank_of(self.shown(best["time"]), best["falls"], run["finished"], exclude=player_id)
            response = {"player": player_id, "name": name, "rank": rank, "improved": improved, "best": best,
                        "pending": True}
            if new_secret:
                response["secret"] = new_secret
            status, response = self.reply(c, run["id"], raw, 200, response)
        response["board"] = self.board(10, player_id)
        return status, response

    def settle(self, run_id, verdict, details):
        """A queued run's verdict. With a name on it already, it goes on the board, or in the Hall of Shame, now;
        without one it waits for its name like any other."""
        now = self.clock()
        with self.db.tx() as c:
            run = c.execute("SELECT * FROM runs WHERE id = ? AND state = 'checking'", (run_id,)).fetchone()
            if run is None:                         # burned in the meantime
                return
            c.execute("UPDATE replays SET verdict = ?, details = ? WHERE run_id = ?", (verdict, details, run_id))
            state = "claimed" if run["player_id"] else "verified" if verdict == "ok" else "shadow"
            c.execute("UPDATE runs SET state = ?, verdict = ?, claimed = ? WHERE id = ?",
                      (state, verdict, now if run["player_id"] else None, run_id))
            if not run["player_id"]:
                return
            if verdict == "ok":
                self.place(c, run, run["player_id"], run["finished"])
            else:
                name = c.execute("SELECT name FROM players WHERE id = ?", (run["player_id"],)).fetchone()["name"]
                self.add_shame(c, run, run["player_id"], name, verdict, now)

    # ------------------------------------------------------------------ players

    def sign_in(self, c, player_id, name):
        """The player a name goes with, a new one for None: their id, and the new one's secret."""
        now = self.clock()
        if player_id is not None:
            c.execute("UPDATE players SET name = ?, updated = ? WHERE id = ?", (name, now, player_id))
            return player_id, None
        player_id, secret = secrets.token_hex(8), token(24)
        c.execute("INSERT INTO players (id, secret_hash, name, created, updated) VALUES (?, ?, ?, ?, ?)",
                  (player_id, self.mac("player", secret), name, now, now))
        return player_id, secret

    def player(self, player_id):
        if not isinstance(player_id, str) or len(player_id) > 40:
            return None
        return self.db.one("SELECT * FROM players WHERE id = ?", (player_id,))

    def check_secret(self, player, secret):
        if not isinstance(secret, str) or len(secret) > 100:
            return False
        for key in self.keys:
            if hmac.compare_digest(self.mac("player", secret, key), player["secret_hash"]):
                if key is not self.keys[0]:          # rotated: re-key it with the new secret
                    with self.db.tx() as c:
                        c.execute("UPDATE players SET secret_hash = ? WHERE id = ?",
                                  (self.mac("player", secret), player["id"]))
                return True
        return False

    def house_names(self):
        """Every game's: a house record's name is taken everywhere."""
        return [row["name"] for row in self.db.all("SELECT name FROM players WHERE house = 1")]

    def house(self, records):
        """Put this game's house records (games.py) on its board, or bring them up to date: (id, name, quip,
        time_ms, falls, dents) each. At every start; nothing changes when they already are as given."""
        with self.db.tx() as c:
            for player_id, name, quip, time_ms, falls, dents in records:
                c.execute("INSERT INTO players (id, secret_hash, name, created, updated, house, quip) "
                          "VALUES (?, '!', ?, 0, 0, 1, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, "
                          "quip = excluded.quip WHERE house = 1", (player_id, name, quip))
                if not c.execute("SELECT house FROM players WHERE id = ?", (player_id,)).fetchone()["house"]:
                    raise ValueError(f"{player_id} is a player's id, not a house record's")
                c.execute("INSERT INTO scores (game, player_id, time_ms, falls, dents, run_id, achieved) "
                          "VALUES (?, ?, ?, ?, ?, 'house', 0) ON CONFLICT (game, player_id) DO UPDATE SET "
                          "time_ms = excluded.time_ms, falls = excluded.falls, dents = excluded.dents",
                          (self.game, player_id, self.shown(time_ms), falls, dents))

    def best(self, player_id):
        row = self.db.one("SELECT time_ms, falls, dents, achieved FROM scores WHERE game = ? AND player_id = ?",
                          (self.game, player_id))
        return row and {"time": self.shown(row["time_ms"]), "falls": row["falls"], "dents": row["dents"]}

    # ------------------------------------------------------------------ the board

    def rank_of(self, time_ms, falls, achieved, exclude=None):
        """1 + the entries ahead of this climb, leaving out exclude (a player's own entry)."""
        row = self.db.one("SELECT COUNT(*) FROM scores WHERE game = ? AND (time_ms < ? OR time_ms = ? AND falls < ? "
                          "OR time_ms = ? AND falls = ? AND achieved < ?) AND player_id IS NOT ?",
                          (self.game, time_ms, time_ms, falls, time_ms, falls, achieved, exclude))
        return row[0] + 1

    def total(self):
        return self.db.one("SELECT COUNT(*) FROM scores WHERE game = ?", (self.game,))[0]

    def verdict(self, player_id, time_ms, falls):
        """Where a climb just checked would rank, and the player's best so far."""
        known = self.player(player_id) if player_id else None
        best = self.best(player_id) if known and not known["house"] else None
        others = self.total() - (1 if best else 0)
        return {"rank": self.rank_of(self.shown(time_ms), falls, self.clock(), exclude=player_id), "total": others + 1,
                "best": best}

    def entry(self, row, me):
        entry = {"rank": row["rank"], "name": row["name"], "time": self.shown(row["time_ms"]), "falls": row["falls"],
                 "dents": row["dents"], "me": row["player_id"] == me, "replayId": row["replay_id"]}
        if row["house"]:
            entry.update(house=True, quip=row["quip"])
        return entry

    def board(self, limit=10, me=None):
        waiting = self.waiting(me) if me else None
        if waiting:
            return self.board_with(waiting, limit, me)
        rows = self.db.all(BOARD_SELECT + "ORDER BY s.time_ms, s.falls, s.achieved LIMIT ?", (self.game, limit))
        entries = [self.entry(r, me) for r in rows]
        mine = None
        if me and not any(e["me"] for e in entries):
            row = self.db.one(BOARD_SELECT + "AND s.player_id = ?", (self.game, me))
            if row:
                mine = dict(self.entry(dict(row, rank=self.rank_of(row["time_ms"], row["falls"], row["achieved"],
                                                                     exclude=me)), me))
            else:
                return self.shadow_board(limit, me) or {"entries": entries, "me": None, "total": self.total()}
        return {"entries": entries, "me": mine, "total": self.total()}

    def waiting(self, me):
        """The player's best run that has a name but still waits for its check, if it would beat their best."""
        run = self.db.one("SELECT r.*, p.name FROM runs r JOIN players p ON p.id = r.player_id WHERE r.game = ? AND "
                          "r.player_id = ? AND r.state = 'checking' ORDER BY r.time_ms, r.falls LIMIT 1", (self.game, me))
        best = run and self.best(me)
        return run if run and (not best or (run["time_ms"], run["falls"]) < (self.shown(best["time"]), best["falls"])) else None

    def board_with(self, run, limit, me):
        """The board as it will be, for the player themselves only: with their run that still waits, marked pending."""
        rank = self.rank_of(run["time_ms"], run["falls"], run["finished"], exclude=me)
        rows = self.db.all(BOARD_SELECT + "AND s.player_id IS NOT ? ORDER BY s.time_ms, s.falls, s.achieved LIMIT ?",
                           (self.game, me, limit))
        mine = {"rank": rank, "name": run["name"], "time": self.shown(run["time_ms"]), "falls": run["falls"],
                "dents": run["dents"], "me": True, "replayId": None, "pending": True}
        others = [dict(self.entry(r, me), rank=n + (n >= rank)) for n, r in enumerate(rows, 1)]
        total = self.total() + (0 if self.best(me) else 1)
        if rank > limit:
            return {"entries": others, "me": mine, "total": total}
        return {"entries": [*others[:rank - 1], mine, *others[rank - 1:limit - 1]], "me": None, "total": total}

    def place(self, c, run, player_id, achieved):
        """A checked run onto the board, when it's the player's best. Whether it was."""
        old = c.execute("SELECT time_ms, falls FROM scores WHERE game = ? AND player_id = ?",
                        (self.game, player_id)).fetchone()
        improved = old is None or (run["time_ms"], run["falls"]) < (old["time_ms"], old["falls"])
        if improved:
            c.execute("INSERT INTO scores (game, player_id, time_ms, falls, dents, run_id, achieved) "
                      "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (game, player_id) DO UPDATE SET "
                      "time_ms = excluded.time_ms, falls = excluded.falls, dents = excluded.dents, "
                      "run_id = excluded.run_id, achieved = excluded.achieved",
                      (self.game, player_id, run["time_ms"], run["falls"], run["dents"], run["id"], achieved))
        return improved

    def claim(self, run, raw, player_id, secret, name):
        """Put a checked climb on the board: a new player, or a better time (and the name) for one we know."""
        now = self.clock()
        with self.db.tx() as c:
            player_id, new_secret = self.sign_in(c, player_id, name)
            improved = self.place(c, run, player_id, now)
            c.execute("UPDATE runs SET state = 'claimed', player_id = ?, claimed = ? WHERE id = ?",
                      (player_id, now, run["id"]))
            mine = c.execute("SELECT time_ms, falls, dents, achieved FROM scores WHERE game = ? AND player_id = ?",
                             (self.game, player_id)).fetchone()
            rank = 1 + c.execute("SELECT COUNT(*) FROM scores WHERE game = ? AND (time_ms < ? OR time_ms = ? AND "
                                 "falls < ? OR time_ms = ? AND falls = ? AND achieved < ?) AND player_id IS NOT ?",
                                 (self.game, mine["time_ms"], mine["time_ms"], mine["falls"], mine["time_ms"],
                                  mine["falls"], mine["achieved"], player_id)).fetchone()[0]
            response = {"player": player_id, "name": name, "rank": rank, "improved": improved,
                        "best": {"time": self.shown(mine["time_ms"]), "falls": mine["falls"], "dents": mine["dents"]}}
            if new_secret:
                response["secret"] = new_secret
            status, response = self.reply(c, run["id"], raw, 200, response)
        response["board"] = self.board(10, player_id)
        return status, response

    # ------------------------------------------------------------------ the Hall of Shame

    def shame(self, run, raw, name, reason, extra):
        """A climb that didn't add up, claimed anyway: it goes on the shame list, and its climber is told they're
        number one (and their own board keeps saying so)."""
        now, fake = self.clock(), secrets.token_hex(8)
        with self.db.tx() as c:
            self.add_shame(c, run, fake, name, reason, now)
            c.execute("UPDATE runs SET state = 'claimed', claimed = ? WHERE id = ?", (now, run["id"]))
            response = {"player": fake, "secret": token(24), "name": name, "rank": 1, "improved": True,
                        "best": {"time": self.shown(run["time_ms"]), "falls": run["falls"], "dents": run["dents"]}, **extra}
            status, response = self.reply(c, run["id"], raw, 200, response)
        response["board"] = self.shadow_board(10, fake)
        return status, response

    def add_shame(self, c, run, player_id, name, reason, now):
        c.execute("INSERT INTO shame (run_id, ip_hash, player_id, name, claimed_ms, reason, created, game) "
                  "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                  (run["id"], run["ip_hash"], player_id, name, run["time_ms"], reason, now, self.game))

    def shadow_board(self, limit, fake):
        row = self.db.one("SELECT name, claimed_ms FROM shame WHERE game = ? AND player_id = ?", (self.game, fake))
        if not row:
            return None
        real = self.board(limit - 1)
        top = {"rank": 1, "name": row["name"], "time": self.shown(row["claimed_ms"]), "falls": 0, "dents": 0,
               "me": True, "replayId": None}
        entries = [top] + [dict(e, rank=e["rank"] + 1) for e in real["entries"]]
        return {"entries": entries, "me": None, "total": real["total"] + 1}

    def hall_of_shame(self, limit=20):
        rows = self.db.all("SELECT name, claimed_ms, reason, created FROM shame WHERE game = ? ORDER BY id DESC "
                           "LIMIT ?", (self.game, limit))
        return [{"name": r["name"], "claimed": self.shown(r["claimed_ms"]), "reason": r["reason"],
                 "when": time.strftime("%Y-%m-%d", time.gmtime(r["created"]))} for r in rows]

    # ------------------------------------------------------------------ housekeeping

    def purge(self):
        now = self.clock()
        with self.db.tx() as c:
            c.execute("DELETE FROM runs WHERE created < ? AND id NOT IN (SELECT run_id FROM scores)", (now - KEEP_RUNS,))
            c.execute("DELETE FROM replays WHERE created < ? AND run_id NOT IN (SELECT run_id FROM scores) AND "
                      "run_id NOT IN (SELECT run_id FROM shame WHERE run_id IS NOT NULL) AND "
                      "run_id NOT IN (SELECT run_id FROM showcase)", (now - KEEP_REPLAYS,))

    def showcase(self, name, claim, replay_gz):
        """Keep a checked climb to be shown by link only, never on the board; returns its id for the link."""
        run_id, now = token(12), self.clock()
        with self.db.tx() as c:
            c.execute("INSERT INTO replays (run_id, data, verdict, details, created) VALUES (?, ?, 'ok', NULL, ?)",
                      (run_id, replay_gz, now))
            c.execute("INSERT INTO showcase (run_id, name, time_ms, falls, dents, created, game) "
                      "VALUES (?, ?, ?, ?, ?, ?, ?)", (run_id, name, self.shown(claim["time"]), claim["falls"], claim["dents"], now,
                                                       self.game))
        return run_id

    def replay(self, run_id):
        row = self.db.one("SELECT data, verdict, details FROM replays WHERE run_id = ?", (run_id,))
        return row and (json.loads(gzip.decompress(row["data"])), row["verdict"], row["details"])

    def public_replay(self, run_id, fields=("v", "route", "phase", "samples", "events")):
        """Return only a claimed player's current, verified best replay, or a showcased one, and its public fields
        (the game's: games.py)."""
        row = self.db.one(
            "SELECT p.name, s.time_ms, s.falls, s.dents, rp.data "
            "FROM scores s JOIN players p ON p.id = s.player_id "
            "JOIN runs r ON r.id = s.run_id AND r.player_id = s.player_id "
            "JOIN replays rp ON rp.run_id = s.run_id "
            "WHERE s.game = ? AND s.run_id = ? AND p.house = 0 AND r.state = 'claimed' AND r.verdict = 'ok' "
            "AND rp.verdict = 'ok' AND r.time_ms = s.time_ms AND r.falls = s.falls AND r.dents = s.dents",
            (self.game, run_id)) or self.db.one(
            "SELECT sc.name, sc.time_ms, sc.falls, sc.dents, rp.data FROM showcase sc "
            "JOIN replays rp ON rp.run_id = sc.run_id WHERE sc.game = ? AND sc.run_id = ? AND rp.verdict = 'ok'",
            (self.game, run_id))
        if not row:
            return None
        try:
            replay = json.loads(gzip.decompress(row["data"]))
        except (OSError, EOFError, ValueError, UnicodeDecodeError, RecursionError, zlib.error):
            return None
        if not isinstance(replay, dict) or any(key not in replay for key in fields):
            return None
        return {"id": run_id, "name": row["name"], "time": self.shown(row["time_ms"]), "falls": row["falls"],
                "dents": row["dents"], "replay": {key: replay[key] for key in fields}}
