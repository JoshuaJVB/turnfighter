// 2v1 teamwork drill: a pair (a1, a2) vs a lone v2 pilot (b1). node checks/drill_2v1.mjs <variant> [N] [trace]
// variants: plain (two independent v2 pilots), seq (teammates planned in sequence), bracket (seq + bracket station).
// Geometry per drill g (seeded): the pair 1500 m from b1 in a random 3D direction, 100 m apart; b1 crossing at
// 40-150 m/s in a random direction; the pair moving toward b1 at 40 m/s. No rocks. Up to 25 turns.
// Reports: pair wins (b1 dead), losses (both pair dead), unresolved; turns to kill b1; pair fighters lost; damage
// taken by the pair; and the bracket angle (angle between the two attackers as seen from b1) while both are inside
// 800 m of it.
import * as S from '../sim.js';
import { planShip as pair } from '../ai_pair.js';
import { planShip as lone } from '../ai_zerog.js';

const variant = process.argv[2] ?? 'plain', N = +(process.argv[3] ?? 40), TRACE = process.argv[4] === 'trace';
const team = variant === 'plain' ? {} : variant === 'seq' ? { seq: true } : { seq: true, bracket: true, W: process.env.TEAMW ? JSON.parse(process.env.TEAMW) : undefined };
S.setRocks([]);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const unit = (r) => { for (;;) { const v = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], n = S.len(v); if (n > 0.1 && n <= 1) return S.scl(v, 1 / n); } };
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, S.dot(a, b)))) * 180 / Math.PI;
let wins = 0, losses = 0, unres = 0, killTurns = [], lost = 0, dmgTaken = 0, brackets = [];
for (let g = 0; g < N; g++) {
  const r = rng(1000 + g);
  const dir = unit(r), side = S.norm(S.cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const p0 = S.scl(dir, 1500), vb = S.scl(unit(r), 40 + r() * 110);
  const toB = S.scl(dir, -1);
  let world = { ships: [
    S.makeShip(S.add(p0, S.scl(side, -50)), toB, S.scl(toB, 40), [0, 1, 0], { id: 'a1', team: 'a', type: 'fighter', name: 'A1' }),
    S.makeShip(S.add(p0, S.scl(side, 50)), toB, S.scl(toB, 40), [0, 1, 0], { id: 'a2', team: 'a', type: 'fighter', name: 'A2' }),
    S.makeShip([0, 0, 0], S.norm(vb), vb, [0, 1, 0], { id: 'b1', team: 'b', type: 'fighter', name: 'B1' })], bullets: [] };
  const last = Object.fromEntries(world.ships.map((s) => [s.id, { ...S.neutralControls(), main: 0.3 }])), mem = {}, tg = {};
  let t, killed = null;
  for (t = 1; t <= 25; t++) {
    const live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0);
    if (!live('a').length || !live('b').length) break;
    const cmds = {}, modes = {};
    for (const me of live('a').concat(live('b'))) {
      const P = me.team === 'a' ? pair : lone;
      const res = P(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x !== me), last,
        { targetId: tg[me.id], rngKey: `d2v1-${g}:${t}:${me.id}`, mem: (mem[me.id] ??= {}), sideMem: (mem['side:' + me.team] ??= {}), team });
      cmds[me.id] = res.cmd; tg[me.id] = res.targetId; modes[me.id] = res.mode;
    }
    const hp0 = Object.fromEntries(world.ships.map((s) => [s.id, s.hp]));
    const out = S.resolveTurn(world, cmds);
    for (let f = 10; f < out.hist.length; f += 10) {
      const fr = out.hist[f].ships, b = fr.find((x) => x.id === 'b1'), A = fr.filter((x) => x.team === 'a' && x.hp > 0);
      if (b && b.hp > 0 && A.length === 2 && A.every((a) => S.len(S.sub(a.pos, b.pos)) < 800)) brackets.push(deg(S.norm(S.sub(A[0].pos, b.pos)), S.norm(S.sub(A[1].pos, b.pos))));
    }
    world = out.world; Object.assign(last, cmds);
    for (const s of world.ships) if (s.team === 'a') dmgTaken += Math.max(0, hp0[s.id] - Math.max(0, s.hp));
    if (TRACE && g === +(process.env.TRACEG ?? 0)) {
      const b = world.ships.find((x) => x.id === 'b1'), A = world.ships.filter((x) => x.team === 'a' && x.hp > 0);
      console.log(`t${t} ` + A.map((a) => `${a.id}[${(modes[a.id] ?? '').padEnd(10)}] ${S.len(S.sub(a.pos, b.pos)).toFixed(0)}m hp${a.hp.toFixed(1)}`).join(' | ') + ` | b1 hp${b.hp.toFixed(1)}` + (A.length === 2 ? ` angle ${deg(S.norm(S.sub(A[0].pos, b.pos)), S.norm(S.sub(A[1].pos, b.pos))).toFixed(0)}` : ''));
    }
    if (killed == null && world.ships.find((x) => x.id === 'b1').hp <= 0) killed = t;
  }
  const aLive = world.ships.filter((s) => s.team === 'a' && s.hp > 0).length;
  lost += 2 - aLive;
  if (killed != null) { wins++; killTurns.push(killed); } else if (!aLive) losses++; else unres++;
}
killTurns.sort((a, b) => a - b); brackets.sort((a, b) => a - b);
const med = (a) => (a.length ? a[Math.floor(a.length / 2)] : NaN);
console.log(`${variant.padEnd(8)} pair wins ${wins}/${N}, losses ${losses}, unresolved ${unres} | turns to kill median ${med(killTurns)} | pair fighters lost ${(lost / N).toFixed(2)} per drill | damage taken ${(dmgTaken / N).toFixed(2)} | bracket angle (both within 800 m) median ${med(brackets).toFixed(0)} deg, ${(100 * brackets.filter((x) => x >= 90).length / Math.max(1, brackets.length)).toFixed(0)}% >= 90 (${brackets.length} samples)`);
