"""Build the sound bed for one cut: chiptune-style UI SFX from the capture cues, mixed over the music.
usage: python sfx.py CUT ASPECT MUSIC_WAV OUT_WAV"""
import sys, json, wave
import numpy as np

SR = 48000
cut, aspect, music_path, out_path = sys.argv[1:5]
dur = float(cut)
cues = json.load(open(f"cues_{cut}_{aspect}.json"))
rng = np.random.default_rng(7)


def tone(freq, length, kind="square", vol=0.3, decay=12.0, sweep=None):
    t = np.arange(int(SR * length)) / SR
    f = freq if sweep is None else freq * (sweep / freq) ** (t / length)
    ph = 2 * np.pi * np.cumsum(f) / SR
    w = np.sign(np.sin(ph)) * 0.6 if kind == "square" else np.sin(ph)
    if kind == "tri":
        w = 2 / np.pi * np.arcsin(np.sin(ph))
    env = np.exp(-decay * t) * np.minimum(1, t * SR / 48)          # 1 ms attack, no click
    return w * env * vol


def noise(length, vol=0.2, decay=40.0, lp=0.0):
    n = rng.standard_normal(int(SR * length))
    if lp:                                                           # one-pole low-pass
        y = np.zeros_like(n); a = lp
        for i in range(1, len(n)):
            y[i] = a * y[i - 1] + (1 - a) * n[i]
        n = y * 3
    t = np.arange(len(n)) / SR
    return n * np.exp(-decay * t) * np.minimum(1, t * SR / 48) * vol


def mix(*parts):
    L = max(len(p) for p in parts)
    out = np.zeros(L)
    for p in parts:
        out[:len(p)] += p
    return out


PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5, 1568.0]
pop_i = 0


def sfx(kind):
    global pop_i
    if kind == "pick":
        return tone(600, 0.07, vol=0.07, decay=30, sweep=900)
    if kind == "place":
        return mix(tone(150, 0.16, "sine", vol=0.55, decay=26, sweep=70), noise(0.03, 0.18, 120), tone(1046.5, 0.07, vol=0.08, decay=40))
    if kind == "pop":
        f = PENTA[pop_i % len(PENTA)]; pop_i += 1
        return mix(tone(f, 0.09, vol=0.09, decay=35), tone(110, 0.08, "sine", vol=0.25, decay=40))
    if kind == "tap":
        return mix(tone(1400, 0.035, vol=0.09, decay=80), noise(0.02, 0.12, 150))
    if kind == "color":
        return mix(tone(784, 0.05, vol=0.07, decay=40), np.concatenate([np.zeros(int(SR * 0.045)), tone(1175, 0.07, vol=0.07, decay=35)]))
    if kind == "click":
        return mix(tone(2000, 0.03, vol=0.07, decay=90), noise(0.015, 0.14, 200))
    if kind == "key":
        return noise(0.02, 0.07, 220)
    if kind == "hit":
        return mix(*[tone(f, 0.45, vol=0.06, decay=7) for f in (392.0, 523.25, 659.25)], tone(98, 0.3, "sine", vol=0.3, decay=10))
    if kind == "sweep":
        n = noise(1.1, 0.12, 2.2, lp=0.93)
        t = np.arange(len(n)) / SR
        return n * np.sin(np.pi * np.clip(t / 1.1, 0, 1)) ** 2
    return np.zeros(1)


fx = np.zeros(int(SR * (dur + 1)))
for t, kind in cues:
    s = sfx(kind)
    i = int(round(t * SR))
    fx[i:i + len(s)] += s[:len(fx) - i]

with wave.open(music_path) as w:
    assert w.getframerate() == SR and w.getnchannels() == 2
    m = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64).reshape(-1, 2) / 32768
n = int(SR * dur)
m = m[:n]
if len(m) < n:
    m = np.vstack([m, np.zeros((n - len(m), 2))])
# duck the music a little under each effect, then mix and soft-limit
duck = np.convolve(np.abs(fx[:n]), np.ones(2400) / 2400, "same")
music = m * (0.8 - np.clip(duck * 1.5, 0, 0.25))[:, None]
out = music + fx[:n, None] * 0.9
fade = int(SR * 0.008)
out[:fade] *= np.linspace(0, 1, fade)[:, None]
out = np.tanh(out * 1.1) / np.tanh(1.1)
with wave.open(out_path, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(out, -1, 1) * 32767).astype(np.int16).tobytes())
print("wrote", out_path, len(cues), "cues")
