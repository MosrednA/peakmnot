# Mnot Fever

Three lanes. One dancing can. Dodge gates and dance on the beat under a spinning disco ball.

Local keyboard prototype only. With the project's npm dependencies present, serve the repository root
with `python tools/dev_server.py` and open [fever.html](http://127.0.0.1:5280/fever.html).
It uses the shared stage, loop, model and pose helpers. The production pages, viewer and score server
do not include this experiment.

Press Enter to play. The two cues sit side by side. Follow blue RUN hints with A/D to switch lanes,
W to jump hurdles and S to duck. Hold S through the striped tunnel until Clear appears. Match red
DANCE notes with the arrow keys as they enter the ring. Two gold stars mean one Space press for a
spin. Esc pauses, Enter resumes or plays again, and R restarts while paused.

The 112 BPM Web Audio clock drives 128 beats after a four-click count-in. The 44 obstacles cross
0.64 beats after the blue cue. Clearing one earns 100 points based on the runner's actual position.
A crash resets the combo and steers Mnot back onto the route. For the 61 dance notes and spins,
within 75 ms earns 100 points and within 175 ms earns 60. Each ten consecutive hits adds a
multiplier up to 4×. Wrong or missed
notes break the chain. In the 16-beat freestyle break, earn 150 points per beat for changing moves
or 50 for repeating the previous beat's move.

The camera follows from behind and swings around during freestyle. The sneakers move with the belt
during contact. Side arrows trigger dabs, down a squat and up a stretch.

Try **1 Moonwalk**, **2 The Robot** or **3 The Worm** on the title screen or during play. Each routine
lasts eight beats. These keys only change the choreography, so keep hitting the notes. The song also
cues the routines automatically, including the worm and a moonwalk during freestyle. The moonwalk
pivots on one toe while the other shoe slides. The worm shifts support to the gloves.

Run `node --test tools/check_fever.mjs`. For deterministic browser checks open `fever.html?manual`
without music, press Enter and use `fever.step(seconds)`, `fever.state` and `fever.feet()` (world poses).
