# Mint bouldering gym + Route Setter

An indoor bouldering gym built with [Mint](https://mint.gg) Modeler, running in the browser with three.js. Every hold on the wall is its own object, so the viewer includes a **Route Setter**: strip the wall, place holds on bolts, rotate and recolour them, mark start/top/grade, and save drafts.

![Gym preview](mint-preview.png)

## Run it

It's a static page. Serve the folder and open it:

```
python -m http.server 5173 --bind 127.0.0.1
```

Then go to http://127.0.0.1:5173.

**Controls**
- Explore: mouse to orbit, WASD to move, arrow keys to turn.
- Route Setter: switch to set mode, drag holds from the library onto the wall. `R` rotates 15°. Click a colour to recolour the selected hold.
- Drafts: start from a blank wall or from the current gym set. The HUD can be hidden.

## What's here

| Path | What |
|---|---|
| `index.html`, `pixel.css` | Gym viewer (three.js), pixel-font HUD |
| `setter.js`, `setter.css` | Route Setter mode |
| `video/model/gym_optimized.glb` | The Mint Modeler gym the viewer loads |
| `bouldering-gym-prompt.md`, `revision-1-prompt.md` | The prompts the gym was built from |
| `route-setter-prompt.md` | Build prompt for the Route Setter |
| `route-setter-*.mp4` | Route Setter promos: 30s and 60s, 16:9 and 9:16 |
| `bouldering-gym-*.mp4` | Gym launch and showcase videos (Blender renders) |
| `video/` | Blender scripts for the gym videos |
| `video/setter_promo/` | Frame-by-frame capture of the real app for the Route Setter promos |

## Rebuilding the Route Setter videos

Needs Python with Playwright, numpy and Pillow, plus ffmpeg.

```
cd video/setter_promo
python capture.py 60 h     # 60s, 16:9 frames  (v = 9:16, 30 = 30s cut)
python music.py
bash encode.sh 60 h
```

`director.js` holds the shot list, cameras and timing. `capture.py` drives the app with `?capture` in the URL and saves each frame; `encode.sh` adds music and sound effects and writes the MP4.

Rendered frames, Blender `.blend` files and the unoptimized model are left out of the repo (several GB). The capture and Blender scripts rebuild them.

## Credits

Gym model: Mint Modeler. Viewer, Route Setter and video pipeline: three.js, Blender, ffmpeg.
