# Bakes the drone camera from camera_path.KEYS into scene.blend, checks clearance against
# every mesh, and saves scene_cam.blend. Args: -- out_blend report_json
import bpy, sys, os, json, math, importlib
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import camera_path
importlib.reload(camera_path)
KEYS, FPS, DURATION = camera_path.KEYS, camera_path.FPS, camera_path.DURATION

args = sys.argv[sys.argv.index("--") + 1:]
out_blend, report_path = args[0], args[1]
scene = bpy.context.scene

T = [k[0] for k in KEYS]
macro = [bool(k[5]) for k in KEYS]

def hermite(values, t, zero_end_tangents=True):
    """Cubic Hermite through (T[i], values[i]) with time-aware Catmull-Rom tangents (C1, no stops)."""
    n = len(T)
    is_vec = isinstance(values[0], Vector)
    def tangent(i):
        if i == 0 or i == n - 1:
            return values[i] * 0 if is_vec else 0.0
        # Macro slides travel in a straight, steady line between their two keys.
        if macro[i] and macro[i + 1]:
            return (values[i + 1] - values[i]) / (T[i + 1] - T[i])
        if macro[i] and macro[i - 1]:
            return (values[i] - values[i - 1]) / (T[i] - T[i - 1])
        a = (values[i] - values[i - 1]) / (T[i] - T[i - 1])
        b = (values[i + 1] - values[i]) / (T[i + 1] - T[i])
        return (a + b) * 0.5
    if t <= T[0]: return values[0].copy() if is_vec else values[0]
    if t >= T[-1]: return values[-1].copy() if is_vec else values[-1]
    i = max(j for j in range(n - 1) if T[j] <= t)
    h = T[i + 1] - T[i]
    s = (t - T[i]) / h
    h00, h10 = 2*s**3 - 3*s**2 + 1, s**3 - 2*s**2 + s
    h01, h11 = -2*s**3 + 3*s**2, s**3 - s**2
    return values[i]*h00 + tangent(i)*(h10*h) + values[i+1]*h01 + tangent(i+1)*(h11*h)

eyes = [Vector(k[1]) for k in KEYS]
tgts = [Vector(k[2]) for k in KEYS]
lenses = [float(k[3]) for k in KEYS]
rolls = [float(k[4]) for k in KEYS]

nframes = int(round(DURATION * FPS))
dt = 1.0 / FPS

# Sample raw curves.
raw = []
for f in range(nframes):
    t = f * dt
    raw.append((hermite(eyes, t), hermite(tgts, t), hermite(lenses, t), hermite(rolls, t)))

# Follow-through: the look target trails the body with a critically damped spring.
# Overlapping action: roll uses a slightly softer spring so it overshoots past turns, then settles.
def spring(series, omega):
    x = series[0].copy() if isinstance(series[0], Vector) else series[0]
    v = x * 0
    out = []
    for goal in series:
        a = (goal - x) * (omega * omega) - v * (2.0 * omega)
        v = v + a * dt
        x = x + v * dt
        out.append(x.copy() if isinstance(x, Vector) else x)
    return out

tgt_s = spring([r[1] for r in raw], 7.0)
roll_s = spring([r[3] for r in raw], 4.5)

def macro_weight(t):
    # 1 inside the macro keys, smoothly fading 0.8 s either side (drives DOF).
    w = 0.0
    for i, k in enumerate(KEYS):
        if macro[i]:
            d = abs(t - k[0])
            w = max(w, 1.0 - min(1.0, max(0.0, d - 0.0) / 0.9))
    # fill between consecutive macro keys
    for i in range(len(KEYS) - 1):
        if macro[i] and macro[i + 1] and KEYS[i][0] <= t <= KEYS[i + 1][0]:
            w = 1.0
    return w * w * (3 - 2 * w)

# Secondary action: gentle drone micro-drift, muted during the macro beats.
def drift(t, amp):
    return Vector((
        math.sin(t * 1.9 + 0.3) * 0.6 + math.sin(t * 3.7 + 1.1) * 0.4,
        math.sin(t * 1.3 + 2.0) * 0.5 + math.sin(t * 2.9 + 0.7) * 0.5,
        math.sin(t * 2.3 + 0.9) * 0.6 + math.sin(t * 4.1 + 2.4) * 0.4,
    )) * amp

