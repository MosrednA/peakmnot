"""The mini games the score server keeps a board for, and what is each game's own: the route its runs are checked
against, the replay checker, the house records and the words its jokes use. Everything else is shared: one database
(db.py), one API under /api/<game>/ (api.py), and one player per browser, with the same name in every game.

A new game is:
- its route as data (exported from the game) and a checker for its runs: server/<game>.py, on checks.py's shared
  checks, which hold for any game;
- a Game in load() below, with its house records and any words of its own;
- its page, <game>.html, which peak_scores.py serves at /<game> once the name is in NAMES;
- in the page, peak/scores/scores.js's createRun() and createBoard() for /api/<game>/.

Every game is made for more than one level, even while it has one. A level is a board of its own: its runs, its
replays and its route, under /api/<game>-<level>/ (board_name()), checked by the game's checker against its own route
file, server/<game>-<level>.json (export_route.py <game> <level>). The first level is the game itself, /api/<game>/,
so a game keeps its board when it grows a second level. A level is in LEVELS; the page picks it from ?level=
(peak/kit/levels.js). The player, and their name, are the same in every game and every level.
"""
import re
from pathlib import Path

NAMES = ("peak", "downhill", "emoji", "flip", "change")        # the games' pages; the first is the one at /
# Each game's levels after its first: ids of a-z and 0-9, in the order the game offers them.
LEVELS = {"peak": (), "downhill": (), "emoji": (), "flip": (), "change": ()}
LEVEL = re.compile(r"^[a-z0-9]{1,16}$")
HERE = Path(__file__).resolve().parent


def board_name(game, level=""):
    """The board of a game's level on the server: the game's own name for the first level."""
    return f"{game}-{level}" if level else game

# (id, name, quip, time ms, falls, dents): slow, silly runs, so a fresh board isn't empty and any real run beats
# them. Nobody can claim one, improve it or take its name (store.py). The climb's came with db.py's migration 2.
PEAK_HOUSE = (
    ("house-pi", "while(true) climb()", "Started at boot. Still going. Will never return.", 194150, 3, 1),
    ("house-404", "404: Peak Not Found", "Looked everywhere for the summit. It was up.", 244000, 4, 4),
    ("house-56k", "Dial-up Dave", "Loading the next ledge… 56 falls, one per kbit.", 312000, 56, 3),
    ("house-tau", "git push --force", "Rewrote the mountain's history. Twice. Tau, not pi.", 388300, 6, 2),
    ("house-1337", "Ctrl+Alt+Defeat", "Rebooted at every checkpoint. Very leet, very slow.", 817000, 13, 37),
)
# The downhill's: falls are spills, dents lost wheels.
DOWNHILL_HOUSE = (
    ("house-ooo", "Out of Office", "Auto-reply: away on the mountain until further notice.", 162000, 1, 0),
    ("house-sudo", "sudo roll --down", "Asked for root at every pit stop. Rounded pi up, too.", 194160, 3, 1),
    ("house-reply-all", "Reply All", "Took the whole lane down. And the office. And the thread.", 213330, 2, 5),
    ("house-bsod", "Blue Screen of Snow", "Crashed at the ski jump. Collected some error info. Restarted.",
     300000, 4, 2),
    ("house-caster", "Caster Troy", "Lost all five casters. Then a sixth. Faced off with a pine.", 366060, 3, 6),
    ("house-gary", "€49 Gary", "Rode the knock-off. It held. Mostly. Gary wants it back.", 469000, 4, 5),
    ("house-undo", "Ctrl+Z Ctrl+Z", "Undid every turn. The mountain kept them anyway.", 488080, 8, 2),
    ("house-meeting", "Meeting, Rescheduled", "Moved the run to next week. Then the week after.", 570000, 5, 3),
    ("house-obo", "Off-by-one Error", "Aimed for 10:24. Missed by one. Of course.", 623990, 1, 1),
    ("house-factorial", "O(n!) Slalom", "Tried every line past every rock, in every order. 4! = 24 spills.",
     880000, 24, 0),
)

