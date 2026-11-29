// Trace an intercept with v3 on both sides: per turn, each escort's role, distance to the bomber centre and to its
// target, its target, shots fired and hits; and the attackers' distances to the bombers.
import * as S from '../sim.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
import { applyBomberPreset } from '../tuning.js';
import { planShip } from '../ai_squad.js';
applyBomberPreset();
const seed = process.argv[2] || 'bd-3', m = buildMatch(SCENARIOS.intercept, { seed, rocks: true }); S.setRocks(m.rocks);
let world = { ships: m.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
const exits = Object.fromEntries(m.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
const last = Object.fromEntries(world.ships.map((s) => [s.id, { ...S.neutralControls(), main: 0.3 }])), tg = {}, mem = {};
const isB = (s) => S.defOf(s).role === 'bomber';
console.log('approach', m.approach);
for (let t = 1; t <= 12; t++) {
  const live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0), cmds = {}, modes = {};
  if (!live('b').some(isB) || !live('a').length) break;
  for (const me of live('a').concat(live('b'))) { const r = planShip(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x !== me), last, { targetId: tg[me.id], exit: exits[me.id], rngKey: `${seed}:${t}:${me.id}`, mem: (mem[me.id] ??= {}), sideMem: (mem['side:' + me.team] ??= {}) }); cmds[me.id] = r.cmd; tg[me.id] = r.targetId; modes[me.id] = r.mode; }
  const sc0 = Object.fromEntries(world.ships.map((s) => [s.id, s.sc]));
  const out = S.resolveTurn(world, cmds);
  const bs = world.ships.filter((s) => isB(s) && s.hp > 0), c = S.scl(bs.reduce((a, b) => S.add(a, b.pos), [0, 0, 0]), 1 / bs.length);
  const row = (s) => { const T = world.ships.find((x) => x.id === tg[s.id]); const n = out.world.ships.find((x) => x.id === s.id); const hits = out.events.filter((e) => e.type === 'hit' && e.by === s.id).length;
    return `${s.id}[${(modes[s.id] ?? '').padEnd(12)}] toB ${S.len(S.sub(s.pos, c)).toFixed(0).padStart(4)} ->${tg[s.id]} ${T ? S.len(S.sub(T.pos, s.pos)).toFixed(0) : '-'}m shots ${n.sc - sc0[s.id]} hits ${hits}`; };
  console.log(`t${t} bombers hp ${bs.map((b) => b.hp.toFixed(1)).join('/')}`);
  for (const s of world.ships.filter((s) => s.hp > 0 && !isB(s))) console.log('   ' + row(s));
  world = out.world; Object.assign(last, cmds);
}
