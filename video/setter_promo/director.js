// Shot director for the Route Setter promo. Injected into index.html?capture by capture.py.
// Every shot has setup() (rebuilds its whole state, so shots can render in any order) and frame(t) (t in seconds).
// Shots are written against their 60 s timings; shorter cuts run the same action faster (k = base / dur).
window.DIR = (() => {
  const C = window.__cap, D = C.setter.debug, THREE = C.THREE, cam = C.camera, ctl = C.controls;
  const G = a => C.toGl(a);
  const PORTRAIT = innerHeight > innerWidth;
  const W = () => innerWidth, H = () => innerHeight;

  // ------------------------------------------------------------ overlays
  const css = document.createElement("style");
  css.textContent = `
    body.hud-off #hudBtn { display: none !important; }
    #toast, #loading { display: none !important; }
    #capCur { position: fixed; left: 0; top: 0; z-index: 30; pointer-events: none; width: 34px; height: 44px; transform-origin: 2px 2px; display: none; }
    #capText { position: fixed; z-index: 25; pointer-events: none; display: flex; flex-direction: column; gap: 14px; }
    #capText .ln { font-family: "Press Start 2P", monospace; color: #fff; background: rgba(16, 20, 26, 0.9); border: 3px solid rgba(255,255,255,.28);
      box-shadow: 6px 6px 0 rgba(0,0,0,.6); padding: 16px 20px 14px; line-height: 1.25; white-space: nowrap; align-self: flex-start; }
    #capText.c .ln { align-self: center; }
    #capText .big { font-size: 54px; }
    #capText .mid { font-size: 36px; }
    #capText .sub { font-family: "Pixelify Sans", monospace; font-weight: 600; font-size: 36px; color: #ffb547; padding: 10px 18px 9px; }
    #capText .url { font-size: 28px; color: #1a1205; background: #ffb547; border-color: #ffb547; }
    body.capv #capText .big { font-size: 50px; } body.capv #capText .mid { font-size: 40px; } body.capv #capText .sub { font-size: 36px; }
    #capKey { position: fixed; z-index: 25; pointer-events: none; width: 92px; height: 92px; display: none; place-items: center;
      font-family: "Press Start 2P", monospace; font-size: 34px; color: #fff; background: #2a3140; border: 4px solid #eef1f4; box-shadow: 6px 6px 0 rgba(0,0,0,.6); }
    #capKey.on { background: #ffb547; color: #1a1205; transform: translate(5px, 5px); box-shadow: 1px 1px 0 rgba(0,0,0,.6); }
    #capShade { position: fixed; inset: 0; z-index: 24; pointer-events: none; background: radial-gradient(ellipse at center, rgba(10,12,16,.35), rgba(10,12,16,.8)); opacity: 0; }
    .capPress { background: rgba(255, 181, 71, .22) !important; border-color: #ffb547 !important; }
    .sw.capPress { transform: translate(2px, 2px); }
    body.capv #lib, body.capv #side { top: auto; height: 43%; }
    body.capv #views { display: none; }
    body.capv #sbar { top: 108px; max-width: calc(100vw - 40px); }
    body.capv #title { display: none; }
  `;
  document.head.append(css);
  document.body.classList.add("cap", PORTRAIT ? "capv" : "caph");
  const cur = document.createElement("div"); cur.id = "capCur";
  cur.innerHTML = `<svg width="34" height="44" viewBox="0 0 17 22" shape-rendering="crispEdges"><path d="M1 1v17l4-4 3 7 3-1-3-7h6z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="miter"/></svg>`;
  const txt = document.createElement("div"); txt.id = "capText";
  const key = document.createElement("div"); key.id = "capKey"; key.textContent = "R";
  const shade = document.createElement("div"); shade.id = "capShade";
  document.body.append(shade, txt, key, cur);

  // ------------------------------------------------------------ sound cues (capture.py turns these into SFX)
  let events = [], fired = new Set();
  const emit = (type, id) => { if (id != null) { if (fired.has(id)) return; fired.add(id); } events.push(type); };

  // ------------------------------------------------------------ maths helpers
  const clamp01 = x => Math.min(1, Math.max(0, x));
  const seg = (t, a, b) => clamp01((t - a) / (b - a));
  const io = s => (s < 0.5 ? 4 * s * s * s : 1 - Math.pow(-2 * s + 2, 3) / 2);          // ease in-out cubic
  const out = s => 1 - Math.pow(1 - s, 3);
  const back = s => { const c = 1.9; return 1 + (c + 1) * Math.pow(s - 1, 3) + c * Math.pow(s - 1, 2); };   // ease-out with overshoot
  const lerp = (a, b, s) => a + (b - a) * s;
  const lerpV = (a, b, s) => a.clone().lerp(b, s);
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const def = id => D.catalog.find(c => c.id === id);

  // ------------------------------------------------------------ camera
  let camOpt = { vk: 1.18, vfov: 60 };
  function setCam(eye, tgt, fov = 50) {
    if (PORTRAIT) {        // same subject, narrower frame: back off a little and widen the vertical field of view
      eye = tgt.clone().add(eye.clone().sub(tgt).multiplyScalar(camOpt.vk));
      fov = camOpt.vfov * fov / 50;
    }
    cam.position.copy(eye); ctl.target.copy(tgt);
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.lookAt(tgt); cam.updateMatrixWorld();
  }
  // Mount picking always uses the 16:9 frame, so both aspect ratios get the same holds on the same bolts.
  const ray = new THREE.Raycaster();
  function canon(eye, tgt, fn) {
    const c = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 300);
    c.position.copy(eye); c.lookAt(tgt); c.updateMatrixWorld();
    return fn(c);
  }
  function hitAt(c, sx, sy) {
    ray.setFromCamera(new THREE.Vector2(sx * 2 - 1, -(sy * 2 - 1)), c);
    return ray.intersectObjects(D.envMeshes, false)[0];
  }
  function pickMount(c, dfn, sx, sy, o = {}) {
    const hit = hitAt(c, sx, sy);
    if (!hit) throw new Error(`no wall at ${sx},${sy}`);
    const cands = D.mountsNear(hit.point, o.r || 0.35).filter(m => (!o.kind || m.kind === o.kind) && m.n.dot(ray.ray.direction) < -0.35)
      .sort((a, b) => a.p.distanceToSquared(hit.point) - b.p.distanceToSquared(hit.point));
    for (const m of cands) if (!D.evaluate(dfn, m, o.rot || 0, null)) return m;
    throw new Error(`no free mount for ${dfn.id} at ${sx},${sy}`);
  }
  function toScreen(p) { const v = p.clone().project(cam); return [(v.x + 1) / 2 * W(), (1 - v.y) / 2 * H()]; }

  // ------------------------------------------------------------ cursor and carrying
  let curPos = null;
  function showCursor(x, y, down) {
    cur.style.display = "block";
    cur.style.transform = `translate(${x - 2}px, ${y - 2}px) scale(${down ? 0.86 : 1})`;
    curPos = [x, y];
  }
  const hideCursor = () => { cur.style.display = "none"; curPos = null; };
  // Path keys: { t, at } where at is [sx, sy] (fraction of the screen), a mount, a Vector3 or a DOM element. Moves arc slightly.
  function where(at) {
    if (Array.isArray(at)) return [at[0] * W(), at[1] * H()];
    if (at instanceof Element) { const r = at.getBoundingClientRect(); return [r.left + r.width * 0.5, r.top + r.height * 0.5]; }
    if (at.isVector3) return toScreen(at);
    return toScreen(at.p);
  }
  function along(keys, t) {
    if (t <= keys[0].t) return where(keys[0].at);
    for (let i = 1; i < keys.length; i++) {
      const a = keys[i - 1], b = keys[i];
      if (t <= b.t) {
        const s = io(seg(t, a.t, b.t)), p = where(a.at), q = where(b.at);
        const dx = q[0] - p[0], dy = q[1] - p[1], bend = Math.sin(Math.PI * s) * 0.12 * (b.arc ?? 1);
        return [p[0] + dx * s - dy * bend, p[1] + dy * s + dx * bend];
      }
    }
    return where(keys[keys.length - 1].at);
  }
  const ev = ([x, y]) => ({ clientX: x, clientY: y });

  // A carry: pick up `dfn` at t0, follow `keys`, drop at `drop` (or never). Spins `rot` (radians) while carried if given.
  function carry(o) {
    return {
      ...o, state: 0,
      step(t) {
        if (t < o.t0) return;
        const p = along(o.keys, t);
        if (this.state === 0) { D.arm(o.def, { color: o.color, rot: o.rot0 || 0 }); this.state = 1; emit("pick"); }
        if (this.state === 1) {
          const d = D.state.drag;
          if (o.spin) d.rot = o.spin(t);
          D.updateDrag(ev(p));
          showCursor(p[0], p[1], true);
          if (o.drop != null && t >= o.drop) {
            D.endDrag(true);
            const h = D.state.selHold;
            if (h && o.onPlace) o.onPlace(h, t);
            if (h) pops.push({ h, t0: t, kind: "land" });
            emit("place");
            this.state = 2;
          }
        } else showCursor(p[0], p[1], false);
      },
    };
  }

  // ------------------------------------------------------------ hold animation
  let pops = [];
  const S = new THREE.Matrix4();
  function seatScaled(h, sxz, sy) {
    h.obj.matrix.copy(D.mountMatrix(h.mount, h.rot)).multiply(S.makeScale(sxz, sy, sxz));
    h.obj.matrixWorldNeedsUpdate = true;
  }
  function runPops(t) {
    for (const p of pops) {
      const a = t - p.t0;
      if (a < 0) { if (p.kind === "in") p.h.obj.visible = false; continue; }
      if (p.kind === "in") emit("pop", p);
      p.h.obj.visible = true;
      if (a > 0.7) { if (!p.done) { seatScaled(p.h, 1, 1); p.done = true; } continue; }
      if (p.kind === "land") {            // squash on landing, then a damped rebound (volume kept)
        const sy = 1 - 0.3 * Math.exp(-9 * a) * Math.cos(24 * a);
        seatScaled(p.h, 1 / Math.sqrt(sy), sy);
      } else if (p.kind === "pulse") {
        const s = 1 + 0.12 * Math.exp(-10 * a) * Math.sin(Math.min(Math.PI, a * 30));
        seatScaled(p.h, s, 2 - s);
      } else {                            // pop in from nothing with overshoot
        const s = back(seg(a, 0, 0.3)) || 0.0001;
        seatScaled(p.h, s, s * (1 + 0.25 * Math.sin(Math.PI * seg(a, 0, 0.3))));
      }
    }
  }

  // ------------------------------------------------------------ gym holds wave
  const nodes = D.original;
  const baseScale = new Map(nodes.map(n => [n, n.scale.clone()]));
  const restoreScales = () => nodes.forEach(n => n.scale.copy(baseScale.get(n)));
  const nodePos = new Map(nodes.map(n => [n, new THREE.Vector3().setFromMatrixPosition(n.matrixWorld)]));
  function wave(t, t0, dur, axisFn, dir) {  // dir "out": holds shrink away in order; "in": they pop in
    const keys = nodes.map(n => axisFn(nodePos.get(n)));
    const lo = Math.min(...keys), hi = Math.max(...keys);
    nodes.forEach((n, i) => {
      const at = t0 + (keys[i] - lo) / (hi - lo || 1) * dur;
      const s = dir === "out" ? 1 - io(seg(t, at, at + 0.22)) : back(seg(t, at, at + 0.3));
      const hold = n.name.startsWith("hold_");
      if (hold) { n.visible = s > 0.002; n.scale.copy(baseScale.get(n)).multiplyScalar(Math.max(s, 0.0001)); }
      else n.visible = dir === "out" ? t < at + 0.1 : t > at + 0.15;
    });
  }

  // ------------------------------------------------------------ text cards
  let txtKey = "";
  function card(t, c) {        // c: { t0, t1, lines: [[cls, text]], pos: "tl" | "tr" | "bl" | "c" | "cb" }
    if (!c || t < c.t0 || t > c.t1 + 0.3) { txt.style.display = "none"; return; }
    const k = JSON.stringify(c.lines);
    if (k !== txtKey) { txt.innerHTML = c.lines.map(([cls, s]) => `<div class="ln ${cls}">${s}</div>`).join(""); txtKey = k; }
    txt.style.display = "flex";
    let pos = c.pos || "tl";
    if (PORTRAIT && pos !== "c") pos = c.vpos || "tc";
    const m = PORTRAIT ? 64 : 72;
    Object.assign(txt.style, { left: "", right: "", top: "", bottom: "", transform: "", alignItems: "flex-start" });
    txt.classList.toggle("c", pos === "c" || pos === "tc" || pos === "bc");
    if (pos === "tl") Object.assign(txt.style, { left: m + "px", top: (PORTRAIT ? 150 : 96) + "px" });
    if (pos === "tr") Object.assign(txt.style, { right: m + "px", top: "96px", alignItems: "flex-end" });
    if (pos === "bl") Object.assign(txt.style, { left: m + "px", bottom: "110px" });
    if (pos === "tc") Object.assign(txt.style, { left: "50%", top: (c.vtop || 170) + "px", transform: "translateX(-50%)" });
    if (pos === "bc") Object.assign(txt.style, { left: "50%", bottom: (c.vbot || 200) + "px", transform: "translateX(-50%)" });
    if (pos === "c") Object.assign(txt.style, { left: "50%", top: "50%", transform: "translate(-50%, -50%)" });
    [...txt.children].forEach((e, i) => {         // lines land one after another, overshoot, then leave together
      const a = seg(t, c.t0 + i * 0.12, c.t0 + i * 0.12 + 0.35), z = seg(t, c.t1, c.t1 + 0.25);
      const y = (1 - back(a)) * 28 - out(z) * 12;
      e.style.opacity = String(clamp01(a * 3) * (1 - z));
      e.style.transform = `translateY(${y.toFixed(2)}px)`;
    });
  }

  // ------------------------------------------------------------ state reset
  function reset(base, o = {}) {
    if (D.state.drag) D.cancelDrag();
    restoreScales();
    D.applyBase(base);
    D.restore({ routes: [] });
    D.setDim(false);
    D.dots.visible = false; D.ring.visible = false;
    C.setHud(!!o.hud);
    pops = []; hideCursor(); txt.style.display = "none"; key.style.display = "none"; shade.style.opacity = "0";
    document.querySelectorAll(".capPress").forEach(e => e.classList.remove("capPress"));
    const s = document.getElementById("libSearch"); if (s.value) { s.value = ""; s.dispatchEvent(new Event("input")); }
    camOpt = { vk: 1.18, vfov: 60, ...(o.cam || {}) };
  }
  function place(dfn, m, rot, color, route) { return D.placeHold(dfn, m, rot, color, route); }
  // Grow a plausible problem up the wall from a start mount: each move 0.3-0.65 m up, at most 0.5 m sideways.
  function growRoute(start, n, color, pool, seed, o = {}) {
    const r = D.newRoute(), R = rng(seed), up = new THREE.Vector3(0, 1, 0);
    let m = start, d = def(pool[0]);
    place(d, m, 0, color, r);
    for (let i = 1; i < n; i++) {
      const cands = D.mountsNear(m.p, 0.8).filter(q => {
        const dy = q.p.y - m.p.y, side = Math.hypot(q.p.x - m.p.x, q.p.z - m.p.z);
        return dy > (o.minUp ?? 0.3) && dy < 0.65 && side < 0.55 && q.n.dot(m.n) > 0.55 && (!o.kind || q.kind === o.kind);
      });
      let placed = false;
      for (let tries = 0; tries < 40 && cands.length; tries++) {
        const q = cands.splice(Math.floor(R() * cands.length), 1)[0];
        const dd = def(pool[1 + Math.floor(R() * (pool.length - 1))]), rot = (Math.floor(R() * 24) - 12) * Math.PI / 12;
        if (!D.evaluate(dd, q, rot, null)) { place(dd, q, rot, color, r); m = q; d = dd; placed = true; break; }
      }
      if (!placed) break;
    }
    r.start = [r.holds[0]]; r.finish = r.holds[r.holds.length - 1];
    if (o.grade) { r.grade = o.grade; r.status = "set"; r.name = o.name || ""; }
    return r;
  }
  const VIEW = {
    overview: [[5.0, -6.0, 8.0], [-0.6, 12.0, 1.4]], overhang: [[0.4, 2.2, 2.0], [-3.0, 5.0, 2.4]], prow: [[0.7, 6.8, 1.9], [-2.3, 8.8, 2.7]],
    cave: [[0.6, 12.9, 1.4], [-2.8, 12.9, 2.6]], macro: [[1.2, 11.4, 2.9], [2.5, 11.9, 3.2]], right: [[-0.7, 14.2, 1.6], [2.8, 16.5, 2.4]],
    back: [[-5.8, 22.5, 2.0], [-5.8, 27.0, 2.6]], fromBack: [[0.8, 26.3, 5.8], [0.3, 12.2, 2.0]],
  };
  const view = (k, scale = 1) => { const [e, t] = VIEW[k]; const T = G(t); return [T.clone().add(G(e).sub(T).multiplyScalar(scale)), T]; };
  // A full wall of finished problems, used by the hero and drafts shots.
  const HERO = [G([2.6, 0.0, 3.2]), G([-3.0, 6.5, 2.0])];
  function setWall(seed) {
    const specs = [[0.22, 0.7, "orange", "V2"], [0.3, 0.66, "pink", "V4"], [0.38, 0.61, "yellow", "V3"], [0.46, 0.56, "purple", "V6"],
      [0.54, 0.51, "red", "V5"], [0.62, 0.47, "lime", "V0"], [0.7, 0.43, "white", "V3"]];
    const pool = ["JUG-02", "JUG-01", "EDG-02", "CRP-05", "SLP-01", "PIN-02", "PKT-02", "TDR-01", "EDG-03", "PIN-03", "JUG-04"];
    specs.forEach(([sx, sy, color, grade], i) => {
      const [e, tg] = HERO;
      try {
        const m = canon(e, tg, c => pickMount(c, def("JUG-02"), sx, sy));
        growRoute(m, 8, color, pool, seed + i * 17, { grade });
      } catch (err) { console.warn(err.message); }
    });
    D.refresh();
  }

  // ------------------------------------------------------------ shots
  const shots = {};

  // 1. Hook: a pink macro carried across the bare wall and bolted on (squash on landing), title lands after.
  shots.hook = {
    base: 4, setup() {
      reset("blank", { cam: { vk: 1.1 } });
      const [e, tg] = view("macro");
      this.e0 = tg.clone().add(e.clone().sub(tg).multiplyScalar(1.3)); this.e1 = tg.clone().add(e.clone().sub(tg).multiplyScalar(1.02)); this.tg = tg;
      this.m = canon(this.e1, tg, c => pickMount(c, def("MAC-02"), 0.5, 0.52, { r: 0.4 }));
      this.c = carry({ def: def("MAC-02"), color: "pink", t0: 0, drop: 1.85, rot0: 0.4, spin: t => 0.4 - 0.4 * io(seg(t, 0.2, 1.5)),
        keys: [{ t: 0, at: [0.8, 0.78] }, { t: 0.9, at: [0.62, 0.62] }, { t: 1.7, at: this.m }] });
    },
    frame(t) {
      setCam(lerpV(this.e0, this.e1, io(seg(t, 0, 4))), this.tg);
      this.c.step(t); runPops(t);
      if (t > 2.4) hideCursor();
      card(t, { t0: 2.1, t1: 3.75, pos: "tl", vpos: "tc", lines: [["big", "ROUTE SETTER"], ["sub", "Plan the reset before you drill"]] });
    },
  };

  // 2. Strip: the whole gym, its holds shrinking away front to back, leaving the bare wall.
  shots.strip = {
    base: 5, setup() { reset("gym", { cam: { vk: 1.05, vfov: 62 } }); D.applyBase("gym"); this.v = view("fromBack"); this.e1 = G([0.6, 22.8, 4.6]); this.t1 = G([0.2, 11.5, 1.8]); this.blank = false; },
    frame(t) {
      setCam(lerpV(this.v[0], this.e1, io(seg(t, 0, 5))), lerpV(this.v[1], this.t1, io(seg(t, 0, 5))));
      wave(t, 0.5, 2.6, p => p.z, "out"); if (t >= 0.5) emit("sweep", "w");          // three.js +Z is towards the near end of the hall in this view
      if (t > 3.4 && !this.blank) { D.applyBase("blank"); restoreScales(); this.blank = true; }
      card(t, { t0: 2.9, t1: 4.8, pos: "tl", lines: [["mid", "Strip it to"], ["mid", "a blank wall"]] });
    },
  };

  // 3. Placing: three holds onto the overhang, one hover shows red on a used bolt first.
  shots.place = {
    base: 6, setup() {
      reset("blank");
      const [e, tg] = view("overhang", 0.45), right = new THREE.Vector3().crossVectors(tg.clone().sub(e), new THREE.Vector3(0, 1, 0)).normalize();
      this.a = [e.clone().addScaledVector(right, -0.25), tg.clone().addScaledVector(right, -0.25)];
      this.b = [e.clone().addScaledVector(right, 0.25), tg.clone().addScaledVector(right, 0.25)];
      const mid = [e, tg];
      const A = canon(...mid, c => pickMount(c, def("JUG-03"), 0.42, 0.66));
      A.hold = { tmp: 1 };                         // reserve so the next picks avoid it
      const B = canon(...mid, c => pickMount(c, def("CRP-05"), 0.53, 0.45));
      B.hold = { tmp: 1 };
      const Cm = canon(...mid, c => pickMount(c, def("SLP-02"), 0.6, 0.28));
      A.hold = B.hold = null;
      this.cs = [
        carry({ def: def("JUG-03"), color: "lime", t0: 0, drop: 1.25, keys: [{ t: 0, at: [0.3, 0.72] }, { t: 1.1, at: A }] }),
        carry({ def: def("CRP-05"), color: "lime", t0: 1.55, drop: 3.05, keys: [{ t: 1.55, at: A }, { t: 2.15, at: A }, { t: 2.9, at: B, arc: -1 }] }),
        carry({ def: def("SLP-02"), color: "lime", t0: 3.4, drop: 4.6, keys: [{ t: 3.4, at: B }, { t: 4.45, at: Cm }] }),
      ];
    },
    frame(t) {
      const s = io(seg(t, 0, 6));
      setCam(lerpV(this.a[0], this.b[0], s), lerpV(this.a[1], this.b[1], s));
      const live = this.cs.filter(c => t >= c.t0).pop();
      this.cs.forEach(c => { if (c === live || c.state === 1) c.step(t); });
      runPops(t);
      if (t > 5.1) hideCursor();
      card(t, { t0: 0.4, t1: 5.6, pos: "tr", vpos: "tc", lines: [["mid", "Drag. Drop."], ["mid", "Bolted flush."]] });
    },
  };

  // 4. Rotate: macro close-up of a teardrop turning in 15 degree taps of R.
  shots.rotate = {
    base: 5, setup() {
      reset("blank", { cam: { vk: 1.15 } });
      const [e, tg] = view("macro");
      const m = canon(e, tg, c => pickMount(c, def("TDR-02"), 0.45, 0.45, { r: 0.4 }));
      const r = D.newRoute(); this.h = place(def("TDR-02"), m, 0, "purple", r); D.open(r); D.select(this.h);
      const n = m.n.clone(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(n, up).normalize();
      this.tg = m.p.clone().addScaledVector(n, 0.05);
      this.e0 = m.p.clone().addScaledVector(n, 0.95).addScaledVector(up, 0.22).addScaledVector(side, 0.32);
      this.e1 = m.p.clone().addScaledVector(n, 0.7).addScaledVector(up, 0.12).addScaledVector(side, 0.2);
      this.taps = [0.7, 1.3, 1.9, 2.5, 3.1, 3.7];
    },
    frame(t) {
      setCam(lerpV(this.e0, this.e1, io(seg(t, 0, 5))), this.tg);
      let rot = 0, pressed = false;
      for (const k of this.taps) { rot -= (Math.PI / 12) * back(seg(t, k, k + 0.22)); if (t >= k && t < k + 0.1) pressed = true; if (t >= k) emit("tap", k); }
      if (Math.abs(rot - this.h.rot) > 1e-6) D.seat(this.h, this.h.mount, rot);
      key.style.display = t > 0.35 && t < 4.75 ? "grid" : "none";
      key.classList.toggle("on", pressed);
      Object.assign(key.style, PORTRAIT ? { left: "50%", marginLeft: "-46px", top: "", bottom: "260px" } : { left: "", right: "120px", top: "", bottom: "120px", marginLeft: "" });
      card(t, { t0: 0.3, t1: 4.7, pos: "tl", vpos: "tc", lines: [["mid", "Turn it"], ["mid", "15° a tap"]] });
    },
  };

  // 5. Colour: three holds re-coloured on the beat, staggered, each change with a small pulse; slow orbit.
  shots.colour = {
    base: 5, setup() {
      reset("blank", { cam: { vk: 1.15 } });
      const [e, tg] = view("macro", 1.25);
      const ids = [["MAC-03", 0.47, 0.5], ["EDG-04", 0.6, 0.33], ["PKT-02", 0.36, 0.7]];
      const r = D.newRoute();
      this.hs = ids.map(([id, sx, sy]) => { const m = canon(e, tg, c => pickMount(c, def(id), sx, sy, { r: 0.4 })); return place(def(id), m, 0.3, "pink", r); });
      D.refresh();
      const m = this.hs[0].mount; this.c = m.p.clone().addScaledVector(m.n, 0.08);
      this.n = new THREE.Vector3(m.n.x, 0, m.n.z).normalize();
      this.cols = ["yellow", "teal", "purple", "orange", "red", "white", "lime", "pink"];
    },
    frame(t) {
      const a = lerp(-0.5, 0.25, io(seg(t, 0, 5))), r = 1.35;
      const dir = this.n.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      setCam(this.c.clone().addScaledVector(dir, r).add(new THREE.Vector3(0, 0.25, 0)), this.c);
      this.hs.forEach((h, j) => {
        const i = Math.floor((t - 0.45 - j * 0.06) / 0.55);
        const col = i < 0 ? "pink" : this.cols[Math.min(i, this.cols.length - 1)];
        if (h.color !== col) { h.color = col; D.paint(h.obj, col, false); pops.push({ h, t0: t, kind: "pulse" }); emit("color", "c" + i + "_" + (j > 0)); }
      });
      runPops(t);
      card(t, { t0: 0.3, t1: 4.7, pos: "tl", vpos: "tc", lines: [["mid", "Any colour"], ["mid", "on the rack"]] });
    },
  };

  // 6. The real HUD: search the library, drag a crimp onto the wall, recolour it from the palette.
  shots.hud = {
    base: 7, setup() {
      reset("blank", { hud: true, cam: { vk: 1.0, vfov: 50 } });
      D.setBrush("orange");
      const [e, tg] = view("right", 0.6);
      this.e = e; this.tg = tg;
      this.e1 = e.clone().add(new THREE.Vector3(0, 0.15, 0));
      setCam(e, tg);
      // HUD panels cover part of the frame, so pick the target on the real camera, in the open middle.
      ray.setFromCamera(new THREE.Vector2(0, PORTRAIT ? 0.35 : 0.05), cam);
      const hit = ray.intersectObjects(D.envMeshes, false)[0];
      this.m = D.mountsNear(hit.point, 0.35).filter(m => !D.evaluate(def("SLP-03"), m, 0, null)).sort((a, b) => a.p.distanceTo(hit.point) - b.p.distanceTo(hit.point))[0];
      this.typed = 0; this.row = null; this.c = null; this.clicks = [];
      this.search = document.getElementById("libSearch");
    },
    frame(t) {
      setCam(lerpV(this.e, this.e1, io(seg(t, 0, 7))), this.tg);
      const word = "sloper", n = Math.min(word.length, Math.max(0, Math.floor((t - 0.5) / 0.14) + 1));
      if (t >= 0.5 && n !== this.typed) { emit("key"); this.search.value = word.slice(0, n); this.search.dispatchEvent(new Event("input")); this.typed = n; }
      if (!this.row) this.row = document.querySelector('#libList .hold[data-id="SLP-03"]');
      const sw = col => document.querySelector(`#palette .sw[title="${col}"]`);
      const press = (el, a, b) => { if (el) el.classList.toggle("capPress", t >= a && t < b); };
      if (t < 2.1) {
        const p = along([{ t: 0, at: [0.5, 0.5] }, { t: 0.45, at: this.search }, { t: 1.4, at: this.search }, { t: 2.0, at: this.row || this.search }], t);
        showCursor(p[0], p[1], t > 0.4 && t < 0.5);
        press(this.row && this.row.closest(".hold"), 1.95, 99);
      } else if (!this.c || this.c.state < 2) {
        if (!this.c) this.c = carry({ def: def("SLP-03"), color: "orange", t0: 2.1, drop: 3.7, keys: [{ t: 2.1, at: this.row }, { t: 3.5, at: this.m }] });
        this.c.step(t);
        if (this.c.state === 2) document.querySelectorAll(".capPress").forEach(e => e.classList.remove("capPress"));
      } else {
        const p = along([{ t: 3.7, at: this.m }, { t: 4.5, at: sw("Yellow") }, { t: 5.1, at: sw("Yellow") }, { t: 5.7, at: sw("Purple") }], t);
        showCursor(p[0], p[1], (t > 4.55 && t < 4.7) || (t > 5.75 && t < 5.9));
        if (t >= 4.6 && !this.clicks[0]) { this.clicks[0] = 1; emit("click"); D.setBrush("yellow"); pops.push({ h: D.state.selHold, t0: t, kind: "pulse" }); }
        if (t >= 5.8 && !this.clicks[1]) { this.clicks[1] = 1; emit("click"); D.setBrush("purple"); pops.push({ h: D.state.selHold, t0: t, kind: "pulse" }); }
        press(sw("Yellow"), 4.55, 4.7); press(sw("Purple"), 5.75, 5.9);
      }
      runPops(t);
    },
  };

  // 7. Routes: two problems grow up the back wall hold by hold, then start / top / grade tags and the route outline.
  shots.routes = {
    base: 7, setup() {
      reset("blank", { cam: { vk: 1.15 } });
      const e = G([-1.2, 17.0, 2.6]), tg = G([3.0, 14.5, 2.2]);
      this.e0 = G([-1.0, 16.9, 2.2]); this.t0 = G([3.0, 14.5, 1.9]); this.e1 = G([-1.4, 17.2, 3.1]); this.t1 = G([3.0, 14.5, 2.6]);
      const pool = ["JUG-02", "EDG-02", "CRP-05", "SLP-01", "PIN-02", "PKT-02", "EDG-03", "PIN-03"];
      const s1 = canon(e, tg, c => pickMount(c, def("JUG-02"), 0.4, 0.8, { r: 0.6 })), s2 = canon(e, tg, c => pickMount(c, def("JUG-02"), 0.6, 0.8, { r: 0.6 }));
      this.r1 = growRoute(s1, 9, "orange", pool, 11, { grade: "V3" });
      this.r2 = growRoute(s2, 9, "purple", pool, 29, { grade: "V5" });
      this.st = [this.r1, this.r2].map(r => ({ start: r.start, finish: r.finish }));
      [this.r1, this.r2].forEach(r => { r.start = []; r.finish = null; });
      D.refresh();
      this.r1.holds.forEach((h, i) => pops.push({ h, t0: 0.25 + i * 0.27, kind: "in" }));
      this.r2.holds.forEach((h, i) => pops.push({ h, t0: 0.85 + i * 0.27, kind: "in" }));
      this.phase = 0;
    },
    frame(t) {
      const s = io(seg(t, 0, 7));
      setCam(lerpV(this.e0, this.e1, s), lerpV(this.t0, this.t1, s));
      if (t >= 3.6 && this.phase === 0) { emit("hit"); [this.r1, this.r2].forEach((r, i) => Object.assign(r, this.st[i])); D.select(null, this.r1); this.phase = 1; }
      if (t >= 5.3 && this.phase === 1) { emit("hit"); D.select(null, this.r2); this.phase = 2; }
      runPops(t);
      card(t, { t0: 3.75, t1: 6.75, pos: "tl", vpos: "tc", lines: [["mid", "Start. Top."], ["mid", "Grade."]] });
    },
  };

  // 8. Build on the current gym: today's holds pop back in, a clash shows red, the new hold finds a free bolt.
  shots.gym = {
    base: 7, setup() {
      reset("gym", { cam: { vk: 1.15 } });
      const [e, tg] = view("prow", 0.6);
      this.e0 = e; this.tg = tg; this.e1 = tg.clone().add(e.clone().sub(tg).multiplyScalar(0.88));
      // the gym hold nearest the middle of the frame, to hover over
      const fixed = D.gymHolds();
      const c = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 300); c.position.copy(e); c.lookAt(tg); c.updateMatrixWorld();
      const sc = p => { const v = p.clone().project(c); return Math.hypot(v.x - 0.05, v.y + 0.05) + (v.z > 1 ? 9 : 0); };
      this.clash = fixed.filter(f => f.def.radius > 0.05).sort((a, b) => sc(a.mount.p) - sc(b.mount.p))[0];
      this.free = canon(e, tg, c2 => pickMount(c2, def("JUG-04"), 0.38, 0.62, { r: 0.45 }));
      this.free.hold = { tmp: 1 };
      this.free2 = canon(e, tg, c2 => pickMount(c2, def("EDG-03"), 0.6, 0.4, { r: 0.45 }));
      this.free.hold = null;
      const clashAt = this.clash.mount.p.clone();
      this.cs = [
        carry({ def: def("JUG-04"), color: "orange", t0: 2.0, drop: 4.35, keys: [{ t: 2.0, at: [0.75, 0.85] }, { t: 2.6, at: clashAt }, { t: 3.4, at: clashAt }, { t: 4.2, at: this.free }] }),
        carry({ def: def("EDG-03"), color: "orange", t0: 4.8, drop: 6.1, keys: [{ t: 4.8, at: this.free }, { t: 5.95, at: this.free2 }] }),
      ];
    },
    frame(t) {
      setCam(lerpV(this.e0, this.e1, io(seg(t, 0, 7))), this.tg);
      wave(t, 0.1, 1.3, p => -p.y, "in"); if (t >= 0.1) emit("sweep", "w");
      const live = this.cs.filter(c => t >= c.t0).pop();
      this.cs.forEach(c => { if (c === live || c.state === 1) c.step(t); });
      runPops(t);
      if (t > 6.5) hideCursor();
      card(t, t < 2.3 ? { t0: 0.5, t1: 2.05, pos: "tr", vpos: "tc", lines: [["mid", "Or build on"], ["mid", "today's set"]] }
        : { t0: 2.55, t1: 4.1, pos: "tr", vpos: "tc", lines: [["mid", "Clashes"], ["mid", "show red"]] });
    },
  };

  // 9. Volume: a sloper bolted onto an angled volume, then an arc around it to show it sits flush.
  shots.volume = {
    base: 5, setup() {
      reset("blank", { cam: { vk: 1.15 } });
      const [e, tg] = view("overhang", 0.7);
      this.m = canon(e, tg, c => pickMount(c, def("SLP-02"), 0.5, 0.5, { kind: "volume", r: 1.2 }));
      const n = this.m.n, h = new THREE.Vector3(n.x, 0, n.z);
      if (h.lengthSq() < 0.01) h.copy(tg.clone().sub(e).negate().setY(0));
      this.h = h.normalize(); this.c = this.m.p.clone().addScaledVector(n, 0.06);
      this.cy = carry({ def: def("SLP-02"), color: "yellow", t0: 0, drop: 1.4, rot0: -0.5, spin: t => -0.5 * (1 - io(seg(t, 0.1, 1.1))),
        keys: [{ t: 0, at: [0.25, 0.7] }, { t: 1.2, at: this.m }] });
    },
    frame(t) {
      const a = lerp(-0.5, 0.2, io(seg(t, 0, 5)));
      const dir = this.h.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      setCam(this.c.clone().addScaledVector(dir, 1.45).add(new THREE.Vector3(0, lerp(0.15, 0.45, io(seg(t, 0, 5))), 0)), this.c);
      this.cy.step(t); runPops(t);
      if (t > 1.8) hideCursor();
      card(t, { t0: 1.7, t1: 4.75, pos: "tl", vpos: "tc", lines: [["mid", "Flush on"], ["mid", "any angle"]] });
    },
  };

  // 10. Drafts: the real side panel switching between a blank-wall reset and a build on the current gym.
  shots.drafts = {
    base: 4, setup() {
      reset("blank", { hud: true, cam: { vk: 1.0, vfov: 50 } });
      const ds = D.drafts; ds.length = 0;
      const d1 = { id: "dA", name: "Spring reset", base: "blank", data: { routes: [] } }, d2 = { id: "dB", name: "On today's set", base: "gym", data: { routes: [] } };
      ds.push(d1, d2);
      D.openDraft(d2); D.setDim(false);
      const [e, tg] = HERO;
      const m = canon(e, tg, c => pickMount(c, def("JUG-02"), 0.48, 0.5, { r: 0.5 }));
      growRoute(m, 8, "orange", ["JUG-02", "EDG-02", "PIN-02", "SLP-01", "PKT-02"], 5, { grade: "V2" }); D.refresh();
      d2.data = D.serialize();
      D.openDraft(d1); D.setDim(false); setWall(101); d1.data = D.serialize();
      D.openDraft(d1); D.setDim(false);
      this.d1 = d1; this.d2 = d2; this.sw = 0;
      this.e0 = G([3.0, -0.4, 3.4]); this.e1 = G([2.5, 0.3, 3.2]); this.tg = G([-3.0, 6.5, 2.0]);
    },
    frame(t) {
      setCam(lerpV(this.e0, this.e1, io(seg(t, 0, 4))), this.tg);
      const sel = document.getElementById("draftSel");
      const p = along([{ t: 0, at: [0.55, 0.45] }, { t: 0.6, at: sel }, { t: 2.0, at: sel }], t);
      showCursor(p[0], p[1], (t > 0.75 && t < 0.88) || (t > 2.25 && t < 2.38));
      if (t >= 0.8 && this.sw === 0) { emit("click"); D.openDraft(this.d2); D.setDim(false); this.sw = 1; }
      if (t >= 2.3 && this.sw === 1) { emit("click"); D.openDraft(this.d1); D.setDim(false); this.sw = 2; }
      sel.classList.toggle("capPress", (t > 0.75 && t < 0.9) || (t > 2.25 && t < 2.4));
      card(t, { t0: 0.25, t1: 3.75, pos: "c", lines: [["mid", "A draft for"], ["mid", "every reset"]] });
      if (!PORTRAIT) Object.assign(txt.style, { top: "auto", bottom: "130px", transform: "translateX(-50%)" });
      else Object.assign(txt.style, { top: "200px", transform: "translateX(-50%)" });
    },
  };

  // 11. Hero / end card: the whole hall set with fresh problems, slow arc, title and CTA.
  shots.hero = {
    base: 5, setup() {
      reset("blank", { cam: { vk: 1.0, vfov: 70 } });
      setWall(101);
      this.e0 = G([3.1, -0.7, 3.6]); this.e1 = G([2.2, 0.5, 3.0]); this.t0 = G([-3.0, 6.3, 2.1]); this.t1 = G([-3.0, 6.7, 2.0]);
    },
    frame(t) {
      const s = io(seg(t, 0, 5));
      setCam(lerpV(this.e0, this.e1, s), lerpV(this.t0, this.t1, s));
      shade.style.opacity = String(0.85 * io(seg(t, 1.0, 1.8))); if (t >= 1.25) emit("hit", "end");
      card(t, { t0: 1.25, t1: 99, pos: "c", lines: [["big", "ROUTE SETTER"], ["sub", "Bouldering gym · made with Mint"], ["url", "mint.gg"]] });
    },
  };

  // Cuts: [shot, duration]
  const CUTS = {
    60: [["hook", 4], ["strip", 5], ["place", 6], ["rotate", 5], ["colour", 5], ["hud", 7], ["routes", 7], ["gym", 7], ["volume", 5], ["drafts", 4], ["hero", 5]],
    30: [["hook", 3.5], ["strip", 3.5], ["place", 4.5], ["rotate", 3], ["colour", 3], ["hud", 5], ["gym", 4], ["hero", 3.5]],
  };
  let cur_ = null;
  return {
    CUTS,
    setup(name, dur) { cur_ = { s: shots[name], k: shots[name].base / dur }; txtKey = ""; fired = new Set(); cur_.s.setup(); },
    frame(t) { events = []; cur_.s.frame(t * cur_.k); C.render(); return events; },
  };
})();
