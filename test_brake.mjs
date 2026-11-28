// Brake autopilot: from 60 m/s at several attitudes, how many turns to stop, which engine it used, and whether
// the ghost (predict) matches the real turn exactly.
import * as S from './sim.js';
const f = (x, n = 1) => x.toFixed(n);
const cases = {
  'flying nose-first': { fwd: [0, 0, -1], vel: [0, 0, -60] },
  'flying tail-first': { fwd: [0, 0, 1], vel: [0, 0, -60] },
  'sideways (90 deg)': { fwd: [1, 0, 0], vel: [0, 0, -60] },
  'nose 60 deg off, rolled': { fwd: [0.87, 0.2, -0.45], vel: [0, 0, -60], up: [0.3, 0.9, 0.3] },
  'fast, 150 m/s nose-first': { fwd: [0, 0, -1], vel: [0, 0, -150] },
};
for (const [name, c] of Object.entries(cases)) {
  let s = S.makeShip([0, 0, 0], c.fwd, c.vel, c.up ?? [0, 1, 0], { id: 'a', team: 'a' });
  let world = { ships: [s], bullets: [] }, gap = 0, turns = 0, usedMain = 0, usedRetro = 0;
  const speeds = [];
  for (; turns < 12; turns++) {
    const cmd = { ...S.neutralControls(), brake: true };
    const ghost = S.predict(world.ships[0], cmd);
    const r = S.resolveTurn(world, { a: cmd });
    for (const h of r.hist) { usedMain += h.ships[0].ctl.main > 0.05; usedRetro += h.ships[0].ctl.retro > 0.05; }
    gap = Math.max(gap, S.len(S.sub(ghost.at(-1).pos, r.world.ships[0].pos)));
    world = r.world; speeds.push(S.len(world.ships[0].vel));
    if (speeds.at(-1) < 0.5) { turns++; break; }
  }
  console.log(`${name.padEnd(25)} speed per turn: ${speeds.map((x) => f(x)).join(' ')} m/s | stopped after ${turns} turns (${f(turns * 2.3)} s) | burned ${usedRetro ? 'RETRO' : ''}${usedMain ? ' MAIN' : ''} | ghost gap ${gap} m`);
}
