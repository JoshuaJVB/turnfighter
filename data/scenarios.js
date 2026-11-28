// Scenarios. Side 'a' is the player, side 'b' the AI.
// Each ship: id, type (key in SHIPS), position, facing (forward vector), velocity. Optional `up`.
export const SCENARIOS = {
  instant3v3: {
    name: 'Instant Action — 3 v 3',
    ships: [
      { id: 'a1', side: 'a', type: 'fighter', pos: [0, 0, 0], fwd: [0, 0, -1], vel: [0, 0, -40] },
      { id: 'a2', side: 'a', type: 'fighter', pos: [-80, 0, 40], fwd: [0, 0, -1], vel: [0, 0, -40] },
      { id: 'a3', side: 'a', type: 'fighter', pos: [80, 0, 40], fwd: [0, 0, -1], vel: [0, 0, -40] },
      { id: 'b1', side: 'b', type: 'fighter', pos: [100, 120, -1100], fwd: [0, 0, 1], vel: [0, 0, 30] },
      { id: 'b2', side: 'b', type: 'fighter', pos: [20, 120, -1180], fwd: [0, 0, 1], vel: [0, 0, 30] },
      { id: 'b3', side: 'b', type: 'fighter', pos: [180, 120, -1180], fwd: [0, 0, 1], vel: [0, 0, 30] },
    ],
  },
};
