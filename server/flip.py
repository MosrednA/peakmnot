"""Checks a recorded round of Table Flip (peak/flip/record.js) against the hall and the game's rules (flip.json,
exported by peak/flip/routedata.js from hall.js, round.js and physics.js). Like the other games' checkers it doesn't
re-run the game (the tables fly on a physics engine, cannon-es, which isn't here); it checks that every step is one
Mnot can take in that hall, and that every table that went over was set flying in a way the game allows. Mnot starts
at the start, walks no faster than its legs, never through a standing table nor off a terrace, and up the stairs only
once the gate is open. It grabs a table it stands beside, on its own terrace, and holds still until it flips it or
lets go; a flip is no faster than the meter had charged, and aimed no further off the edge than the game turns.
A table flying knocks on at most one standing table, on its terrace, within its flight's reach, no harder than it
can, and a table goes over only after it was set flying, once. The gate opens with the terrace's last table, and
the round ends with the rooftop's. The checks every game shares (the replay's shape, the timeline, the split, no
teleports) are checks.py's.

verify(route, replay, claim, splits) returns None for a good run, or a checks.Rejection. The tolerances are the
rounding (mm, mm/s, ms, mrad) and the game's own steps (ticks of 1/120 s, whatever the frame rate), measured on the
test bot's rounds at 30 to 144 frames a second and on jittery frames, with room; see server/README.md ("Table Flip").
"""
import collections
import json
import math
from pathlib import Path

import checks
from checks import Malformed, Rejection  # noqa: F401  (the API catches them from here too)

ROUTE_FILE = Path(__file__).resolve().parent / "flip.json"
FREE, HOLD = 0, 1
FLAG = {"start": 1, "grab": 2, "throw": 4, "letgo": 8, "chain": 16, "tip": 32, "unlock": 64, "roof": 128,
        "finish": 256}
EVENTS = ("grab", "throw", "letgo", "chain", "tip", "unlock")
FORMAT = checks.Format(FLAG, EVENTS, extra=((-3142, 3142),), modes=(FREE, HOLD), keys=0, reach=10**5,
                       speed=2 * 10**4)
FLIP, PERFECT = -1, -2              # a launch's source when Mnot flips the table itself
SEGMENT_SLACK = 0.9                 # a split quicker than this share of the stretch, straight and at walking pace
MIN_TIP = 0.1                       # s from a table's launch to its going over, at the soonest
REACH_SPEED = 8.0                   # m/s: the least a flying table is taken to go at, rolling on and bumped along
REACH_ROOM = 1.0                    # m on top of a flight's reach and the two tables' half-diagonals
TOL = {
    "mm": 0.003,                    # m: two positions to the mm, and a little
    "ms": 0.002,                    # s: two times to the ms
    "step": 0.03,                   # m: a step past walking pace, from being pushed out of a table's edge
    "body": 0.03,                   # m: into a standing table's edge (pushed out once a tick, a table at a time)
    "reach": 0.01,                  # m: past arm's length from a table's edge, grabbing it
    "aim": 0.02,                    # rad: off the edge, past the most the game turns (the facing from mm positions)
    "speed": 0.002,                 # m/s: a flip's speed against the meter, to the mm/s
    "chain": 1.15,                  # times: a knock against the hardest a table flying that fast gives
}


def clamp(v, lo, hi):
    return lo if v < lo else hi if v > hi else v


def wrap(a):
    return math.atan2(math.sin(a), math.cos(a))


class Table:
    """A table where it stands (round.js clearance()): its middle, floor, turn, shape and mass."""

    def __init__(self, i, row):
        self.i = i
        self.x, self.z, self.floor, self.yaw, self.width, self.depth, self.round, self.mass = row
        self.cos, self.sin = math.cos(self.yaw), math.sin(self.yaw)
        self.half_diagonal = self.width / 2 if self.round else math.hypot(self.width, self.depth) / 2

    def gap(self, px, pz):
        """From the table's edge to the point, as (x, z): 0, 0 over the table."""
        x, z = px - self.x, pz - self.z
        if self.round:
            d = math.hypot(x, z)
            k = max(0.0, 1 - self.width / 2 / d) if d > 0 else 0.0
            return x * k, z * k
        u, v = x * self.cos - z * self.sin, z * self.cos + x * self.sin
        du = u - clamp(u, -self.width / 2, self.width / 2)
        dv = v - clamp(v, -self.depth / 2, self.depth / 2)
        return du * self.cos + dv * self.sin, dv * self.cos - du * self.sin

    def distance(self, px, pz):
        return math.hypot(*self.gap(px, pz))


