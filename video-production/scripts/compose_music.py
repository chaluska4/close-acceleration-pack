"""Original 60-second underscore for the Close Acceleration Pack V2 video.

Composed and synthesized here from scratch with numpy (no samples, loops or
third-party recordings), so the result is original work with no licence
encumbrance. Deterministic: a fixed seed gives the identical file each run.

  ../.venv/bin/python scripts/compose_music.py      -> music/score.wav, public/music.wav

Form (90 BPM, D major), aligned to the storyboard:
  0:00-0:05  piano alone, sparse (the problem)
  0:05-0:47  pad + quiet plucked pulse + piano chords (the workflow)
  0:47-0:56  slight lift: brighter voicings, pulse a touch fuller (the outputs)
  0:56-1:00  resolution to D major, pulse stops, ring out and fade
"""
import wave
from pathlib import Path

import numpy as np

SR = 48_000
DUR = 60.0
N = int(SR * DUR)
BPM = 90
BEAT = 60 / BPM
rng = np.random.default_rng(20251216)
t_all = np.arange(N) / SR


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def piano(freq, dur, vel=0.5):
    """Additive soft piano: decaying, slightly inharmonic partials, felt attack."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    out = np.zeros(n)
    B = 0.0004
    for k in range(1, 9):
        f = freq * k * np.sqrt(1 + B * k * k)
        if f > SR / 2.2:
            break
        amp = (1 / k ** 1.6) * (0.9 if k == 1 else 1.0)
        decay = 1.1 + 0.9 * k  # higher partials fade faster
        out += amp * np.exp(-decay * t) * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28))
    attack = np.minimum(1, t / 0.006)
    release = np.minimum(1, (dur - t) / 0.25).clip(0, 1)
    return vel * out * attack * release


def pluck(freq, dur, vel=0.12):
    """Soft mallet: sine + octave, fast decay. The light rhythmic pulse."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    env = np.exp(-7.5 * t) * np.minimum(1, t / 0.004)
    return vel * env * (np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(4 * np.pi * freq * t))


def pad(freqs, start, dur, vel=0.05):
    """Warm pad: detuned saws, slow swell, low-passed."""
    n = int(SR * dur)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for f in freqs:
        for det in (-0.12, 0.0, 0.11):
            ff = f * 2 ** (det / 12)
            sig += 2 * ((ff * t + rng.uniform()) % 1.0) - 1
    sig /= len(freqs) * 3
    env = np.minimum(1, t / 1.6) * np.minimum(1, (dur - t) / 1.4).clip(0, 1)
    return start, vel * sig * env


# Chords (MIDI). Each lasts two bars (8 beats = 5.33 s).
CHORDS = [
    ("Dmaj9", [50, 57, 61, 64, 66]),
    ("Bm9", [47, 54, 57, 61, 62]),
    ("Gmaj7#11", [43, 50, 54, 57, 61]),
    ("A6sus", [45, 52, 54, 59, 62]),
]
ENDING = [38, 50, 57, 61, 64, 66, 69]  # Dmaj9, wide voicing, the resolution

L = np.zeros(N)
Rch = np.zeros(N)
pads = np.zeros(N)


def place(buf, start_s, sig, pan=0.0, gain=1.0):
    i = int(start_s * SR)
    if i >= N:
        return
    seg = sig[: N - i] * gain
    lg, rg = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i : i + len(seg)] += seg * lg * 1.41
    Rch[i : i + len(seg)] += seg * rg * 1.41


