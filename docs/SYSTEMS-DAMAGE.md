# Systems damage: research and a proposal (2026-11-30, not built)

User (2026-11-30): damage to systems came up before; concerned it gets messy. Asked how Scramble and Nebulous do it.

## Today (checked)
One hit sphere per ship (fighter 12 m, bomber 22 m) and one HP pool (fighter 3, bomber 12; data/ships.js). A hit
subtracts damage (sim.js:386); where it struck isn't recorded.

## Scramble (decompiled + asset dump, scramble_re/dump_damage.py)
- 12-20 named parts per aircraft (engines, ailerons, elevators, rudders, wings, fuselage, tail, fuel tanks, radiators,
  pilot, gunners), each TotalHP / HurtHP, three states: Healthy, Hurt, Destroyed.
- Hit picks the nearest live hit point (0.6-3 m spheres) on the airframe: location decides the part, no dice.
- Effects are data-driven flight modifiers summed each frame: thrust and control-authority scales, constant
  pitch/roll/yaw bias (a damaged plane pulls to one side). Hurt parts wear out under load you choose (engine at
  throttle >= 0.9, surfaces at high stick x speed), and the planning path / ghost shows where a limit would be crossed.
- Cascades: radiator -> engine hurt; fuel tank destroyed -> explodes. Destroyed gunner -> turret stops.
- Death: no HP pool; pilot dead, engine/fuselage/wing/tail destroyed (bail out), or explosion.
- Shown as: part diagram coloured by state, tinted control markers, turn-log lines ("lost left aileron"), smoke and
  art swaps. HP numbers never shown. AI escapes when engines < 55% or controls hurt.

## Nebulous (decompiled)
- Armor texels -> structure boxes -> components (default 100 HP; off below 10; destroyed at 0 by a hit over 15).
- A ray through the hull from the hit point picks the component: location, no dice.
- Component off = its buffs gone; thrust per direction = working thrusters / total, floor 15% (no death spiral).
- In-between states are named debuffs rolled per hit (fire, bent bearing, gyro drift), repair by damage-control teams
  with a cap. Death: all command or all drives/power gone, or crew 0; no hull-HP death.
- For a 3 HP fighter: ray/location picks part, binary on/off parts, thrust floor, named single-stat effects and
  per-system icons scale down. Armor, structure pools, DC teams, crew, timers, per-hit probability curves don't.

## What both do that matters here
Location decides what breaks (no random rolls); a few states, not HP numbers; effects are simple multipliers on
existing stats; the player reads it from the plane's behaviour and a small diagram. Scramble's planning path showing
the effect is the part that fits a planning game best.

## Proposal: "3 systems, 2 states, location-picked" (fighters first)
- HP (3) is a placeholder (user 2026-11-30): keep 3 hits to kill unless systems damage shows a reason to change;
  if a damaged system rarely matters before death, raising HP is the lever. Keep the HP pool as the death rule. Each hit also damages the system nearest where it struck, by the hit
  point in the ship's own axes: **nose = guns**, **tail = main engine**, **middle/sides = RCS + rotation**.
- Each system: OK or DAMAGED (one hit). No destroyed state, no repair, no cascades, no random rolls at first.
- Effects, one stat each, with a floor so nothing becomes unflyable:
  - engine DAMAGED: main thrust max 50%;
  - RCS: **by side** (user 2026-11-30): a hit on the right side damages the right-side thrusters, the ones that push
    you LEFT, so strafe-left (and the rotations those jets help) gets weaker; same for left, top, bottom. Our model
    already has RCS jets per side (main.js makeShipMesh: pl.sx / sxn / vy / vyn);
  - guns DAMAGED: fire rate halved.
- Why it's not messy here: the sim's step reads the multipliers, so your ribbon, ghosts, the AI's predictions,
  previews and replays all show the effect with no extra UI. On the console: a lamp per damaged system in the
  honeycomb and the control's range capped (throttle bar can't go past 50%), the same way Scramble tints controls.
- Replays: system state must be part of the ship state (recorder `s` and replay); old files replay as all-OK.
- First slice: engine only, measured with AI v AI (kill times, how often a damaged ship survives), then the others.
