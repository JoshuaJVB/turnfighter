// Weapon types. A ship's mounts point at these by key.
// Numbers are placeholders unless a source is named.
export const WEAPONS = {
  // Today's nose gun: rounds inherit the ship's velocity, hit anything of the other team within its hit radius.
  gun: {
    kind: 'gun',
    speed: 1000,   // m/s muzzle, added to ship velocity
    rate: 8,       // rounds/s
    life: 1.6,     // s  (1.6 km reach)
    damage: 1,     // per hit. Fighters have 3 HP for now, so 3 hits kill, as before.
  },
  // Shotgun: one trigger pull throws a cone of pellets. Short reach, brutal up close. Placeholder numbers.
  shotgun: {
    kind: 'pellets',
    pellets: 12,
    cone: 3,       // half-angle, degrees: ~52 m wide at 500 m
    speed: 900,
    rate: 1.5,     // shots/s
    life: 0.65,    // s (~585 m reach)
    damage: 0.35,  // per pellet: 12 pellets = 4.2, a fighter's whole 3 HP if most connect
  },
  // Flak: a fused shell. Bursts when an enemy comes inside `fuse`, or at the end of its life;
  // damage falls off linearly from `damage` at the burst to 0 at `blast`. Placeholder numbers.
  // (NFC's 50 mm flak shell: 65 u/s for 3.08 s, ending in its "Flak Burst" effect.)
  flak: {
    kind: 'flak',
    speed: 450,
    rate: 2,       // shells/s per turret
    life: 2.4,     // s (~1.1 km reach)
    fuse: 35,      // m
    blast: 60,     // m
    damage: 1.2,
    spread: 1.5,   // degrees of shell scatter
  },
};
