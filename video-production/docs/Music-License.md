# Music: source and license

**Track:** an untitled original underscore for "Close Acceleration Pack V2.0", 60 s, 48 kHz stereo.

**Source:** composed and synthesized for this video by `scripts/compose_music.py`. It uses numpy only. No samples, loops, presets, stock libraries, AI music services or third-party recordings were involved. Every sound is generated mathematically:
- additive-synthesis piano tones
- a filtered detuned-saw pad
- sine "mallet" plucks
- a sine sub-bass
- a noise-impulse convolution reverb

The script is deterministic (fixed seed 20251216), so it reproduces the identical WAV.

**Rights:** this is original work made for Colin Haluska's portfolio. There is no third-party copyright, license or attribution requirement. It is suitable for public use on LinkedIn, colinhaluska.com and other platforms, including where content-ID systems are used, because there is no third-party recording for them to match.

## Musical details

- **Tempo and key:** 90 BPM, D major.
- **Progression:** Dmaj9, Bm9, Gmaj7(#11), A6sus, two bars each, resolving to a wide Dmaj9 at 0:56.
- **Structure, aligned to the storyboard:**

  | Time | Section | What plays |
  |---|---|---|
  | 0:00–0:05 | The problem | Solo piano |
  | 0:05–0:47 | The workflow | Pad, quiet eighth-note pulse and piano |
  | 0:47–0:56 | The outputs | Slight lift: brighter voicing, fuller pulse |
  | 0:56–1:00 | Resolution | Pulse stops, chord rings and fades to silence |

- **Measured level in the final MP4:** about −17 dBFS RMS in the body and −21 dBFS in the intro, with a −7 dBFS peak. The final 0.4 s sits at −77 dBFS. There are no vocals, drops or aggressive bass.

To regenerate: `../.venv/bin/python scripts/compose_music.py` (writes `music/score.wav` and `public/music.wav`).
