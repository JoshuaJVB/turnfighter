# Turnfighter — 6DoF turn-planning proof of concept

Scramble: Battle of Britain's plan → simulate → replay loop, with Newtonian 6DoF ship physics instead of aircraft physics.

**▶ Play it in the browser: https://joshuajvb.github.io/turnfighter/** (mouse + keyboard; press H to hide the help box)

Run locally: Claude preview config `turnfighter` (python http.server on 127.0.0.1:8796 serving this folder), then open http://localhost:8796.

## Files
- `data/ships.js`, `data/weapons.js`, `data/scenarios.js` — ship types (thrust, rotation, HP, size, weapon mounts), weapon types,
  and scenarios (who spawns where). The sim and the game read these; nothing ship-specific is hard-coded any more.
- `spawn.js` — builds a match: scenario + approach (head-on / crossing / merge / bounced / pursuing) + distance + seed,
  turned to a random 3D orientation. `objectives.js` — win / lose per scenario. Links: `?scenario=intercept&approach=crossing&seed=42`.
- `checks/` — baseline logs; after a refactor, `node test_ai.mjs` / `node test_sim.mjs` must still match them.
- `sim.js` — deterministic physics, ghost prediction, guns, turn resolution. The ghost runs the same `step()` as the real turn
  (same idea as Scramble `Aircraft.PredictFlightpath`, Aircraft.cs:2516).
- `ai.js` — enemy: tries ~170 candidate control sets, predicts each with the real sim, picks the best
  (same idea as Scramble AIManager.cs:1080). Assumes the player repeats last turn's controls.
- `main.js` / `index.html` — scene, cockpit controls, camera, HUD, turn loop.
- `test_sim.mjs`, `test_ai.mjs` — `node test_sim.mjs` prints the physics checks.

## Numbers
From Scramble's game data (UnityPy + generated type trees, see claude/scramble_re/dump3.py):
- turn = 2.3 s simulated (`_defaultMatchRules.TurnSimTime`), 0.02 s step → 115 frames
- arena radius 1500 m (`BoundsRadius`)
- control lag time constants: throttles 0.2 s (`SpitfireAerodynamics.ControlInputTimeConstants`); stick / pedals were 1.0 s there, now 0.5 s (user, 2026-11-28)
- roll rate 89.7 °/s (Spitfire `MaxRollRateVsSpeed` peak)
- colours from `StreamingAssets/Config/Palette*.txt` and `FlightPathConfig.txt`

Placeholders with no source (tune in `sim.js` `SHIP` / `GUN`): main 30 m/s², retro 100% of main (30), RCS 75% of main (22.5) — ratios set by the user 2026-11-28 (earlier 80% / 55%), `measure_momentum.mjs` prints what one turn of each buys; pitch 90 °/s, yaw 90 °/s (user 2026-11-28, was 45 / 30; matches roll),
3 HP, hit sphere 12 m, guns 1000 m/s at 8 rounds/s.

## Stick (copy of Scramble's default "Cross of Control")
From level0 `ControlSurfaces_v4` (TwinAxisMap + ControlSurfacesMouseInput; dump in claude/scramble_re/stick_ui):
square box (user preference) with the plus-shaped track; dot rides only the horizontal arm (roll here; "turn" in Scramble), ring rides only the vertical arm
(pitch; Scramble's CLIMB is at the bottom). Press on the cross and drag: relative, delta / (half screen) x 5, x 1 with
the camera on the ghost. Black ticks = last turn's values (widened from Scramble's 4 px so they read at this size).
W/S/A/D: 0.03 per frame held (Scramble controllerSensitivity). Sprites copied from the game into ui/.
Not copied: per-turn control limits (Scramble's are full range unless pilot traits / stress reduce them), and the
turn -> roll + yaw blend (Scramble's horizontal axis banks the plane; ours is plain roll, yaw is on the pedals).

## Firing aid (copy of Scramble FiringAid.cs, values from level0)
Planning + guns ON only. Solid orange gun line (500 m) from the moving ghost, dashed one from the end-of-turn ghost.
Three camera-facing rings (5 / 10 / 15 m, 0.8 m thick) at the enemy's lead point for the moving ghost's moment;
aim error = perpendicular miss distance (EngagementDefinition.AimingError). The smallest ring the error fits in
turns green (0.05, 0.75, 0.01) and spins at 6 Hz; the rest stay orange (1.06, 0.58, 0).

## Camera
Free by default: follows the ship's position, never its rotation (C turns rotation-follow back on).

## Squadrons (3v3, Scramble-style)
Every ship of yours gets its own orders; one commit runs them all. Select with 1/2/3, Tab, a click on the ship or its
roster row (Scramble: click, cycle, direct keys 1-4). Target: click an enemy (ship or roster row) or F = enemy nearest the
centre of the view (Scramble's boresight rule, SelectionTargettingController.GetEnemyAnglesList). Default target = nearest.
Roster flags "no new orders" (Scramble AircraftHasInteractedWarning; widened from stick + pedals to every control).
Enemies: ai.js planShip per ship, keeps its target, avoids every hostile gun line and spaces out from wingmen.
No friendly fire. Single-ship version kept as main.single-ship.bak.js.

## Effects, asteroids, replay (slice 2, steps 4 + 6)
- `fx.js`: NFC-style tracers / flak capsules / flak bursts / hit sparks from Nebulous textures (fx/).
- Asteroids: `models/asteroids_rocky.glb` (Sosnowski pack, CC-BY, see models/CREDITS.md; web copy by tools/web_glb.py),
  clusters placed per match by spawn.js, drawn as InstancedMesh per rock shape. In the physics (sim.js `setRocks`):
  ships bounce and take 1 + impact speed / 30 damage, rounds stop, flak bursts, turrets need line of sight, the ghost
  predicts impacts (warning on screen), the AI avoids them. Menu toggle "Asteroid cover"; link `rocks=0`.
- Full-match replay from the result screen; click any control readout to type an exact value.
- index.html gives our own modules a fresh `?v=` per page load so a browser never mixes old and new files.

## Not in it
Asteroid collision, fuel / heat, sensors / fog of war, friendly fire, sound, confirm-before-commit screen.