# What the downhill's jokes say instead of the climb's (eggs.py: LOUD and SHADOW by code, and the shame list's note).
DOWNHILL_WORDS = {
    "too_fast_split": "Nice try: that stretch would take {can_ps:.0f} can-lengths a second. Even an office chair "
                      "on five fresh casters tops out at about {legs:.0f}.",
    "skipped_split": "You skipped a pit stop. The casters don't change themselves.",
    "burned": "I'm a teapot. This run is over; it rolled down the mountain with the last cheat.",
    "expired": "This run went flat: runs expire after a few hours, just like an open can.",
    "route": "The mountain has moved since this page loaded. Reload and ride the new one.",
    "oversized": "That payload is bigger than the mountain. Mnot rides with hand luggage only.",
    "too_fast": "Nice try: {can_ps:.0f} can-lengths a second. Even on five fresh casters the chair tops out at "
                "about {legs:.0f}.",
    "teleport": "Mnot Downhill detected: office chairs don't teleport. Not even the expensive ones.",
    "antigravity": "Mnot Downhill detected: chairs roll down. Newton checked.",
    "levitate": "Mnot Downhill detected: office chairs don't hover, not even with the gas lift all the way up.",
    "off_route": "That's not the piste. That's a different mountain. Possibly in a different game.",
    "respawn": "Back on the piste somewhere new? A spill only sends the chair back to the last pit stop.",
    "spacebar": "Jumping without pulling the lever? The gas lift is springy, but not that springy.",
    "start": "That run didn't start at the gate. Helicopters aren't allowed.",
    "finish": "Crossing the finish line while sitting somewhere else? Bold strategy.",
    "skipped": "A pit stop went missing from your run. The casters don't change themselves.",
    "bonus": "That's more time off the clock than the bowling and the ski jump give. The judges checked.",
    "shame_note": "Runs that didn't add up. Their riders were told they came first.",
}

# Reaction Run's: falls are wrong ones touched (three and you're out), dents drops into a hole.
EMOJI_HOUSE = (
    ("house-typing", "Several people are typing…", "Still typing. The list is done; the message isn't.",
     151000, 1, 2),
    ("house-here", "@here", "Pinged everyone at every emoji. Nobody came.", 187000, 2, 1),
    ("house-lgtm", "LGTM Bot", "Approved every emoji it slid past. Even the wrong ones.", 233000, 2, 0),
    ("house-huddle", "Quick Huddle?", "Stopped for a quick sync at every one. It was never quick.", 298000, 0, 3),
    ("house-unread", "Mark as Unread", "Fetched them all, then put them back to look at later.", 365000, 1, 4),
    ("house-snooze", "Snoozed: 1 hour", "Will finish the run in an hour. It said that yesterday.", 444000, 0, 1),
    ("house-seen", "Seen by 47", "Everyone saw it. Nobody reacted.", 512000, 2, 2),
)

# What Reaction Run's jokes say instead of the climb's.
EMOJI_WORDS = {
    "too_fast_split": "Nice try: that stretch would take {can_ps:.0f} can-lengths a second. Even sliding flat out "
                      "on the snow, Mnot tops out at about {legs:.0f}.",
    "skipped_split": "You skipped one on the list. Every emoji on it gets fetched, in order.",
    "burned": "I'm a teapot. This run is over; it slid off the field with the last cheat.",
    "expired": "This run went flat: runs expire after a few hours, just like an open can.",
    "route": "The field has moved since this page loaded. Reload and run the new one.",
    "oversized": "That payload is bigger than the whole emoji picker. Mnot runs with hand luggage only.",
    "too_fast": "Nice try: {can_ps:.0f} can-lengths a second. Sliding flat out, Mnot tops out at about {legs:.0f}.",
    "teleport": "Reaction Run detected: cans don't teleport. Not even in a thread.",
    "wall": "Straight through a wall? Those are emoji, not ghosts. And the ghost one doesn't count either.",
    "drift": "That's not how snow slides. Mnot's run has grip; this one had a script.",
    "moonwalk": "Speeding up without pressing a key? There's no emoji for 'moonwalk'.",
    "grab": "Fetched from across the field? Mnot's arms are rubber, but not that rubber.",
    "dodge": "Slid straight through a wrong one and nothing happened? Mnot felt that. Your replay didn't.",
    "hole": "Skating over a hole that had given way? Even Mnot can't run on thin air.",
    "pit": "Out of a hole it never fell into, or out the wrong side? Bold strategy.",
    "levitate": "Reaction Run detected: Mnot slides on the snow, not above it.",
    "crack": "That crack didn't give way when it should have. The field remembers.",
    "rim": "Teetering on the edge of a hole, then strolling on as if nothing happened? Mnot steadies or goes in.",
    "tries": "Three wrong ones and you're out. This run touched more and kept going.",
    "practice": "That field isn't one of the board's. Practice runs are fun, but they don't count.",
    "start": "That run didn't start at the start. Helicopters aren't allowed.",
    "finish": "Celebrating at the prize while standing somewhere else? Bold strategy.",
    "skipped": "An emoji on the list went missing from your run. Every one gets fetched.",
    "shame_note": "Runs that didn't add up. Their runners were told they came first.",
}

