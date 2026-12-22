"""Exact Change on the shared score server: whole rounds its bot plays through the game's own rules
(tools/change_run.mjs; made afresh each time, since a recorded round only plays on the rules it was made with), the
cheats its checker (change.py) turns down by playing them again, and its board, where more is better. Needs Node.

    python -X utf8 -m unittest discover -s server -p "test_*.py"
"""
import copy
import json
import subprocess
import sys
import threading
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import change                                                       # noqa: E402
import games                                                        # noqa: E402
from peak_scores import App, networks                               # noqa: E402
from route import Route                                             # noqa: E402
from test_peak_scores import HOUSE, ORIGIN, Climber, Server, fixture        # noqa: E402

HOUSES = len(games.CHANGE_HOUSE)
TICK, BUTTON = 0, 1


def recorded(seed, *rules):
    done = subprocess.run([change.NODE, str(HERE.parent / "tools" / "change_run.mjs"), str(seed), *rules], check=True,
                          capture_output=True, encoding="utf-8")
    return json.loads(done.stdout)


class ChangeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.runs = sorted((recorded(seed) for seed in (11, 1)), key=lambda run: run["claim"]["time"])
        cls.run_ = cls.runs[0]

    def setUp(self):
        self.server = Server(Route(fixture("climb")["route"]))

    def tearDown(self):
        self.server.close()

    def player(self, run=None):
        return Climber(self.server, run or self.run_, game="change")

    def board(self, game="change", me=None):
        return self.server.request("GET", f"/api/{game}/board?limit=50" + (f"&me={me}" if me else "")).json

    def stored(self, c):
        return self.server.app.store.for_game("change", True).replay(c.run)[1]

    def checked(self):
        """Every round so far has been through the queue (checkqueue.py)."""
        self.server.app.api.checks.join()

    def shadow(self, reason, replay=None, claim=None):
        """A cheat: it's taken like any round, and kept as the reason it isn't one."""
        c = self.player()
        r = c.finish(replay=replay, claim=claim)
        self.assertEqual((r.status, r.json["rank"]), (200, 1), r.data)
        self.checked()
        self.assertEqual(self.stored(c), reason)
        return c

    def tampered(self):
        return copy.deepcopy(self.run_["replay"])


class TheRound(ChangeTest):
    def test_a_real_round_goes_on_its_own_board(self):
        c, claim = self.player(), self.run_["claim"]
        r = c.finish()
        self.assertEqual(r.status, 200, r.data)
        self.assertEqual(r.json["rank"], 1)
        self.checked()
        r = c.claim("Test Can")
        self.assertEqual((r.status, r.json["rank"], r.json["best"]["time"]), (200, 1, claim["time"]))
        board = self.board(me=r.json["player"])
        self.assertEqual(board["total"], HOUSES + 1)
        first = board["entries"][0]
        self.assertEqual((first["name"], first["time"], first["falls"], first["dents"], first["me"]),
                         ("Test Can", claim["time"], claim["falls"], claim["dents"], True))
        public = self.server.request("GET", f"/api/change/replay/{c.run}")
        self.assertEqual((public.status, public.json["time"]), (200, claim["time"]))
        self.assertEqual(public.json["replay"], self.run_["replay"])
        self.assertEqual(self.board("peak")["total"], HOUSE)

    def test_more_is_better(self):
        low, high = self.runs
        self.assertLess(low["claim"]["time"], high["claim"]["time"])
        r = self.player(low).all_the_way("Patient Can")
        self.checked()
        me, secret = r.json["player"], r.json["secret"]
        c = self.player(high)
        verdict = c.finish(player=me).json
        self.assertEqual((verdict["rank"], verdict["best"]["time"]), (1, low["claim"]["time"]))
        r = c.claim("Patient Can", me, secret)
        self.assertEqual((r.json["improved"], r.json["best"]["time"]), (True, high["claim"]["time"]))
        self.checked()
        # a lower one afterwards leaves it as it is, and ranks behind somebody better
        r = self.player(low).all_the_way("Patient Can", me, secret)
        self.assertEqual((r.json["improved"], r.json["best"]["time"]), (False, high["claim"]["time"]))
        self.assertEqual(self.player(low).all_the_way("Second Can").json["rank"], 2)
        self.checked()
        points = [e["time"] for e in self.board()["entries"]]
        self.assertEqual(points, sorted(points, reverse=True))
        self.assertEqual(points[2:], sorted((house[3] for house in games.CHANGE_HOUSE), reverse=True))


    def test_a_round_on_earlier_rules_still_counts(self):
        run = recorded(5, "earlier")
        self.assertIn(run["replay"]["route"], run["route"]["earlier"])
        r = self.server.request("POST", "/api/change/run", {"v": 1, "route": run["replay"]["route"], "t0": 0})
        self.assertEqual(r.status, 201, r.data)
        c = self.player(run)
        r = c.finish()
        self.assertEqual(r.status, 200, r.data)
        self.checked()
        self.assertEqual(self.stored(c), "ok")
        # and it's not today's rules' round
        today = change.play({**run["replay"], "route": run["route"]["fingerprint"]})
        self.assertNotEqual(today["time"], run["claim"]["time"])