# --- Camera + focus target ---
cam_d = bpy.data.cameras.new("drone")
cam = bpy.data.objects.new("drone", cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
cam_d.clip_start = 0.02
cam_d.clip_end = 200
cam_d.sensor_width = 36
cam_d.dof.use_dof = True

# BVH of every mesh: used for autofocus here and the clearance check below.
depsgraph = bpy.context.evaluated_depsgraph_get()
verts, polys = [], []
for o in bpy.data.collections["gym"].all_objects:
    if o.type != "MESH": continue
    me = o.evaluated_get(depsgraph).to_mesh()
    base = len(verts)
    verts.extend(o.matrix_world @ v.co for v in me.vertices)
    polys.extend([base + i for i in p.vertices] for p in me.polygons)
    o.evaluated_get(depsgraph).to_mesh_clear()
bvh = BVHTree.FromPolygons(verts, polys, all_triangles=False)

def focus_ray(eye, fwd):
    hit = bvh.ray_cast(eye, fwd, 100.0)
    return hit[3] if hit[0] is not None else 30.0

scene.frame_start, scene.frame_end = 1, nframes
scene.render.fps = FPS

prev_eye = raw[0][0]
records = []
focus_d = None
for f in range(nframes):
    t = f * dt
    eye, _, lens, _ = raw[f]
    mw = macro_weight(t)
    eye = eye + drift(t, 0.018 * (1 - mw))
    # Macro beats lock onto their subject; everywhere else the target trails (follow-through).
    tgt = tgt_s[f].lerp(raw[f][1], mw)
    speed = (eye - prev_eye).length / dt if f else 0.0
    prev_eye = eye
    # Squash & stretch: lens widens a touch at top speed.
    lens_eff = lens * (1.0 - 0.10 * min(1.0, speed / 4.0))
    fwd = (tgt - eye).normalized()
    q = fwd.to_track_quat("-Z", "Y")
    q = q @ Quaternion((0, 0, 1), math.radians(roll_s[f]))
    cam.location = eye
    cam.rotation_mode = "QUATERNION"
    cam.rotation_quaternion = q
    cam_d.lens = lens_eff
    # Autofocus: ray down the view axis, eased so focus pulls rather than snaps.
    d = focus_ray(eye, fwd)
    focus_d = d if focus_d is None else focus_d + (d - focus_d) * 0.25
    cam_d.dof.focus_distance = focus_d
    cam_d.dof.aperture_fstop = 4.0 + (32.0 - 4.0) * (1 - mw)
    fr = f + 1
    cam.keyframe_insert("location", frame=fr)
    cam.keyframe_insert("rotation_quaternion", frame=fr)
    cam_d.keyframe_insert("lens", frame=fr)
    cam_d.dof.keyframe_insert("aperture_fstop", frame=fr)
    cam_d.dof.keyframe_insert("focus_distance", frame=fr)
    records.append((fr, eye.copy(), speed, lens_eff, mw))

for fc in list(cam.animation_data.action.fcurves if hasattr(cam.animation_data.action, "fcurves") else []):
    for kp in fc.keyframe_points: kp.interpolation = "LINEAR"

# --- Clearance check against all geometry ---
bad, mind, worst = [], 1e9, None
for fr, eye, speed, lens_eff, mw in records:
    loc, nrm, idx, dist = bvh.find_nearest(eye)
    # Count ray hits upward: an odd count means we are inside a closed shell.
    hits, p = 0, eye.copy()
    for _ in range(12):
        h = bvh.ray_cast(p, Vector((0, 0, 1)))
        if h[0] is None: break
        hits += 1
        p = h[0] + Vector((0, 0, 1e-4))
    inside = hits % 2 == 1 and eye.z < 5.2
    if dist < mind: mind, worst = dist, fr
    if dist < 0.30 or inside:
        bad.append({"frame": fr, "dist": round(dist, 3), "inside": inside,
                    "eye": [round(c, 2) for c in eye]})

rep = {"frames": nframes, "min_clearance": round(mind, 3), "worst_frame": worst,
       "max_speed": round(max(r[2] for r in records), 2), "violations": bad[:60],
       "n_violations": len(bad)}
with open(report_path, "w") as fh:
    json.dump(rep, fh, indent=1)

scene.render.use_motion_blur = True
scene.render.motion_blur_shutter = 0.3
bpy.ops.wm.save_as_mainfile(filepath=out_blend, compress=False)
print("BAKED", json.dumps({k: rep[k] for k in ("min_clearance", "worst_frame", "max_speed", "n_violations")}))
