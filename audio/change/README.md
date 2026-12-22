# Exact Change's music

"Pocket Altitude", the tune of all the games, at 132 BPM for a vending machine that has had too much coffee. The first
three files are the same 32 bars (58.18 s) and run side by side; `peak/change/music.js` opens them with the play.

| File | What |
| --- | --- |
| `shelf.mp3`, `shelf.mid` | The other games' band: marimba, electric piano, whistle, glockenspiel, a soft bass. Always there |
| `drive.mp3` | The drums and the bass: a groove, then claps, half time with a build, everything |
| `rush.mp3` | Wide synth chords, the tune in synth brass, a coin counter in sixteenths: a rush, a multipack, the roof, the party |
| `finish.mp3`, `finish.mid` | The answer from the climb's summit, for the finish |

`python tools/make_change_audio.py` makes them all from `audio/music/peak-climb.mid` and `peak-summit.mid`. The band is
played by FluidSynth with GeneralUser GS (`--fluidsynth`, `--soundfont`); the drums, the bass and the synths are made in
the script. The first downbeat is 40 ms into each loop. Measured in the page: -24.4 LUFS on the shelf to -20.8 with
everything open (before the sound switch's own volume). Next to Table Flip's loop, at the same loudness, there is about
10 dB more below 60 Hz. The levels were set by measuring, not by ear.