# Table Flip's: falls are the tables Mnot flipped itself (fewer is better: the rest went over in chain reactions),
# dents the chain reactions.
FLIP_HOUSE = (
    ("house-standup", "Daily Standup", "Flipped every table, then gave a status update on each.", 151000, 42, 0),
    ("house-agenda", "Any Other Business", "Item 44 on the agenda: why is the buffet on its side?", 187000, 39, 3),
    ("house-wontfix", "Closed: Won't Fix", "Left the studio desks standing. Reopened. Flipped. Closed again.",
     233000, 37, 5),
    ("house-cable", "Cable Management", "Untangled the LAN party first. Then flipped it anyway.", 298000, 40, 2),
    ("house-mute", "You're on Mute", "Shouted 'table flip!' at every table. Nobody heard.", 365000, 42, 0),
    ("house-keynote", "Keynote Overrun", "Was due to flip at 10:00. Flipped at 10:47. Took questions.",
     444000, 35, 7),
)

# What Table Flip's jokes say instead of the climb's.
FLIP_WORDS = {
    "too_fast_split": "Nice try: that stretch would take {can_ps:.0f} can-lengths a second. Even late for the "
                      "keynote, Mnot walks at about {legs:.0f}.",
    "skipped_split": "The gate opened without the terrace being cleared? Facilities would like a word.",
    "burned": "I'm a teapot. This round is over; it went out with the last flipped table.",
    "expired": "This round went flat: runs expire after a few hours, just like an open can.",
    "route": "The hall has been rearranged since this page loaded. Reload and flip the new layout.",
    "oversized": "That payload is bigger than the whole buffet. Mnot flips with hand luggage only.",
    "too_fast": "Nice try: {can_ps:.0f} can-lengths a second. Even late for the keynote, Mnot walks at about "
                "{legs:.0f}.",
    "teleport": "Table Flip detected: cans don't teleport. Not even between breakout sessions.",
    "levitate": "Mnot walks on the floor. The stage diving is at another conference.",
    "bounds": "Off the terrace? That's the mountain. The conference is on the terrace.",
    "gate": "Up the stairs before the gate opened? The rooftop party is for those who cleared the terrace.",
    "body": "Straight through a table that was still standing? Flip it first. That's the whole point.",
    "hold": "Walking off with the table still in your hands? Mnot flips tables, it doesn't move house.",
    "grab": "Grabbed a table from across the room? Mnot's arms are rubber, but not that rubber.",
    "launch": "Flipped a table that wasn't there to flip. The furniture remembers.",
    "meter": "That flip had more power than the meter had charged. Gold is earned, not typed.",
    "aim": "Flipped sideways off its own edge? Tables go over the far side. Physics checked.",
    "chain": "A chain reaction from nowhere? Tables knock tables on, not the wifi.",
    "tip": "A table went over without anyone touching it. Spooky. Also: not how it works.",
    "start": "That round didn't start at the door. Helicopters aren't allowed.",
    "finish": "Meeting adjourned with tables still standing? The minutes say otherwise.",
    "shame_note": "Rounds that didn't add up. Their flippers were told they came first.",
}

# Exact Change's: a points game, so the number is points and more is better; falls are the cans sold, dents the
# jackpots.
CHANGE_HOUSE = (
    ("house-ooorder", "Out of Order", "A handwritten note since 2019. Still takes your money.", 1337, 0, 0),
    ("house-b4", "B4, please", "Pressed B4. Got D7. Ate it anyway.", 4040, 0, 0),
    ("house-coin", "Foreign Coin", "Rejected eleven times. Tried it a twelfth.", 8080, 0, 0),
    ("house-stuck", "Stuck Spiral", "Moved one centimetre. The whole office watched.", 13370, 0, 0),
    ("house-tilt", "Lightly Shaken", "Leaned on the machine. The machine leaned back.", 19950, 1, 0),
    ("house-receipt", "No Receipt", "Would like to return this score. Can't.", 25600, 1, 0),
    ("house-roundup", "Rounding Error", "Paid 1.4999999999999998. Close enough for a float.", 31415, 1, 0),
)

# What Exact Change's jokes say instead of the climb's.
CHANGE_WORDS = {
    "too_fast_split": "Sold out in a blink? The machine needs longer than that just to say no.",
    "skipped_split": "This machine has no checkpoints. It has a slot, and opinions.",
    "burned": "I'm a teapot. This round is over; it went back on the shelf with the last cheat.",
    "expired": "This round went flat: runs expire after a few hours, just like an open can.",
    "route": "The machine has been restocked since this page loaded. Reload and play the new one.",
    "oversized": "That payload doesn't fit the slot. Mnot barely does.",
    "edited": "This round was played on another machine. Returns only where you bought it.",
    "finish": "We played your buttons again. The round wasn't over. Neither is this conversation.",
    "score": "We played your buttons again and counted. This machine takes exact scores only.",
    "timeline": "The clock in this round runs sideways. The machine's runs forwards.",
    "shame_note": "Rounds that didn't add up. Their players were told they came first.",
}


