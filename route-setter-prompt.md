# Build prompt: Route Setter mode for the Mint bouldering gym

Add a **Route Setter** mode to the existing three.js viewer (`index.html`, model `video/model/gym_optimized.glb`). The goal is a planning tool for gym route setters: start from a stripped wall, pick holds from a standardized library, bolt them onto the wall, and save the result as graded boulder problems. Keep the existing Explore mode working unchanged. Vanilla ES modules, no build step; put the new code in `setter.js` and `setter.css`.

## What real gyms do (research this tool should reflect)

- **Reset cycle:** setters work one wall section at a time. They strip every hold, wash them, decide which grades the section needs (gyms aim for a bell curve of grades, most problems in the easy-to-middle range), set, then forerun and adjust before opening.
- **Hardware:** walls are plywood panels with a regular grid of T-nuts (about 20 cm / 8 in apart). Bolt-on holds take one 3/8"-16 (M10) bolt into a T-nut; bigger holds add a set screw so they cannot spin. Small footholds are often screw-ons. Volumes are bolted on first and carry their own T-nuts, so holds can go on volumes too.
- **Rotation is the setter's main tool:** the same hold turned 90° becomes a side-pull or an undercling, so free rotation about the bolt matters.
- **Hold families:** jug, edge, crimp, sloper, pinch, pocket, footholds, plus large macros / skins / rails.
- **Colour and tags:** most modern gyms set one hold colour per problem. Start holds get a start tag (two tags for a two-hand start) that carries the grade; the finish is tagged on the last hold. North American gyms grade boulders on the V scale (VB, V0, V1 ...).
- **Things setters check:** start reachable from the mats, finish near the top, no move too long for shorter climbers, enough feet, problems not tangled into each other.

## The model (already inspected)

- Top-level nodes: `wall_left|right|back`, `vol_*` (121 volumes), `hold_<section>_<name>_<colour>_<id>_<type>` (971 holds), `tape_*`, `chalk_wall`, `volume_tnut_holes`, mats and shell.
- Every hold mesh is authored in a mounting frame: origin at the bolt, **+Y out of the wall**, back face at y = 0. So any existing hold mesh can be reused as a library item. 14 hold types exist in the model.
- Hold materials are `hold_<colour>_urethane_grit|skin` in 11 colours, plus `hold_bolt_hex_steel`. Recolouring a hold means swapping to the same material in another colour.
- Wall T-nut dots are painted in the wall texture: a 6x6 grid per UV tile, at UV fractions (i+0.5)/6, one tile = 1.2 m, so dots are 20 cm apart. Volume T-nuts are real geometry in `volume_tnut_holes`.

## Behaviour

1. **Mode switch** at the top: Explore / Route setter. Entering the setter hides all original holds, tape and wall chalk, leaving bare walls and volumes.
2. **Hold library (left panel):** about 50 standardized holds harvested from the model, a spread of sizes for each type, each with a stable ID, size class (XS-XXL) and rendered thumbnail. Search box plus type filter chips.
3. **Inspect:** right-click a library hold (or a placed hold) and choose Inspect to open a detail panel with a spinning 3D preview, dimensions, grip description, typical use and mounting hardware.
4. **Place:** drag a hold from the library onto the wall (or click it, then click the wall). While carrying a hold, the mount dots light up. The hold snaps to the nearest free mount dot and takes on the angle of that surface, so it sits flush on slabs, overhangs and volume faces alike. `R` / `Shift+R` rotates 15° about the bolt.
5. **Mount points:** derive wall mounts from the texture dot grid via each wall triangle's UVs, and volume mounts from the T-nut geometry. Drop dots buried under a volume or the mats.
6. **No interference:** a placement is refused (shown red, with the reason) if the mount is taken, the hold overlaps another hold, cuts into a wall or volume (for example across a crease), sinks into the mats, or hangs off an edge. The same check applies to moving and rotating.
7. **Colour:** a palette of the 11 gym colours sets the colour for new holds and recolours the selected hold; one click applies a colour to the whole route.
8. **Select and edit:** clicking a hold in the route being set gives it a subtle outline; it can then be dragged to another mount, rotated, recoloured, duplicated or deleted.
9. **Complete route:** a button starts a three-step flow: pick the start hold(s) (one or two), pick the finish hold, choose the V grade and a name. Show a short setter check at the grade step (hold count, start and finish height, longest move, mixed colours). Saved routes show start and finish tags on the wall.
10. **Routes panel (right):** list of routes with colour, grade and hold count, plus a small grade-spread chart. Selecting a route (from the list or by clicking one of its holds) lights up the outline of all its holds and offers Edit and Delete. Edit reopens the route so its holds can be moved, rotated, recoloured, added or removed, then re-completed.
11. **Persistence:** routes are stored in `localStorage` and can be exported as JSON.

## Done means

Verified in the browser preview: empty wall on entry, search and inspect work, a hold dragged from the library snaps to a dot and sits flush on an angled wall, rotation works, an overlapping placement is refused, a route can be completed with start, finish and grade, selecting it outlines all its holds, and editing it lets a hold be moved.
