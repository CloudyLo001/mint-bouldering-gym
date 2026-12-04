import bpy, json
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
s = bpy.context.scene; cam = s.camera
out = {}
for fr in (282, 300, 330, 345):
    s.frame_set(fr)
    row = {"eye": [round(c,2) for c in cam.matrix_world.translation]}
    for n in ("hold_L2_prow_red_002_rail","hold_L2_prow_red_004_rail","hold_L2_prow_red_006_rail","hold_L2_prow_red_007_rail"):
        ob = [o for o in bpy.data.objects if o.name.startswith(n)][0]
        c = sum((ob.matrix_world @ Vector(b) for b in ob.bound_box), Vector()) / 8
        p = world_to_camera_view(s, cam, c)
        row[n[13:]] = [round(p.x,2), round(p.y,2), round(p.z,2), [round(v,2) for v in c]]
    out[fr] = row
print("PROJ", json.dumps(out))
