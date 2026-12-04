# Re-edit themeB (161.5 bpm, ends ~36 s) to land its ending on 30 s and 60 s by repeating whole bars.
import subprocess, numpy as np, wave
SR=48000
raw = subprocess.run(["ffmpeg","-nostdin","-v","error","-i","../audio/themeB.mp3","-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout
x = np.frombuffer(raw, np.float32).reshape(-1,2).astype(np.float64)
bar = 4*60/161.5; ph = 0.255
def build(total, repeat_bars, splice_bar):
    A = ph + splice_bar*bar; d = repeat_bars*bar
    a = int(A*SR); b = int((A - d)*SR) if d > 0 else int((A - d)*SR)
    return a, b
for total, rep, sp in [(30, -4, 8), (60, 16, 16)]:
    A = int((ph + sp*bar)*SR); D = int(abs(rep)*bar*SR); xf = int(0.04*SR)
    if rep > 0:   # play [0,A) then jump back D samples and continue
        seg1, seg2 = x[:A+xf], x[A-D:]
    else:         # skip ahead D samples
        seg1, seg2 = x[:A+xf], x[A+D:]
    r = np.linspace(0,1,xf)[:,None]
    y = np.vstack([seg1[:-xf], seg1[-xf:]*(1-r) + seg2[:xf]*r, seg2[xf:]])
    n = int(total*SR); y = y[:n]
    if len(y) < n: y = np.vstack([y, np.zeros((n-len(y),2))])
    f = int(0.4*SR); y[-f:] *= np.linspace(1,0,f)[:,None]
    with wave.open(f"music_{total}.wav","wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y,-1,1)*32767).astype(np.int16).tobytes())
    print(total, "splice at", round(A/SR,2), "rms last 3s", float(np.sqrt((y[-3*SR:]**2).mean())))