class Route:
    """The hall as the page exported it: the terraces, the stairs, every table and the rules. checkpoints: the start,
    then the gate (its split comes in when the terrace's last table goes over)."""

    def __init__(self, data):
        self.data = data
        self.fingerprint = data["fingerprint"]
        d, r = data["deck"], data["rules"]
        self.edge, self.roof_z, self.stairs = d["edge"], d["roofZ"], d["stairs"]
        self.rules = r
        self.walk, self.body, self.reach, self.aim = r["walk"], r["body"], r["reach"], math.radians(r["aim"])
        self.sweep, self.gold, self.speed, self.gate = r["sweep"], r["gold"], r["speed"], r["gate"]
        self.chain, self.tick, self.lower = r["chain"], r["tick"], r["lower"]
        self.start = tuple(r["start"])
        self.tables = [Table(i, row) for i, row in enumerate(data["tables"])]
        self.top_speed = self.walk
        self.checkpoints = [0, 1]

    @classmethod
    def load(cls, path=ROUTE_FILE):
        return cls(json.loads(Path(path).read_text(encoding="utf-8")))

    def segments(self):
        """(metres, the least seconds): the start to the gate, then up the stairs to the rooftop, at walking pace."""
        to_gate = self.start[2] + self.edge
        return [(to_gate, SEGMENT_SLACK * to_gate / self.walk),
                (self.stairs["run"], SEGMENT_SLACK * self.stairs["run"] / self.walk)]

    def height(self, z):
        """Where the floor is at z: the terrace, up the stairs, the rooftop."""
        s = self.stairs
        return s["rise"] * clamp((-self.edge - z) / s["run"], 0.0, 1.0)

    def flip_speed(self, power, mass):
        return (self.speed[0] + power * self.speed[1]) * math.sqrt(8 / mass)

    def upper(self, table):
        return table.floor > 0


