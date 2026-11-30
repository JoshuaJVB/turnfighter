# Gun range and spread: research and recommendation (2026-11-30)

User (2026-11-30): in space there's no reason for rounds to vanish at a max range; maybe an *effective* range from
spread and dodging. Leaning A (cleanup that isn't a visible range) + C (some spread), tighter than 5 km. Wants to know
how other games do it, Scramble's spread, real-world dispersion measures. Nothing built yet.

## Today (checked in code)
- Gun `life: 1.6` s at 1000 m/s, so rounds vanish at ~1.6 km (data/weapons.js). Shotgun 4 s (3.6 km), cone 3°.
  Flak `life` is a fuse self-destruct (keep).
- `life` also decides "in range" for the AI (`leadPoint` returns null past it, ai_zerog.js:83), the scope and
  could-shoot lines (main.js:925, :447). The gun has zero spread.

## How others do it
- **Cleanup.** No shipped game found that keeps unguided rounds forever. Almost all use a hidden lifetime, range =
  speed x lifetime: FreeSpace 2 (`$Lifetime`, e.g. 900 m), Endless Sky (`lifetime`), Unreal `InitialLifeSpan`;
  NFC `_maxFlightTime` (field default 30 s, 50 mm flak 3.08 s; local decompile); KSP BDArmory TTL = max targeting
  range / velocity x 1.1 ("time rather than distance"). Backstops: world bounds / KillZ, off-screen clip (bullet
  hell), pools. One player suggestion (CoaDE forum) of "despawn after clearing potential targets": unconfirmed.
  Rule must be a pure function of sim state (ticks / positions) for replays.
- **Scramble** (our reference, values dumped from its data files, scramble_re/dump_projectiles.py):
  bullets `Lifetime 2.0` s (it does vanish rounds); the 3° spread (`BulletClusterSchema`) is on the **drawn tracers
  only**, the simulated round flies straight; hits get **easier** with range: the hit sphere grows from x1 at the
  muzzle to x5.75 by 180 m (`Damage_ComponentSphereScale 4.75`, curve 0 at 0 m -> 1 at 180 m). Spread is faked as
  a bigger chance to hit, not a smaller one.
- **Real guns** state dispersion in mils (1 mil = 1 m per 1000 m) as the diameter holding 75-80% of rounds:
  M61 8 mil (0.46°), GAU-8 5 mil, .50 cal 4 mil (75%), Hispano 3 mil, ADEN < 2 mil. At 800 m that is a 2-6 m
  circle. Our fighter's 12 m hit radius is 0.86° at 800 m: **real-gun spread would almost never decide a hit here.**
- **Games:** sims use real small cones (DCS 80% circle, IL-2 ~0.7-0.95 mil); space games mostly don't use spread for
  range: Star Citizen ballistic cannons 0°, X4 / CoaDE range from speed x lifetime and dodging; big cones only on
  deliberately inaccurate weapons (Elite fragment cannon 5°, SC scattergun 4°). Elite multi-cannon +0.5° jitter.
- **Design writing:** random spread that turns a perfect aim into a miss reads as unfair (Halo Reach bloom debate;
  "Bullet Bloom: an FPS tragedy"); CS:GO moved shotguns to fixed patterns so they can be aimed; XCOM seeds its rolls
  so results are repeatable. Nothing found specific to "flying the vehicle is already the aim".

## Our numbers (measured, checks/bullet_life_cost.mjs, AI v AI, 6 matches each)
| gun life | rounds in flight median / max | busy turn resolve median / max |
|---|---|---|
| 1.6 s (today) | 100 / 130 | 4.5 / 8.1 ms |
| 4 s | 148 / 215 | 6.0 / 9.1 ms |
| 8 s | 226 / 334 | 8.8 / 14.4 ms |
Cost scales with rounds in flight. The preview runs resolveTurn twice per edit, so this is the number to watch.

Hit radius vs spread (12 m fighter): 250 m = 2.75°, 500 m = 1.37°, 800 m = 0.86°, 1500 m = 0.46°.

## Recommendation
1. **Cleanup by "nobody is near", not by range.** Remove a round when it's more than D from every ship (both teams),
   plus a long tick-based backstop (e.g. 10 s). A round never vanishes anywhere a ship (or your camera, which sits on
   your ships) could see it hit; it only goes where nobody is. Deterministic (positions only). Start D = 2 km,
   measure rounds in flight and turn time against the table above.
2. **Decouple "effective range" from cleanup.** One number per weapon (`effective`, m) for the AI's lead / fire
   decisions and how far the scope and could-shoot lines trace. Tunable on its own.
3. **Spread: small, seeded, as a cone like the shotgun's.** Real-gun size (~0.25°) changes almost nothing at our hit
   radius; ~0.5-0.6° half-angle starts to matter past ~800 m and stays small inside 500 m. Seeded per shot (the sim
   already seeds shotgun pellets from the shot counter), so previews, replays and the scope agree. Sweep 0 / 0.3 /
   0.6° with AI v AI and report hit rate per range band before picking. The scope's dashed ring and SMART already
   add the weapon cone.
4. Order: 1 + 2 first (no balance change beyond rounds living longer), then 3 as its own change.

## Built (2026-11-30): steps 1 and 2; spread left alone
User: no spread for now; "the bobbing and weaving movement of the 6dof neutonian physics is probably enough".
- Gun and shotgun `life` is now 10 s, a cleanup backstop only. `sim.js CULL.D = 2000`: a gun round or pellet is
  removed once no live ship is within 2 km. Flak unchanged (its life is the fuse).
- `effective` (m) per weapon: gun 1600, shotgun 3600, the old reaches, so AI decisions are unchanged.
  `S.reachOf` / `S.reachTime` feed leadPoint (AI, firing aid), the turret trigger, the scope and could-shoot lines.
- Checks:
  - `checks/ships_fingerprint.mjs`: ship states + hits identical before/after on all 18 AI matches
    (ALL 4e99a4e41ab2). The full fingerprint changes (41698934f600 -> 351597ecf015) only because rounds stay in
    flight longer.
  - All 9 playtest exports replay OK (max 0.0085 m).
  - Cost (`checks/bullet_life_cost.mjs current`): rounds in flight median 124 / max 163 (was 100 / 130),
    busy turn 5.2 / 8.0 ms (was 4.5 / 8.1).
  - In game: gun rounds 3.2 s old still flying, farthest 1986 m from the nearest ship.
