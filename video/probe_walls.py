# Raycasts across the aisle to map where the climbing faces are. Args: -- out_json
import bpy, sys, json
from mathutils import Vector
from mathutils.bvhtree import BVHTree

out = sys.argv[sys.argv.index("--") + 1]
dg = bpy.context.evaluated_depsgraph_get()
verts, polys = [], []
for o in bpy.data.collections["gym"].all_objects:
    if o.type != "MESH": continue
    me = o.evaluated_get(dg).to_mesh()
    b = len(verts)
    verts.extend(o.matrix_world @ v.co for v in me.vertices)
    polys.extend([b + i for i in p.vertices] for p in me.polygons)
bvh = BVHTree.FromPolygons(verts, polys)

rows = []
for y10 in range(0, 300, 10):
    y = y10 / 10
    row = {"y": y}
    for z in (1.0, 2.0, 3.0, 4.0):
        o = Vector((0.4, y, z))
        l = bvh.ray_cast(o, Vector((-1, 0, 0)), 20)
        r = bvh.ray_cast(o, Vector((1, 0, 0)), 20)
        row[f"L{z:.0f}"] = round(l[0].x, 2) if l[0] else None
        row[f"R{z:.0f}"] = round(r[0].x, 2) if r[0] else None
    # Height clear above aisle point
    u = bvh.ray_cast(Vector((0.4, y, 0.5)), Vector((0, 0, 1)), 20)
    row["up"] = round(u[0].z, 2) if u[0] else None
    rows.append(row)
json.dump(rows, open(out, "w"), indent=0)
