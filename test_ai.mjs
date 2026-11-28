// 3v3, both sides flown by the AI planner. Logs per-turn ranges, hits and planning time.
import * as S from './sim.js';
import { planShip } from './ai.js';
// Frozen copy of the original 3v3 (all gun fighters), so checks/baseline_3v3_ai.txt stays comparable
// even when the live instant3v3 scenario changes (its lead now carries a shotgun).
const BASE = [
  ['a1', 'a', [0, 0, 0], [0, 0, -1], [0, 0, -40]], ['a2', 'a', [-80, 0, 40], [0, 0, -1], [0, 0, -40]], ['a3', 'a', [80, 0, 40], [0, 0, -1], [0, 0, -40]],
  ['b1', 'b', [100, 120, -1100], [0, 0, 1], [0, 0, 30]], ['b2', 'b', [20, 120, -1180], [0, 0, 1], [0, 0, 30]], ['b3', 'b', [180, 120, -1180], [0, 0, 1], [0, 0, 30]],
];
let world = { ships: BASE.map(([id, team, pos, fwd, vel]) => S.makeShip(pos, fwd, vel, undefined, { id, team, type: 'fighter', name: id })), bullets: [] };
let last = {}, targets = {};
for (let t = 0; t < 25; t++) {
  const t0 = performance.now(), cmds = {};
  for (const me of world.ships.filter((s) => s.hp > 0)) {
    const hostiles = world.ships.filter((s) => s.hp > 0 && s.team !== me.team), friends = world.ships.filter((s) => s.hp > 0 && s.team === me.team && s.id !== me.id);
    const r = planShip(me, hostiles, friends, last, { targetId: targets[me.id] });
    cmds[me.id] = r.cmd; targets[me.id] = r.targetId;
  }
  const ms = performance.now() - t0;
  const r = S.resolveTurn(world, cmds); world = r.world; last = cmds;
  const hp = world.ships.map((s) => `${s.id}:${s.hp}`).join(' ');
  console.log(`turn ${t + 1} hits ${r.events.map((e) => e.by + '>' + e.on).join(',') || '-'} | ${hp} | plan all 6: ${ms.toFixed(0)} ms`);
  const alive = (tm) => world.ships.some((s) => s.team === tm && s.hp > 0);
  if (!alive('a') || !alive('b')) { console.log('side wiped out'); break; }
}
