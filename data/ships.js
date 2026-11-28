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
      { weapon: 'gun', type: 'fixed', at: [0, 0, -8] }, // nose gun, fires along the nose
    ],
  },
};
