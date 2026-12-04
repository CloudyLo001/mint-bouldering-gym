# Final render settings, applied before -f/-a on the command line. Env: SAMPLES, PCT
import bpy, os
s = bpy.context.scene
s.render.engine = "BLENDER_EEVEE"
s.eevee.taa_render_samples = int(os.environ.get("SAMPLES", "16"))
s.eevee.use_raytracing = False
s.render.use_motion_blur = os.environ.get("MBLUR", "1") == "1"
s.render.motion_blur_shutter = 0.3
s.render.resolution_x, s.render.resolution_y = 1920, 1080
s.render.resolution_percentage = int(os.environ.get("PCT", "100"))
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"
s.render.use_overwrite = os.environ.get("OVERWRITE", "0") == "1"
s.render.use_placeholder = True
