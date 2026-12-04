# Bakes the cut-based showcase (shots.SHOTS) into scene.blend -> out_blend, with clearance check.
# Args: -- out_blend report_json
import bpy, sys, os, json, math, importlib
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shots
importlib.reload(shots)
SHOTS, FPS, DURATION = shots.SHOTS, shots.FPS, shots.DURATION

args = sys.argv[sys.argv.index("--") + 1:]
out_blend, report_path = args[0], args[1]
scene = bpy.context.scene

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

def ease(s):
    # Mostly constant speed (calm, no surge), softened slightly at the ends of each shot.
    return 0.7 * s + 0.3 * (s * s * (3 - 2 * s))

def sample(shot, t):
    name, t0, t1, kind, e0, e1, g0, g1, l0, l1, close = shot
    s = ease((t - t0) / (t1 - t0))
    e0, e1, g0, g1 = map(Vector, (e0, e1, g0, g1))
    tgt = g0.lerp(g1, s)
    if kind == "orbit":
        r0, r1 = (e0 - g0).xy.length, (e1 - g0).xy.length
        a0 = math.atan2(e0.y - g0.y, e0.x - g0.x)
        a1 = math.atan2(e1.y - g0.y, e1.x - g0.x)
        a, r = a0 + (a1 - a0) * s, r0 + (r1 - r0) * s
        eye = Vector((g0.x + r * math.cos(a), g0.y + r * math.sin(a), e0.z + (e1.z - e0.z) * s))
    elif kind == "pan":
        eye = e0.copy()
    else:
        eye = e0.lerp(e1, s)
    return eye, tgt, l0 + (l1 - l0) * s, close

cam_d = bpy.data.cameras.new("showcase")
cam = bpy.data.objects.new("showcase", cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
cam_d.clip_start, cam_d.clip_end, cam_d.sensor_width = 0.02, 200, 36
cam_d.dof.use_dof = True
cam.rotation_mode = "QUATERNION"

nframes = int(round(DURATION * FPS))
scene.frame_start, scene.frame_end, scene.render.fps = 1, nframes, FPS

bad, mind, records = [], 1e9, []
for f in range(nframes):
    t = f / FPS
    # A cut's first frame belongs to the incoming shot (t0 inclusive, t1 exclusive).
    shot = next((s for s in SHOTS if s[1] - 1e-9 <= t < s[2] - 1e-9), SHOTS[-1])
    eye, tgt, lens, close = sample(shot, t)
    fwd = (tgt - eye).normalized()
    cam.location = eye
    cam.rotation_quaternion = fwd.to_track_quat("-Z", "Y")   # level horizon, no roll
    cam_d.lens = lens
    hit = bvh.ray_cast(eye, fwd, 100.0)
    cam_d.dof.focus_distance = hit[3] if hit[0] is not None else 30.0
    cam_d.dof.aperture_fstop = 5.6 if close else 32.0
    fr = f + 1
    for path in ("location", "rotation_quaternion"):
        cam.keyframe_insert(path, frame=fr)
    cam_d.keyframe_insert("lens", frame=fr)
    cam_d.dof.keyframe_insert("focus_distance", frame=fr)
    cam_d.dof.keyframe_insert("aperture_fstop", frame=fr)
    d = bvh.find_nearest(eye)[3]
    mind = min(mind, d)
    if d < 0.4:
        bad.append({"frame": fr, "shot": shot[0], "dist": round(d, 3)})
    records.append((fr, shot[0]))

# Constant keys between frames so cuts are clean (no interpolation across a cut).
ad = cam.animation_data.action
for coll in (getattr(ad, "fcurves", None) or [],):
    for fc in coll:
        for kp in fc.keyframe_points: kp.interpolation = "CONSTANT"

# Cuts + slow moves: no motion blur (it would smear across each cut).
scene.render.use_motion_blur = False

cuts = sorted({int(round(s[1] * FPS)) + 1 for s in SHOTS})
rep = {"frames": nframes, "min_clearance": round(mind, 3), "violations": bad[:40],
       "n_violations": len(bad), "shot_first_frames": cuts}
json.dump(rep, open(report_path, "w"), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=out_blend, compress=False)
print("BAKED", json.dumps({k: rep[k] for k in ("min_clearance", "n_violations", "shot_first_frames")}))
