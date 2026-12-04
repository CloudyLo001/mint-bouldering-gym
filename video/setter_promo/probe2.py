import os
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__))
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width":1920,"height":1080})
    pg.add_init_script("localStorage.clear()")
    pg.goto("http://127.0.0.1:5173/?capture"); pg.wait_for_function("window.__cap && window.__cap.setter", timeout=240000)
    pg.evaluate("__cap.setMode('set')"); pg.add_script_tag(path=os.path.join(HERE,"director.js"))
    print(pg.evaluate("""(()=>{const C=__cap,T=C.THREE,D=C.setter.debug; const c=new T.PerspectiveCamera(50,16/9,.05,300); c.position.copy(C.toGl([2.6,0,3.2])); c.lookAt(C.toGl([-3,6.5,2])); c.updateMatrixWorld();
     const r=new T.Raycaster(); let out='';
     for(let y=0.3;y<0.95;y+=0.05){ let row=y.toFixed(2)+' '; for(let x=0.1;x<0.95;x+=0.05){ r.setFromCamera(new T.Vector2(x*2-1,-(y*2-1)),c); const h=r.intersectObjects(D.envMeshes,false)[0]; row+= h? (h.point.y<0.6?'f':'W'):'.';} out+=row+'|';} return out;})()"""))
    b.close()
