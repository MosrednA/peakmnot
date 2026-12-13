"""Table Flip on the shared score server: rounds its test bot played through the game's own code (fixtures/flip/,
with tools/flip_run.mjs: the route they were played on; a round on frames of random lengths; one that wanders into
the standing tables before flipping them), the cheats its checker (flip.py) turns down, and its board beside the
others.

    python -X utf8 -m unittest discover -s server -p "test_*.py"
"""
import copy
import math
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import flip                                                         # noqa: E402
import games                                                        # noqa: E402
from route import Route                                             # noqa: E402
from test_peak_scores import HOUSE, Climber, Server, fixture        # noqa: E402

FLIP_HOUSE = len(games.FLIP_HOUSE)
T, X, Y, Z, VX, VY, VZ, MODE, FLAGS, YAW = range(10)    # a sample's columns (flip.py)
ROUTE = fixture("flip/route")
RUNS = ("run", "wander")


def recorded(name):
    """A round from fixtures/flip/, with the route it was played on."""
    run = fixture(f"flip/{name}")
    run.setdefault("route", ROUTE)
    return run


def runner(server, run):
    return Climber(server, run, game="flip")


class RunTest(unittest.TestCase):
    def setUp(self):
        self.run = recorded("run")
        self.route = flip.Route(ROUTE)
        self.server = Server(Route(fixture("climb")["route"]), flip_route=self.route)

    def tearDown(self):
        self.server.close()

    def board(self, game="flip", me=None):
        return self.server.request("GET", f"/api/{game}/board?limit=50" + (f"&me={me}" if me else "")).json

    def tampered(self):
        return copy.deepcopy(self.run["replay"])

    def shadow(self, replay=None, claim=None, splits=None):
        """A cheat: it looks like a win, and the run is kept as the reason it isn't."""
        c = runner(self.server, self.run)
        self.assertEqual(c.splits(splits).status, 200)
        r = c.finish(replay=replay, claim=claim)
        self.assertEqual(r.status, 200, r.data)
        self.assertEqual(r.json["rank"], 1)
        self.assertTrue(r.json["psst"])
        return c, r, self.server.app.store.for_game("flip").replay(c.run)[1]

    def event(self, replay, name, nth=0):
        """The nth event of this name, and its sample's index."""
        found = [e for e in replay["events"] if e[1] == name][nth]
        i = next(i for i, s in enumerate(replay["samples"]) if s[T] == found[0] and s[FLAGS] & flip.FLAG[name])
        return found, i

    def launch(self, replay, table):
        return next(row for row in replay["launches"] if row[1] == table)


class TheRun(RunTest):
    def test_a_real_round_goes_on_its_own_board(self):
        c = runner(self.server, self.run)
        self.assertEqual(c.splits().status, 200)
        r = c.finish()
        self.assertEqual(r.status, 200, r.data)
        self.assertNotIn("psst", r.json)
        self.assertEqual(r.json["rank"], 1)
        r = c.claim("Test Flipper")
        self.assertEqual((r.status, r.json["name"], r.json["rank"]), (200, "Test Flipper", 1))
        self.assertEqual(self.server.app.store.for_game("flip").replay(c.run)[1], "ok")
        board = self.board(me=r.json["player"])
        self.assertEqual(board["total"], FLIP_HOUSE + 1)
        first = board["entries"][0]
        claim = self.run["claim"]
        self.assertEqual((first["name"], first["time"], first["falls"], first["dents"], first["me"]),
                         ("Test Flipper", claim["time"], claim["falls"], claim["dents"], True))
        self.assertEqual(first["replayId"], c.run)
        # the ghost and the watching round, with every table set flying as it was
        public = self.server.request("GET", f"/api/flip/replay/{c.run}")
        self.assertEqual(public.status, 200)
        self.assertEqual(sorted(public.json["replay"]), ["events", "launches", "phase", "route", "samples", "v"])
        self.assertEqual(public.json["replay"]["launches"], self.run["replay"]["launches"])
        # the other boards don't know it
        self.assertEqual(self.board("peak")["total"], HOUSE)
        self.assertEqual(self.server.request("GET", f"/api/emoji/replay/{c.run}").status, 404)

    def test_every_recorded_round(self):
        for name in RUNS:
            run = recorded(name)
            c = runner(self.server, run)
            r = c.all_the_way(f"Flipper {name}")
            self.assertEqual(r.status, 200, (name, r.data))
            self.assertEqual(self.server.app.store.for_game("flip").replay(c.run)[1], "ok", name)
        self.assertEqual(self.board()["total"], FLIP_HOUSE + len(RUNS))

    def test_the_house_records(self):
        board = self.board()
        self.assertEqual(len(board["entries"]), FLIP_HOUSE)
        self.assertEqual(sorted(e["name"] for e in board["entries"]), sorted(h[1] for h in games.FLIP_HOUSE))
        self.assertTrue(all(e["house"] and e["quip"] for e in board["entries"]))
        slowest = max(recorded(name)["claim"]["time"] for name in RUNS)
        self.assertGreater(min(e["time"] for e in board["entries"]), slowest)
        # every table, flipped or knocked on
        self.assertTrue(all(h[4] + h[5] == len(self.route.tables) for h in games.FLIP_HOUSE))

    def test_a_split_too_soon_and_a_skipped_one(self):
        c = runner(self.server, self.run)
        c.at(1500)                                      # seventeen metres to the gate, let alone 25 tables
        r = c.post("split", {"cp": 1, "t": 1500})
        self.assertEqual((r.status, r.json["error"]), (422, "too_fast_split"))
        self.assertIn("keynote", r.says())
        c = runner(self.server, self.run)
        c.at(self.run["claim"]["time"])
        r = c.post("split", {"cp": 2, "t": self.run["claim"]["time"]})
        self.assertEqual((r.status, r.json["error"]), (422, "skipped_split"))

    def test_the_route_is_todays(self):
        if flip.Route.load().fingerprint != ROUTE["fingerprint"]:
            self.skipTest("flip.json changed since the fixtures were recorded: the checks here use the route they "
                          "were played on; record new ones to check today's (server/README.md, Table Flip)")


