import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width":960,"height":540})
    pg.goto("http://127.0.0.1:5173/?capture"); pg.wait_for_function("window.__cap && window.__cap.setter", timeout=180000)
    r = pg.evaluate("""(()=>{const d=__cap.setter.debug; return {cat:d.catalog.map(c=>[c.id,c.type,c.name,+c.radius.toFixed(3),c.dims]), mounts:d.mounts.length,
      kinds: d.mounts.reduce((a,m)=>(a[m.kind]=(a[m.kind]||0)+1,a),{})}})()""")
    print(json.dumps(r))
    b.close()
