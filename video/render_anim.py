# Renders a frame range of scene_cam.blend. Env: ENGINE (EEVEE|WORKBENCH), PCT, SAMPLES, START, END, STEP, OUT, MBLUR
import bpy, os, time

scene = bpy.context.scene
env = os.environ.get
if env("ENGINE") == "WORKBENCH":
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.render.use_motion_blur = False
else:
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = int(env("SAMPLES", "16"))
    scene.eevee.use_raytracing = env("RT", "0") == "1"
    scene.render.use_motion_blur = env("MBLUR", "1") == "1"
scene.render.resolution_percentage = int(env("PCT", "100"))
scene.frame_start = int(env("START", "1"))
scene.frame_end = int(env("END", str(scene.frame_end)))
scene.frame_step = int(env("STEP", "1"))
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.filepath = env("OUT")
scene.render.use_overwrite = env("OVERWRITE", "0") == "1"
scene.render.use_placeholder = True

t = time.time()
bpy.ops.render.render(animation=True)
print(f"ANIM_DONE {scene.frame_start}-{scene.frame_end} step {scene.frame_step} in {time.time() - t:.1f}s")