class Cheats(RunTest):
    def test_a_quicker_time(self):
        _, r, verdict = self.shadow(claim=dict(self.run["claim"], time=self.run["claim"]["time"] - 5000))
        self.assertEqual(verdict, "edited")
        self.assertIn("director's cut", r.json["psst"])

    def test_fewer_flips_or_chains(self):
        for less in ("falls", "dents"):
            claim = dict(self.run["claim"], **{less: self.run["claim"][less] - 1})
            self.assertEqual(self.shadow(claim=claim)[2], "edited", less)

    def test_a_start_somewhere_else(self):
        replay = self.tampered()
        replay["samples"][0][Z] -= 2000
        self.assertEqual(self.shadow(replay)[2], "start")

    def test_too_fast(self):
        """Every sample after a moment moved two metres on: a leap no walk makes."""
        replay = self.tampered()
        s = replay["samples"]
        i = next(i for i in range(len(s) // 3, len(s)) if s[i][MODE] == flip.FREE and s[i][VZ] < -1000)
        s[i][Z] -= 2000
        self.assertIn(self.shadow(replay)[2], ("too_fast", "body", "bounds"))

    def test_through_a_standing_table(self):
        """Pressed against a standing table's edge in the round that wanders into them, then a step into it."""
        self.run = recorded("wander")
        replay = self.tampered()
        s = replay["samples"]
        roof = next(i for i, row in enumerate(s) if row[FLAGS] & flip.FLAG["roof"])
        flown = {}
        for row in replay["launches"]:
            flown.setdefault(row[1], row[0])
        for i, row in enumerate(s[1:-1], 1):
            if row[FLAGS] or row[MODE] != flip.FREE:
                continue
            for t in self.route.tables:
                if self.route.upper(t) != (i >= roof) or flown.get(t.i, math.inf) <= row[T]:
                    continue
                if t.distance(row[X] / 1000, row[Z] / 1000) < self.route.body + 0.002:
                    gx, gz = t.gap(row[X] / 1000, row[Z] / 1000)
                    d = math.hypot(gx, gz)
                    row[X] -= round(200 * gx / d)
                    row[Z] -= round(200 * gz / d)
                    self.assertEqual(self.shadow(replay)[2], "body")
                    return
        self.fail("never pressed against a table")

    def test_moving_while_holding(self):
        replay = self.tampered()
        _, i = self.event(replay, "grab", 3)
        s = replay["samples"]
        self.assertEqual(s[i + 1][MODE], flip.HOLD)
        s[i + 1][X] += 200
        self.assertEqual(self.shadow(replay)[2], "hold")

    def test_grabbed_from_afar(self):
        replay = self.tampered()
        (_, _, table), i = self.event(replay, "grab", 5)
        t = self.route.tables[table]
        s = replay["samples"]
        j = i
        while s[j][MODE] == flip.HOLD or j == i:        # the whole hold, two metres further off
            s[j][X] += round(2000 * math.copysign(1, s[j][X] / 1000 - t.x or 1))
            j += 1
        self.assertIn(self.shadow(replay)[2], ("grab", "too_fast"))

    def test_more_power_than_the_meter_had(self):
        replay = self.tampered()
        row = next(r for r in replay["launches"] if r[2] in (flip.FLIP, flip.PERFECT))
        row[2] = flip.FLIP
        row[3] = round(1000 * self.route.flip_speed(1.3, self.route.tables[row[1]].mass))
        self.assertEqual(self.shadow(replay)[2], "meter")

    def test_a_perfect_too_soon(self):
        replay = self.tampered()
        grab, i = self.event(replay, "grab", 2)
        s = replay["samples"]
        table = grab[2]
        throw = next(e for e in replay["events"] if e[1] == "throw" and e[2] == table)
        cut = (throw[0] - grab[0]) // 2                 # the hold, half as long
        for e in replay["events"]:
            if e[0] >= throw[0]:
                e[0] -= cut
        for row in replay["launches"]:
            if row[0] >= throw[0]:
                row[0] -= cut
        for row in s:
            if row[T] >= throw[0]:
                row[T] -= cut
        keep = [row for row in s if not (grab[0] < row[T] < throw[0] - cut) or row[FLAGS]]
        replay["samples"] = keep
        replay["samples"] = sorted(keep, key=lambda r: r[T])
        claim = dict(self.run["claim"], time=replay["samples"][-1][T])
        splits = [(cp, t - cut if t >= throw[0] else t) for cp, t in self.run["splits"]]
        self.assertIn(self.shadow(replay, claim=claim, splits=splits)[2], ("meter", "timeline"))

    def test_aimed_sideways(self):
        replay = self.tampered()
        row = next(r for r in replay["launches"] if r[2] in (flip.FLIP, flip.PERFECT))
        row[4] = round(1000 * flip.wrap(row[4] / 1000 + math.pi / 2))
        self.assertEqual(self.shadow(replay)[2], "aim")

    def test_a_chain_from_nowhere(self):
        replay = self.tampered()
        row = next(r for r in replay["launches"] if r[2] >= 0)
        flown = {r[1] for r in replay["launches"] if r[0] <= row[0]}
        row[2] = next(i for i in range(len(self.route.tables)) if i not in flown and i != row[1])
        self.assertEqual(self.shadow(replay)[2], "chain")

    def test_a_chain_across_the_room(self):
        replay = self.tampered()
        row = next(r for r in replay["launches"] if r[2] >= 0 and r[1] < self.route.lower)
        target = self.route.tables[row[1]]
        far = max((t for t in self.route.tables[:self.route.lower]), key=lambda t: math.hypot(t.x - target.x,
                                                                                               t.z - target.z))
        # the farthest table on the terrace knocked it on, flipped a moment before: swap their parts
        source = self.route.tables[row[2]]
        self.assertNotEqual(far.i, source.i)
        for r in replay["launches"]:
            if r[1] == source.i and r[2] < 0:
                break
        else:
            self.skipTest("the first chain's source was itself knocked on")
        r[1] = far.i
        flips = [e for e in replay["events"] if e[2] == source.i or e[2] == far.i]
        for e in flips:
            e[2] = far.i if e[2] == source.i else source.i
        for rr in replay["launches"]:
            if rr is not r and rr[1] == far.i:
                rr[1] = source.i
            if rr[2] == source.i:
                rr[2] = far.i
            elif rr[2] == far.i:
                rr[2] = source.i
        self.assertIn(self.shadow(replay)[2], ("chain", "grab", "aim", "body"))

    def test_a_table_over_without_flying(self):
        replay = self.tampered()
        tip, i = self.event(replay, "tip", 3)
        later = {r[1] for r in replay["launches"] if r[0] > tip[0]}
        tip[2] = next(iter(sorted(later)))
        self.assertIn(self.shadow(replay)[2], ("tip",))

    def test_up_the_stairs_before_the_gate(self):
        replay = self.tampered()
        s = replay["samples"]
        unlock, _ = self.event(replay, "unlock")
        i = max(i for i, row in enumerate(s) if row[T] < unlock[0] - 1000 and not row[FLAGS] and
                row[MODE] == flip.FREE)
        s[i][X], s[i][Y], s[i][Z] = 0, 1200, -15000       # half way up the stairs, a second early
        self.assertIn(self.shadow(replay)[2], ("gate", "too_fast", "body"))

    def test_the_shame_is_the_games_own(self):
        c, _, _ = self.shadow(claim=dict(self.run["claim"], time=self.run["claim"]["time"] - 5000))
        c.claim("Cheaty Can")
        shame = self.server.request("GET", "/api/flip/shame").json
        self.assertEqual([e["name"] for e in shame["hallOfShame"]], ["Cheaty Can"])
        self.assertIn("flippers", shame["note"])
        self.assertEqual(self.server.request("GET", "/api/peak/shame").json["hallOfShame"], [])

    def test_every_rejection_has_words(self):
        for reason in ("edited", "timeline", "too_fast", "teleport", "levitate", "bounds", "gate", "body", "hold",
                       "grab", "launch", "meter", "aim", "chain", "tip", "start", "finish"):
            says = self.server.app.api.shadow_says(self.server.app.api.boards["flip"], flip.Rejection(reason))
            self.assertTrue(says, reason)
            self.assertNotIn("Peak Mnot detected", says, reason)
            self.assertNotIn("climb", says, reason)


if __name__ == "__main__":
    unittest.main()
