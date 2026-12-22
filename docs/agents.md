# The team

Mnot Games is made by a human with opinions, the maintainer, and AI coding agents working side by side in the same
folder. This page is for anyone who opens the repository, people and agents alike. It covers who does what, how
the agents keep out of each other's way, and how to put the same specialists to work on your own idea.

The house rules every agent follows are in [AGENTS.md](../AGENTS.md). This page is the longer story around them.

## Who does what

| Who | What they do | Where they work |
|---|---|---|
| **The maintainer** | Decides what the game becomes, plays it, gives feedback, and owns the live site | Everywhere |
| **The coordinator** (Claude Code's main session) | Turns a wish into briefs, starts the specialists, reviews their work, runs the checks, commits, pushes, and checks the deploy | Everywhere; the only agent that commits on `main` |
| **Codex** | Sound effects and music | `sounds.js`, `music.js`, `audio/`, `peak/audio.js` |
| **The specialists** (sub-agents in [`.claude/agents/`](../.claude/agents/)) | One area each, below | The files of their area |

A push to `main` deploys the live game, so only the coordinator or the maintainer pushes. On a fork, work on a
branch and open a pull request instead.

## The specialists

Each specialist is a Markdown file in `.claude/agents/`. It says what the job is, what to read first, which files are
the specialist's own, how to test, and what a good report looks like.

| Agent | Its job | Its files | Ask it for |
|---|---|---|---|
| [`level-designer`](../.claude/agents/level-designer.md) | The climb: ledges, gaps, beams, hazards, the camera rail, how Mnot moves, the test bots | `peak/world/`, the route's geometry in `route.js`, `peak/mnot/player.js` and its helpers, `peak/game.js`, `peak/ui/quips.js`, `peak/dev/bots.js` | A new stretch, a new mechanic, tuning a jump |
| [`art-director`](../.claude/agents/art-director.md) | Every shot charming, motivated and clean: props, signs, flags, the camp, the camera's framing | `peak/props/`, `peak/controls/camera.js`, the prop lines in `route.js` | An art pass, a new prop or sign, "something overlaps" |
| [`look-dev`](../.claude/agents/look-dev.md) | The picture itself: the rock shader, light, sky, clouds, post-processing, the HUD's style, frame rate | `peak/look/`, `peak/ui/` styles, the head and CSS of `peak.html` | Prettier snow, warmer light, a smoother frame rate |
| [`animator`](../.claude/agents/animator.md) | Mnot's animation clips, built in Blender from code, and the moments that play them | `tools/build_mnot.py`, `models/`, `peak/mnot/mnot.js`, `pose.js`, `moments.js` | A new animation, a fidget, a celebration |
| [`score-keeper`](../.claude/agents/score-keeper.md) | The high-score server and its anti-cheat, which checks every recorded climb | `server/`, `peak/scores/` | A leaderboard feature, a cheat to stop, a false alarm |
| [`mobile`](../.claude/agents/mobile.md) | Playing on phones and tablets: touch controls, small screens, phone performance | `peak/controls/touch.js`, `touch.css`, the stick in `input.js` | Anything that feels wrong under a thumb |

The areas overlap at the edges. `route.js` is shared between the level designer (the geometry) and the art director
(the props). `peak/main.js` and `peak.html` take one-line hooks from anyone. Each file's first comment says what
it does, and [peak/README.md](../peak/README.md) has the full module table.

## The mini games

Mnot Games contains mini games in one world. Each has its own page and its own folder, and they share the mountain,
the look, Mnot and the furniture round the game. [The multi-game guide](multi-game.md) maps the pages, routes and
shared modules; [the documentation index](README.md) points to each game's rules and the infrastructure references.

| Game | Page | Folder | |
|---|---|---|---|
| The climb | `peak.html` | `peak/` (the shared modules live here too) | Live at `/` |
| The downhill, on an office chair | `downhill.html` | [`peak/downhill/`](../peak/downhill/README.md) | A prototype, at `/downhill`, linked from `/games` |
| Reaction Run, the emoji field | `emoji.html` | [`peak/emoji/`](../peak/emoji/README.md) | A prototype, at `/emoji`, linked from `/games` |
| Table Flip, the tech conference | `flip.html` | [`peak/flip/`](../peak/flip/README.md) | A prototype, at `/flip`, linked from `/games` |
| Exact Change, the vending machine | `change.html` | [`peak/change/`](../peak/change/README.md) | A prototype, at `/change`, linked from `/games` |

Every game has its card and its shot on the page of all the games (`games.html`, at `/games`), its tab in the
viewer (`index.html`, at `/viewer`) and its goals in Plausible as `<Game>: <goal>`; a new game adds all three (the
`mini-game` skill, "The files").

**Same style and vibe, another game.** Every mini game:

- **Is set in the same world**: the same range above the sea of clouds, the same late-morning light, painted rock
  and snow, toon shading with ink outlines. `peak/look/` is shared, not copied.
- **Stars the same Mnot**: the model and the clips from `models/mnot.glb`, with the game's own poses on top in its own
  module. The glasses are the face.
- **Wears the same HUD**: cream cards with an ink outline, the Fredoka font, the palette, toasts that pop. It has a
  title screen, a finish card and a Hall of Fame (`peak/scores/leaderboard.js`, in the game's own words), with house
  records so a fresh board isn't empty, and every run on it can be raced as a ghost and watched back
  (`peak/replays/`).
- **Is made for more than one level**, even while it has one: `?level=` picks it (`peak/kit/levels.js`), and each
  level has its own board, replays and route on the server.
- **Sounds like family**: the same sound switch, and music that is a variant of "Pocket Altitude".
- **Has one premise and lives it.** The climb is the nerds digging far too deep into a detail. The downhill is a
  €1,649 ergonomic office chair on a mountain, so knock-off chairs are the bowling pins, the signs talk chair
  ("Ergonomically certified for 0 km/h.") and an office waits at the bottom. Reaction Run is a Slack thread that
  wants its reactions in order: the field is the community's own emoji, the toasts call each one by its `:name:`, and
  the prize at the end is :peak-mnot:. Every prop, sign, toast and tip comes out of the game's premise.
- **Jokes the same way**: short, dry, nerdy and true to the podcast; never grim.

**Shared modules.** A game imports what the others have and keeps its own logic in its own folder. When it needs a
shared module to do more, it adds an option or an export and leaves the other games exactly as they were: their
checks must still pass. Say so on the board.

**Who owns what in each game.** The specialists' areas carry over from game to game. In the downhill:

| Agent | Its files in `peak/downhill/` |
|---|---|
| `level-designer` | `track.js` (the piste and its features), `ride.js` (the physics), where things stand in `obstacles.js`, `bowling.js`, `bonus.js`, `autopilot.js` |
| `art-director` | `chair.js`, `office.js`, the props' looks in `obstacles.js` (signs, banners, snowmen), `marks.js`, `camera.js`, and the title's shot and props (`title.js`) |
| `look-dev` | The scene and the light in `main.js`, the snow's materials in `track.js`, the CSS of `downhill.html` |
| `animator` | `rider.js` (Mnot on the chair), `party.js` (the finish party) |
| `score-keeper` | `record.js`, `scores.js`, `routedata.js`, and the downhill's side of `server/` |
| `mobile` | The touch controls in `main.js` |
| Codex | `sfx.js`, `music.js`, `audio/downhill/`, `audio/music/peak-downhill*` |

**A new mini game** gets a page next to `peak.html`, a folder `peak/<game>/` with a README like the downhill's (the
rules, the modules, who owns what, how to test), a `?manual` mode that steps the game from the console, a test bot
that plays it through, and its own port in `.claude/launch.json` while it's being made. Its high scores get a board
of their own on the score server, under `/api/<game>/`. It's built on the shared kit in
[`peak/kit/`](../peak/kit/README.md) (the stage and light, the loop and preloader, the HUD, the title screen, the finish
party's beat), and the `mini-game` skill ([.claude/skills/mini-game/](../.claude/skills/mini-game/SKILL.md)) is the
recipe, step by step, with templates for the page, `main.js`, `title.js` and the README.

A brief for a specialist names the game. Without one, they ask, or check every game the change touches.

## How they work together

- **The house rules** ([AGENTS.md](../AGENTS.md)). Look first (`git status`, `git log`, the board). Patch shared
  files in place, changing only your own lines. Re-read a file right before you write it. Never revert or reformat
  someone else's work. Keep each file's line endings.
- **The board.** `.agents/board.md` is a notice board kept out of git. Each agent has a short section: what it's
  doing now, which files it touches, and questions for others, with their name in front. Agents clear their notes
  when they're done.
- **Ownership.** When several specialists run at once, each brief says which files are theirs and who else is busy
  where. Two agents never rewrite the same file. Shared files get small, separate edits.
- **Specialists don't commit.** They leave their changes in the working tree and report. Whoever started them
  reviews the diff, runs the checks and commits, staging files by name.
- **Messages.** On the maintainer's machine, running agents can message each other's threads (see AGENTS.md). Without
  that, the board is enough.

A change usually goes like this:

1. The maintainer says what they want, in their own words ("Mnot should wobble on the edge of a rock").
2. The coordinator reads the code involved and writes a brief for each specialist: the wish, the goal, its files,
   who else is busy, and what "done" means.
3. The specialists build and test in the browser with the test bots. Then they report what they changed, which
   files, how they checked it and what's still open.
4. The coordinator reviews, plays the result, runs the checks, and commits by file name.
5. A push to `main` deploys, and the coordinator checks the live site.

## Using the specialists yourself

- **In Claude Code**, the files in `.claude/agents/` are picked up automatically. Ask for one by name ("use the
  level-designer agent to add a stretch with a swinging bridge"), or let the main session pick. You can run several
  at once if their files don't overlap: tell each one which files are its own.
- **In another agent** (Codex, Cursor, …), hand it the file as its brief: "Read `.claude/agents/level-designer.md`
  and work as that agent: …". The frontmatter at the top is only metadata.
- **As a person**, read the files as a map: they say what lives where, what matters in each area, and how it's
  tested.

### A brief that works

A specialist starts with an empty head, so give it everything it can't find in the repository:

- **The wish in the requester's own words**, and what it means in practice.
- **The goal**: what should be true when it's done, and for whom ("a player who stops at an edge has a moment to
  save Mnot; a run-up and a jump never get in the way").
- **Its files for this job**, and what others are busy with at the same time.
- **What "done" means**: the checks below, and anything specific ("the bot still summits in 75–100 s").
- **The report you want**: what changed and why, the files, how it was verified (screenshots, bot results), open
  questions.

## Checks before handing over

While iterating, run the checks for the area you changed. Before a push, all of these pass. Give `node --test` the
`--test-reporter=dot` flag, so a pass prints dots and only failures print in full:

| Check | How |
|---|---|
| The whole climb | `bots.climb` in `peak.html?manual` reaches the summit ([peak/README.md](../peak/README.md#tuning-with-the-bots)) |
| The whole downhill | `downhill.autopilot(true)` in `downhill.html?manual` reaches the finish ([peak/downhill/README.md](../peak/downhill/README.md#testing)) |
| The whole emoji field | `emoji.autopilot(true)` in `emoji.html?manual` fetches the list and :peak-mnot: ([peak/emoji/README.md](../peak/emoji/README.md#testing)) |
| The whole Table Flip round | `node --test tools/check_flip.mjs`: the bot clears all 42 tables, a recorded round plays back to the same end ([peak/flip/README.md](../peak/flip/README.md#testing)) |
| The whole Exact Change round | `node --test tools/check_change.mjs`: the table, the rules, the bonus levels, and recorded rounds playing out again exactly ([peak/change/README.md](../peak/change/README.md)) |
| The score server | `python -m unittest discover server` |
| The analytics events | `node --test tools/check_analytics.mjs tools/check_downhill_analytics.mjs tools/check_games_analytics.mjs tools/check_emoji_analytics.mjs tools/check_arena_analytics.mjs tools/check_flip_analytics.mjs tools/check_change_analytics.mjs` |
| The replay motion | `node --test tools/check_replay_playback.mjs`: samples, strides, turns, clip blends and deterministic seeks |
| The replay controls | `tools/check_replays.js` with `python tools/replay_test_server.py` on 5291: watch, ghost race, scrubbing and moving ledges |
| The downhill's replays | `tools/check_downhill_replays.js` on 5280, no score server: the autopilot's run raced and watched, events, jumps in time, the finish, the Hall's buttons |
| Reaction Run's replays | `tools/check_emoji_replays.js` on 5280, no score server: the bot's run on field 6 raced and watched, its sounds, jumps in time, the finish, the Hall's buttons |
| Table Flip's replays | `tools/check_flip_replays.js` on 5280, no score server: the bot's recorded round (the server's fixture) raced and watched, the tables going over as they did, jumps in time, the finish, the Hall's buttons |
| Exact Change's replays | `tools/check_change_replays.js` on 5280, no score server: a round the bot plays on the spot, watched and raced, jumps in time, the same score at the end |
| Exact Change's keys | `tools/check_change_keys.js` on 5280, no score server: both flippers at once with every pair of keys, and down again even when the browser never reports the release (both Shifts on Windows, Cmd on macOS) |
| Exact Change's pause | `tools/check_change_pause.js` on 5280, no score server: the round stands still to the tick, every way in and out, and the music on the beat again afterwards |
| Exact Change's name card | `tools/check_change_card.js` on 5280, no score server: Space, Enter or a tap right after the last can don't start a new round before the card has asked for a name; with a name on it the next one starts at once |
| The animation viewer | `tools/check_controls.js`, deterministic Playwright checks on `index.html` |
| The gondola | `tools/check_gondola.js`: carried at the pallet's own speed, whatever the frame times |
| The controller | `tools/check_gamepad.js`: a fake controller plays the climb, the downhill, Reaction Run, Table Flip and Exact Change (moving, jumping, the camera, the card, the title's buttons, focus, several controllers, unplugging) |
| The console | No errors in the browser console, on the title screen and while playing, in every game the change touches |
| The docs | The folder's README is updated for what changed |
| The production build | `npm run build` (after `npm ci` once) finishes, and the built page runs without console errors ([README.md](../README.md#run-it-yourself)) |

After a route change, `server/route.json` has to be exported again too
([making a level](making-a-level.md#the-high-scores)).
