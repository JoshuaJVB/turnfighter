// Weapon types. A ship's mounts point at these by key.
// Numbers are placeholders unless a source is named.
export const WEAPONS = {
  // Today's nose gun: rounds inherit the ship's velocity, hit anything of the other team within its hit radius.
  gun: {
    kind: 'gun',
    speed: 1000,   // m/s muzzle, added to ship velocity
    rate: 8,       // rounds/s
    life: 10,      // s: cleanup backstop only (docs/GUN-RANGE.md). Rounds fly until they hit, or no ship is within
                   //    sim.js CULL.D of them; nothing vanishes at a range (user 2026-11-30)
    effective: 1600, // m: effective range: how far the AI leads / fires and the scope / could-shoot lines trace
                     //    (= the old 1.6 s reach, so AI decisions are unchanged)
    damage: 1,     // per hit. Fighters have 3 HP for now, so 3 hits kill, as before.
  },
  // Shotgun: one trigger pull throws a cone of pellets. Pellets keep flying (nothing stops them in space);
  // the spread is what makes it close range: the cone is ~26 m across at 250 m (two hit spheres) but ~84 m at 800 m,
  // where maybe one pellet in 12 lands. `life` only keeps stray pellets from piling up. Placeholder numbers.
  shotgun: {
    kind: 'pellets',
    pellets: 12,
    cone: 3,       // half-angle, degrees
    speed: 900,
    rate: 1.5,     // shots/s
    life: 10,      // s: cleanup backstop only (see gun)
    effective: 3600, // m: (= the old 4 s reach)
    damage: 0.35,  // per pellet: 12 pellets = 4.2, a fighter's whole 3 HP if most connect
  },
  // Flak: a fused shell. The turret sets it to burst at the target's distance when it fires (range-set fuse,
  // user 2026-11-28); it also bursts early if an enemy comes inside `fuse`, or at the end of its life.
  // Damage falls off linearly from `damage` at the burst to 0 at `blast`. Keep fuse <= blast, or a proximity
  // burst lands outside its own blast (measured: fuse 80 / blast 60 did 0 damage).
  // Measured per AI-vs-AI intercept (sweep_turrets.mjs): blast 60 ~3 damage on your squadron; 70+ jumps to 6-8.
  flak: {
    kind: 'flak',
    fuseMode: 'range',
    speed: 450,
    rate: 2,       // shells/s per turret
    life: 2.4,     // s (~1.1 km reach)
    fuse: 35,      // m
    blast: 60,     // m
    damage: 1.2,
    spread: 1.5,   // degrees of shell scatter
  },
};
