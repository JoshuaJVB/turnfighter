# Slice 2 — ships, weapons, scenarios, asteroid cover

Status: APPROVED 2026-11-28. Steps 1-3 DONE and play-tested by the user (happy; flak is deadly but beatable by
maneuvering). Also done since: range-set flak fuse, shotgun pellets fly on, continuous pedals, RCS T-handle. Step 5 DONE 2026-11-28 (picker + 3D approach spawns + Intercept / Escort objectives), pushed. Steps 4 + 6 DONE 2026-11-28, plus typed control values and full-match replay. Slice 2 complete.
Decisions taken with the user's approval of the plan: flak aims Scramble-style (where you are now); asteroid hits = heavy damage.
Change from the plan, measured: Scramble's aft-only turret arcs and 5-10 deg/s slew never got a shot at 6DoF fighters
(sweep_turrets.mjs: 7 shells, 0 damage per intercept), so bomber turrets cover full hemispheres at Scramble's rates x4.

## Sources (read this session)
- Scramble scenarios: `ScenarioDefinition.cs` (sections of plane slots, objectives, randomisation),
  `SQLApproachType` = HeadOn / Crossing / Merge / Bounced / Pursuing, objective types Attrition /
  KillBombers / DefendBombers / InterceptBombers / EscortBombers / Survive.
- Scramble bomber turrets (`Turret.cs`, values from game data): target the nearest enemy, slew 5–10 °/s
  per axis inside fixed arcs (±40…±100° az, 0…80° el), fire when aim error < 10° (one turret 1°), aim at
  where the target IS (no lead), two of three slow almost to a stop while firing.
- Scramble guns: one simulated projectile drawn as a ±1° tracer cluster; hit spheres grow to 3× by 300 m;
  damage halves every 500 m (code defaults, scene values not checked).
- NFC (claude/nebulous_re): PD = visual-only tracer stream (RPS 15, velocity 30, lifetime 2 s, tracer length 10,
  0.4° angle, "kill sphere" where it hits); 50 mm flak shell 65 u/s, 3.08 s, ends in "Flak Burst"
  (capsule tracer + explosion/fire spritesheets, ~1,000 trailing sparks). Textures exported in samples/.
- Asteroids: SpaceGame's Sosnowski packs (CC-BY, credit lines in their PROVENANCE.md), 10 rock shapes each,
  1.5k–3.4k triangles, but 40–52 MB because of 4k textures.

## Steps, each with its check
1. **Data-driven ships and weapons.** `data/weapons.js`, `data/ships.js`, `data/scenarios.js`. A ship = thrust,
   rotation, HP, size, look, list of weapon mounts (fixed or turret, with Scramble-style arcs and slew).
   Rebuild today's 3v3 on top of it. HP becomes a number, not 3 hits.
   *Check:* the seeded AI-vs-AI 3v3 gives the same per-turn log as before the refactor (same hits, same turns).
2. **Weapons in the sim.** Gun (today's), shotgun (N pellets in a cone, short range, damage per pellet),
   flak (shell with a fuse that bursts near a target or at a set range, damage falls off with distance from
   the burst). Turrets slew within arcs at their rate and fire under an aim-error threshold.
   Seeded randomness so a turn replays identically.
   *Check (Node, logged numbers):* pellet cone angle, flak damage vs distance, turret never exceeds its slew
   rate or leaves its arcs, ghost-vs-real still 0.
3. **Bomber + escorts.** Bomber ship: slow, tough, low rotation, 2–3 flak turrets (top, bottom, tail);
   flies a set course to an exit point. Lead fighter (A1) gets the shotgun.
   *Check:* bomber reaches its exit if left alone; turrets engage a fighter only inside their arcs (logged).
4. **Effects, NFC style.** Flak tracers + bursts and pellet tracers built from the exported NFC textures
   (capsule tracer, fire + explosion spritesheets).
   *Check:* screenshots in the browser.
5. **Scenarios + 3D spawns.** Scramble's five approach types in 3D (any bearing, any elevation, any roll),
   advantage and distance dials, random each match. Scenarios: Instant Action 3v3, Intercept (stop the
   bombers escaping), Escort (keep yours alive). Win/lose from Scramble's objective rules. Plain picker screen.
   *Check:* each scenario run AI-vs-AI to a result; spawns differ per seed (logged).
6. **Asteroid cover.** Web copy of the rock pack (textures down to 1k, a few MB), one InstancedMesh per rock
   shape, clusters placed per scenario. Bullets and flak stop on rocks; ships hitting rocks (rule to decide);
   the ghost shows a predicted collision; the AI avoids rocks.
   *Check:* a shot through a rock is blocked (logged); the ghost marks the impact point.

The user plays after steps 3, 5 and 6 (each changes what they see) before the next one starts.

## Decisions needed from the user
- Flak aim: Scramble's "aim where you are now" (dodgeable by moving) or lead (deadlier)?
- Hitting an asteroid: destroyed, heavy damage, or bounce?

## Later, not this slice
Missiles and countermeasures; capital ships (carriers, cruisers) with NFC-style kinetic PD; squadron AI redesign.
The weapon/turret data model above is meant to carry PD turrets too (fast slew, target missiles or fighters).
