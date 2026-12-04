# 20-second showcase edit: separate shots, each one simple, slow camera move, hard cuts on the beat.
# Music: lo-fi take (audio/calmA.mp3, offset 2.5 s) via encode_showcase.sh; its ending lands at 20 s.
#
# Shot types:
#   "move"  : eye and look-target each travel in a straight line (dolly / truck / crane / push-in)
#   "pan"   : eye fixed, look-target sweeps (pan / tilt rotation)
#   "orbit" : eye arcs around a fixed target at constant radius (slow rotation around a feature)
# Fields: name, start_s, end_s, type, eye0, eye1, tgt0, tgt1, lens0, lens1, close (shallow DOF)

FPS = 30
DURATION = 20.0

SHOTS = [
    # Quiet intro: wide establishing push-in over the front of the gym.
    ("establish", 0.0, 2.0, "move", (5.0, -6.0, 8.0), (4.3, -4.8, 7.3),
     (-0.6, 12.0, 1.4), (-0.6, 12.0, 1.5), 24, 24, False),
    # Drop: eye-level dolly down the aisle between the two wall runs.
    ("aisle_dolly", 2.0, 5.0, "move", (0.5, 0.8, 1.7), (0.5, 2.6, 1.75),
     (0.1, 14.0, 2.3), (0.1, 15.0, 2.3), 22, 22, False),
    # Close: truck sideways along the 27-degree overhang, ~1.7 m off the holds.
    ("overhang_truck", 5.0, 7.0, "move", (-1.3, 3.5, 2.0), (-1.3, 4.45, 2.05),
     (-3.0, 3.7, 2.35), (-3.0, 4.65, 2.4), 30, 30, True),
    # Medium: slow orbit round the prow ridge.
    ("prow_orbit", 7.0, 10.0, "orbit", (0.68, 6.79, 1.9), (0.76, 10.7, 2.2),
     (-2.3, 8.8, 2.7), (-2.3, 8.8, 2.7), 26, 26, False),
    # Second drop, close: gentle push-in on the pink macro holds (grit texture, bolts, chalk).
    ("pink_macro", 10.0, 12.0, "move", (1.15, 11.3, 2.85), (1.3, 11.55, 2.95),
     (2.5, 11.85, 3.2), (2.5, 12.0, 3.28), 36, 40, True),
    # Rotation: tilt up from the mats into the 45-degree cave.
    ("cave_tilt", 12.0, 14.0, "pan", (0.6, 12.9, 1.35), (0.6, 12.9, 1.35),
     (-2.6, 12.9, 0.9), (-3.0, 13.0, 4.0), 20, 20, False),
    # Medium-wide pan across the right wall's arete and overhang.
    ("arete_pan", 14.0, 16.0, "pan", (-0.7, 14.2, 1.6), (-0.7, 14.2, 1.6),
     (2.8, 14.8, 2.3), (2.8, 18.6, 2.6), 24, 24, False),
    # Truck along the back wall in the corridor.
    ("backwall_truck", 16.0, 18.0, "move", (-7.5, 24.3, 1.9), (-5.1, 24.3, 1.95),
     (-7.2, 27.0, 2.6), (-4.8, 27.0, 2.65), 24, 24, False),
    # Big hit: final wide, slow rise and pull-back looking down the whole run of walls.
    ("hero", 18.0, 20.0, "move", (0.8, 26.3, 5.8), (0.9, 27.3, 6.4),
     (0.3, 12.2, 2.0), (0.3, 12.0, 2.0), 23, 23, False),
]