bar = 4 * BEAT
END_AT = 56.0
pos = 0.0
ci = 0
while pos < END_AT - 0.01:
    name, notes = CHORDS[ci % len(CHORDS)]
    seg = min(2 * bar, END_AT - pos)
    lift = pos >= 47.0
    intro = pos < 5.0
    # Piano: the chord, gently rolled, then a melodic answer in bar two.
    for j, n in enumerate(notes[1:]):
        place(L, pos + 0.035 * j, piano(midi(n + (12 if lift and j == 3 else 0)), min(seg, 4.5), 0.16), pan=-0.3 + 0.15 * j)
    place(L, pos, piano(midi(notes[0]), min(seg, 5.0), 0.20), pan=-0.1)
    if seg > bar:
        top = notes[-1] + 12
        for k, (dt, step) in enumerate([(0, 0), (1.5, -3 if ci % 2 else -5), (2.0, -1)]):
            place(L, pos + bar + dt * BEAT, piano(midi(top + step), 2.2, 0.10 if not intro else 0.08), pan=0.35)
    if not intro:
        s, p = pad([midi(n + 12) for n in notes[1:4]], pos, seg + 1.2, 0.040 if not lift else 0.048)
        pads[int(s * SR) : int(s * SR) + len(p)] += p[: N - int(s * SR)]
        # Pulse: eighth notes cycling chord tones, accented on the beat.
        arp = [notes[2] + 12, notes[3] + 12, notes[4] + 12, notes[3] + 12]
        steps = int(seg / (BEAT / 2))
        for e in range(steps):
            st = pos + e * BEAT / 2
            if st >= END_AT - 0.05:
                break
            v = (0.055 if e % 2 == 0 else 0.035) * (1.25 if lift else 1.0)
            place(L, st, pluck(midi(arp[e % 4]), 0.6, v), pan=0.45 if e % 2 else -0.45)
        # Soft sub on the root, no attack transient.
        n_sub = int(seg * SR)
        ts = np.arange(n_sub) / SR
        sub = 0.05 * np.sin(2 * np.pi * midi(notes[0] - 12 if notes[0] > 40 else notes[0]) * ts)
        sub *= np.minimum(1, ts / 0.4) * np.minimum(1, (seg - ts) / 0.4).clip(0, 1)
        place(L, pos, sub, 0.0)
    pos += seg
    ci += 1

# Resolution: Dmaj9 at 56.0 s, rolled, let ring.
for j, n in enumerate(ENDING):
    place(L, END_AT + 0.05 * j, piano(midi(n), 4.0, 0.17 if j else 0.2), pan=-0.4 + 0.13 * j)
s, p = pad([midi(n) for n in (62, 66, 69)], END_AT - 0.5, 4.5, 0.035)
pads[int(s * SR) : int(s * SR) + len(p)] += p[: N - int(s * SR)]

# Pad goes through a gentle low-pass (computed on a decimated copy for speed).
dec = 8
pd_small = pads[::dec].copy()
a = np.exp(-2 * np.pi * 1400 / (SR / dec))
acc = 0.0
for i in range(len(pd_small)):
    acc = (1 - a) * pd_small[i] + a * acc
    pd_small[i] = acc
pads_f = np.interp(np.arange(N), np.arange(0, N, dec)[: len(pd_small)], pd_small)
L += pads_f * 0.95
Rch += pads_f * 1.05

# Reverb: FFT convolution with decaying, filtered noise impulse responses.
def ir(seed):
    r = np.random.default_rng(seed)
    n = int(SR * 2.8)
    t = np.arange(n) / SR
    noise = r.standard_normal(n) * np.exp(-t / 0.75)
    k = 24
    noise = np.convolve(noise, np.ones(k) / k, mode="same")  # darken
    noise[: int(0.02 * SR)] = 0  # pre-delay
    return noise / np.sqrt((noise ** 2).sum())


def convolve(x, h):
    m = len(x) + len(h) - 1
    nfft = 1 << (m - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(h, nfft), nfft)[: len(x)]


wet = 0.32
Lw = (1 - wet) * L + wet * convolve(L, ir(1)) * 3.0
Rw = (1 - wet) * Rch + wet * convolve(Rch, ir(2)) * 3.0

# Master: fades, gentle soft-clip, then normalise to a restrained level.
fade = np.ones(N)
fade[: int(0.8 * SR)] = np.linspace(0, 1, int(0.8 * SR)) ** 2
tail = int(3.2 * SR)  # 56.8 s -> 60 s: the chord rings and fades to silence
fade[-tail:] = np.linspace(1, 0, tail) ** 1.6
stereo = np.stack([Lw, Rw], axis=1) * fade[:, None]
stereo = np.tanh(stereo * 1.2) / 1.2
peak = np.abs(stereo).max()
stereo *= 10 ** (-7.0 / 20) / peak  # -7 dBFS peak: background level
rms_db = 20 * np.log10(np.sqrt((stereo[: int(56 * SR)] ** 2).mean()))

root = Path(__file__).resolve().parent.parent
out = root / "music" / "score.wav"
out.parent.mkdir(exist_ok=True)
pcm = (stereo * 32767).astype("<i2")
for path in (out, root / "public" / "music.wav"):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
print(f"wrote {out} ({DUR:.0f}s, {SR} Hz stereo), RMS {rms_db:.1f} dBFS, peak -7.0 dBFS")
