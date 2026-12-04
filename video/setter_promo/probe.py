import time, base64, sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-swiftshader"])
    pg = b.new_page(viewport={"width":1920,"height":1080}, device_scale_factor=1)
    pg.on("console", lambda m: print("console:", m.text) if m.type=="error" else None)
    t=time.time(); pg.goto("http://127.0.0.1:5173/?capture"); pg.wait_for_function("window.__cap && window.__cap.setter", timeout=180000)
    print("load", time.time()-t)
    print(pg.evaluate("""(()=>{const g=__cap.renderer.getContext(); const e=g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL)})()"""))
    pg.evaluate("__cap.setMode('set'); __cap.setHud(false)")
    cdp = pg.context.new_cdp_session(pg)
    t=time.time()
    for i in range(20):
        pg.evaluate("__cap.render()")
        r = cdp.send("Page.captureScreenshot", {"format":"png","optimizeForSpeed":True})
    print("per frame png", (time.time()-t)/20)
    t=time.time()
    for i in range(20):
        pg.evaluate("__cap.render()")
        r = cdp.send("Page.captureScreenshot", {"format":"jpeg","quality":95,"optimizeForSpeed":True})
    print("per frame jpg", (time.time()-t)/20)
    open("probe.png","wb").write(base64.b64decode(cdp.send("Page.captureScreenshot",{"format":"png"})["data"]))
    b.close()
