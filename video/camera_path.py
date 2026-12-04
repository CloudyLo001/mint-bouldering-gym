# Drone fly-through choreography for the bouldering gym launch video.
# Each key pose: (time_s, eye, look_target, lens_mm, roll_deg, macro)
# Blender world space, Z up. Mats top at z=0.42. Aisle centre x≈0.4 (nothing overhead).
# Left faces look +X (L1 y3-7, prow y8-9.5 juts to x≈-1.9, cave y11-14, dihedral y15-18, slab y19-22).
# Right faces look -X (R6 y5-9, R7 twist y10-14, R8 arete y14-18, R9 y18-21).
# Back wall face at y≈27 looks -Y (x -8.8..-2.5); open corridor y 23-27 in front of it.
#
# Disney's 12 principles, applied to a camera:
#  - Anticipation: a small ease-back/rise before each big move (0-1.0s, 9.4s, 17.8s, 26.6s).
#  - Slow in / slow out: zero-velocity start/end, near-hover on the macro beats.
#  - Arcs: positions are a time-aware Catmull-Rom (Hermite) spline; prow and back wall are orbited.
#  - Follow-through & overlapping action: look target trails the body on a spring; roll overshoots.
#  - Timing: fast transit (~3-4 m/s) against slow 0.1 m/s macro slides.
#  - Staging: one hero per beat (reveal, prow, grit macro, cave, arete, slab, back wall, hero).
#  - Exaggeration: low swoops 1.2 m over the mats, speed ramps.
#  - Squash & stretch: lens widens at top speed, tightens for the macros.
#  - Secondary action: subtle drone micro-drift, bank into turns.
#  - Straight-ahead vs pose-to-pose: pose-to-pose keys, spline-solved in between.
#  - Solid drawing / appeal: level horizon on detail, thirds framing, shallow DOF on macros.

KEYS = [
    # 1. Establishing reveal over the front edge: anticipation drift back + up, then commit.
    (0.0,  (5.8, -6.4, 8.8),    (-0.6, 12.0, 1.4),   24, 0.0, False),
    (1.0,  (6.1, -7.0, 9.2),    (-0.6, 12.0, 1.5),   24, 0.0, False),
    (3.4,  (2.6, -1.2, 4.6),    (-0.6, 9.0, 2.0),    22, -3.0, False),
    # 2. Swoop low into the aisle mouth, bank toward the overhang + prow.
    (5.2,  (0.9, 2.4, 1.55),    (-1.6, 9.0, 2.6),    20, -5.0, False),
    (6.8,  (0.5, 5.2, 1.35),    (-2.0, 8.8, 3.0),    21, 2.0, False),
    # 3. Prow reveal: arc out and around the ridge, ending framed on its red rails.
    (8.2,  (0.7, 7.2, 1.9),     (-2.1, 8.6, 3.1),    26, 0.5, False),
    # 4. Grit macro: slow crane up the column of red rails on the prow (~1.2 m off the holds).
    (9.4,  (-1.3, 7.85, 2.55),  (-2.56, 8.29, 2.68), 40, 0.0, True),
    (11.6, (-1.15, 8.05, 3.45), (-2.3, 8.29, 3.62),  44, 0.0, True),
    # 5. Pull out (follow-through) and turn to the right wall's pink macros.
    (12.8, (0.1, 9.9, 2.4),     (2.6, 11.6, 3.1),    34, 1.5, False),
    # 6. Second macro: pink slopers on the twisting overhang, slow rise.
    (14.0, (1.2, 11.3, 2.85),   (2.5, 11.85, 3.2),   38, 0.0, True),
    (16.0, (1.25, 11.95, 3.1),  (2.45, 12.3, 3.45),  42, 0.0, True),
    # 7. Whip back across the aisle to look up into the cave.
    (17.2, (0.6, 12.6, 1.7),    (-3.0, 12.8, 3.6),   20, -2.0, False),
    (17.8, (0.7, 13.2, 1.45),   (-3.0, 13.3, 3.4),   19, -1.0, False),   # anticipation dip
    # 8. Accelerate down the aisle past the dihedral, arete and slab.
    (19.6, (0.4, 16.4, 1.9),    (-2.0, 20.4, 2.6),   21, -3.5, False),
    (21.6, (0.1, 20.4, 2.5),    (-3.0, 24.4, 2.4),   22, -2.5, False),
    # 9. Slip around the end of the left wall into the corridor; arc across the back wall.
    (23.4, (-2.3, 24.2, 2.1),   (-5.0, 27.0, 2.6),   24, 0.0, False),
    (25.4, (-5.6, 24.4, 2.0),   (-6.4, 27.0, 2.8),   26, 1.0, False),
    (26.6, (-7.2, 24.6, 2.1),   (-5.6, 27.0, 2.9),   26, 0.5, False),    # anticipation: settle
    # 10. Hero: rise in front of the back wall, swing over the aisle end and look down the
    #     whole run of walls; overshoot slightly, then settle on the final frame.
    (27.7, (-3.8, 25.0, 6.0),   (-1.8, 27.2, 3.6),   22, -3.0, False),   # crane up, eyes on back wall
    (29.0, (1.0, 27.4, 6.9),    (0.3, 12.0, 2.0),    22, 0.0, False),
    (30.0, (0.8, 27.1, 6.5),    (0.3, 12.2, 2.0),    23, 0.0, False),
]

FPS = 30
DURATION = 30.0
