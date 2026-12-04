import os, json, sys
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__))
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width":1920,"height":1080})
    pg.on("console", lambda m: print("console:", m.type, m.text))
    pg.add_init_script("localStorage.clear()")
    pg.goto("http://127.0.0.1:5173/?capture"); pg.wait_for_function("window.__cap && window.__cap.setter", timeout=240000)
    pg.evaluate("__cap.setMode('set')"); pg.add_script_tag(path=os.path.join(HERE,"director.js"))
    pg.evaluate("DIR.setup('hero',5); DIR.frame(0)")
    print(pg.evaluate("""(()=>{const D=__cap.setter.debug; const hs=[...D.holds.values()];
      return {n:hs.length, routes:D.routes.length, vis:hs.filter(h=>h.obj.visible).length, grp:D.group.visible, hg:D.holdGroup.visible, parent: hs[0]&&hs[0].obj.parent===D.holdGroup,
        p: hs.slice(0,3).map(h=>h.mount.p.toArray().map(v=>+v.toFixed(2))), sc: hs.slice(0,3).map(h=>h.obj.matrix.elements.slice(0,3).map(v=>+v.toFixed(2))), mat: hs[0]&&hs[0].obj.children[0].material.opacity}})()"""))
    b.close()
