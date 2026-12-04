# Builds video/scene.blend: imports the Mint GLB, adds lighting, world and render settings.
import bpy, sys, math
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
glb, out_blend = args[0], args[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=glb)

gym = bpy.data.collections.new("gym")
scene.collection.children.link(gym)
for o in list(scene.collection.objects):
    scene.collection.objects.unlink(o)
    gym.objects.link(o)

# --- World: soft daylight sky ---
world = bpy.data.worlds.new("sky")
scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
out = nt.nodes.new("ShaderNodeOutputWorld")
bg = nt.nodes.new("ShaderNodeBackground")
grad = nt.nodes.new("ShaderNodeValToRGB")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
tc = nt.nodes.new("ShaderNodeTexCoord")
nt.links.new(tc.outputs["Generated"], sep.inputs[0])
nt.links.new(sep.outputs["Z"], grad.inputs["Fac"])
cr = grad.color_ramp
cr.elements[0].position = 0.45
cr.elements[0].color = (0.55, 0.60, 0.66, 1)
cr.elements[1].position = 0.75
cr.elements[1].color = (0.36, 0.52, 0.78, 1)
nt.links.new(grad.outputs["Color"], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 1.1
nt.links.new(bg.outputs[0], out.inputs[0])

lights = bpy.data.collections.new("lights")
scene.collection.children.link(lights)

def add_light(name, kind, loc, rot, energy, color=(1, 1, 1), **kw):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = color
    for k, v in kw.items():
        setattr(ld, k, v)
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = rot
    lights.objects.link(ob)
    return ob

# Warm low sun raking across the faceted walls so every fold reads.
sun = add_light("sun", "SUN", (0, 0, 20), (math.radians(48), math.radians(-28), math.radians(-35)),
                3.2, color=(1.0, 0.93, 0.84), angle=math.radians(2.5))
# Overhead "LED strip" fill: long area lights above the aisle and over each wall run.
for i, (x, y0) in enumerate([(-3.0, 3), (0.2, 3), (3.2, 5), (-5.5, 22)]):
    for j in range(3):
        y = y0 + 3.5 + j * 6.5
        if y > 27: continue
        l = add_light(f"strip_{i}_{j}", "AREA", (x, y, 8.0), (0, 0, 0), 900, color=(0.95, 0.98, 1.0),
                      shape="RECTANGLE", size=0.6, size_y=5.0)
        l.visible_camera = False
# Cool bounce from the open garage door side.
add_light("door_fill", "AREA", (-1.5, 31.5, 3.5), (math.radians(90), 0, math.radians(180)), 1500,
          color=(0.85, 0.92, 1.0), shape="RECTANGLE", size=12, size_y=6).visible_camera = False

# --- Render settings ---
scene.render.engine = "BLENDER_EEVEE"
ee = scene.eevee
for attr, val in [("taa_render_samples", 48), ("use_shadows", True), ("use_raytracing", True),
                  ("ray_tracing_method", "SCREEN"), ("use_fast_gi", True), ("shadow_ray_count", 1),
                  ("shadow_step_count", 6), ("use_volumetric_shadows", False)]:
    if hasattr(ee, attr):
        try: setattr(ee, attr, val)
        except Exception: pass
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.render.fps = 30
scene.render.film_transparent = False
vs = scene.view_settings
vs.view_transform = "AgX"
try: vs.look = "AgX - Medium High Contrast"
except Exception: pass
vs.exposure = 0.0

bpy.ops.wm.save_as_mainfile(filepath=out_blend, compress=False)
print("SAVED", out_blend)
