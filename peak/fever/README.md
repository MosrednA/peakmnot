# Mnot Fever

One can. Zero shame. On a mountaintop disco stage, each of your hands leads one of Mnot's rubber arms.

Local keyboard prototype only. With the project's npm dependencies present, serve the repository root
with `python tools/dev_server.py` and open [fever.html](http://127.0.0.1:5280/fever.html).
It uses the shared stage, loop, model and pose helpers. The production pages, viewer and score server
do not include this experiment.

Press Enter to play. Both lanes sit together to the left of Mnot. Hit blue arrows with WASD and red
arrows with the arrow keys as they enter the rings. Play pairs together. Two gold stars mean one Space
press. Esc pauses, Enter resumes or plays
again, and R restarts while paused.

The 112 BPM Web Audio clock drives 128 beats after a four-click count-in. Within 75 ms earns 100
points, within 175 ms earns 60. Each ten consecutive hits adds a multiplier up to 4×. Wrong or missed
notes break the chain. In the 16-beat freestyle break, earn 150 points per beat for changing moves
or 50 for repeating the previous beat's move.

The beat drives heel flicks, forward kicks, side kicks and cross-steps. The supporting ankle stays
fixed while the knee bends to meet the hip. Matching sideways inputs trigger a dab, opposite vertical
inputs a disco lean, both down a squat and both up a stretch. Space adds a wind-up and landing.

Try **1 Moonwalk**, **2 The Robot** or **3 The Worm** on the title screen or during play. Each routine
lasts eight beats. These keys only change the choreography, so keep hitting the notes. The song also
cues the routines automatically, including the worm and a moonwalk during freestyle. The moonwalk
pivots on one toe while the other shoe slides. The worm shifts support to the gloves.

Run `node --test tools/check_fever.mjs`. For deterministic browser checks open `fever.html?manual`
without music, press Enter and use `fever.step(seconds)`, `fever.state` and `fever.feet()` (world poses).