class TheCheats(ChangeTest):
    def test_another_score_clock_or_sale(self):
        for key, more in (("time", 50), ("clock", -400), ("falls", 1), ("dents", 1)):
            claim = self.run_["claim"]
            c = self.shadow("score", claim={**claim, key: claim[key] + more})
            self.assertEqual(self.board()["total"], HOUSES)
        r = c.claim("Cheating Can")
        self.assertEqual((r.status, r.json["rank"]), (200, 1))
        self.assertEqual(self.board()["total"], HOUSES)
        shame = self.server.request("GET", "/api/change/shame").json["hallOfShame"]
        self.assertEqual((shame[0]["name"], shame[0]["claimed"]), ("Cheating Can", self.run_["claim"]["time"]))

    def test_other_buttons_make_another_round(self):
        replay = self.tampered()
        for row in replay["inputs"]:
            if row[BUTTON] < 4:
                row[BUTTON] ^= 2                                # the other flipper
        c = self.player()
        self.assertEqual(c.finish(replay=replay).json["rank"], 1)
        self.checked()
        self.assertIn(self.stored(c), ("score", "finish"))

    def test_a_round_cut_short_or_gone_on(self):
        replay = self.tampered()
        replay["ticks"] += 600
        self.shadow("finish", replay=replay)
        replay = self.tampered()
        replay["ticks"] //= 2
        replay["inputs"] = [row for row in replay["inputs"] if row[TICK] <= replay["ticks"]]
        self.shadow("finish", replay=replay)

    def test_rules_of_its_own(self):
        replay = self.tampered()
        replay["route"] = "0" * 64
        self.shadow("edited", replay=replay)

    def test_faster_than_the_clock(self):
        c = self.player()
        c.climb = {**c.climb, "claim": {**c.climb["claim"]}}
        r = c.post("finish", {**self.run_["claim"], "player": None, "replay": self.run_["replay"]}, zipped=True)
        self.assertEqual((r.status, r.json["error"]), (422, "time_travel"))

    def test_not_a_replay(self):
        inputs = self.run_["replay"]["inputs"]
        for broken in ({"inputs": []}, {"inputs": "4"}, {"inputs": [[1, 9]]}, {"inputs": [[5, 4], [1, 5]]},
                       {"inputs": [[0, 0]]}, {"inputs": [[1.5, 4]]}, {"inputs": inputs, "ticks": 10**9},
                       {"ticks": True}, {"v": 2}, {"inputs": [[0, 4]] * (change.MOST + 1)}):
            r = self.player().finish(replay={**self.run_["replay"], **broken})
            self.assertEqual((r.status, r.json["error"]), (400, "malformed"), list(broken))


