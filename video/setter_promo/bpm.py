import sys, subprocess, numpy as np
for f in sys.argv[1:]:
    raw = subprocess.run(["ffmpeg","-nostdin","-v","error","-i",f,"-ac","1","-ar","22050","-f","f32le","-"],capture_output=True).stdout
    x = np.frombuffer(raw, np.float32); hop=512; n=len(x)//hop; fps=22050/hop
    fr = x[:n*hop].reshape(n,hop)
    spec = np.abs(np.fft.rfft(fr*np.hanning(hop),axis=1))
    flux = np.maximum(0,np.diff(np.log1p(spec),axis=0)).sum(1); flux -= flux.mean()
    ac = np.correlate(flux,flux,'full')[len(flux)-1:]
    lags=np.arange(len(ac)); bpm=60*fps/np.maximum(lags,1); m=(bpm>70)&(bpm<180)
    best=lags[m][np.argmax(ac[m])]
    # beat phase: offset maximizing flux on the beat grid
    per = best; ph = max(range(per), key=lambda o: flux[o::per].sum())
    rms = np.sqrt((fr**2).mean(1))
    print(f, "bpm", round(60*fps/best,2), "phase_s", round(ph/fps,3), "dur", round(len(x)/22050,2), "rms/4s", [round(float(rms[int(i*fps):int((i+4)*fps)].mean()),3) for i in range(0,int(len(x)/22050),4)])
