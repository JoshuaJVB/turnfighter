// Why don't bomber turrets fire? For each turret, over the AI-vs-AI intercept: frames with a foe in reach,
// frames with a foe inside its arcs and in reach, and the smallest aim error reached.
import * as S from './sim.js';
import { planShip } from './ai.js';
import { SCENARIOS } from './data/scenarios.js';
import { buildMatch } from './spawn.js';
// fixed setup so runs are comparable: crossing approach, medium distance, seed 'check'
const MATCH = buildMatch(SCENARIOS.intercept, { approach: 'crossing', seed: 'check' });
const sc = SCENARIOS.intercept;
const exits = Object.fromEntries(MATCH.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
let world = { ships: MATCH.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
const D = S.shipDef('bomber'), reach = S.WEAPONS.flak.speed * S.WEAPONS.flak.life;
const stat = {}; for (const b of ['b1', 'b2']) D.mounts.forEach((m) => (stat[`${b}.${m.name}`] = { inReach: 0, inArc: 0, minErr: 999 }));
const azEl = (s, m, p) => { const q = S.qmul(s.q, S.qLookRotation(m.facing, m.up)), inv = [-q[0], -q[1], -q[2], q[3]]; const d = S.qrot(inv, S.sub(p, S.add(s.pos, S.qrot(s.q, m.at)))); return [Math.atan2(d[0], -d[2]) * 180 / Math.PI, Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI]; };
const last = {}, tg = {}; let frames = 0;
for (let t = 0; t < 14; t++) {
  const cmds = {}, live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0);
  for (const me of live('a').concat(live('b'))) { const r = planShip(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x.id !== me.id), last, { targetId: tg[me.id], exit: exits[me.id] }); cmds[me.id] = r.cmd; tg[me.id] = r.targetId; }
  const r = S.resolveTurn(world, cmds);
  for (const h of r.hist) {
    frames++;
    for (const b of h.ships.filter((x) => x.type === 'bomber' && x.hp > 0)) {
      const foes = h.ships.filter((x) => x.team === 'a' && x.hp > 0);
      D.mounts.forEach((m, k) => {
        const st = stat[`${b.id}.${m.name}`], tp = S.add(b.pos, S.qrot(b.q, m.at));
        const near = foes.filter((fo) => S.len(S.sub(fo.pos, tp)) <= reach); if (!near.length) return; st.inReach++;
        const nearest = near.reduce((x, y) => (S.len(S.sub(x.pos, tp)) < S.len(S.sub(y.pos, tp)) ? x : y));
        const [az, el] = azEl(b, m, nearest.pos);
        if (az >= m.azMin && az <= m.azMax && el >= m.elMin && el <= m.elMax) st.inArc++;
        st.minErr = Math.min(st.minErr, Math.hypot(az - b.ta[k][0], el - b.ta[k][1]));
      });
    }
  }
  world = r.world; Object.assign(last, cmds);
}
console.log(`frames ${frames}, flak reach ${reach} m`);
for (const [k, v] of Object.entries(stat)) console.log(`${k.padEnd(11)} foe in reach ${String(v.inReach).padStart(4)} frames | nearest foe inside arcs ${String(v.inArc).padStart(4)} frames | smallest aim error ${v.minErr.toFixed(1)} deg`);
