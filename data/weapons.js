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
};
