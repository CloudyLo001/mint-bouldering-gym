# Renders a few look-at stills from scene.blend. Args: outdir res_pct then "name:ex,ey,ez:tx,ty,tz:lens" ...
import bpy, sys, time
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
outdir, pct = args[0], int(args[1])
scene = bpy.context.scene
scene.render.resolution_percentage = pct
import os
if os.environ.get("SAMPLES"): scene.eevee.taa_render_samples = int(os.environ["SAMPLES"])
if os.environ.get("RT"): scene.eevee.use_raytracing = os.environ["RT"] == "1"

cam_d = bpy.data.cameras.new("probe")
cam = bpy.data.objects.new("probe", cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
cam_d.clip_start = 0.02

for spec in args[2:]:
    name, eye, tgt, lens = spec.split(":")
    eye = Vector(map(float, eye.split(",")))
    tgt = Vector(map(float, tgt.split(",")))
    cam.location = eye
    cam.rotation_euler = (tgt - eye).to_track_quat("-Z", "Y").to_euler()
    cam_d.lens = float(lens)
    scene.render.filepath = f"{outdir}/{name}.png"
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {name} in {time.time() - t:.1f}s")
