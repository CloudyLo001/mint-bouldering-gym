import base64, json, sys
from playwright.sync_api import sync_playwright
VIEWS=[["Overview",[5.0,-6.0,8.0],[-0.6,12.0,1.4]],["Overhang",[0.4,2.2,2.0],[-3.0,5.0,2.4]],["Prow",[0.7,6.8,1.9],[-2.3,8.8,2.7]],["Cave",[0.6,12.9,1.4],[-2.8,12.9,2.6]],["Pink macro",[1.2,11.4,2.9],[2.5,11.9,3.2]],["Right wall",[-0.7,14.2,1.6],[2.8,16.5,2.4]],["Back wall",[-5.8,22.5,2.0],[-5.8,27.0,2.6]],["From back",[0.8,26.3,5.8],[0.3,12.2,2.0]]]
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width":960,"height":540})
    pg.goto("http://127.0.0.1:5173/?capture"); pg.wait_for_function("window.__cap && window.__cap.setter", timeout=180000)
    pg.evaluate("__cap.setMode('set'); __cap.setHud(false); document.getElementById('hudBtn').style.display='none'")
    for base in ["gym","blank"]:
        pg.evaluate(f"__cap.setter.debug.applyBase('{base}')")
        for i,(n,e,t) in enumerate(VIEWS):
            pg.evaluate(f"(()=>{{const c=__cap; c.camera.position.copy(c.toGl({e})); c.controls.target.copy(c.toGl({t})); c.render(); c.render();}})()")
            pg.screenshot(path=f"v_{base}_{i}.jpg", quality=85, type="jpeg")
    b.close()
