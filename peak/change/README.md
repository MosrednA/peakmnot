# Exact Change

Pinball in a vending machine the size of a house. Mnot is the last can in it, and the ball. A prototype, at
`/change`, linked from `/games`.

Run `python tools/dev_server.py`, then `change.html`. `node --test tools/check_change.mjs` checks the table, the physics,
the rules and the bonus levels without a browser; `tools/check_change_replays.js` watches and races a round in one, and
`tools/check_gamepad.js` plays with a controller.

## The story

The machine is called **Vendor**, and it is alive. It isn't a villain: it is nearly empty. Mnot is the last can it has, and
a vending machine without a can is a cupboard. So it takes exact change only, talks every customer out of it and takes
Mnot back: vendor lock-in. Its front edge is its face, the way out is its mouth, and the floor is its motherboard, with
Mnot's escape plan chalked over it. With every sale it sounds less like house rules and more like asking (`CHAPTERS` in
`story.js`), until the party. A new line of Vendor's is short: two lines of about ten letters.

## The game

- **Exact change is the core.** Coins add up to the price on the display; a coin that would go over it turns grey and
  is refused. Unpaid, the hole between the flippers costs one of three tries.
- **Paid, the hole is the way out.** It stays open for 20 seconds. Everything hit meanwhile is a tip; too late and the
  sale is cancelled and the money kept.
- **Every sale is returned.** The tray's floor opens and the pneumatic post, the glass tube round the machine, takes
  Mnot to a bonus level and back up onto the spiral: *The Coin Slot* (a long stretch of the tube itself), *The
  Stockroom* under the machine (knock over every can) and *The Competition* on its roof (Diet Mnot, with hit points).
  Those two have no way out: under the flippers a belt with sloping corners carries Mnot to the middle and throws it back
  up, within about a second. (A flat belt that threw it straight up kept it in a corner for ten and more.)
  It's one trip: the camera follows into the dark of the tube and out of its light, with no menus or wipes.
- **Rails.** The Coil (left, a double corkscrew), The Loop (right, a looping, ends upstairs) and The Scenic Route (far
  left, past the turnstile, leaves the machine over the drop). One after another they make combos, and combos multiply the score.
- **Upstairs**, on the glass mezzanine: its own small flippers, the €1 coin and three sevens for a jackpot, one a visit.
  After it the small flippers go off duty until Mnot has dropped back down.
  Falling off it, one of two rails takes Mnot to a big flipper. Ways up: The Loop, the Lucky Dip (the hole behind the bumpers) or the launch, let go in the purple.
- **M-N-O-T** is a multipack: three cans at once, none of them the main one. Only the last one out costs a try, and the
  game says so when it's down to that one. Paid, the first one out is the sale, and the others go back on the shelf. 24 bumper hits fill the caffeine meter: double points for 15 seconds.
- **The giant euro** in the middle of the floor turns, and takes a slow Mnot along; a fast shot goes straight over it.
- **The lock-in.** Six locks in the floor, L-O-C-K-I-N. Rolling over one opens it; with all six open the hole gives Mnot
  back for 20 seconds, both kickers are armed, there are points, and they lock again.
- **Contactless.** The four keys on the side walls are the card reader's PIN, 1337. All four pay what is still due; with
  the way out open already, they keep it open.
- **The turnstile** in front of The Scenic Route lets Mnot in only. Coming back down, from a shot too slow for the rail or
  from the kicker below, it throws Mnot out onto the table, nearly always to a flipper. Without it every slow shot there
  went out: 19 of 19 in the first five rounds on the board.
- **The kickers** in the outer lanes throw Mnot back up once; the ! button on that side arms them again.
- A launch comes with 14 seconds of warranty. Two shakes help, the third in 6 seconds is a tilt.

- **Sold out.** After the last try the floor opens once more, and Mnot comes back with the other two of its multipack
  to dance on the giant euro. The whole machine dances along on the beat, behind the finish card.

Controls: A/D, the arrows or both Shifts for the flippers; Space (or S, down) held to launch, pressed to shake; R again;
M sound. Touch: hold to launch, then each half of the screen is a flipper. Controller: LB/RB or the triggers, A. After a
round Enter, Space, a tap or A starts the next one too, but only once the name card has come and gone
(`tools/check_change_card.js`): the last shake often comes just too late, and would throw the score away.

