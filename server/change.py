"""Checks a recorded round of Exact Change (peak/change/record.js) by playing it again. A round is nothing but its
buttons, and the game's rules count the same everywhere (peak/change/maths.js), so the round plays out exactly as it
did: change_check.mjs runs the game's own rules on it, in Node, and says how it ended. The points, the clock, the sales
and the jackpots the player claims must be those. There's nothing to estimate and no tolerance.

verify(route, replay, claim, splits) returns None for a good round, or a checks.Rejection. A checker that can't run
(no Node, out of time) raises Broken: a fault of ours, so an error for the player's page and never a cheat.
"""
import json
import os
import subprocess
import threading
from pathlib import Path

from checks import Malformed, Rejection, whole

HERE = Path(__file__).resolve().parent
ROUTE_FILE = HERE / "change.json"
CHECKER = HERE / "change_check.mjs"
NODE = os.environ.get("NODE_BIN", "node")
TICKS = 600                         # a second (record.js)
LONGEST = 3600 * TICKS              # record.js LONGEST: the round, and as long again on the spiral before it
MOST = 60001                        # buttons (record.js MOST)
PATIENCE = 60                       # seconds; an hour of play takes a desktop eight
AT_ONCE = threading.Semaphore(2)    # rounds played again at the same time
CLAIM = ("time", "clock", "falls", "dents")


class Broken(RuntimeError):
    """The checker didn't run: a 500, and the run stays as it was."""


class Route:
    """The rules as the server knows them: only their fingerprint, and those of the earlier ones it can still play
    (table.js EARLIER), for a page that was open while they changed. No splits: one stretch, from the first press to the
    last can, which takes a few seconds at least."""

    checkpoints = ("start",)
    top_speed = 36.0                # m/s (physics.js FEEL.max), for the jokes

    def __init__(self, data):
        self.data, self.fingerprint, self.earlier = data, data["fingerprint"], tuple(data.get("earlier", ()))

    @classmethod
    def load(cls, path=ROUTE_FILE):
        return cls(json.loads(Path(path).read_text(encoding="utf-8")))

    def segments(self):
        return [(1.0, 3.0)]


def check_shape(replay):
    if not isinstance(replay, dict) or replay.get("v") != 1:
        raise Malformed("replay")
    if not isinstance(replay.get("route"), str) or len(replay["route"]) > 128:
        raise Malformed("route")
    ticks, inputs, last = whole(replay.get("ticks"), 1, 2 * LONGEST), replay.get("inputs"), 0
    if not isinstance(inputs, list) or not 1 <= len(inputs) <= MOST:
        raise Malformed("inputs")
    for row in inputs:
        if not isinstance(row, list) or len(row) != 2:
            raise Malformed("input")
        last = whole(row[0], last, ticks)
        whole(row[1], 0, 5)
    if not any(button == 4 for _, button in inputs):
        raise Malformed("nobody pressed the spiral")


def play(replay):
    """How the round ends, by the game's own rules."""
    text = json.dumps({key: replay[key] for key in ("v", "route", "ticks", "inputs")})
    with AT_ONCE:
        try:
            done = subprocess.run([NODE, "--max-old-space-size=96", str(CHECKER)], input=text, capture_output=True,
                                  encoding="utf-8", timeout=PATIENCE, check=True)
            return json.loads(done.stdout)
        except subprocess.CalledProcessError as error:
            raise Broken(f"the checker stopped: {error.stderr[-500:]}") from error
        except (OSError, subprocess.TimeoutExpired, ValueError) as error:
            raise Broken(f"the checker didn't run: {error}") from error


def verify(route, replay, claim, splits):
    check_shape(replay)
    if replay["route"] not in (route.fingerprint, *route.earlier):
        return Rejection("edited", "the replay is for other rules")
    end = play(replay)
    at = claim.get("clock")
    if end["state"] != "over" or end["ticks"] != replay["ticks"]:
        return Rejection("finish", f"the round is {end['state']} after {end['ticks']} ticks", at)
    wrong = [f"{key}: {claim[key]}, not {end[key]}" for key in CLAIM if key in claim and claim[key] != end[key]]
    return Rejection("score", "; ".join(wrong), at) if wrong else None
