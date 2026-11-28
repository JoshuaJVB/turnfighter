// 3v3, both sides flown by the AI planner. Logs per-turn ranges, hits and planning time.
import * as S from './sim.js';
import { planShip } from './ai.js';
import { SCENARIOS } from './data/scenarios.js';
// built from the scenario data, exactly like the game's newGame()
let world = { ships: SCENARIOS.instant3v3.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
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