## The pause

P, the ❚❚ button or a controller's X; leaving the page during play pauses too. It's a cassette: the music winds down in
pitch and up again (`Music.wind`), and the picture freezes like a tape on pause (`tape.js`). The round stops between two
of its ticks, so its recording, its score and a ghost never notice. While the tape is slow the music falls behind the
clock; `wind` moves the clock along by what was lost, or everything that moves on the beat would be off it from then on
(`tools/check_change_pause.js`).

## High scores

A board of its own on the shared score server ([server/README.md](../../server/README.md#exact-change)), where more is
better. To play with it locally: `DATA_DIR=data/change python -X utf8 server/peak_scores.py --port 5305` next to a dev
server on 5304 (the `change-scores` and `change` entries in `.claude/launch.json`).

- **A round is its buttons.** `record.js` keeps each press with its tick (1/600 s), 4 to 6 kB for a round. The server
  plays them again with these same files and counts the points itself, so a score can't be made up. It does that in the
  background: the card asks for a name at once, and the score goes up by itself once it's counted
  ([how](../../server/README.md#exact-change)).
- **So the rules must count the same everywhere, to the last bit.** Browsers differ in `Math.sin`, `hypot`, `exp` and
  `**`: in `table.js`, `physics.js`, `bonus.js` and `round.js` use `maths.js`, `+ - * /` and `Math.sqrt` only, no
  `Math.random`, and nothing that depends on the frame. `tools/check_change.mjs` checks it. V8 (Chrome, Node) and
  JavaScriptCore (Safari's) agree; Firefox hasn't been tried.
- **After any change to the rules**, run `node tools/export_change.mjs`: the server only takes rounds played on the
  rules it knows (`routedata.js` makes their fingerprint from the numbers and a trial round). Rounds on the board were
  played on the old ones: keep that table in `EARLIER` (`table.js`) under its fingerprint, and they can still be watched
  and raced, and a page that was open during the deploy can still hand in its round. A change outside the table (in
  `physics.js`, `round.js`, `bonus.js`) must then do nothing on the earlier tables, which `check_change.mjs` checks.
- **Watch run** plays the buttons on the page's own round, with every sound and spark. **Race ghost** plays them on a
  silent second round: a see-through Mnot on the table, and its score in the corner, live. It's out of sight while
  either is in a bonus level.

## Stats

`analytics.js` sends four goals to Plausible, each once a page: `Exact Change: Start`, `Exact Change: Sale` (the first
sale), `Exact Change: Jackpot` and `Exact Change: Finish`. Never while watching a round, in `?manual` or off the public
site. `node --test tools/check_change_analytics.mjs` checks them.

## The files

| File | What |
| --- | --- |
| `table.js` | The table as numbers: walls, flippers, bumpers, coins, and the rails as smooth curves |
| `physics.js` | `Field`: balls on storeys with a height of their own, rails as beads on a wire, flippers. 1/600 s steps |
| `round.js` | The rules, and `autopilot`, the bot |
| `bonus.js` | The three bonus levels' rules |
| `can.js` | Mnot itself: tumbling, running, surfing, dizzy, and the poses for it |
| `machine.js`, `levels.js`, `neon.js` | The machine, the bonus worlds, and the glowing bricks for both |
| `maths.js` | Sine, cosine and powers that come out the same in every browser |
| `record.js`, `replay.js`, `routedata.js` | Recording a round, playing one again, and the rules' fingerprint |
| `scores.js`, `hall.js` | The run and the board on the score server; watching a round and racing its ghost |
| `tape.js` | The pause's picture: a still of the table, torn and shivering like a tape on pause |
| `party.js` | The finish party: sixteen beats of dance, for three cans and the machine's own parts |
| `floor.js` | The playfield: the motherboard's picture, its lamps, and the signals that run along the copper |
| `vendor.js`, `story.js` | The machine's face on its front edge, and what it says, when and why |
| `mood.js` | Dusk to night, stars, northern lights |
| `fx.js` | Sparks, rings, trails, points, fireworks, the lens |
| `music.js`, `sound.js` | The tune in three layers ([audio/change/](../../audio/change/README.md)); the cues, made with Web Audio |
| `analytics.js`, `perf.js`, `viewer.js` | The goals, the `?perf` run, and the tab in the animation viewer (`/viewer#change`) |
| `title.js`, `main.js` | The title, and the page: cans, cameras, controls, HUD, loop |

`maths.js`, `table.js`, `physics.js`, `round.js`, `bonus.js`, `record.js`, `replay.js` and `routedata.js` know nothing of
three.js, so they run in node, on the score server too.

For checks: `change.html?manual` stops the loop (`change.step(seconds)`, `change.render()`), `?bonus=0`, `1` or `2` opens
on a bonus level, and `change.autopilot(true)` lets the bot play (its
round stays off the board). `?manual` sends no scores unless `&scores` is there too.

## Good to know

- **The light is this game's own.** The other games play in the late morning; this one runs from dusk into the night, for
  the neon. `mood.js` changes the shared sky's uniforms on this page only.
- **Rails always finish.** Past the first few metres a motor keeps a least speed (`drive`), so a loop that is reached is
  done. Before it, a ball that is too slow rolls back out. A shot that is nearly right is pulled in (`FEEL.pull`).
- **Slingshot kicks weaken in a row** (`volley`), or Mnot goes to and fro between the two for ever.
- **Upstairs, nothing may arrive in the middle.** Every way up ends slowly over a side guide, so Mnot rolls onto a small
  flipper, and the exits end in the inner lanes. In the first version all of it went straight down the middle, past
  both pairs of flippers. The checks try every way up without touching a button.
- **The table grew twice** at the user's wish: first the ball shrank (0.55 to 0.44), then the table itself grew from
  16 × 35.5 to 20 × 45.5, with the turning coin and the PIN in the new middle. The flippers, their gap, the rails'
  mouths and gravity went along; with narrower mouths the longer shots missed the rails.
- **`place` in `main.js`** is where Mnot, the effects and a bonus level are: the table, the stockroom or the roof.
- **Own shaders and `InstancedMesh`:** `neon()` ignores the instance matrix, so use `glow()` for instances.
- **Upstairs has to end.** When the sevens reset at once, simulated players stayed there and made 23 jackpots a game.
  With one a visit they still spent 184 of 295 seconds up there, so now the jackpot closes it: 60 to 95 of about 240.
- **On a rail the camera doesn't turn along.** It did, 790 degrees in four seconds on The Scenic Route, and that made
  the user queasy. Now it looks up the table all the way and glides along a smoothed line (`glides`): 34 degrees there, 16
  a second at most. Zooming in is fine.
- **The floor is one picture and one shader.** The picture says what a lamp looks like; a second one says which lamp is
  where (its number and its light, whose ratio gives the number at the soft edges too), a third how far along its line
  each bit of copper is. `lit` in `floor.js` is how bright each lamp burns. The bonus levels have the plain lit floor
  (`lightShow` in `machine.js`).
- **The camera** follows Mnot up the table, keeps the big flippers in view while it's on the lower half, and goes and
  stands in front of the mezzanine while it's up there. A phone sees less than the table's width, so in the lane it moves aside.
- **Shaders: keep `pow` away from negative numbers.** One such pixel is a NaN, and the bloom can spread it over the
  whole screen. A title shot was black once; since the guards, none in 4,200 frames.
- **Simulated players** (random aim, 12 games each, stopped at 7 minutes): about 4.2 sold in 4 minutes on the table, with
  sharp and with sloppy timing; the first sale after about 50 seconds.

- **`change.html?perf`** times five spots: the spiral, a multipack, the post, the roof and the party. On a fast desktop
  card (RTX 5070 Ti) each takes 0.5 to 1.2 ms of GPU time and at most 3 ms of script a frame, with at most 477 draw calls
  and 651,000 triangles. An integrated card and a phone haven't been timed.
- **A controller's A closes the title too.** Only a new press counts in the round (`pad.fresh`), or that same press
  launches Mnot.

## Not made yet

Real recorded sounds (the music is rendered; the hits are Web Audio); a test on a real phone, with a real controller, in Firefox and on an integrated graphics card.
