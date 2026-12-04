import sys, os, glob
from PIL import Image
d, shots, outp = sys.argv[1], sys.argv[2].split(","), sys.argv[3]
rows = []
for s in shots:
    fs = sorted(glob.glob(os.path.join(d, f"{s}_*.jpg")))
    if fs: rows.append([Image.open(f) for f in fs])
w0, h0 = rows[0][0].size; sc = 380 / max(w0, h0)
tw, th = int(w0 * sc), int(h0 * sc)
cols = max(len(r) for r in rows)
sheet = Image.new("RGB", (tw * cols, th * len(rows)))
for y, r in enumerate(rows):
    for x, im in enumerate(r): sheet.paste(im.resize((tw, th)), (x * tw, y * th))
sheet.save(outp, quality=88)