class TheQueue(ChangeTest):
    """The player goes on at once; the rounds are checked one at a time, on a thread of their own (checkqueue.py)."""

    def held(self):
        """A checker that waits: .release(n) lets it do n rounds."""
        gate, play = threading.Semaphore(0), change.play
        self.playing, self.most = 0, 0

        def slow(replay):
            self.playing += 1
            self.most = max(self.most, self.playing)
            gate.acquire(timeout=20)
            try:
                return play(replay)
            finally:
                self.playing -= 1
        patch = mock.patch.object(change, "play", slow)
        patch.start()
        self.addCleanup(patch.stop)
        return gate

    def restart(self):
        """The server again on the same data, as after a deploy."""
        s = self.server
        s.httpd.shutdown()
        s.httpd.server_close()
        s.app.db.close()
        s.app = App(s.tmp.name, [b"k" * 32], [ORIGIN], networks("127.0.0.1/32"), route=s.app.route, clock=s.clock, quiet=True)
        s.httpd = s.app.serve("127.0.0.1", 0)
        s.port = s.httpd.server_address[1]
        threading.Thread(target=s.httpd.serve_forever, daemon=True).start()

    def test_a_name_goes_on_at_once_and_the_board_follows(self):
        gate, claim, c = self.held(), self.run_["claim"], self.player()
        self.assertEqual(c.finish().json["rank"], 1)
        r = c.claim("Quick Can")
        self.assertEqual((r.status, r.json["pending"], r.json["rank"], r.json["best"]["time"]), (200, True, 1, claim["time"]), r.data)
        me = r.json["player"]
        # on their own board it's there, waiting; for everybody else it isn't yet, and it can't be watched
        for board in (r.json["board"], self.board(me=me)):
            first = board["entries"][0]
            self.assertEqual((first["name"], first["rank"], first["me"], first["pending"], first["replayId"]), ("Quick Can", 1, True, True, None))
            self.assertEqual([e["rank"] for e in board["entries"]], list(range(1, HOUSES + 2)))
            self.assertEqual(board["total"], HOUSES + 1)
        self.assertEqual(self.board()["total"], HOUSES)
        self.assertEqual(self.server.request("GET", f"/api/change/replay/{c.run}").status, 404)
        self.assertEqual(c.claim("Greedy Can").json["error"], "duplicate")
        gate.release()
        self.checked()
        first = self.board(me=me)["entries"][0]
        self.assertEqual((first["name"], first["time"], first["me"], first["replayId"]), ("Quick Can", claim["time"], True, c.run))
        self.assertNotIn("pending", first)
        self.assertEqual(self.board()["total"], HOUSES + 1)

    def test_a_waiting_round_beats_only_a_lower_best(self):
        low, high = self.runs
        r = self.player(low).all_the_way("Patient Can")
        me, secret = r.json["player"], r.json["secret"]
        self.checked()
        gate = self.held()
        r = self.player(high).all_the_way("Better Can", me, secret)
        self.assertEqual((r.json["improved"], r.json["rank"], r.json["board"]["total"]), (True, 1, HOUSES + 1))
        self.assertEqual([e["time"] for e in r.json["board"]["entries"] if e["me"]], [high["claim"]["time"]])
        self.assertEqual(self.board()["entries"][0]["time"], low["claim"]["time"])
        gate.release()
        self.checked()
        r = self.player(low).all_the_way("Better Can", me, secret)
        self.assertEqual((r.json["improved"], r.json["best"]["time"]), (False, high["claim"]["time"]))
        self.assertNotIn("pending", r.json["board"]["entries"][0])
        gate.release()
        self.checked()
        self.assertEqual(self.board()["entries"][0]["time"], high["claim"]["time"])

    def test_rounds_that_end_together_are_checked_one_at_a_time(self):
        gate, players = self.held(), [self.player() for _ in range(3)]
        for n, c in enumerate(players):
            self.assertEqual(c.finish().status, 200)
            self.assertEqual(c.claim(f"Queued Can {n}").status, 200)
        gate.release(3)
        self.checked()
        self.assertEqual((self.most, self.board()["total"]), (1, HOUSES + 3))

    def test_a_cheat_with_a_name_never_reaches_the_board(self):
        gate, claim, c = self.held(), self.run_["claim"], self.player()
        c.finish(claim={**claim, "time": claim["time"] + 50})
        r = c.claim("Cheating Can")
        self.assertEqual((r.status, r.json["rank"]), (200, 1))
        gate.release()
        self.checked()
        self.assertEqual(self.board()["total"], HOUSES)
        shame = self.server.request("GET", "/api/change/shame").json["hallOfShame"]
        self.assertEqual((shame[0]["name"], shame[0]["reason"]), ("Cheating Can", "score"))
        self.assertEqual(self.board(me=r.json["player"])["entries"][0]["name"], "Cheating Can")     # theirs says so still

    def test_a_restart_or_a_broken_checker_loses_nothing(self):
        c = self.player()
        with mock.patch.object(change, "NODE", "no-such-node"), mock.patch("traceback.print_exc"):
            self.assertEqual(c.finish().status, 200)
            self.assertEqual(c.claim("Patient Can").status, 200)
            self.checked()
        self.assertEqual(self.stored(c), "checking")
        self.assertEqual(self.server.request("GET", "/api/change/shame").json["hallOfShame"], [])
        self.restart()
        self.board()                                            # the first request puts it back in the queue
        self.checked()
        self.assertEqual((self.stored(c), self.board()["entries"][0]["name"]), ("ok", "Patient Can"))


if __name__ == "__main__":
    unittest.main()
