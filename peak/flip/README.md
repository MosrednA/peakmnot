# Table Flip

Clear 42 tables across two terraces in one timed run. Meeting adjourned!

The 24 m square terrace has a central laptop lane, a LAN party, recording stations, a café and a pizza
buffet. The four straight opening flips still chain. Look for shorter diagonal routes around the sides.
Tip all 25 tables to open the double gate between the kiosks. Follow the gold arrow up the stairs.
The map switches at the top. Flip the 17 remaining tables around the rooftop dance floor to finish.
The timer keeps running on the stairs. A retry resets both terraces and closes the gate.

Play it at <https://peakmnot.mosredna.eu/flip>. In development, `python tools/dev_server.py` serves
[flip.html](http://127.0.0.1:5280/flip.html) (the `flip` entry in `.claude/launch.json` on 5302); with the score server
beside it, `python -X utf8 server/peak_scores.py --static --port 5294` serves it at `/flip` with its board.

Move with WASD, arrows or the left stick. The first move or grab starts the stopwatch.
Hold the left mouse button, Space or A to grab the nearest edge with both hands. Charging starts
as Mnot turns and reaches. You can release immediately. Once the gloves land they stay on the rim.
Aim up to 40 degrees either side of straight ahead with the pointer or movement controls.
Backwards input leaves the aim unchanged. Escape or B lets go without throwing. Move to the other side
to reverse the shot. Lighter tables travel farther and heavier ones transfer more momentum on impact.
From lightest to heaviest the order is café, laptop, LAN, studio and buffet. The last displayed arrow determines
the release direction. Tap for a short flip. The meter reaches the right edge in 0.70 seconds, then
bounces between halfway and full. Release on gold for a perfect, full-power flip from 0.60 to 0.80
seconds and every 0.70 seconds thereafter. R or Y restarts.
Touch uses Move and Flip.

The dots show the projected route at desk height. The mint ring predicts the first desk hit, including
the first skid. Debris from earlier throws can change the result. A desk can pass momentum on once,
with less force on a grazing hit. Newly launched props separate from desks during the initial flight.
The map shows standing tables in teal, the predicted hit in gold and Mnot in red. A table counts once when it tips past
roughly 84 degrees or drops below the terrace. No respawns. The last flip stops the clock.

## High scores, replays and stats

- **The board.** From the first move the run is recorded on the game's own ticks (`record.js`): Mnot's position,
  speed, heading and hold every 0.1 s, every grab, throw, let-go, chain, tip, the gate and the roof, and each
  launched table's speed and direction. At the last tip it goes up to the score server, which checks it against the
  two terraces and the round's rules without running the physics again (`server/flip.py`,
  [server/README.md](../../server/README.md#table-flip)): Mnot's walking pace and the floors, no walking through a
  standing table, a grab within reach, a throw no stronger than the meter, a perfect only on gold, aim within 40°,
  every chain hit by a table that was flying near it, the gate open before the stairs, all 42 tables down. It ranks
  by the time; the flips and the chains are shown too. A split marks the gate. The finish card and the Hall of Fame
  are the climb's (`peak/scores/`), in the meeting's words (`scores.js`), with six house records.
- **Race ghost** (`?ghost=ID`) runs a see-through Mnot along the recording at the player's clock; the start waits
  until it has loaded. **Watch run** (`?replay=ID`) drives the page's own Mnot from the recording: its grabs and
  throws go through the real round and the real physics, each recorded launch and chain is applied as it was, so the
  tables fly, the sounds, toasts and finish card are the game's, and nothing is recorded or sent. Seeking back
  replays from the start. Both are `playback.js`, with the climb's controls (`peak/replays/controller.js`).
- **Stats:** cookieless Plausible, on the public site only (`analytics.js`, on the kit's `goals()`):
  `Table Flip: Start`, `Gate` and `Finish`, each once a page; the games page sends `Games: Play Table Flip`. Never in
  `?manual` or a watched run, and only the goal's name.
- **`?perf`** times how this computer draws the game at five spots (`perf.js`: the terrace, mid-round, the stairs,
  the rooftop, the end) and sends the run to the server; `node tools/perf.mjs --game flip` runs it headless.
- **The viewer** has a Table Flip tab (`viewer.js`, `/viewer#flip`): a table of each kind, the grab, the charge, the
  flip and the finish dance.

## Modules

`main.js` connects the kit, controls, pose, HUD and camera. `hall.js` places the furniture and props.
`terrace.js` draws the decks, stairs and hinged gate. Each deck has its own physics world so a long throw
cannot hit an upstairs table before the gate opens.
`round.js` runs the time trial. `physics.js` uses Cannon ES at 120 Hz for the furniture and props, with
assisted rotation and energy transfer for chain reactions. Mnot can run through fallen debris.
`sound.js` mixes the 128 BPM terrace arrangement of Pocket Altitude, a finish answer and ten effects.
The first key or tap unlocks audio. Sound controls the whole mix. A bell marks each gold window.
The victory melody starts on the next beat over the quieter terrace loop. The twelve-beat Dance clip
follows the same 128 BPM music clock, keeping its own time while muted.
Glove contact follows the reach animation. Table weight changes the pitch of throws and landings.
`autopilot.js` is the test bot, `routedata.js` the round as data for the score server (`server/flip.json`, from
`python -X utf8 server/export_route.py flip`; re-export it after changing a table, a rule or the physics, or the
server turns runs down as another route).

To rebuild [the audio](../../audio/flip/) use Python with NumPy, SciPy and SoundFile, FFmpeg on PATH,
FluidSynth and GeneralUser GS. Run `python tools/make_flip_audio.py <fluidsynth> <soundfont.sf2>`,
then `python tools/compress_audio.py audio/flip`. The browser loads only MP3 and AAC.

## Testing

Run `node --test tools/check_flip.mjs tools/check_flip_analytics.mjs` after installing the project's dev
dependencies: the round, the bot, a recorded round played back to the same end, and the goals. In
`flip.html?manual`, use `flip.autopilot(true)`, `flip.step(60)` and inspect `flip.game` for a full round without
waiting; add `&scores` to send it to the local board. `node tools/flip_run.mjs` plays a round headless and prints its
claim and replay, as the server's fixtures were made (`server/test_flip.py`). `tools/check_gamepad.js` plays it with a
fake controller, and `tools/check_flip_replays.js` (Playwright, on 5280) races and watches the server's fixture
round through the Hall of Fame.
