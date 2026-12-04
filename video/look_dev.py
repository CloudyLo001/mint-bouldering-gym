# Look tweaks applied on top of scene.blend: black vinyl mats, richer wall blue, clean sky, grade.
import bpy

scene = bpy.context.scene

def tint_basecolor(mat_name, mult, sat=None):
    m = bpy.data.materials.get(mat_name)
    if not m: return
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf or not bsdf.inputs["Base Color"].links: return
    link = bsdf.inputs["Base Color"].links[0]
    src = link.from_socket
    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    hsv.inputs["Value"].default_value = mult
    if sat is not None: hsv.inputs["Saturation"].default_value = sat
    nt.links.remove(link)
    nt.links.new(src, hsv.inputs["Color"])
    nt.links.new(hsv.outputs["Color"], bsdf.inputs["Base Color"])

# Mats: charcoal-black vinyl like the reference.
tint_basecolor("mat_vinyl", 0.22, 0.6)
# Concrete border and perimeter walls slightly darker so the blue walls pop.
tint_basecolor("shell_concrete", 0.55)
tint_basecolor("shell_wall_paint", 0.85)
# Walls: deeper, more saturated teal-blue.
for n in ("wm_wall_paint", "wm_wall_paint_light", "wm_wall_paint_dark", "wm_wall_chalky"):
    tint_basecolor(n, 0.72, 1.35)
for n in ("wm_vol_blue", "wm_vol_deepblue", "wm_vol_greyblue", "wm_vol_greyblue_tex"):
    tint_basecolor(n, 0.85, 1.2)
# Wall backs and tops: charcoal painted plywood, so the blue climbing faces carry the frame.
tint_basecolor("wm_wall_back", 0.28, 0.3)
m = bpy.data.materials.get("wm_wall_back")
if m:
    b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if b and not b.inputs["Base Color"].links:
        b.inputs["Base Color"].default_value = (0.05, 0.055, 0.06, 1)
# Chalk decals on the mats read as litter at 100%: soften them.
m = bpy.data.materials.get("mat_chalk_decal")
if m:
    bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf and "Alpha" in bsdf.inputs and bsdf.inputs["Alpha"].links:
        nt = m.node_tree
        link = bsdf.inputs["Alpha"].links[0]
        src = link.from_socket
        mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 0.45
        nt.links.remove(link)
        nt.links.new(src, mul.inputs[0]); nt.links.new(mul.outputs[0], bsdf.inputs["Alpha"])

# Sky: camera sees a bright clean gradient; lighting uses a softer neutral sky.
w = scene.world
nt = w.node_tree
nt.nodes.clear()
out = nt.nodes.new("ShaderNodeOutputWorld")
tc = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
mr = nt.nodes.new("ShaderNodeMapRange")
mr.inputs["From Min"].default_value = -0.05
mr.inputs["From Max"].default_value = 0.7
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = (0.70, 0.82, 1.0, 1)
ramp.color_ramp.elements[1].color = (0.08, 0.30, 0.85, 1)
geo = nt.nodes.new("ShaderNodeNewGeometry")
nt.links.new(geo.outputs["Incoming"], sep.inputs[0])
mr.inputs["From Min"].default_value = 0.05    # Incoming points back toward the camera: -Z is up
mr.inputs["From Max"].default_value = -0.8
nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
bg_cam = nt.nodes.new("ShaderNodeBackground")
bg_cam.inputs["Strength"].default_value = 1.5
nt.links.new(ramp.outputs["Color"], bg_cam.inputs["Color"])
bg_light = nt.nodes.new("ShaderNodeBackground")
bg_light.inputs["Color"].default_value = (0.62, 0.68, 0.76, 1)
bg_light.inputs["Strength"].default_value = 0.9
lp = nt.nodes.new("ShaderNodeLightPath")
mix = nt.nodes.new("ShaderNodeMixShader")
nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
nt.links.new(bg_light.outputs[0], mix.inputs[1])
nt.links.new(bg_cam.outputs[0], mix.inputs[2])
nt.links.new(mix.outputs[0], out.inputs["Surface"])

# Light balance: a bit more sun contrast for the folds.
sun = bpy.data.objects.get("sun")
if sun: sun.data.energy = 3.8
# Only the sun casts shadows; the overhead strips and door bounce are soft fill.
for ob in bpy.data.objects:
    if ob.type == "LIGHT" and ob.name != "sun":
        ob.data.use_shadow = False

vs = scene.view_settings
vs.view_transform = "AgX"
try: vs.look = "AgX - Punchy"
except Exception: pass
vs.exposure = -0.15
