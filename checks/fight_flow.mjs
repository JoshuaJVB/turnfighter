// Where do fights go? Positions in the FIGHT FRAME (spawn.js): origin M = midway between the sides' starts,
// u = side A -> side B, w = out of the approach plane. Used to decide where map features should sit.
// node checks/fight_flow.mjs [N] [scenario] [map]   (default 30 instant3v3 empty: no rocks, the natural flow)
// Also reads every playtests/*.json export (human vs AI) with the frame taken from their turn-1 positions.
import fs from 'node:fs';
import * as S from '../sim.js';
import { runMatch } from '../match_runner.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';

applyBomberPreset();
if (process.env.BOUNDS) S.SCRAMBLE.BOUNDS_RADIUS = +process.env.BOUNDS; // compare arena sizes (AI bounds pull)
const N = +(process.argv[2] ?? 30), sc = process.argv[3] ?? 'instant3v3', map = process.argv[4] ?? 'empty';
const frameOf = (ships) => { // ships: [{pos, side}]
  const mean = (t) => { const g = ships.filter((e) => e.side === t); return S.scl(g.reduce((a, e) => S.add(a, e.pos), [0, 0, 0]), 1 / g.length); };
  const A = mean('a'), B = mean('b'), M = S.scl(S.add(A, B), 0.5), u = S.norm(S.sub(B, A));
  const v = S.norm(S.cross(u, Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = S.cross(u, v);
  const D = S.len(S.sub(B, A));
  return { M, u, v, w, D, to: (p) => { const d = S.sub(p, M); return { u: S.dot(d, u), v: S.dot(d, v), w: S.dot(d, w), r: S.len(d) }; } };
};
const q = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
const f0 = (x) => (Number.isFinite(x) ? x.toFixed(0) : '-');
const report = (title, rec) => {
  console.log(`\n== ${title}`);
  console.log('fighters, distance from the start midpoint M (m) by turn: turn: median / p90  [mean along A->B, mean |out of plane|]');
  for (const t of [1, 2, 3, 5, 8, 12, 16, 20, 30]) {
    const a = rec.pos.filter((x) => x.turn === t); if (a.length < 4) continue;
    console.log(`  t${t}: ${f0(q(a.map((x) => x.r), 0.5))} / ${f0(q(a.map((x) => x.r), 0.9))}  [u ${f0(a.reduce((s, x) => s + x.u, 0) / a.length)}, |w| ${f0(a.reduce((s, x) => s + Math.abs(x.w), 0) / a.length)}] (${a.length})`);
  }
  const e = rec.close;
  console.log(`close fighting (opposing fighters within 800 m; ${e.length} samples), where the pair's midpoint is:`);
  console.log(`  distance from M: p25 ${f0(q(e.map((x) => x.r), 0.25))}, median ${f0(q(e.map((x) => x.r), 0.5))}, p75 ${f0(q(e.map((x) => x.r), 0.75))}, p90 ${f0(q(e.map((x) => x.r), 0.9))}`);
  console.log(`  along A->B (0 = M, + = toward B start): p10 ${f0(q(e.map((x) => x.u), 0.1))}, median ${f0(q(e.map((x) => x.u), 0.5))}, p90 ${f0(q(e.map((x) => x.u), 0.9))}; start distance ${f0(rec.D / rec.n)}`);
  console.log(`  off the A-B line (sideways+up, m): median ${f0(q(e.map((x) => Math.hypot(x.v, x.w)), 0.5))}, p90 ${f0(q(e.map((x) => Math.hypot(x.v, x.w)), 0.9))};  |out of plane| median ${f0(q(e.map((x) => Math.abs(x.w)), 0.5))}`);
  console.log(`  first close contact: turn median ${f0(q(rec.first, 0.5))} (p10 ${f0(q(rec.first, 0.1))}, p90 ${f0(q(rec.first, 0.9))})`);
  const h = rec.hits;
  console.log(`gun hits (${h.length}): distance from M median ${f0(q(h.map((x) => x.r), 0.5))}, p90 ${f0(q(h.map((x) => x.r), 0.9))}; along A->B median ${f0(q(h.map((x) => x.u), 0.5))}`);
  // how much of the close fighting happens in each 500 m shell around M
  const shells = [0, 0, 0, 0, 0, 0, 0, 0]; for (const x of e) shells[Math.min(7, Math.floor(x.r / 500))]++;
  console.log('  close fighting by distance from M: ' + shells.map((c, i) => `${i * 500}-${i === 7 ? '' : (i + 1) * 500}: ${e.length ? (100 * c / e.length).toFixed(0) : 0}%`).join(', '));
};
const fresh = () => ({ pos: [], close: [], hits: [], first: [], D: 0, n: 0 });
const sample = (rec, F, ships, turn, firstSeen) => {
  const fs_ = ships.filter((s) => s.hp > 0 && S.defOf(s).role !== 'bomber');
  for (const s of fs_) rec.pos.push({ turn, ...F.to(s.pos) });
  let any = false;
  for (const a of fs_) for (const b of fs_) {
    if (a.team !== 'a' || b.team !== 'b' || S.len(S.sub(a.pos, b.pos)) > 800) continue;
    rec.close.push(F.to(S.scl(S.add(a.pos, b.pos), 0.5))); any = true;
  }
  if (any && !firstSeen.done) { firstSeen.done = true; rec.first.push(turn); }
};

// 1) AI vs AI
const ai = fresh();
for (let g = 0; g < N; g++) {
  const seed = `flow-${g}`, distance = ['medium', 'far'][g % 2];
  const m = buildMatch(SCENARIOS[sc], { seed, distance, map });
  const F = frameOf(m.ships); ai.D += F.D; ai.n++;
  const firstSeen = {};
  runMatch({ scenario: SCENARIOS[sc], seed, distance, map, planners: { a: planShip, b: planShip }, onTurn: (out, turn) => {
    for (let f = 5; f < out.hist.length; f += 23) sample(ai, F, out.hist[f].ships, turn, firstSeen);
    for (const ev of out.events) if (ev.type === 'hit' && !ev.flak) {
      const a = out.hist[Math.min(ev.frame, out.hist.length - 1)].ships.find((x) => x.id === ev.on); if (a) ai.hits.push(F.to(a.pos));
    }
  } });
}
report(`AI vs AI, ${sc}, map ${map}, ${N} matches (medium/far alternating)`, ai);

// 2) the user's exports (turn-start positions only; no hit positions in the file)
const hu = fresh(); let files = 0;
for (const f of fs.existsSync('playtests') ? fs.readdirSync('playtests').filter((x) => x.endsWith('.json')) : []) {
  const r = JSON.parse(fs.readFileSync('playtests/' + f));
  if (r.meta?.scenario && r.meta.scenario !== sc) continue;
  const t1 = r.turns[0].s, side = (id) => id[0];
  const F = frameOf(Object.entries(t1).map(([id, s]) => ({ pos: s.slice(0, 3), side: side(id) }))); hu.D += F.D; hu.n++; files++;
  const firstSeen = {};
  for (const t of r.turns) {
    const ships = Object.entries(t.s).map(([id, s]) => ({ id, team: side(id), pos: s.slice(0, 3), hp: s[10], type: (r.meta?.ships ?? []).find((x) => x.id === id)?.type ?? 'fighter' }));
    sample(hu, F, ships, t.n, firstSeen);
  }
}
if (files) report(`your exports (${sc}), ${files} matches, turn starts only`, hu);
