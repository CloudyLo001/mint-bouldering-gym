// Route Setter mode: strip the wall, pick holds from a standardized library, bolt them
// onto T-nut mount points, and save graded boulder problems.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MAT_TOP = 0.42;            // top of the floor mats (m)
const ROT_STEP = Math.PI / 12;   // 15 degrees per R press
const STORE_KEY = "bouldering-setter-v1";         // single-wall save from before drafts (migrated)
const DRAFT_KEY = "bouldering-setter-drafts-v1";
const GRADES = ["VB", "V0", "V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8", "V9", "V10", "V11", "V12"];

const PALETTE = [
  ["red", "Red", "#d8443a"], ["orange", "Orange", "#f08a2c"], ["yellow", "Yellow", "#f2cf2e"],
  ["lime", "Lime", "#8fd13f"], ["teal", "Teal", "#2bb3a6"], ["lightblue", "Light blue", "#6cb8ec"],
  ["purple", "Purple", "#8a52c8"], ["pink", "Pink", "#ec6aa8"], ["white", "White", "#f4f4f4"],
  ["black", "Black", "#23262b"], ["darkgrey", "Dark grey", "#6b7078"],
];
const HEX = Object.fromEntries(PALETTE.map(([k, , h]) => [k, h]));
const COLOR_NAME = Object.fromEntries(PALETTE.map(([k, n]) => [k, n]));
const outlineHex = c => (c === "black" || c === "darkgrey" ? "#e8edf2" : HEX[c]);

