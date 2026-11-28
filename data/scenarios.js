// Scenarios. Side 'a' is the player, side 'b' the AI.
// Each ship: id, type (key in SHIPS), position, facing (forward vector), velocity. Optional `up`.
export const SCENARIOS = {
  instant3v3: {
    name: 'Instant Action — 3 v 3',
    ships: [
      { id: 'a1', side: 'a', type: 'fighterShotgun', pos: [0, 0, 0], fwd: [0, 0, -1], vel: [0, 0, -40] }, // lead: shotgun
      { id: 'a2', side: 'a', type: 'fighter', pos: [-80, 0, 40], fwd: [0, 0, -1], vel: [0, 0, -40] },
      { id: 'a3', side: 'a', type: 'fighter', pos: [80, 0, 40], fwd: [0, 0, -1], vel: [0, 0, -40] },
      { id: 'b1', side: 'b', type: 'fighter', pos: [100, 120, -1100], fwd: [0, 0, 1], vel: [0, 0, 30] },
      { id: 'b2', side: 'b', type: 'fighter', pos: [20, 120, -1180], fwd: [0, 0, 1], vel: [0, 0, 30] },
      { id: 'b3', side: 'b', type: 'fighter', pos: [180, 120, -1180], fwd: [0, 0, 1], vel: [0, 0, 30] },
    ],
  },
  // Test scenario for step 3 (the real Intercept comes with step 5): two bombers cross ahead of you toward
  // their exit with two escorts 200 m above them (Scramble ESCORT_ALTITUDE_ABOVE_BOMBERS). Stop them.
  intercept: {
    name: 'Intercept (test)',
    ships: [
      { id: 'a1', side: 'a', type: 'fighterShotgun', pos: [0, 0, 0], fwd: [0, 0, -1], vel: [0, 0, -40] },
      { id: 'a2', side: 'a', type: 'fighter', pos: [-80, 0, 40], fwd: [0, 0, -1], vel: [0, 0, -40] },
      { id: 'a3', side: 'a', type: 'fighter', pos: [80, 0, 40], fwd: [0, 0, -1], vel: [0, 0, -40] },
      { id: 'b1', side: 'b', type: 'bomber', pos: [-700, 150, -900], fwd: [1, 0, 0], vel: [60, 0, 0], exit: [1700, 180, -900] },
      { id: 'b2', side: 'b', type: 'bomber', pos: [-760, 190, -1010], fwd: [1, 0, 0], vel: [60, 0, 0], exit: [1700, 220, -1010] },
      { id: 'b3', side: 'b', type: 'fighter', pos: [-680, 350, -940], fwd: [1, 0, 0], vel: [60, 0, 0] },
      { id: 'b4', side: 'b', type: 'fighter', pos: [-740, 390, -1040], fwd: [1, 0, 0], vel: [60, 0, 0] },
    ],
  },
};
