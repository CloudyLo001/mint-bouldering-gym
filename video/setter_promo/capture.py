"""Render the Route Setter promo frame by frame from the real app.
usage: python capture.py CUT ASPECT [--test] [--shots a,b]   CUT = 30|60, ASPECT = h|v"""
import sys, os, base64, json, time
from playwright.sync_api import sync_playwright
cut, aspect = sys.argv[1], sys.argv[2]
test = "--test" in sys.argv
only = sys.argv[sys.argv.index("--shots") + 1].split(",") if "--shots" in sys.argv else None
HERE = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(HERE, "test" if test else "frames", f"{cut}_{aspect}")
os.makedirs(out, exist_ok=True)
vw, vh = (1920, 1080) if aspect == "h" else (1080, 1920)
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": vw, "height": vh}, device_scale_factor=1)
    errs = []
    pg.on("console", lambda m: (print("console:", m.type, m.text), errs.append(m.text)) if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: (print("pageerror:", e), errs.append(str(e))))
    pg.add_init_script("localStorage.clear()")
    pg.goto("http://127.0.0.1:5173/?capture")
    pg.wait_for_function("window.__cap && window.__cap.setter", timeout=240000)
    pg.evaluate("document.fonts.ready")
    pg.evaluate("__cap.setMode('set')")
    pg.add_script_tag(path=os.path.join(HERE, "director.js"))
    pg.evaluate("document.fonts.load('40px \"Press Start 2P\"')"); pg.evaluate("document.fonts.load('600 30px \"Pixelify Sans\"')")
    cuts = pg.evaluate(f"DIR.CUTS[{cut}]")
    cdp = pg.context.new_cdp_session(pg)
    gi = 0; t0 = time.time(); cues = []
    # Snap every cut to the music's beat grid (161.5 bpm, first beat 0.255 s); the last shot ends exactly on the cut length.
    beat, ph, acc, bounds = 60 / 161.5, 0.255, 0.0, [0]
    for i, (name, dur) in enumerate(cuts):
        acc += dur
        tb = acc if i == len(cuts) - 1 else ph + round((acc - ph) / beat) * beat
        bounds.append(round(tb * 60))
    for i, (name, _) in enumerate(cuts):
        n = bounds[i + 1] - bounds[i]; dur = n / 60
        if only and name not in only:
            gi += n; continue
        pg.evaluate(f"DIR.setup('{name}', {dur})")
        marks = {0, n // 4, n // 2, 3 * n // 4, n - 1} if test else None
        for f in range(n):
            evs = pg.evaluate(f"DIR.frame({f / 60})")
            for e in evs: cues.append([gi / 60, e])
            if marks is None or f in marks:
                fmt = {"format": "jpeg", "quality": 94, "optimizeForSpeed": True}
                data = cdp.send("Page.captureScreenshot", fmt)["data"]
                fn = f"{name}_{f:04d}.jpg" if test else f"f{gi:05d}.jpg"
                open(os.path.join(out, fn), "wb").write(base64.b64decode(data))
            gi += 1
        print(f"{name} done ({n} frames) {time.time() - t0:.0f}s", flush=True)
    if not test and not only: json.dump(cues, open(os.path.join(HERE, f"cues_{cut}_{aspect}.json"), "w"))
    b.close()
print("errors:", len(errs))
