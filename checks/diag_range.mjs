// Per-turn picture of a v0 3v3: for each fighter, range to nearest hostile, relative speed to it, and own speed.
import * as S from '../sim.js';
import { planShip } from '../ai_versions/v0.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
const seed = process.argv[2] || 'tune-1';
const m = buildMatch(SCENARIOS.instant3v3, { seed, rocks: false }); S.setRocks([]);
let world = { ships: m.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
const last = Object.fromEntries(world.ships.map((s) => [s.id, { ...S.neutralControls(), main: 0.3 }])), tg = {};
for (let t = 1; t <= 30; t++) {
  const live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0), cmds = {};
  for (const me of live('a').concat(live('b'))) { const r = planShip(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x !== me), last, { targetId: tg[me.id], rngKey: `${seed}:${t}:${me.id}` }); cmds[me.id] = r.cmd; tg[me.id] = r.targetId; }
  world = S.resolveTurn(world, cmds).world; Object.assign(last, cmds);
  const row = world.ships.filter((s) => s.hp > 0).map((s) => {
    const tgt = world.ships.find((x) => x.id === tg[s.id] && x.hp > 0); if (!tgt) return `${s.id}:-`;
    const d = S.len(S.sub(tgt.pos, s.pos)), rv = S.len(S.sub(tgt.vel, s.vel)), cl = -S.dot(S.sub(tgt.vel, s.vel), S.norm(S.sub(tgt.pos, s.pos)));
    const c = cmds[s.id];
    return `${s.id}>${tgt.id} ${d.toFixed(0)}m rv${rv.toFixed(0)} cl${cl.toFixed(0)} v${S.len(s.vel).toFixed(0)} m${c.main.toFixed(1)}r${c.retro.toFixed(1)}`;
  });
  if (t % 2 === 1) console.log(`t${t} ${row.join(' | ')}`);
}
