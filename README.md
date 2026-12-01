# Turnfighter

A turn-based space fighter game with full 6DoF Newtonian flight, in the browser (three.js, plain ES modules, no build step).
Each turn you plan every ship in your squadron, commit, and all ships on both sides fly the same 2.3 s at once
in a deterministic sim. Then you plan again.

**▶ Play it: https://joshuajvb.github.io/turnfighter/** (mouse + keyboard; H hides the help box)

Run locally: serve this folder on port 8796 (the Claude preview config `turnfighter` runs
`python -m http.server` here), then open http://localhost:8796.

## Scenarios (`data/scenarios.js`)
- **Instant Action, 3 v 3**: last squadron flying wins.
- **Skirmish, Reinforcements**: the 3 v 3, plus two enemy fighters that jump in partway through.
- **Intercept**: two bombers with a two-fighter escort are crossing the arena; destroy at least half before they get out.
  The bombers defend themselves with flak turrets.
- **Escort**: get at least half of your two bombers across the arena against four enemy fighters.
  Your bombers are flown by the AI; you command the fighters.

The menu also picks the approach (head-on, crossing, merge, bounced, pursuing), the start distance (1000 / 1500 / 2000 m)
and the map (Open space, Asteroid fields, Big rock). Deep link: `?scenario=intercept&approach=crossing&seed=42`
(also `distance=` and `map=`).

## Playing
- **Planning a turn**: stick and pedals set pitch / roll / yaw, plus main, retro and RCS thrusters. The controls hold for
  the whole turn unless you **cut** it: click your ribbon (or the turn bar) to start a new part with new controls.
- **Squadron**: 1-5 / Tab / click to select a ship; click an enemy or F (enemy nearest screen centre) to set its target.
  Set every ship, then Space or Enter commits them all.
- **Kick (burst thruster)**: six switches under RCS strafe (FWD / AFT / UP / DN / L / R) arm a hard 0.5 s push (80 m/s)
  when the part you're editing starts; cut the turn to kick mid-turn. Every fighter has two charges, and a spent one comes
  back after 4 turns. The enemy AI uses them too.
- **Firing**: G pulls the trigger; M switches the ship between SMART (fires only when a round would pass close to the
  target) and FREE (fires the whole part, or inside windows you drag on the fire strip).
- **Other keys**: W/S/A/D/Q/E and Shift/Ctrl move stick, pedals and main throttle (double-tap = full, hold Alt = finer);
  B brake autopilot; X centre stick + pedals; Z zero throttles; U undo; R replay last turn; V camera on ghost / ship;
  C camera follows ship rotation; T look at the target. The in-game help box lists the rest.
- **Planning aids**: ghosts show where every ship ends the turn; dashed "could shoot" lines and red rings show where
  enemy rounds could reach you; flak paths and bursts are shown in amber; caution lamps warn about speed, flak and rocks.
- **After the match**: watch the full-match replay, or **Export match** to a small file. "Load replay" in the menu
  (or dropping a file on the page) re-runs an exported match.

## Code
- `sim.js`: deterministic physics, guns, flak, asteroid collisions, brake autopilot, turn resolution. The ghost
  prediction runs the same step as the real turn.
- `ai_zerog.js`: the enemy fighter pilot. It builds candidate plans from a wanted velocity (approach, then close fight),
  predicts each with the real sim and keeps the best; pilot skill = how many cuts per turn it may use.
  `ai_bomber.js`: the bomber pilot. `ai.js`: shared helpers (aiming, search) used by both.
- `spawn.js` (builds a match: scenario + approach + distance + map + seed, reinforcement waves), `objectives.js` (win / lose).
- `data/`: ships, weapons, scenarios, maps. Ship and weapon numbers live there, not in the sim.
- `tuning.js`: named bomber-defence presets, so an exported match replays with the settings it was played with.
- `matchrec.js` (match file format), `replay.js` (re-runs a match file; works in Node too).
- `main.js` / `index.html`: scene, cockpit, HUD, menu, turn loop. `fx.js`: tracers, flak and hit effects.
- `docs/`: design notes per feature; `STYLE.md` is the UI style guide (what colours, lines and shapes mean).

## Checks and tools
- `test_*.mjs` in the root (e.g. `node test_sim.mjs`) and `checks/` (determinism, replay, AI drills, flak and bomber
  sweeps, map and fight-flow stats) run in Node. `ai_harness.mjs` plays one AI version against another on seeded matches.
- `tools/map_preview.html`: tune asteroid-field layouts. `tools/web_glb.py`: makes the web copy of the asteroid model.
- `playtests/`: exported matches from real games, used for tuning.

## Ideas parked
See [docs/ROADMAP.md](docs/ROADMAP.md).

## Credits and method notes
- Scramble: Battle of Britain was the starting model for the plan → simulate → replay loop, the stick UI, and the
  firing aid. A few values were taken from its game data and are still in use: the 2.3 s turn and 0.02 s physics step
  (`sim.js` `SCRAMBLE`), the fighter roll rate 89.7 °/s (`data/ships.js`), and the bomber turrets started from its turret
  definitions. The stick sprites in `ui/` come from it. The AI, flight model and most systems are our own.
- Nebulous: Fleet Command: the look of the effects; the tracer, flak and explosion textures in `fx/` are from it.
- Asteroids: "Asteroids Pack (rocky version)" by SebastianSosnowski, CC-BY 4.0 (see `models/CREDITS.md`).