class Game:
    """One game's board as the server knows it.

    route: what its runs are checked against; .fingerprint, .checkpoints (the first is the start; a split comes in
    for each of the others) and .segments() (metres and the least seconds of each stretch, the last one to the
    finish). verify(route, replay, claim, splits): None for a good run, else a checks.Rejection; raises
    checks.Malformed for a replay that isn't one. speed: m/s, the most the game goes, for the jokes. claim: the
    numbers the finish sends; time, falls and dents go on the board, and a game with time off the clock sends the
    clock too. perf: the game's ?perf runs (perf.py) go to /api/<game>/perf. replay: what GET .../replay/ID
    gives of a run's replay, for its ghost and its watching (peak/replays/). page, level: the game and which of its
    levels this board is ('' for the first); name is board_name(page, level). points: the board's number is points, so
    more is better (Exact Change); it's called time everywhere all the same. shape(replay): for a game whose verify
    takes a while; it only raises checks.Malformed, at once, and verify then runs in the queue (checkqueue.py)."""

    def __init__(self, name, route, verify, speed, house=(), words=None, claim=("time", "falls", "dents"),
                 perf=False, replay=("v", "route", "phase", "samples", "events"), page=None, level="",
                 points=False, shape=None):
        self.name, self.route, self.verify, self.speed = name, route, verify, speed
        self.house, self.words, self.claim, self.perf = tuple(house), words or {}, tuple(claim), perf
        self.replay, self.page, self.level, self.points = tuple(replay), page or name, level, points
        self.shape = shape

    def clock_ms(self, claim):
        """The game's clock at the finish, for the wall-clock checks: the board's time unless time came off it."""
        return claim.get("clock", claim["time"])

    def at_level(self, level, route, speed):
        """This game's board for another of its levels: the same checks, words and house records, its own route."""
        return Game(board_name(self.page, level), route, self.verify, speed, house=self.house, words=self.words,
                    claim=self.claim, replay=self.replay, page=self.page, level=level, points=self.points,
                    shape=self.shape)


def load(peak_route=None, downhill_route=None, levels=None, emoji_route=None, flip_route=None,
         change_route=None):
    """Every game, its route loaded (or the one given, for tests), in NAMES' order, then each game's other levels:
    LEVELS' with their route files, or levels, {game: {level: route}}, for tests."""
    import change
    import downhill
    import emoji
    import flip
    import route
    import verify
    peak = peak_route or route.Route.load()
    hill = downhill_route or downhill.Route.load()
    field = emoji_route or emoji.Route.load()
    hall = flip_route or flip.Route.load()
    machine = change_route or change.Route.load()
    first = [
        Game("peak", peak, verify.verify, peak.run_speed, house=PEAK_HOUSE, perf=True),
        # the rider's legs and lean follow the keys (heels down to brake, tucked in), so its ghost needs them
        Game("downhill", hill, downhill.verify, hill.top_speed, house=DOWNHILL_HOUSE, words=DOWNHILL_WORDS,
             claim=("time", "clock", "bonus", "falls", "dents"), perf=True,
             replay=("v", "route", "phase", "samples", "events", "inputs")),
        # the field's seed deals the maze its ghost and its watching run in; the keys lean Mnot and peek the camera
        Game("emoji", field, emoji.verify, field.top_speed, house=EMOJI_HOUSE, words=EMOJI_WORDS, perf=True,
             replay=("v", "route", "phase", "seed", "samples", "events", "inputs")),
        # every table set flying, when and how, so a watched round's tables go over as they did
        Game("flip", hall, flip.verify, hall.top_speed, house=FLIP_HOUSE, words=FLIP_WORDS, perf=True,
             replay=("v", "route", "phase", "samples", "events", "launches")),
        # only its buttons: the rules play the rest again, here and in the page
        Game("change", machine, change.verify, machine.top_speed, house=CHANGE_HOUSE, words=CHANGE_WORDS,
             claim=("time", "clock", "falls", "dents"), points=True, perf=True, replay=("v", "route", "ticks", "inputs"),
             shape=change.check_shape),
    ]
    routes = {"peak": (route.Route, "run_speed"), "downhill": (downhill.Route, "top_speed"),
              "emoji": (emoji.Route, "top_speed"), "flip": (flip.Route, "top_speed"),
              "change": (change.Route, "top_speed")}
    out = list(first)
    for game in first:
        kind, speed = routes[game.name]
        if levels is None:
            more = {level: kind.load(HERE / f"{board_name(game.name, level)}.json") for level in LEVELS[game.name]}
        else:
            more = levels.get(game.name, {})
        for level, its in more.items():
            if not LEVEL.fullmatch(level):
                raise ValueError(f"{game.name}: a level is a-z and 0-9, at most 16: {level!r}")
            out.append(game.at_level(level, its, getattr(its, speed)))
    return out