// n = how many sizes of this type go into the library.
const TYPES = {
  jug:        { label: "Jug", abbr: "JUG", n: 5, grip: "Deep incut lip you can wrap the whole hand around.", use: "Intro grades, steep terrain, rests and finish holds." },
  edge:       { label: "Edge", abbr: "EDG", n: 4, grip: "Flat positive ledge, about one finger pad deep.", use: "Vertical and gently overhanging faces at moderate grades." },
  crimp:      { label: "Crimp", abbr: "CRP", n: 5, grip: "Thin edge that only takes the fingertips.", use: "Technical faces and harder problems. Turn it to change the pull direction." },
  sloper:     { label: "Sloper", abbr: "SLP", n: 5, grip: "Rounded with no positive edge. Held by friction and body position.", use: "Slabs and compression. Gets much harder as the wall steepens." },
  pinch:      { label: "Pinch", abbr: "PIN", n: 4, grip: "Squeezed between thumb and fingers on two opposing sides.", use: "Overhangs and aretes. Rotate it to set side-pulls and underclings." },
  pocket:     { label: "Pocket", abbr: "PKT", n: 3, grip: "A hole for one to three fingers.", use: "Precise finger-strength moves. Use sparingly on low grades." },
  teardrop:   { label: "Teardrop", abbr: "TDR", n: 3, grip: "Tapered pinch: good at the wide end, poor at the tip.", use: "Direction-dependent moves. Rotation changes the difficulty a lot." },
  foot_chip:  { label: "Foot chip", abbr: "FTC", n: 4, foot: true, grip: "Small foothold. A very poor crimp for the hands.", use: "Feet. Add extra low feet so shorter climbers can reach." },
  screw_on:   { label: "Screw-on foot", abbr: "SCR", n: 4, foot: true, grip: "Tiny low-profile foothold.", use: "Smears and precise footwork on slabs and volumes." },
  rail:       { label: "Rail", abbr: "RAL", n: 2, grip: "Long straight edge that takes both hands.", use: "Matches, traverses and stacked ladder features." },
  long_sloper:{ label: "Long sloper", abbr: "LSL", n: 2, grip: "Elongated rounded bar.", use: "Compression, heel hooks and two-hand slopers." },
  wing:       { label: "Wing", abbr: "WNG", n: 2, grip: "Long fin-shaped feature with one usable edge.", use: "Side-pulls, gastons and toe hooks. Sets the direction of a whole sequence." },
  macro:      { label: "Macro", abbr: "MAC", n: 4, grip: "Very large dual-texture hold with grip only where the grit is.", use: "Comp-style volume climbing, big slopers, standing features." },
  skin:       { label: "Skin", abbr: "SKN", n: 3, grip: "Thin low-profile shell that changes the wall surface.", use: "Smears, palm presses and subtle body-position moves." },
};
const SIZE_CLASS = cm => (cm < 6 ? "XS" : cm < 10 ? "S" : cm < 16 ? "M" : cm < 26 ? "L" : cm < 42 ? "XL" : "XXL");
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function initSetter({ scene, camera, renderer, controls, root, flyTo }) {
  const canvas = renderer.domElement;
  root.updateMatrixWorld(true);

  // ---------------------------------------------------------------- model parts
  const original = [];          // holds / tape / chalk hidden while setting
  const wallMeshes = [], volMeshes = [], holdNodes = [];
  const mats = {};              // original hold materials by glTF name
  let tnutMesh = null;
  for (const node of root.children) {
    const n = node.name;
    if (n.startsWith("hold_")) {
      holdNodes.push(node); original.push(node);
      node.traverse(m => { if (m.isMesh && !mats[m.material.name]) mats[m.material.name] = m.material; });
    } else if (n.startsWith("tape_") || n === "chalk_wall") original.push(node);
    else if (n.startsWith("wall_")) node.traverse(m => m.isMesh && wallMeshes.push(m));
    else if (n.startsWith("vol_")) node.traverse(m => m.isMesh && volMeshes.push(m));
    else if (n === "volume_tnut_holes") node.traverse(m => { if (m.isMesh) tnutMesh = m; });
  }
  const envMeshes = [...wallMeshes, ...volMeshes];
  const envSpheres = envMeshes.map(m => {
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    return m.geometry.boundingSphere.clone().applyMatrix4(m.matrixWorld);
  });

  const ray = new THREE.Raycaster();
  const cast = (origin, dir, far, list) => { ray.set(origin, dir); ray.near = 0; ray.far = far; return ray.intersectObjects(list, false); };
  const faceNormal = hit => hit.face.normal.clone().transformDirection(hit.object.matrixWorld);

  // ---------------------------------------------------------------- mount points
  const CELL = 0.25;
  const mounts = [];
  const grid = new Map();
  const cellKey = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
  function mountsNear(p, r) {
    const out = [], k = Math.ceil(r / CELL);
    const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL), cz = Math.floor(p.z / CELL);
    for (let x = cx - k; x <= cx + k; x++) for (let y = cy - k; y <= cy + k; y++) for (let z = cz - k; z <= cz + k; z++) {
      const c = grid.get(`${x},${y},${z}`);
      if (c) for (const m of c) if (m.p.distanceToSquared(p) <= r * r) out.push(m);
    }
    return out;
  }
  function addMount(p, n, kind) {
    if (p.y < MAT_TOP + 0.06 || mountsNear(p, 0.03).length) return;
    const m = { i: mounts.length, p, n, kind, hold: null };
    mounts.push(m);
    const k = cellKey(p.x, p.y, p.z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(m);
  }
  (function buildMounts() {
    // Wall T-nuts: the wall texture paints a 6x6 dot grid per UV tile, so walk that lattice over every triangle.
    const N = 6, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
    for (const mesh of wallMeshes) {
      if (!/^wm_wall_(paint|chalky)/.test(mesh.material.name)) continue;
      const g = mesh.geometry, P = g.attributes.position, U = g.attributes.uv, Nn = g.attributes.normal, I = g.index;
      const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
      const tris = I ? I.count : P.count;
      for (let t = 0; t < tris; t += 3) {
        const i0 = I ? I.getX(t) : t, i1 = I ? I.getX(t + 1) : t + 1, i2 = I ? I.getX(t + 2) : t + 2;
        const u0 = U.getX(i0), v0 = U.getY(i0), u1 = U.getX(i1), v1 = U.getY(i1), u2 = U.getX(i2), v2 = U.getY(i2);
        const den = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2);
        if (Math.abs(den) < 1e-9) continue;
        a.fromBufferAttribute(P, i0).applyMatrix4(mesh.matrixWorld);
        b.fromBufferAttribute(P, i1).applyMatrix4(mesh.matrixWorld);
        c.fromBufferAttribute(P, i2).applyMatrix4(mesh.matrixWorld);
        na.fromBufferAttribute(Nn, i0); nb.fromBufferAttribute(Nn, i1); nc.fromBufferAttribute(Nn, i2);
        const kMin = Math.ceil(Math.min(u0, u1, u2) * N - 0.5), kMax = Math.floor(Math.max(u0, u1, u2) * N - 0.5);
        const lMin = Math.ceil(Math.min(v0, v1, v2) * N - 0.5), lMax = Math.floor(Math.max(v0, v1, v2) * N - 0.5);
        for (let k = kMin; k <= kMax; k++) for (let l = lMin; l <= lMax; l++) {
          const u = (k + 0.5) / N, v = (l + 0.5) / N;
          const w0 = ((v1 - v2) * (u - u2) + (u2 - u1) * (v - v2)) / den;
          const w1 = ((v2 - v0) * (u - u2) + (u0 - u2) * (v - v2)) / den;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-5 || w1 < -1e-5 || w2 < -1e-5) continue;
          const p = new THREE.Vector3().addScaledVector(a, w0).addScaledVector(b, w1).addScaledVector(c, w2);
          const n = new THREE.Vector3().addScaledVector(na, w0).addScaledVector(nb, w1).addScaledVector(nc, w2).applyMatrix3(nm).normalize();
          // Skip dots hidden inside a volume (first volume face along the normal is seen from behind) or under another panel.
          const o = p.clone().addScaledVector(n, 0.004);
          const vh = cast(o, n, 2.5, volMeshes)[0];
          if (vh && faceNormal(vh).dot(n) > 0) continue;
          if (cast(p.clone().addScaledVector(n, 0.01), n, 0.06, wallMeshes).length) continue;
          addMount(p, n, "wall");
        }
      }
    }
    // Volume T-nuts are real geometry: one connected blob per hole.
    if (tnutMesh) {
      const g = tnutMesh.geometry, P = g.attributes.position, Nn = g.attributes.normal, I = g.index;
      const parent = new Int32Array(P.count).map((_, i) => i);
      const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
      if (I) for (let t = 0; t < I.count; t += 3) { const r = find(I.getX(t)); parent[find(I.getX(t + 1))] = r; parent[find(I.getX(t + 2))] = r; }
      const comp = new Map(), v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) {
        const r = find(i);
        let e = comp.get(r);
        if (!e) comp.set(r, e = { p: new THREE.Vector3(), n: new THREE.Vector3(), k: 0 });
        e.p.add(v.fromBufferAttribute(P, i)); e.n.add(v.fromBufferAttribute(Nn, i)); e.k++;
      }
      for (const e of comp.values()) {
        const p = e.p.divideScalar(e.k).applyMatrix4(tnutMesh.matrixWorld);
        if (e.n.lengthSq() < 1e-8) continue;
        const n = e.n.transformDirection(tnutMesh.matrixWorld);
        const h = cast(p.clone().addScaledVector(n, 0.05), n.clone().negate(), 0.12, volMeshes)[0];
        if (!h) continue;
        const fn = faceNormal(h);
        if (fn.dot(n) < 0) fn.negate();
        addMount(h.point.clone(), fn, "volume");
      }
    }
  })();

  // ---------------------------------------------------------------- hold library
  function hull2D(pts) {            // monotone chain, counter-clockwise
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }
  function inHull(hull, x, z, margin) {
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], b = hull[(i + 1) % hull.length];
      const ex = b[0] - a[0], ez = b[1] - a[1];
      if ((ex * (z - a[1]) - ez * (x - a[0])) / Math.hypot(ex, ez) < margin) return false;
    }
    return true;
  }
  // Collision shape of a hold in its mount frame: size, bolt-centred radius, footprint hull and surface samples.
  function shapeOf(verts) {
    const box = new THREE.Box3().setFromArray(verts);
    let radius = 0;
    const pts = [];
    for (let i = 0; i < verts.length; i += 3) {
      radius = Math.max(radius, Math.hypot(verts[i], verts[i + 1], verts[i + 2]));
      pts.push([verts[i], verts[i + 2]]);
    }
    const stride = Math.max(1, Math.ceil(verts.length / 3 / 280)) * 3;
    const samples = [];
    for (let i = 0; i < verts.length; i += stride) samples.push(verts[i], verts[i + 1], verts[i + 2]);
    return { box, h: box.max.y, radius, hull: hull2D(pts), samples };
  }
  const kindOf = name => (name === "hold_bolt_hex_steel" ? "bolt" : /_skin$/.test(name) ? "skin" : /_grit$/.test(name) ? "grit" : "other");
  function makeDef(node, type, seq) {
    const T = TYPES[type], parts = [], verts = [];
    node.traverse(m => {
      if (!m.isMesh) return;
      const kind = kindOf(m.material.name);
      parts.push({ geo: m.geometry, kind, mat: m.material });
      if (kind === "bolt") return;
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) verts.push(P.getX(i), P.getY(i), P.getZ(i));
    });
    const { box, radius, hull, samples } = shapeOf(verts);
    // Extremal points in many directions: the first parts of the hold to touch anything.
    const h = box.max.y, centre = new THREE.Vector3(0, h * 0.4, 0), seen = new Set(), probes = [];
    for (let k = 0; k < 56; k++) {
      const y = 1 - (k + 0.5) / 56 * 1.15, r = Math.sqrt(Math.max(0, 1 - y * y)), phi = k * 2.399963;
      const dx = Math.cos(phi) * r, dz = Math.sin(phi) * r;
      let best = -1, bd = -Infinity;
      for (let i = 0; i < verts.length; i += 3) { const d = verts[i] * dx + verts[i + 1] * y + verts[i + 2] * dz; if (d > bd) { bd = d; best = i; } }
      if (seen.has(best) || verts[best + 1] < 0.012) continue;
      seen.add(best);
      probes.push(new THREE.Vector3(verts[best], verts[best + 1], verts[best + 2]).lerp(centre, 0.08));
    }
    const w = box.max.x - box.min.x, d = box.max.z - box.min.z;
    const size = SIZE_CLASS(Math.max(w, d) * 100);
    return {
      id: `${T.abbr}-${String(seq).padStart(2, "0")}`, src: node.name, type, T, size, name: `${T.label} ${size}`,
      color: node.name.split("_")[3], base: (g => g && medianColor(g.geo))(parts.find(p => p.kind === "grit")),
      dims: [w, d, h].map(v => Math.round(v * 1000)), parts, h, radius, centre, hull, samples, probes,
      search: `${T.label} ${type} ${size} ${T.abbr} ${T.foot ? "foot feet foothold" : "hand"}`.toLowerCase(),
    };
  }
  // The hold colour lives in the vertex colours (base hue + chalk + shoe rubber), so each gym colour's base hue is
  // sampled from the model and holds are recoloured by remapping that base while keeping the wear.
  const baseColor = {};
  function medianColor(geo) {
    const c = geo.attributes.color, ch = [[], [], []];
    for (let i = 0; i < c.count; i++) { ch[0].push(c.getX(i)); ch[1].push(c.getY(i)); ch[2].push(c.getZ(i)); }
    return ch.map(a => a.sort((x, y) => x - y)[a.length >> 1]);
  }
  const CHALK = [0.8, 0.78, 0.74];
  function geoFor(def, part, color) {
    const to = baseColor[color];
    if (color === def.color || !to || !def.base || (part.kind !== "grit" && part.kind !== "skin")) return part.geo;
    part.tinted ||= {};
    if (part.tinted[color]) return part.tinted[color];
    const src = part.geo, c = src.attributes.color, B = def.base, out = new Float32Array(c.count * 3);
    const d = CHALK.map((w, k) => w - B[k]), dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], bb = Math.max(0.02, B[0] * B[0] + B[1] * B[1] + B[2] * B[2]);
    for (let i = 0; i < c.count; i++) {
      const v = [c.getX(i) - B[0], c.getY(i) - B[1], c.getZ(i) - B[2]];
      const t = dd < 0.02 ? 0 : THREE.MathUtils.clamp((v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / dd, 0, 1);       // chalk
      const r = v.map((x, k) => x - t * d[k]);
      const k = THREE.MathUtils.clamp(1 + (r[0] * B[0] + r[1] * B[1] + r[2] * B[2]) / bb, 0.15, 1.15);              // rubber / shading
      for (let j = 0; j < 3; j++) out[i * 3 + j] = to[j] * k * (1 - t) + CHALK[j] * t;
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(src.index);
    for (const name in src.attributes) g.setAttribute(name, src.attributes[name]);
    g.setAttribute("color", new THREE.BufferAttribute(out, 3));
    g.boundingBox = src.boundingBox; g.boundingSphere = src.boundingSphere;
    return (part.tinted[color] = g);
  }
  const catalog = [], defBySrc = {};
  (function buildCatalog() {
    const byType = {};
    for (const node of holdNodes) {
      const p = node.name.split("_");
      const type = p.slice(5).join("_").replace(/\d+$/, "");
      if (!baseColor[p[3]]) node.traverse(m => { if (m.isMesh && kindOf(m.material.name) === "grit") baseColor[p[3]] = medianColor(m.geometry); });
      if (!TYPES[type]) continue;
      const box = new THREE.Box3();
      node.traverse(m => { if (m.isMesh && kindOf(m.material.name) !== "bolt") { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); } });
      (byType[type] ||= []).push({ node, size: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) });
    }
    for (const type of Object.keys(TYPES)) {
      const list = (byType[type] || []).sort((a, b) => a.size - b.size || (a.node.name < b.node.name ? -1 : 1));
      const n = Math.min(TYPES[type].n, list.length), picked = new Set();
      for (let k = 0; k < n; k++) picked.add(list[Math.floor((k + 0.5) * list.length / n)]);
      let seq = 1;
      for (const e of picked) { const d = makeDef(e.node, type, seq++); catalog.push(d); defBySrc[d.src] = d; }
    }
  })();

  // Material variants: "invalid" (red ghost for a refused placement) and "dim" (holds of routes that are not in focus).
  const altMats = { invalid: new Map(), dim: new Map() };
  function matFor(part, mode) {
    if (!mode) return part.mat;
    const cache = altMats[mode];
    if (!cache.has(part.mat)) {
      const c = part.mat.clone();
      c.transparent = true;
      if (mode === "invalid") { c.emissive = new THREE.Color(0xff2a1a); c.emissiveIntensity = 0.55; c.opacity = 0.7; }
      else { c.opacity = 0.2; c.depthWrite = false; }
      cache.set(part.mat, c);
    }
    return cache.get(part.mat);
  }
  function instantiate(def, color) {
    const g = new THREE.Group();
    g.userData.def = def;
    for (const part of def.parts) {
      const m = new THREE.Mesh(geoFor(def, part, color), part.mat);
      m.castShadow = m.receiveShadow = true;
      m.userData.part = part;
      g.add(m);
    }
    return g;
  }
  const paint = (obj, color, mode) => obj.children.forEach(m => {
    m.geometry = geoFor(obj.userData.def, m.userData.part, color);
    m.material = matFor(m.userData.part, mode === true ? "invalid" : mode);
    m.castShadow = mode !== "dim";
  });

  // ---------------------------------------------------------------- placement maths
  const UP = new THREE.Vector3(0, 1, 0), tmpM = new THREE.Matrix4();
  function wallUp(n) {
    const t = UP.clone().addScaledVector(n, -UP.dot(n));
    if (t.lengthSq() < 1e-4) t.set(0, 0, -1).addScaledVector(n, n.z);
    return t.normalize();
  }
  // Hold frame: +Y along the surface normal (flush on any wall angle), -Z up the wall, then spin about the bolt.
  function mountMatrix(mount, rot) {
    const y = mount.n, z = wallUp(y).negate(), x = new THREE.Vector3().crossVectors(y, z);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, rot));
    return new THREE.Matrix4().compose(mount.p, q, new THREE.Vector3(1, 1, 1));
  }
  function angleText(n) {
    const a = Math.round(THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(-n.y, -1, 1))));
    return a >= 78 ? "roof" : a > 2 ? `${a}° overhang` : a < -2 ? `${-a}° slab` : "vertical";
  }
  function prismHit(A, MA, B, MBinv) {     // does any surface sample of A sit inside B's footprint prism?
    tmpM.multiplyMatrices(MBinv, MA);
    const v = new THREE.Vector3(), s = A.samples;
    for (let i = 0; i < s.length; i += 3) {
      v.set(s[i], s[i + 1], s[i + 2]).applyMatrix4(tmpM);
      if (v.y > 0.002 && v.y < B.h - 0.002 && inHull(B.hull, v.x, v.z, 0.003)) return true;
    }
    return false;
  }
  const holds = new Map();      // id -> placed hold
  let gymOn = false;            // is this draft built on top of the current gym set?
  function* obstacles() { yield* holds.values(); if (gymOn) yield* gymHolds(); }

  // The gym's existing holds, as fixed obstacles. They are not on the dot grid, so every dot that sits under one is
  // blocked and every new hold is collision-checked against their shapes.
  let gymFixed = null;
  function gymHolds() {
    if (gymFixed) return gymFixed;
    gymFixed = [];
    const v = new THREE.Vector3();
    for (const node of holdNodes) {
      const verts = [];
      node.traverse(m => {
        if (!m.isMesh || kindOf(m.material.name) === "bolt") return;
        const P = m.geometry.attributes.position;
        for (let i = 0; i < P.count; i++) verts.push(P.getX(i), P.getY(i), P.getZ(i));
      });
      if (!verts.length) continue;
      const def = shapeOf(verts), M = node.matrixWorld.clone(), inv = M.clone().invert();
      const f = { fixed: true, node, def, M, inv, mount: { p: new THREE.Vector3().setFromMatrixPosition(M) }, covers: [] };
      for (const m of mountsNear(f.mount.p, def.radius + 0.02)) {
        v.copy(m.p).applyMatrix4(inv);
        if (v.y > -0.04 && v.y < def.h && inHull(def.hull, v.x, v.z, -0.015)) f.covers.push(m);
      }
      gymFixed.push(f);
    }
    return gymFixed;
  }
  function evaluate(def, mount, rot, ignore) {
    if (mount.hold && mount.hold !== ignore) return "That mount point is already in use";
    if (mount.fixed) return "A gym hold already covers that mount";
    const M = mountMatrix(mount, rot), Minv = M.clone().invert();
    for (const o of obstacles()) {
      if (o === ignore || o.mount.p.distanceTo(mount.p) > def.radius + o.def.radius + 0.01) continue;
      if (prismHit(def, M, o.def, o.inv) || prismHit(o.def, o.M, def, Minv)) return o.fixed ? "Overlaps a gym hold" : "Overlaps another hold";
    }
    const near = envMeshes.filter((m, i) => envSpheres[i].center.distanceTo(mount.p) < envSpheres[i].radius + def.radius + 0.1);
    const c = def.centre.clone().applyMatrix4(M), dir = new THREE.Vector3(), w = new THREE.Vector3();
    for (const p of def.probes) {
      w.copy(p).applyMatrix4(M);
      if (w.y < MAT_TOP + 0.01) return "Too close to the mats";
      const len = dir.subVectors(w, c).length();
      if (len > 0.004 && cast(c, dir.divideScalar(len), len - 0.003, near).length) return "Cuts into the wall or a volume";
    }
    // The back of the hold has to be resting on something, not hanging off an edge.
    const down = mount.n.clone().negate();
    const supported = (x, z) => cast(w.set(x, 0.03, z).applyMatrix4(M), down, 0.05, near).length > 0;
    if (!supported(0, 0)) return "No surface behind the bolt";
    let ok = 0;
    const step = Math.max(1, Math.floor(def.hull.length / 8)), total = Math.ceil(def.hull.length / step);
    for (let i = 0; i < def.hull.length; i += step) if (supported(def.hull[i][0] * 0.5, def.hull[i][1] * 0.5)) ok++;
    return ok / total < 0.75 ? "Hangs off the edge" : null;
  }

  // ---------------------------------------------------------------- scene objects
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const holdGroup = new THREE.Group(), tagGroup = new THREE.Group();
  group.add(holdGroup, tagGroup);

  const dotGeo = new THREE.CircleGeometry(0.012, 14).rotateX(-Math.PI / 2);
  const dots = new THREE.InstancedMesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0x7dffd9, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), mounts.length);
  const dotM = mounts.map(m => new THREE.Matrix4().compose(m.p.clone().addScaledVector(m.n, 0.003), new THREE.Quaternion().setFromUnitVectors(UP, m.n), new THREE.Vector3(1, 1, 1)));
  const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
  mounts.forEach(m => dots.setMatrixAt(m.i, dotM[m.i]));
  dots.visible = false; dots.frustumCulled = false; group.add(dots);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.04, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x55ff99, depthTest: false, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  ring.renderOrder = 10; ring.visible = false; group.add(ring);

  // Outlines: a strong one for the selected route, a subtle one for the selected hold.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const mkOutline = (strength, thickness, glow) => {
    const p = new OutlinePass(new THREE.Vector2(innerWidth, innerHeight), scene, camera);
    Object.assign(p, { edgeStrength: strength, edgeThickness: thickness, edgeGlow: glow, pulsePeriod: 0 });
    composer.addPass(p);
    return p;
  };
  const routeOutline = mkOutline(7, 2, 0.7), pickOutline = mkOutline(4, 1.5, 0.25);
  composer.addPass(new OutputPass());
  function resize() { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); }
  resize();

  // ---------------------------------------------------------------- state
  const routes = [];
  let active = false, brush = "pink", nextId = 1;
  let openRoute = null, selRoute = null, selHold = null, wizard = null, drag = null, press = null, rdown = null;
  let filterType = "all", query = "", dimOthers = true;

  function placeHold(def, mount, rot, color, route, id) {
    const h = { id: id || `h${nextId++}`, def, mount, rot, color, route, obj: instantiate(def, color) };
    h.obj.userData.hold = h;
    h.obj.matrixAutoUpdate = false;
    holdGroup.add(h.obj);
    holds.set(h.id, h);
    route.holds.push(h);
    seat(h, mount, rot);
    return h;
  }
  function seat(h, mount, rot) {
    if (h.mount.hold === h) h.mount.hold = null;
    h.mount = mount; h.rot = rot; mount.hold = h;
    h.obj.matrix.copy(mountMatrix(mount, rot));
    h.obj.matrixWorldNeedsUpdate = true;
    h.obj.updateMatrixWorld(true);
    h.M = h.obj.matrix;
    h.inv = h.obj.matrix.clone().invert();
  }
  function removeHold(h) {
    if (h.mount.hold === h) h.mount.hold = null;
    holdGroup.remove(h.obj); holds.delete(h.id);
    const r = h.route;
    r.holds.splice(r.holds.indexOf(h), 1);
    r.start = r.start.filter(x => x !== h);
    if (r.finish === h) r.finish = null;
    if (selHold === h) selHold = null;
  }
  function newRoute() {
    const r = { id: `r${nextId++}`, name: "", grade: null, status: "draft", setOn: null, holds: [], start: [], finish: null };
    routes.push(r);
    return r;
  }
  function deleteRoute(r) {
    [...r.holds].forEach(removeHold);
    routes.splice(routes.indexOf(r), 1);
    if (openRoute === r) openRoute = null;
    if (selRoute === r) selRoute = null;
  }
  function closeOpen() {
    if (openRoute && !openRoute.holds.length) deleteRoute(openRoute);
    openRoute = null; selHold = null;
  }
  function routeColor(r) {
    const count = {};
    r.holds.forEach(h => (count[h.color] = (count[h.color] || 0) + 1));
    return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || brush;
  }
  const routeLabel = r => r.name || (r.status === "draft" ? "Unfinished route" : "Route");

  // The route whose holds stay solid while the others fade back.
  const focusRoute = () => (!dimOthers ? null : wizard ? wizard.route : openRoute && openRoute.holds.length ? openRoute : selRoute);
  function syncFocus() {
    const focus = focusRoute();
    for (const h of holds.values()) {
      const dim = !!focus && h.route !== focus;
      if (h.dim !== dim) { h.dim = dim; paint(h.obj, h.color, dim ? "dim" : null); }
    }
  }

  // Undo history: one snapshot per change to the routes (selection and colour-brush changes are not steps).
  const history = [];
  let hIdx = -1;
  function record() {
    const data = serialize(), key = JSON.stringify(data.routes);
    if (hIdx >= 0 && history[hIdx].key === key) { history[hIdx].data = data; return data; }
    history.length = hIdx + 1;
    history.push({ key, data });
    if (history.length > 100) history.shift();
    hIdx = history.length - 1;
    return data;
  }
  function timeTravel(step) {
    const t = history[hIdx + step];
    if (!t) { toast(step < 0 ? "Nothing to undo" : "Nothing to redo"); return; }
    if (drag) cancelDrag();
    hIdx += step;
    restore(t.data);
    refresh();
    toast(step < 0 ? "Undone" : "Redone");
  }
  function save() {
    draft.data = record();
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: 1, brush, dim: dimOthers, current: draft.id, drafts })); } catch { /* storage full or blocked */ }
  }
  function serialize() {
    return {
      version: 1, brush, nextId, dim: dimOthers, open: openRoute && openRoute.holds.length ? openRoute.id : null,
      routes: routes.filter(r => r.holds.length).map(r => ({
        id: r.id, name: r.name, grade: r.grade, status: r.status, setOn: r.setOn, start: r.start.map(h => h.id), finish: r.finish ? r.finish.id : null,
        holds: r.holds.map(h => ({ id: h.id, hold: h.def.id, src: h.def.src, color: h.color, rot: +h.rot.toFixed(4), p: h.mount.p.toArray().map(v => +v.toFixed(4)) })),
      })),
    };
  }
  // Replace everything on the wall with a saved state. Returns how many holds could not be put back.
  function restore(data) {
    wizard = null; selHold = selRoute = openRoute = null;
    [...routes].forEach(deleteRoute);
    let skipped = 0;
    const num = id => +(/\d+$/.exec(id || "") || [0])[0];
    nextId = Math.max(nextId, data.nextId || 1);
    for (const d of data.routes) {
      const r = newRoute();
      Object.assign(r, { id: d.id || r.id, name: String(d.name || ""), grade: GRADES.includes(d.grade) ? d.grade : null, status: d.status === "set" ? "set" : "draft", setOn: d.setOn || null });
      nextId = Math.max(nextId, num(r.id) + 1);
      for (const s of d.holds || []) {
        const def = defBySrc[s.src] || catalog.find(c => c.id === s.hold);
        const mount = Array.isArray(s.p) && mountsNear(new THREE.Vector3().fromArray(s.p), 0.02)[0];
        if (def && mount && !mount.hold && !(s.id && holds.has(s.id))) {
          placeHold(def, mount, +s.rot || 0, HEX[s.color] ? s.color : brush, r, s.id);
          nextId = Math.max(nextId, num(s.id) + 1);
        } else skipped++;
      }
      r.start = (d.start || []).map(id => holds.get(id)).filter(h => h && h.route === r);
      const fin = holds.get(d.finish);
      r.finish = fin && fin.route === r ? fin : null;
      if (r.status === "set" && (!r.start.length || !r.finish)) r.status = "draft";
      if (!r.holds.length) deleteRoute(r);
    }
    openRoute = routes.find(r => r.id === data.open) || null;
    return skipped;
  }
  // ---------------------------------------------------------------- drafts
  // Each draft is a separate version of the wall: its own routes, on either a stripped wall or the current gym set.
  let drafts = [], draft = null;
  const baseLabel = d => (d.base === "gym" ? "On the current gym" : "Blank wall");
  function applyBase(base) {
    gymOn = base === "gym";
    for (const m of mounts) m.fixed = false;
    if (gymOn) for (const f of gymHolds()) for (const m of f.covers) m.fixed = true;
    for (const m of mounts) dots.setMatrixAt(m.i, m.fixed ? HIDDEN : dotM[m.i]);
    dots.instanceMatrix.needsUpdate = true;
    if (active) original.forEach(o => (o.visible = gymOn));
  }
  function openDraft(d) {           // show a draft without saving the one on screen
    if (drag) cancelDrag();
    closeInspect(); hideMenu();
    draft = d; history.length = 0; hIdx = -1;
    applyBase(d.base);
    const skipped = restore(d.data);
    refresh();
    return skipped;
  }
  function switchDraft(d) { if (d !== draft) { save(); openDraft(d); toast(`${d.name} · ${baseLabel(d).toLowerCase()}`); } }
  function draftName() { let k = 1; while (drafts.some(d => d.name === `Draft ${k}`)) k++; return `Draft ${k}`; }
  const draftId = () => "d" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  function newDraft(base, copy) {
    save();
    const d = { id: draftId(), name: copy ? `${draft.name} copy` : draftName(), base: copy ? draft.base : base, data: copy ? JSON.parse(JSON.stringify(serialize())) : { routes: [] } };
    drafts.push(d);
    openDraft(d);
    toast(copy ? `Copied to “${d.name}”` : `${d.name}: ${base === "gym" ? "building on the current gym" : "blank wall"}`);
  }
  function setBase(base) {
    draft.base = base;
    applyBase(base);
    const clash = [...holds.values()].filter(h => evaluate(h.def, h.mount, h.rot, h)).length;
    refresh();
    toast(base === "gym" ? `Building on the current gym${clash ? ` · ${clash} of your holds clash with gym holds` : ""}` : "Gym holds hidden: blank wall");
  }
  function deleteDraft() {
    const d = draft;
    if (!confirm(`Delete the draft “${d.name}” and its ${d.data.routes.length} routes? This cannot be undone.`)) return;
    const i = drafts.indexOf(d);
    drafts.splice(i, 1);
    if (!drafts.length) drafts.push({ id: draftId(), name: "Draft 1", base: "blank", data: { routes: [] } });
    openDraft(drafts[Math.min(i, drafts.length - 1)]);
    toast(`Deleted “${d.name}”`);
  }
  (function loadDrafts() {
    let s = null, old = null;
    try { s = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { /* corrupt */ }
    if (!s || !Array.isArray(s.drafts) || !s.drafts.length) {
      try { old = JSON.parse(localStorage.getItem(STORE_KEY)); } catch { /* corrupt */ }
      s = { brush: old && old.brush, dim: old && old.dim, current: "d1", drafts: [{ id: "d1", name: "Draft 1", base: "blank", data: old }] };
    }
    if (HEX[s.brush]) brush = s.brush;
    dimOthers = s.dim !== false;
    drafts = s.drafts.filter(d => d && d.id).map(d => ({ id: String(d.id), name: String(d.name || "Draft"), base: d.base === "gym" ? "gym" : "blank",
      data: d.data && Array.isArray(d.data.routes) ? d.data : { routes: [] } }));
    if (!drafts.length) drafts.push({ id: "d1", name: "Draft 1", base: "blank", data: { routes: [] } });
    draft = drafts.find(d => d.id === s.current) || drafts[0];
    applyBase(draft.base);
    restore(draft.data);
  })();

  // ---------------------------------------------------------------- tags (start / top)
  const tagTex = new Map(), TAG_FONT = '700 44px "Pixelify Sans", "Courier New", monospace';
  // Tag textures are drawn on a canvas, so redraw them once the pixel font has arrived.
  document.fonts?.load(TAG_FONT).then(() => { tagTex.forEach(t => t.dispose()); tagTex.clear(); refreshTags(); }).catch(() => {});
  function tagTexture(text, bg) {
    const key = text + bg;
    if (tagTex.has(key)) return tagTex.get(key);
    const c = document.createElement("canvas"), x = c.getContext("2d");
    x.font = TAG_FONT;
    c.width = Math.ceil(x.measureText(text).width) + 44; c.height = 72;
    x.font = TAG_FONT;
    x.fillStyle = bg; x.strokeStyle = "rgba(0,0,0,.55)"; x.lineWidth = 4;
    x.beginPath(); x.roundRect(3, 3, c.width - 6, 66, 14); x.fill(); x.stroke();
    const [r, g, b] = [1, 3, 5].map(i => parseInt(bg.slice(i, i + 2), 16));
    x.fillStyle = r * 0.3 + g * 0.59 + b * 0.11 > 150 ? "#14181d" : "#fff";
    x.textBaseline = "middle"; x.fillText(text, 22, 38);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
    t.userData.aspect = c.width / c.height;
    tagTex.set(key, t);
    return t;
  }
  function addTag(h, text, bg, faded) {
    const t = tagTexture(text, bg);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, toneMapped: false, transparent: true, opacity: faded ? 0.25 : 1 }));
    s.center.set(0.5, 0);
    s.scale.set(0.06 * t.userData.aspect, 0.06, 1);
    s.position.copy(h.mount.p).addScaledVector(h.mount.n, h.def.h + 0.03).addScaledVector(wallUp(h.mount.n), h.def.radius * 0.85 + 0.03);
    tagGroup.add(s);
  }
  function refreshTags() {
    tagGroup.clear();
    const focus = focusRoute();
    for (const r of routes) {
      const w = wizard && wizard.route === r ? wizard : null;
      const start = w ? w.start : r.start, finish = w ? w.finish : r.finish, grade = w ? w.grade : r.grade;
      const bg = HEX[routeColor(r)], faded = !!focus && r !== focus;
      start.forEach((h, i) => addTag(h, i === 0 && grade && (!w || w.step === 2) ? `START · ${grade}` : "START", bg, faded));
      if (finish) addTag(finish, "TOP", bg, faded);
    }
  }

  // ---------------------------------------------------------------- UI
  const lib = el("div", "ui panel", `
    <div class="hd"><b>Hold library</b><span id="libCount"></span></div>
    <input id="libSearch" type="search" placeholder="Search: jug, crimp, foot, XL…" autocomplete="off">
    <div id="libTypes" class="chips"></div>
    <div id="libList"></div>
    <div class="ft">Drag a hold onto a mount dot · right-click to inspect</div>`);
  lib.id = "lib";
  const side = el("div", "ui panel", `
    <div class="hd"><b>Draft</b><span id="draftBase"></span></div>
    <div class="row draftRow"><select id="draftSel" title="Switch draft"></select><button id="draftNew" class="btn sm">+ New</button><button id="draftMore" class="btn sm">More</button></div>
    <div class="hd"><b>Hold colour</b></div>
    <div id="palette"></div>
    <div id="routeCard"></div>
    <div class="hd"><b>Routes</b><button id="newRoute" class="btn sm">+ New route</button></div>
    <div id="spread"></div>
    <div id="routeList"></div>
    <div class="ft tools"><button id="undoBtn" class="btn sm" title="Undo (Ctrl+Z)">Undo</button><button id="redoBtn" class="btn sm" title="Redo (Ctrl+Shift+Z)">Redo</button>
      <button id="dimBtn" class="btn sm" title="Fade the holds of every other route">Focus</button></div>
    <div class="ft tools"><button id="importBtn" class="btn sm" title="Load routes from an exported file">Import</button><button id="exportBtn" class="btn sm" title="Download all routes as JSON">Export</button>
      <button id="clearBtn" class="btn sm danger">Strip wall</button></div>`);
  side.id = "side";
  const sbar = el("div", "ui"); sbar.id = "sbar";
  const toastEl = el("div", "ui"); toastEl.id = "toast";
  const menu = el("div", "ui"); menu.id = "ctx";
  const insp = el("div", "ui panel"); insp.id = "insp";
  document.body.append(lib, side, sbar, toastEl, menu, insp);
  const $ = id => document.getElementById(id);

  let toastT = 0;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 2200); }
  const IDLE = "Drag a hold onto a dot · WASD move · arrows turn";
  function status(msg, cls) { sbar.textContent = msg || IDLE; sbar.className = "ui " + (cls || ""); }

  // Auxiliary renderer: library thumbnails and the inspect preview.
  const aux = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  aux.toneMapping = THREE.AgXToneMapping; aux.toneMappingExposure = 1.15;
  const auxScene = new THREE.Scene();
  auxScene.environment = new THREE.PMREMGenerator(aux).fromScene(new RoomEnvironment(), 0.04).texture;
  const auxSun = new THREE.DirectionalLight(0xffffff, 2.2); auxSun.position.set(-1, 2, -1.5); auxScene.add(auxSun);
  const auxCam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
  auxCam.up.set(0, 0, -1);        // -Z is "up the wall" in the hold frame
  const auxPivot = new THREE.Group(); auxScene.add(auxPivot);
  function auxShow(def, color, w, h) {
    auxPivot.clear(); auxPivot.rotation.set(0, 0, 0);
    auxPivot.add(instantiate(def, color));
    aux.setPixelRatio(2); aux.setSize(w, h, false);
    auxCam.aspect = w / h; auxCam.updateProjectionMatrix();
    const d = def.radius * 4.6;
    auxCam.position.set(d * 0.25, d * 0.82 + def.h, -d * 0.5);
    auxCam.lookAt(0, def.h * 0.4, 0);
  }
  const thumbs = {};
  function renderThumbs() {
    for (const def of catalog) { auxShow(def, brush, 72, 72); aux.render(auxScene, auxCam); thumbs[def.id] = aux.domElement.toDataURL(); }
    if (inspecting) auxShow(inspecting.def, inspecting.color, 316, 220);
    document.querySelectorAll("#libList img").forEach(i => (i.src = thumbs[i.dataset.id]));
  }

  // Library list
  function renderLibrary() {
    const chips = $("libTypes");
    chips.innerHTML = "";
    const present = ["all", ...Object.keys(TYPES).filter(t => catalog.some(d => d.type === t))];
    for (const t of present) {
      const b = el("button", "chip" + (filterType === t ? " on" : ""), t === "all" ? "All" : TYPES[t].label);
      b.onclick = () => { filterType = t; renderLibrary(); };
      chips.append(b);
    }
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = catalog.filter(d => (filterType === "all" || d.type === filterType) && words.every(w => d.search.includes(w) || d.id.toLowerCase().includes(w)));
    $("libCount").textContent = `${list.length} of ${catalog.length}`;
    const box = $("libList");
    box.innerHTML = list.length ? "" : `<div class="empty">No holds match “${esc(query)}”.</div>`;
    for (const d of list) {
      const row = el("div", "hold", `<img data-id="${d.id}" src="${thumbs[d.id] || ""}" alt="" draggable="false">
        <div><div class="nm">${d.name}</div><div class="mt">${d.id} · ${d.dims[0]}×${d.dims[1]} mm<span class="cnt" data-cnt="${d.id}"></span></div></div>`);
      row.dataset.id = d.id;
      row.addEventListener("pointerdown", e => { if (e.button === 0) { e.preventDefault(); beginDrag(d, null, e); } });
      row.addEventListener("contextmenu", e => { e.preventDefault(); showMenu(e, [["Inspect", () => inspect(d, brush)], ["Place on wall", () => arm(d)]]); });
      box.append(row);
    }
    updateCounts();
  }
  // How many of each library hold are on the wall (a gym only owns so many of each shape).
  function updateCounts() {
    const n = {};
    for (const h of holds.values()) n[h.def.id] = (n[h.def.id] || 0) + 1;
    document.querySelectorAll("#libList .cnt").forEach(s => (s.textContent = n[s.dataset.cnt] ? ` · ${n[s.dataset.cnt]} on wall` : ""));
  }
  $("libSearch").addEventListener("input", e => { query = e.target.value; renderLibrary(); });

  // Palette
  function renderPalette() {
    const p = $("palette");
    p.innerHTML = "";
    for (const [key, name, hex] of PALETTE) {
      const b = el("button", "sw" + (key === brush ? " on" : ""));
      b.style.background = hex; b.title = name;
      b.onclick = () => {
        brush = key;
        if (selHold) { selHold.color = key; paint(selHold.obj, key, false); }
        if (inspecting && !inspecting.placed) inspecting.color = key;
        if (drag && !drag.hold) { drag.color = key; paint(drag.ghost, key, !!drag.reason); }
        renderThumbs(); refresh();
      };
      p.append(b);
    }
  }

  // Route card + list
  function setText(iso) {           // "set 15 Nov, 3 days up": gyms reset a problem after a few weeks
    const d = new Date(iso + "T00:00"), days = Math.floor((Date.now() - d) / 864e5);
    if (isNaN(d)) return "";
    return `set ${d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}${days > 0 ? `, ${days} day${days > 1 ? "s" : ""} up` : ""}`;
  }
  function setterCheck(w) {
    const r = w.route, hs = r.holds, out = [];
    const hands = hs.filter(h => !h.def.T.foot), feet = hs.length - hands.length;
    out.push(["", `${hs.length} holds: ${hands.length} hand, ${feet} foot-only`]);
    if (w.start.length) {
      const y = Math.min(...w.start.map(h => h.mount.p.y)) - MAT_TOP;
      out.push([y > 1.75 ? "warn" : "", `Start is ${y.toFixed(2)} m above the mats${y > 1.75 ? ". Hard to reach for shorter climbers" : ""}`]);
    }
    if (w.finish) {
      const y = w.finish.mount.p.y - MAT_TOP, top = Math.max(...hs.map(h => h.mount.p.y)) - MAT_TOP;
      out.push([top - y > 0.5 ? "warn" : "", `Finish is ${y.toFixed(2)} m up${top - y > 0.5 ? `, but holds continue ${(top - y).toFixed(1)} m above it` : ""}`]);
    }
    const seq = [...hands].sort((a, b) => a.mount.p.y - b.mount.p.y);
    let gap = 0;
    for (let i = 1; i < seq.length; i++) gap = Math.max(gap, Math.min(...seq.slice(0, i).map(h => h.mount.p.distanceTo(seq[i].mount.p))));
    if (seq.length > 1) out.push([gap > 1.5 ? "warn" : "", `Longest move is about ${gap.toFixed(2)} m${gap > 1.5 ? ". Reachy, consider an intermediate" : ""}`]);
    const colors = new Set(hs.map(h => h.color));
    if (colors.size > 1) out.push(["warn", `${colors.size} hold colours. Most gyms set one colour per problem`]);
    return out.map(([c, t]) => `<li class="${c}">${t}</li>`).join("");
  }
  function renderCard() {
    const card = $("routeCard");
    const dot = r => `<span class="dot" style="background:${HEX[routeColor(r)]}"></span>`;
    if (wizard) {
      const w = wizard, steps = ["Start", "Finish", "Grade"];
      let body = "";
      if (w.step === 0) body = `<p>Click the <b>start hold</b> on the wall. Pick two for a two-hand start.</p><p class="pick">${w.start.length ? w.start.map(h => h.def.name).join(" + ") : "Nothing picked yet"}</p>`;
      if (w.step === 1) body = `<p>Click the <b>finish hold</b>, the one the climber matches to top out.</p><p class="pick">${w.finish ? w.finish.def.name : "Nothing picked yet"}</p>`;
      if (w.step === 2) body = `<div class="grades">${GRADES.map(g => `<button class="chip${g === w.grade ? " on" : ""}" data-g="${g}">${g}</button>`).join("")}</div>
        <input id="wName" type="text" maxlength="40" placeholder="Route name" value="${esc(w.name)}">
        <ul class="check">${setterCheck(w)}</ul>`;
      const ready = w.step === 0 ? w.start.length > 0 : w.step === 1 ? !!w.finish : !!w.grade;
      card.innerHTML = `<div class="card"><div class="steps">${steps.map((s, i) => `<span class="${i === w.step ? "on" : i < w.step ? "done" : ""}">${i + 1} ${s}</span>`).join("")}</div>
        ${body}<div class="row"><button class="btn" id="wBack">${w.step ? "Back" : "Cancel"}</button><button class="btn primary" id="wNext" ${ready ? "" : "disabled"}>${w.step === 2 ? "Save route" : "Next"}</button></div></div>`;
      $("wBack").onclick = () => { if (w.step) w.step--; else wizard = null; refresh(); };
      $("wNext").onclick = () => {
        if (w.step < 2) { w.step++; refresh(); return; }
        const r = w.route;
        Object.assign(r, { start: [...w.start], finish: w.finish, grade: w.grade, status: "set", setOn: r.setOn || new Date().toLocaleDateString("en-CA"), name: w.name.trim() || `${COLOR_NAME[routeColor(r)]} ${w.grade}` });
        wizard = null; openRoute = null; selHold = null; selRoute = r;
        toast(`Saved “${r.name}”`); refresh();
      };
      card.querySelectorAll("[data-g]").forEach(b => (b.onclick = () => { w.name = $("wName").value; w.grade = b.dataset.g; refresh(); }));
      if ($("wName")) $("wName").oninput = e => (w.name = e.target.value);
      return;
    }
    const r = selRoute && selRoute !== openRoute ? selRoute : null;
    if (r) {
      card.innerHTML = `<div class="card sel"><div class="k">Selected route</div><div class="v">${dot(r)}${esc(routeLabel(r))} ${r.grade ? `<span class="grade">${r.grade}</span>` : ""}</div>
        <div class="mt">${r.holds.length} holds · ${r.status === "set" ? `${r.start.length}-hand start` : "not completed yet"}${r.setOn ? ` · ${setText(r.setOn)}` : ""}</div>
        <div class="row"><button class="btn primary" id="editBtn">Edit route</button><button class="btn danger" id="delBtn">Delete</button></div></div>`;
      $("editBtn").onclick = () => { closeOpen(); openRoute = r; selRoute = null; toast("Editing: drag holds to move, R to rotate"); refresh(); };
      $("delBtn").onclick = () => { const name = routeLabel(r); deleteRoute(r); refresh(); toast(`Deleted “${name}” · Ctrl+Z brings it back`); };
      return;
    }
    if (openRoute && openRoute.holds.length) {
      const o = openRoute;
      card.innerHTML = `<div class="card"><div class="k">${o.status === "set" ? "Editing route" : "Setting new route"}</div>
        <div class="v">${dot(o)}${esc(o.name || "New route")} ${o.grade ? `<span class="grade">${o.grade}</span>` : ""}</div>
        <div class="mt">${o.holds.length} hold${o.holds.length > 1 ? "s" : ""} on the wall${selHold ? ` · selected: ${selHold.def.name}` : ""}</div>
        <div class="row"><button class="btn" id="recolor">Colour all ${COLOR_NAME[brush].toLowerCase()}</button></div>
        ${o.status === "set" && o.start.length && o.finish
          ? `<div class="row"><button class="btn primary" id="doneBtn">Done editing</button><button class="btn" id="completeBtn">Re-tag / regrade</button></div>`
          : `<button class="btn primary wide" id="completeBtn" ${o.holds.length < 2 ? "disabled" : ""}>Complete route</button>`}</div>`;
      if ($("doneBtn")) $("doneBtn").onclick = () => { openRoute = null; selHold = null; selRoute = o; refresh(); };
      $("recolor").onclick = () => { o.holds.forEach(h => { h.color = brush; paint(h.obj, brush, false); }); refresh(); };
      $("completeBtn").onclick = () => {
        selHold = null;
        wizard = { route: o, step: 0, start: [...o.start], finish: o.finish, grade: o.grade || "V2", name: o.name };
        refresh();
      };
      return;
    }
    card.innerHTML = `<div class="card hint"><p>${gymOn ? "You are building on top of the current gym. Its holds stay put and block the dots under them." : "The wall is stripped and ready."} Drag a hold from the library to start a route, then press <b>Complete route</b> to tag the start, the finish and the grade.</p></div>`;
  }
  function renderRoutes() {
    const list = $("routeList"), shown = routes.filter(r => r.holds.length);
    list.innerHTML = shown.length ? "" : `<div class="empty">No routes yet.</div>`;
    for (const r of shown) {
      const row = el("div", "route" + (r === selRoute ? " on" : "") + (r === openRoute ? " open" : ""),
        `<span class="dot" style="background:${HEX[routeColor(r)]}"></span><span class="nm">${esc(routeLabel(r))}</span>
         <span class="mt">${r.holds.length}</span><span class="grade${r.grade ? "" : " none"}">${r === openRoute ? "editing" : r.grade || "draft"}</span>`);
      row.onclick = () => {
        if (wizard) return;
        if (r === openRoute) { selRoute = null; refresh(); return; }
        selRoute = r; selHold = null; refresh(); frameRoute(r);
      };
      list.append(row);
    }
    const set = routes.filter(r => r.status === "set" && r.holds.length), max = Math.max(1, ...GRADES.map(g => set.filter(r => r.grade === g).length));
    $("spread").innerHTML = set.length ? GRADES.map(g => {
      const n = set.filter(r => r.grade === g).length;
      return `<div class="bar" title="${g}: ${n}"><i style="height:${n / max * 100}%"></i><span>${g.slice(1)}</span></div>`;
    }).join("") : "";
  }
  function frameRoute(r) {
    const c = new THREE.Vector3(), n = new THREE.Vector3();
    r.holds.forEach(h => { c.add(h.mount.p); n.add(h.mount.n); });
    c.divideScalar(r.holds.length); n.y = 0;
    if (n.lengthSq() < 1e-6) n.set(1, 0, 0);
    n.normalize();
    const span = Math.max(...r.holds.map(h => h.mount.p.distanceTo(c)));
    const eye = c.clone().addScaledVector(n, Math.max(4, span * 2.6));
    eye.y = Math.max(1.4, c.y);
    flyTo(eye, c);
  }
  function syncOutlines() {
    const lit = wizard ? wizard.route : selRoute && selRoute !== openRoute ? selRoute : null;
    routeOutline.selectedObjects = lit ? lit.holds.map(h => h.obj) : [];
    if (lit) { routeOutline.visibleEdgeColor.set(outlineHex(routeColor(lit))); routeOutline.hiddenEdgeColor.set(outlineHex(routeColor(lit))).multiplyScalar(0.35); }
    routeOutline.edgeStrength = wizard ? 2.5 : 7;
    if (wizard) {
      pickOutline.selectedObjects = (wizard.step === 0 ? wizard.start : wizard.step === 1 && wizard.finish ? [wizard.finish] : []).map(h => h.obj);
      pickOutline.visibleEdgeColor.set(0xffffff); pickOutline.edgeStrength = 9; pickOutline.edgeThickness = 2;
    } else {
      pickOutline.selectedObjects = selHold ? [selHold.obj] : [];
      pickOutline.visibleEdgeColor.set(0xffffff); pickOutline.hiddenEdgeColor.set(0x30363d);
      pickOutline.edgeStrength = 4; pickOutline.edgeThickness = 1.5;
    }
  }
  function refresh() {
    renderDrafts(); renderPalette(); renderCard(); renderRoutes(); syncFocus(); syncOutlines(); refreshTags(); updateCounts(); save();
    $("undoBtn").disabled = hIdx <= 0; $("redoBtn").disabled = hIdx >= history.length - 1;
    $("dimBtn").classList.toggle("on", dimOthers);
    if (!drag) status(wizard ? ["Click the start hold(s) of this route.", "Click the finish hold.", "Choose a grade and save."][wizard.step]
      : selHold ? `${selHold.def.name} selected · drag to move · R / Shift+R rotate · Ctrl+D duplicate · Del remove` : "");
  }
  function renderDrafts() {
    const sel = $("draftSel");
    sel.innerHTML = drafts.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("");
    sel.value = draft.id;
    $("draftBase").textContent = baseLabel(draft);
  }
  $("draftSel").onchange = e => { const d = drafts.find(x => x.id === e.target.value); if (d) switchDraft(d); e.target.blur(); };
  const below = b => { const r = b.getBoundingClientRect(); return { clientX: Math.min(r.left, innerWidth - 250), clientY: r.bottom + 4 }; };
  $("draftNew").onclick = e => showMenu(below(e.currentTarget), [
    ["Start from a blank wall", () => newDraft("blank")],
    ["Start from the current gym", () => newDraft("gym")],
    ["Copy this draft", () => newDraft(null, true)]]);
  $("draftMore").onclick = e => showMenu(below(e.currentTarget), [
    ["Rename draft…", () => { const n = prompt("Draft name", draft.name); if (n && n.trim()) { draft.name = n.trim().slice(0, 40); refresh(); } }],
    draft.base === "gym" ? ["Hide the gym holds (blank wall)", () => setBase("blank")] : ["Build on the current gym", () => setBase("gym")],
    ["Delete draft", deleteDraft, "danger"]]);
  $("undoBtn").onclick = () => timeTravel(-1);
  $("redoBtn").onclick = () => timeTravel(1);
  $("dimBtn").onclick = () => { dimOthers = !dimOthers; refresh(); };
  function importData(data, fileName) {        // an import opens as a new draft, so nothing on screen is lost
    if (!data || !Array.isArray(data.routes)) { toast("That file is not a route export"); return false; }
    save();
    const d = { id: draftId(), name: String(data.name || (fileName || "").replace(/\.json$/i, "") || draftName()).slice(0, 40), base: data.base === "gym" ? "gym" : "blank", data };
    drafts.push(d);
    const skipped = openDraft(d);
    toast(`Imported “${d.name}”: ${routes.length} route${routes.length === 1 ? "" : "s"}${skipped ? `, ${skipped} hold${skipped > 1 ? "s" : ""} did not fit this wall` : ""}`);
    return true;
  }
  const fileIn = el("input"); fileIn.type = "file"; fileIn.accept = ".json,application/json";
  $("importBtn").onclick = () => fileIn.click();
  fileIn.onchange = async () => {
    const f = fileIn.files[0];
    fileIn.value = "";
    if (!f) return;
    let data = null;
    try { data = JSON.parse(await f.text()); } catch { /* reported below */ }
    importData(data, f.name);
  };
  $("newRoute").onclick = () => { if (wizard) return; closeOpen(); selRoute = null; openRoute = newRoute(); toast("New route: drag holds onto the wall"); refresh(); };
  $("exportBtn").onclick = () => {
    const a = el("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...serialize(), name: draft.name, base: draft.base }, null, 2)], { type: "application/json" }));
    a.download = `${draft.name.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || "draft"}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  $("clearBtn").onclick = () => {
    if (!holds.size || !confirm(`Strip the wall? This removes all ${routes.filter(r => r.holds.length).length} routes and ${holds.size} holds from this draft.${gymOn ? " The gym's own holds stay." : ""}`)) return;
    wizard = null; [...routes].forEach(deleteRoute); refresh(); toast("Wall stripped · Ctrl+Z brings it back");
  };

  // Context menu
  function showMenu(e, items) {
    menu.innerHTML = "";
    for (const [label, fn, cls] of items) {
      const b = el("button", cls || "", label);
      b.onclick = () => { hideMenu(); fn(); };
      menu.append(b);
    }
    menu.style.display = "block";
    menu.style.left = Math.min(e.clientX, innerWidth - 190) + "px";
    menu.style.top = Math.min(e.clientY, innerHeight - items.length * 32 - 16) + "px";
  }
  const hideMenu = () => (menu.style.display = "none");
  addEventListener("pointerdown", e => { if (!menu.contains(e.target)) hideMenu(); }, true);

  // Inspect panel
  let inspecting = null;
  function inspect(def, color, placed) {
    inspecting = { def, color, placed };
    const T = def.T, big = ["L", "XL", "XXL"].includes(def.size);
    const mountTxt = def.type === "screw_on" ? "Screw-on: fixed with wood screws. In this planner it still seats on a T-nut dot."
      : `Bolt-on: one 3/8"-16 (M10) bolt into a T-nut${big ? ", plus a set screw so it cannot spin" : ""}.`;
    const rows = [["Type", T.label + (T.foot ? " (foothold)" : "")], ["Size", `${def.size} · ${def.dims[0]} × ${def.dims[1]} mm, ${def.dims[2]} mm deep`],
      ["Grip", T.grip], ["Best for", T.use], ["Mounting", mountTxt]];
    if (placed) rows.push(["On the wall", `${(placed.mount.p.y - MAT_TOP).toFixed(2)} m above the mats · ${angleText(placed.mount.n)} · ${placed.mount.kind === "volume" ? "on a volume" : "on the wall"} · turned ${Math.round(THREE.MathUtils.radToDeg(placed.rot))}°`],
      ["Route", esc(routeLabel(placed.route)) + (placed.route.grade ? ` (${placed.route.grade})` : "")]);
    insp.innerHTML = `<div class="hd"><b>${def.name}</b><span>${def.id}</span><button class="btn sm" id="inspClose">Close</button></div><div id="inspView"></div>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
      ${placed ? "" : `<button class="btn primary wide" id="inspPlace">Place on wall</button>`}`;
    $("inspView").append(aux.domElement);
    $("inspClose").onclick = closeInspect;
    if (!placed) $("inspPlace").onclick = () => { closeInspect(); arm(def); };
    auxShow(def, color, 316, 220);
    insp.style.display = "flex";
  }
  function closeInspect() { inspecting = null; insp.style.display = "none"; }
  let spin = null;
  insp.addEventListener("pointerdown", e => { if (e.target === aux.domElement) { spin = e.clientX; aux.domElement.setPointerCapture(e.pointerId); } });
  insp.addEventListener("pointermove", e => { if (spin != null) { auxPivot.rotation.y += (e.clientX - spin) * 0.012; spin = e.clientX; } });
  insp.addEventListener("pointerup", () => (spin = null));

  // ---------------------------------------------------------------- picking and dragging
  const ndc = new THREE.Vector2();
  function aim(e) { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); ray.near = 0; ray.far = Infinity; }
  function pickHold(e) {
    aim(e);
    const hit = ray.intersectObjects(holdGroup.children, true)[0];
    if (!hit) return null;
    const wall = ray.intersectObjects(envMeshes, false)[0];
    if (wall && wall.distance < hit.distance - 0.01) return null;
    return hit.object.parent.userData.hold || null;
  }
  const overCanvas = e => document.elementFromPoint(e.clientX, e.clientY) === canvas;

  function beginDrag(def, hold, e, armed, init) {
    if (wizard) { toast("Finish or cancel the route steps first"); return; }
    cancelDrag();
    hideMenu();
    if (!hold) { selHold = null; if (selRoute) { selRoute = null; } }
    const color = hold ? hold.color : (init && init.color) || brush;
    const ghost = hold ? hold.obj : instantiate(def, color);
    if (!hold) { ghost.matrixAutoUpdate = false; ghost.visible = false; group.add(ghost); }
    drag = { def, hold, color, ghost, rot: hold ? hold.rot : (init && init.rot) || 0, armed: !!armed, x: e ? e.clientX : 0, y: e ? e.clientY : 0, moved: false, mount: null, reason: "none", last: e };
    dots.visible = true;
    controls.enabled = !!armed;
    document.body.classList.add("carrying");
    refresh();
    status(`${def.name}: move over the wall and drop on a mount dot · R or scroll to rotate · Esc to cancel`);
    if (e && hold) updateDrag(e);
  }
  const arm = (def, init) => { beginDrag(def, null, null, true, init); toast("Click a mount dot on the wall to place it"); };
  const duplicate = h => arm(h.def, { rot: h.rot, color: h.color });   // same shape, colour and turn
  function updateDrag(e) {
    const d = drag;
    d.last = e;
    d.mount = null; d.reason = "none"; ring.visible = false;
    if (!overCanvas(e)) { if (!d.hold) d.ghost.visible = false; status(`${d.def.name}: move over the wall and drop on a mount dot`); return; }
    aim(e);
    const hit = ray.intersectObjects(envMeshes, false)[0];
    if (!hit) { if (!d.hold) d.ghost.visible = false; status("Move over a climbing wall or a volume", "bad"); return; }
    const fn = faceNormal(hit);
    if (fn.dot(ray.ray.direction) > 0) fn.negate();
    const cands = mountsNear(hit.point, 0.24).filter(m => m.n.dot(fn) > 0.7).sort((a, b) => a.p.distanceToSquared(hit.point) - b.p.distanceToSquared(hit.point));
    const free = cands.find(m => !m.hold || m.hold === d.hold) || cands[0];
    let M;
    if (free) {
      d.mount = free;
      d.reason = evaluate(d.def, free, d.rot, d.hold);
      M = mountMatrix(free, d.rot);
      ring.position.copy(free.p).addScaledVector(free.n, 0.004);
      ring.quaternion.setFromUnitVectors(UP, free.n);
      ring.material.color.set(d.reason ? 0xff4433 : 0x55ff99);
      ring.visible = true;
      // Distance to the closest hold already in this route: the move a climber would have to make.
      const gap = openRoute ? Math.min(...openRoute.holds.filter(h => h !== d.hold).map(h => h.mount.p.distanceTo(free.p))) : Infinity;
      const reach = isFinite(gap) ? ` · ${gap.toFixed(2)} m from the nearest hold${gap > 1.5 ? " (long reach)" : ""}` : "";
      status(d.reason ? `✕ ${d.reason}` : `✓ ${d.def.name} on ${free.kind === "volume" ? "a volume" : "the wall"} · ${angleText(free.n)}${reach}`, d.reason ? "bad" : "good");
    } else {
      d.reason = "No mount point here";
      M = mountMatrix({ p: hit.point, n: fn }, d.rot);
      status("✕ No mount point here", "bad");
    }
    d.ghost.visible = true;
    d.ghost.matrix.copy(M); d.ghost.matrixWorldNeedsUpdate = true;
    paint(d.ghost, d.color, !!d.reason);
  }
  function endDrag(commit) {
    const d = drag;
    if (!d) return;
    const ok = commit && d.mount && !d.reason;
    if (d.hold) {
      seat(d.hold, ok ? d.mount : d.hold.mount, ok ? d.rot : d.hold.rot);
      paint(d.hold.obj, d.hold.color, false);
      selHold = d.hold;
      if (commit && !ok) toast(`Moved back: ${d.reason === "none" ? "not dropped on the wall" : d.reason.toLowerCase()}`);
    } else {
      group.remove(d.ghost);
      if (ok) {
        if (!openRoute) openRoute = newRoute();
        selHold = placeHold(d.def, d.mount, d.rot, d.color, openRoute);
      }
    }
    drag = null; dots.visible = false; ring.visible = false; controls.enabled = true;
    document.body.classList.remove("carrying");
    refresh();
  }
  const cancelDrag = () => endDrag(false);
  function rotate(dir) {
    if (drag) { drag.rot += dir * ROT_STEP; if (drag.last) updateDrag(drag.last); return; }
    const h = selHold;
    if (!h || h.route !== openRoute || wizard) return;
    const rot = h.rot + dir * ROT_STEP, why = evaluate(h.def, h.mount, rot, h);
    if (why) { toast(`Can't rotate: ${why.toLowerCase()}`); return; }
    seat(h, h.mount, rot); refresh();
  }
  function deleteSelected() {
    if (!selHold || selHold.route !== openRoute || wizard) return;
    removeHold(selHold);
    if (!openRoute.holds.length) closeOpen();
    refresh();
  }

  canvas.addEventListener("pointerdown", e => {
    if (!active) return;
    if (e.button === 2) { rdown = [e.clientX, e.clientY]; return; }
    if (e.button !== 0) return;
    press = { x: e.clientX, y: e.clientY, hold: null };
    if (drag || wizard) return;
    const h = pickHold(e);
    if (h && h.route === openRoute) { press.hold = h; controls.enabled = false; }   // stop the orbit before it starts
  }, true);
  addEventListener("pointermove", e => {
    if (!active) return;
    if (drag) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
      if (!(drag.armed && e.buttons)) updateDrag(e);      // while armed, a held button is an orbit, not a move
      return;
    }
    if (press && press.hold && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) { beginDrag(press.hold.def, press.hold, e); drag.moved = true; return; }
    if (!e.buttons && e.target === canvas) {
      const h = pickHold(e);
      canvas.style.cursor = h ? (wizard ? (h.route === wizard.route ? "pointer" : "") : h.route === openRoute ? "grab" : "pointer") : "";
    }
  });
  addEventListener("pointerup", e => {
    if (!active || e.button !== 0) return;
    const p = press; press = null;
    const click = p && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 4;
    if (drag) {
      if (drag.armed) {
        if (click && overCanvas(e)) { updateDrag(e); if (drag.mount && !drag.reason) endDrag(true); else toast(drag.reason === "none" ? "Click on a wall" : drag.reason); }
        return;
      }
      if (!drag.hold && !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 4) { drag.armed = true; controls.enabled = true; toast("Click a mount dot on the wall to place it"); return; }   // plain click on a library row
      updateDrag(e);
      endDrag(true);
      return;
    }
    controls.enabled = true;
    if (!click || !overCanvas(e)) return;
    const h = pickHold(e);
    if (wizard) {
      if (!h || h.route !== wizard.route) return;
      const w = wizard;
      if (w.step === 0) {
        if (w.start.includes(h)) w.start = w.start.filter(x => x !== h);
        else { if (w.start.length === 2) w.start.shift(); w.start.push(h); }
      } else if (w.step === 1) w.finish = w.finish === h ? null : h;
      refresh();
      return;
    }
    if (!h) { selHold = null; selRoute = null; }
    else if (h.route === openRoute) { selHold = h; selRoute = null; }
    else { selRoute = h.route; selHold = null; }
    refresh();
  });
  canvas.addEventListener("contextmenu", e => {
    if (!active || !rdown || Math.hypot(e.clientX - rdown[0], e.clientY - rdown[1]) > 5 || drag) return;
    const h = pickHold(e);
    if (!h) return;
    e.preventDefault();
    if (wizard) { showMenu(e, [["Inspect", () => inspect(h.def, h.color, h)]]); return; }
    if (h.route === openRoute) {
      selHold = h; selRoute = null; refresh();
      showMenu(e, [["Inspect", () => inspect(h.def, h.color, h)], ["Rotate 15° clockwise  (R)", () => rotate(-1)], ["Rotate 15° counter-clockwise  (Shift+R)", () => rotate(1)],
        ["Duplicate  (Ctrl+D)", () => duplicate(h)], ["Remove from wall  (Del)", deleteSelected, "danger"]]);
    } else {
      selRoute = h.route; selHold = null; refresh();
      showMenu(e, [["Inspect", () => inspect(h.def, h.color, h)], ["Edit this route", () => { closeOpen(); openRoute = h.route; selRoute = null; selHold = h; refresh(); }]]);
    }
  });
  // While a hold is being carried with the button down the camera is locked, so the wheel turns the hold instead.
  canvas.addEventListener("wheel", e => {
    if (active && drag && !drag.armed) { e.preventDefault(); e.stopImmediatePropagation(); rotate(e.deltaY > 0 ? -1 : 1); }
  }, { capture: true, passive: false });
  addEventListener("keydown", e => {
    if (!active || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === "z" || k === "y") { timeTravel(k === "y" || e.shiftKey ? 1 : -1); e.preventDefault(); }
      else if (k === "d" && selHold && selHold.route === openRoute && !wizard && !drag) { duplicate(selHold); e.preventDefault(); }
      return;                       // leave browser shortcuts such as Ctrl+R alone
    }
    if (k === "r") { rotate(e.shiftKey ? 1 : -1); e.preventDefault(); }
    else if (e.key === "Delete" || e.key === "Backspace") { deleteSelected(); e.preventDefault(); }
    else if (e.key === "Escape") {
      if (menu.style.display === "block") hideMenu();
      else if (drag) cancelDrag();
      else if (inspecting) closeInspect();
      else if (wizard) { wizard = null; refresh(); }
      else { selHold = null; selRoute = null; refresh(); }
    }
  });

  // ---------------------------------------------------------------- public API
  renderThumbs(); renderLibrary(); refresh();
  return {
    get active() { return active; },
    setActive(on) {
      active = on;
      if (!on) { cancelDrag(); hideMenu(); closeInspect(); canvas.style.cursor = ""; }
      original.forEach(o => (o.visible = !on || gymOn));
      group.visible = on;
      document.body.classList.toggle("setting", on);
      if (on) refresh();
    },
    render() {
      if (inspecting) { if (spin == null) auxPivot.rotation.y += 0.008; aux.render(auxScene, auxCam); }
      composer.render();
    },
    resize,
    cameraMoved() { if (active && drag && drag.last) updateDrag(drag.last); },   // keep a carried hold under the cursor while walking
    // Small hooks for automated checks.
    debug: { get drafts() { return drafts; }, get draft() { return draft; }, gymHolds, newDraft, switchDraft, setBase, mounts, catalog, holds, routes, evaluate, serialize, importData, timeTravel, placeHold, newRoute, refresh, mountMatrix, mountsNear, camera, controls, dots, get state() { return { openRoute, selRoute, selHold, wizard, drag }; },
      // Used by the video capture script (capture.py) to drive the UI deterministically.
      arm, rotate, seat, paint, endDrag, cancelDrag, applyBase, updateDrag, original, holdNodes, envMeshes, group, holdGroup, ring,
      setBrush(key) { brush = key; if (selHold) { selHold.color = key; paint(selHold.obj, key, false); } if (drag && !drag.hold) { drag.color = key; paint(drag.ghost, key, !!drag.reason); } renderThumbs(); refresh(); },
      select(h, route) { if (h) { selHold = h; selRoute = null; } else { selHold = null; selRoute = route || null; } refresh(); },
      open(r) { openRoute = r; refresh(); }, restore, openDraft, switchDraft, setDim(on) { dimOthers = on; refresh(); } },
  };
}
