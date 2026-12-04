import bpy, sys, json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
dg = bpy.context.evaluated_depsgraph_get()
verts, polys = [], []
for o in bpy.data.collections["gym"].all_objects:
    if o.type != "MESH": continue
    me = o.evaluated_get(dg).to_mesh(); b = len(verts)
    verts.extend(o.matrix_world @ v.co for v in me.vertices)
    polys.extend([b + i for i in p.vertices] for p in me.polygons)
bvh = BVHTree.FromPolygons(verts, polys)
res = []
for x in (-8.0, -6.5, -5.0, -3.5, -2.8):
    for z in (1.0, 2.5, 4.0):
        h = bvh.ray_cast(Vector((x, 24.5, z)), Vector((0, 1, 0)), 10)
        h2 = bvh.ray_cast(Vector((x, 24.5, z)), Vector((0, -1, 0)), 10)
        res.append([x, z, round(h[0].y, 2) if h[0] else None, [round(c, 2) for c in h[1]] if h[0] else None, round(h2[0].y, 2) if h2[0] else None])
print("BACK", json.dumps(res))
