import os, json, sys
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__))
CANDS=json.loads(sys.argv[1]); aspect=sys.argv[2] if len(sys.argv)>2 else "h"
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width":1920,"height":1080} if aspect=="h" else {"width":1080,"height":1920})
    pg.add_init_script("localStorage.clear()")
    pg.goto("http://127.0.0.1:5173/?capture"); pg.wait_for_function("window.__cap && window.__cap.setter", timeout=240000)
    pg.evaluate("__cap.setMode('set'); __cap.setHud(false)"); pg.add_script_tag(path=os.path.join(HERE,"director.js"))
    pg.evaluate("__cap.setter.debug.applyBase('gym')")
    for i,(e,t) in enumerate(CANDS):
        pg.evaluate(f"(()=>{{const c=__cap; c.camera.position.copy(c.toGl({e})); c.controls.target.copy(c.toGl({t})); c.render(); c.render();}})()")
        pg.screenshot(path=f"test/cam_{i}.jpg", type="jpeg", quality=80)
    b.close()