class Checker(checks.Checker):
    format = FORMAT
    checkpoint = "unlock"
    out = -1                        # Mnot is never out of play
    max_gap = 0.1 + 1 / 120 + TOL["ms"]

    def __init__(self, route, replay, claim, splits, stats=None):
        super().__init__(route, replay, claim, splits)
        self.launches = self.parse_launches(replay.get("launches"))
        self.top_speed = route.walk * math.hypot(1, route.stairs["rise"] / route.stairs["run"]) + TOL["step"] * 120
        self.reach = TOL["mm"]
        self.stats = stats              # calibration: the largest value each check saw, when given a dict
        self.by_ms = collections.defaultdict(list)
        for x in self.samples:
            self.by_ms[x.ms].append(x)

    def parse_launches(self, launches):
        n = len(self.route.tables)
        if not isinstance(launches, list) or len(launches) > 4 * n:
            raise Malformed("launches")
        out = []
        for row in launches:
            if not isinstance(row, list) or len(row) != 5:
                raise Malformed("launch")
            checks.whole(row[0], 0, checks.MAX_TIME_MS)
            checks.whole(row[1], 0, n - 1)
            checks.whole(row[2], PERFECT, n - 1)
            checks.whole(row[3], 0, 10**5)
            checks.whole(row[4], -3142, 3142)
            out.append(tuple(row))
        return out

    def beyond(self, name, value, limit, reason, sample=None, detail=""):
        """Fails when value is past limit; in calibration, notes how close it came."""
        if self.stats is not None:
            best = self.stats.get(name)
            if best is None or value - limit > best[0]:
                self.stats[name] = (value - limit, value, sample.ms if sample else None)
            return
        if value > limit:
            self.fail(reason, sample, detail or f"{name} {value:.3f} > {limit:.3f}")

    def run(self):
        self.check_timeline()
        self.check_start()
        self.check_flags()
        self.check_splits()
        self.check_claim()
        self.check_motion()
        self.check_ground()
        self.check_standing()
        self.check_tables()

    def sample_at(self, t, name):
        """The sample an event came with: the one at its time, with its flag."""
        found = self.by_ms.get(t, ())
        flagged = [x for x in found if x.has(name)]
        if not flagged:
            self.fail("edited", found[0] if found else None, f"a {name} without its sample")
        return flagged[0]

    def at_sample(self, name):
        return [(t, arg, self.sample_at(t, name)) for t, event, arg in self.events if event == name]

    # ------------------------------------------------------------------ the run as a whole

    def check_start(self):
        """The clock starts with the round's first tick: the first sample is that tick's, at the start, the only one
        with the start flag."""
        first, (sx, _, sz) = self.samples[0], self.route.start
        if not first.has("start") or any(x.has("start") for x in self.samples[1:]):
            self.fail("start", first, "no start at the beginning")
        if first.ms > round(1000 * self.route.tick) + 1:
            self.fail("start", first, "the clock started late")
        moved = math.hypot(first.x - sx, first.z - sz)
        self.beyond("start", moved, self.route.walk * self.route.tick + TOL["mm"], "start", first)

    def check_claim(self):
        """The board's numbers are the replay's: the clock when the last table went over, the tables Mnot flipped
        itself and the ones knocked on."""
        c, last = self.claim, self.samples[-1]
        if c.get("time") != last.ms:
            self.fail("edited", last, "the time isn't the replay's")
        flips = sum(1 for e in self.events if e[1] == "throw")
        chains = sum(1 for e in self.events if e[1] == "chain")
        if c.get("falls") != flips or c.get("dents") != chains:
            self.fail("edited", last, "the flips or the chains aren't the replay's")

    def jumps(self, a, b):
        """A sample's speed is its own tick's, so it says nothing of the steps between two samples: check_ground()
        holds each to walking pace instead."""
        return True

    def give(self, a, b):
        """Pushed out of a table's edge on the way, a little past walking pace each tick."""
        return TOL["step"] * max(1.0, (b.t - a.t) / self.route.tick) ** 0.5

    def check_ground(self):
        """On the floor where it is, on a terrace, and on the stairs only between their rails once the gate is open;
        never through a standing table on its terrace; and still while it holds a table."""
        r, limit = self.route, self.route.edge - 0.45
        rail = r.stairs["half"] - 0.4
        unlock = next((t for t, name, _ in self.events if name == "unlock"), None)
        open_at = None if unlock is None else unlock / 1000 + r.gate - TOL["ms"]
        for x in self.samples:
            if abs(x.y - r.height(x.z)) > TOL["mm"]:
                self.fail("levitate", x, f"at {x.y:.3f} m, the floor at {r.height(x.z):.3f} m")
            self.beyond("bounds", abs(x.x) - limit, TOL["mm"], "bounds", x, f"x {x.x:.3f} m")
            lower, upper = -limit - TOL["mm"], r.roof_z + limit + TOL["mm"]
            if x.z > limit + TOL["mm"] or x.z < r.roof_z - limit - TOL["mm"]:
                self.fail("bounds", x, f"z {x.z:.3f} m")
            if upper < x.z < lower:             # past the terrace's edge: through the gate, up the stairs
                if open_at is None or x.t < open_at:
                    self.fail("gate", x, "through the gate before it opened")
                self.beyond("rail", abs(x.x) - rail, TOL["mm"], "bounds", x, f"x {x.x:.3f} m on the stairs")
        for a, b in zip(self.samples, self.samples[1:]):
            if a.mode == HOLD and b.mode == HOLD and not (b.flags & (FLAG["grab"] | FLAG["throw"] | FLAG["letgo"])):
                moved = math.hypot(b.x - a.x, b.z - a.z)
                self.beyond("hold", moved, TOL["mm"], "hold", b, f"moved {moved:.3f} m holding a table")
            dt = b.t - a.t
            if dt > 0:
                moved = math.hypot(b.x - a.x, b.z - a.z)
                self.beyond("walk", moved, r.walk * dt + self.give(a, b) + TOL["mm"], "too_fast", b,
                            f"{moved:.3f} m in {dt:.3f} s")

    def check_standing(self):
        """Never into a table still standing on Mnot's terrace (the game pushes Mnot out of each, once a tick)."""
        r = self.route
        launched = collections.defaultdict(lambda: math.inf)
        for t, table, *_ in self.launches:
            launched[table] = min(launched[table], t)
        roof = next((x.i for x in self.samples if x.has("roof")), len(self.samples))
        for x in self.samples:
            upstairs = x.i >= roof
            for table in r.tables:
                if r.upper(table) != upstairs or launched[table.i] <= x.ms:
                    continue
                d = table.distance(x.x, x.z)
                self.beyond("body", r.body - d, TOL["body"], "body", x, f"{d:.3f} m from table {table.i}'s edge")

    # ------------------------------------------------------------------ the tables

    def check_tables(self):
        r, tables = self.route, self.route.tables
        launches = collections.defaultdict(list)
        for t, table, source, speed, yaw in self.launches:
            launches[t].append((table, source, speed / 1000, yaw / 1000))
        used_launches = 0
        launched = {}                   # table: (s, source, m/s, sample)
        tipped, knocked_on = set(), set()
        held, grabbed, facing = None, None, 0.0
        roof = next((x for x in self.samples if x.has("roof")), None)
        if roof is not None and sum(1 for x in self.samples if x.has("roof")) > 1:
            self.fail("edited", roof, "two roofs")
        unlock_t = None
        by_sample = {}
        for t, name, arg in self.events:
            x = self.sample_at(t, name)
            upstairs = roof is not None and x.i >= roof.i
            if not 0 <= arg < len(tables) and name != "unlock":
                self.fail("edited", x, f"a {name} of table {arg}")
            table = tables[arg] if name != "unlock" else None
            if name == "grab":
                if held is not None:
                    self.fail("edited", x, "a grab while holding a table")
                if arg in launched or r.upper(table) != upstairs:
                    self.fail("grab", x, f"table {arg} isn't standing on Mnot's terrace")
                gap = table.gap(x.x, x.z)
                self.beyond("grab", math.hypot(*gap), r.reach + TOL["reach"], "grab", x, f"table {arg}")
                held, grabbed, facing = arg, x, math.atan2(-gap[0], -gap[1])
            elif name == "letgo":
                if held != arg:
                    self.fail("edited", x, f"let go of table {arg} without holding it")
                held = None
            elif name in ("throw", "chain"):
                found = [row for row in launches.get(t, ()) if row[0] == arg]
                if len(found) != 1:
                    self.fail("edited", x, f"a {name} of table {arg} without its launch")
                used_launches += 1
                _, source, speed, yaw = found[0]
                if arg in launched or r.upper(table) != upstairs:
                    self.fail("launch", x, f"table {arg} isn't standing on Mnot's terrace")
                if name == "throw":
                    if held != arg or source not in (FLIP, PERFECT):
                        self.fail("edited", x, f"flipped table {arg} without holding it")
                    self.check_flip(table, source == PERFECT, speed, yaw, grabbed, x, facing)
                    held = None
                else:
                    self.check_chain(table, source, speed, launched, knocked_on, x, upstairs)
                launched[arg] = (x.t, source, speed, x)
            elif name == "tip":
                if arg not in launched or arg in tipped:
                    self.fail("tip", x, f"table {arg} went over without flying, or twice")
                if r.upper(table) != upstairs:
                    self.fail("tip", x, f"table {arg} counted off its terrace")
                self.beyond("tip", launched[arg][0] + MIN_TIP - x.t, TOL["ms"], "tip", x, f"table {arg} too soon")
                tipped.add(arg)
            elif name == "unlock":
                lower = sum(1 for i in tipped if not r.upper(tables[i]))
                if lower != r.lower or unlock_t is not None:
                    self.fail("gate", x, f"the gate opened with {lower} tables over")
                unlock_t = x.t
            by_sample[x.i] = held       # the sample's mode is after all its events: checked below
        if used_launches != len(self.launches):
            self.fail("edited", None, "launches without their events")
        # holding from each grab's sample until the flip or the let-go
        held = None
        for x in self.samples:
            if x.i in by_sample:
                held = by_sample[x.i]
            if (held is not None) != (x.mode == HOLD):
                self.fail("edited", x, "holding a table, or not, against the events")
        last = self.samples[-1]
        if unlock_t is None or roof is None or roof.t < unlock_t:
            self.fail("gate", roof or last, "up on the roof without the gate opening")
        if roof.z > r.roof_z + r.edge + TOL["mm"]:
            self.fail("edited", roof, "the rooftop's not there")
        if len(tipped) != len(tables):
            self.fail("finish", last, f"{len(tipped)} of {len(tables)} tables over")
        if not last.has("tip"):
            self.fail("finish", last, "the round ended without its last table going over")

    def check_flip(self, table, perfect, speed, yaw, grabbed, x, facing):
        """No faster than the meter had charged since the grab, and aimed within the game's turn off the edge."""
        r = self.route
        held = x.t - grabbed.t + TOL["ms"]
        if perfect:
            self.beyond("perfect", r.gold - held, 0.0, "meter", x, f"perfect after {held:.3f} s")
            power = 1.0
        else:
            power = (speed / math.sqrt(8 / table.mass) - r.speed[0]) / r.speed[1]
            self.beyond("power", power - 1, TOL["speed"], "meter", x, f"power {power:.3f}")
            self.beyond("charge", power * r.gold - held, 0.0, "meter", x, f"power {power:.3f} after {held:.3f} s")
        if power < -TOL["speed"] or abs(speed - r.flip_speed(power, table.mass)) > TOL["speed"]:
            self.fail("meter", x, f"a flip at {speed:.3f} m/s")
        off = abs(wrap(yaw - facing))
        self.beyond("aim", off, r.aim + TOL["aim"], "aim", x, f"{math.degrees(off):.1f} degrees off the edge")

    def check_chain(self, table, source, speed, launched, knocked_on, x, upstairs):
        """From a table flying on Mnot's terrace that hasn't knocked one on yet, within its flight's reach, no harder
        than it can and no softer than the game knocks."""
        r = self.route
        if source not in launched or source in knocked_on:
            self.fail("chain", x, f"knocked on by table {source}, which wasn't flying or knocked one on before")
        other = r.tables[source]
        if r.upper(other) != upstairs:
            self.fail("chain", x, "knocked on from the other terrace")
        knocked_on.add(source)
        since, _, flew, _ = launched[source]
        reach = max(flew, REACH_SPEED) * (x.t - since) + other.half_diagonal + table.half_diagonal + REACH_ROOM
        apart = math.hypot(table.x - other.x, table.z - other.z)
        self.beyond("chain_reach", apart, reach, "chain", x, f"{apart:.2f} m from table {source}")
        hardest = r.chain["gain"] * max(flew, REACH_SPEED) * other.mass / (other.mass + table.mass) * TOL["chain"]
        self.beyond("chain_speed", speed, hardest, "chain", x, f"knocked on at {speed:.2f} m/s")
        self.beyond("chain_soft", r.chain["min"] - speed, TOL["speed"], "chain", x, f"knocked on at {speed:.2f} m/s")


def verify(route, replay, claim, splits):
    """None if the run holds up, else the Rejection. Raises Malformed for a replay that isn't one."""
    try:
        Checker(route, replay, claim, splits).run()
    except Rejection as rejection:
        return rejection
    return None


def calibrate(route, replay, claim, splits):
    """How close an honest run comes to each limit: {check: (value - limit, value, ms)}, the closest first. A run
    the checks turn down outright (not by a limit) raises its Rejection."""
    stats = {}
    Checker(route, replay, claim, splits, stats=stats).run()
    return dict(sorted(stats.items(), key=lambda kv: -kv[1][0]))
