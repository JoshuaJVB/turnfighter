// Ship types. Every ship in a match has a `type` that points here.
// Thrust is in m/s^2; retro and RCS are given as a share of main thrust (user-set ratios).
// Rotation rates in deg/s at full stick / pedal. Mount positions are in the ship's body frame
// (forward = -Z, up = +Y, right = +X), metres.
export const SHIPS = {
  fighter: {
    name: 'Fighter',
    main: 30,
    retroRatio: 1.0,   // user 2026-11-28: retro = main
    rcsRatio: 0.75,    // user 2026-11-28
    pitch: 90, yaw: 90,
    roll: 89.7,        // Scramble SpitfireAerodynamics.MaxRollRateVsSpeed peak key
    hp: 3,
    radius: 7,         // body size, m
    hitRadius: 12,     // hit sphere, m (a little generous)
    look: 'fighter',
    mounts: [
      { weapon: 'gun', type: 'fixed', at: [0, 0, -11] }, // nose gun, fires along the nose; at the model's Gun_Muzzle (models/fighter_v1.glb, 2026-12-01; was -8)
    ],
  },
  // The fighter with a shotgun on the nose instead of the gun (user: try it on the lead fighter).
  fighterShotgun: {
    extends: 'fighter',
    name: 'Fighter (shotgun)',
    mounts: [{ weapon: 'shotgun', type: 'fixed', at: [0, 0, -11] }], // Gun_Muzzle, as the gun
  },
  // Bomber: slow, tough, sluggish, defends itself with three flak turrets. Flies a set course (role 'bomber').
  // Turrets START from Scramble's three bomber turret definitions (fire thresholds, slow-while-firing ratios),
  // but measured on the intercept test (sweep_turrets.mjs, 2026-11-28) Scramble's aft-only arcs and 5-10 deg/s
  // slew never got a shot at 6DoF fighters (7 shells, 0 damage per fight). So: dorsal / ventral cover the whole
  // upper / lower hemisphere, tail keeps a rear cone, and slew rates are Scramble's x4 (132 shells, ~2.7 damage
  // on your squadron per fight). Thrust, rotation, HP, size: placeholders.
  // Turret frame: `facing` = barrel at az 0 / el 0, `up` = which way + elevation goes.
  bomber: {
    name: 'Bomber',
    role: 'bomber',
    main: 12,
    retroRatio: 0.5,
    rcsRatio: 0.3,
    pitch: 25, yaw: 25, roll: 35,
    hp: 12,
    radius: 16,
    hitRadius: 22,
    look: 'bomber',
    mounts: [
      // dorsal: upper hemisphere. Scramble turret B rates x4, fires under 10 deg, slows to 0.5 / 0.05 while firing
      { weapon: 'flak', type: 'turret', name: 'dorsal', at: [0, 4.5, 2], facing: [0, 0, -1], up: [0, 1, 0],
        azMin: -180, azMax: 180, elMin: 0, elMax: 88, azRate: 20, elRate: 40, azRateFiring: 0.5, elRateFiring: 0.05, fireError: 10, restEl: 20 },
      // ventral: lower hemisphere (elevation measured downward). Scramble turret A rates x4, under 10 deg, 0.5 / 0.05
      { weapon: 'flak', type: 'turret', name: 'ventral', at: [0, -4, 3], facing: [0, 0, -1], up: [0, -1, 0],
        azMin: -180, azMax: 180, elMin: 0, elMax: 88, azRate: 20, elRate: 40, azRateFiring: 0.5, elRateFiring: 0.05, fireError: 10, restEl: 10 },
      // tail: rear cone +-45 az / +-30 el. Scramble turret C rates x4, fires under 1 deg, stops while firing
      { weapon: 'flak', type: 'turret', name: 'tail', at: [0, 0.5, 15], facing: [0, 0, 1], up: [0, 1, 0],
        azMin: -45, azMax: 45, elMin: -30, elMax: 30, azRate: 40, elRate: 20, azRateFiring: 0, elRateFiring: 0, fireError: 1 },
    ],
  },
};
// `extends`: copy the named type, then apply this entry's fields on top.
for (const [k, d] of Object.entries(SHIPS)) if (d.extends) SHIPS[k] = { ...SHIPS[d.extends], ...d };
