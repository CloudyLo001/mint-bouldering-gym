import bpy, json, sys
from mathutils import Vector

glb = sys.argv[sys.argv.index("--") + 1]
out = sys.argv[sys.argv.index("--") + 2]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)

objs = []
gmin = Vector((1e9, 1e9, 1e9))
gmax = Vector((-1e9, -1e9, -1e9))
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        objs.append({"name": o.name, "type": o.type})
        continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
    mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    gmin = Vector((min(gmin.x, mn.x), min(gmin.y, mn.y), min(gmin.z, mn.z)))
    gmax = Vector((max(gmax.x, mx.x), max(gmax.y, mx.y), max(gmax.z, mx.z)))
    objs.append({
        "name": o.name,
        "verts": len(o.data.vertices),
        "polys": len(o.data.polygons),
        "mats": [m.name for m in o.data.materials if m],
        "min": [round(v, 2) for v in mn],
        "max": [round(v, 2) for v in mx],
    })

mats = {}
for m in bpy.data.materials:
    info = {}
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                bc = n.inputs["Base Color"]
                info["base"] = [round(c, 3) for c in bc.default_value]
                info["base_tex"] = bool(bc.links)
                info["rough"] = round(n.inputs["Roughness"].default_value, 3)
                info["normal_tex"] = bool(n.inputs["Normal"].links)
        info["images"] = [n.image.name + f" {n.image.size[0]}x{n.image.size[1]}" for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image]
    mats[m.name] = info

res = {
    "n_objects": len(objs),
    "bbox_min": [round(v, 2) for v in gmin],
    "bbox_max": [round(v, 2) for v in gmax],
    "objects": objs,
    "materials": mats,
    "total_polys": sum(o.get("polys", 0) for o in objs),
}
with open(out, "w") as f:
    json.dump(res, f, indent=1)
