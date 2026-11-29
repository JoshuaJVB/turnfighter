// Pilot skill tiers (scenario.pilots, ai_zerog.js CTRL_CUTS). node checks/pilot_tiers.mjs [N] [map]
// 3v3, side a = the plain pilot (one input set per turn), side b = each ship with its own cut budget (b1 5, b2 3, b3 1).
// Per ship: most cuts used in a turn, gun hits landed, kills, times hit, deaths. Same seeds every run.
import * as S from '../sim.js';
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';
applyBomberPreset();
const N = +(process.argv[2] ?? 40), maps = (process.argv[3] ?? 'open,fields').split(',');
const sc = SCENARIOS.instant3v3;
for (const map of maps) {
  const st = {}, row = (id) => (st[id] ??= { turns: 0, cutsMax: 0, cutsSum: 0, hits: 0, kills: 0, hitBy: 0, deaths: 0 });
  let wins = { a: 0, b: 0, draw: 0 };
  const P = (me, h, f, a, o) => {
    const r = planShip(me, h, f, a, o), s = row(me.id), cuts = Array.isArray(r.cmd) ? r.cmd.length - 1 : 0;
    s.turns++; s.cutsSum += cuts; s.cutsMax = Math.max(s.cutsMax, cuts);
    return r;
  };
  for (let g = 0; g < N; g++) {
    const r = runMatch({ scenario: sc, seed: `tier-${g}`, map, planners: { a: P, b: P }, pilots: true, onTurn: (out) => {
      for (const e of out.events) if (e.type === 'hit' && e.by) { row(e.by).hits++; row(e.on).hitBy++; }
      for (const s of out.world.ships) { const before = out.hist[0].ships.find((x) => x.id === s.id); if (before?.hp > 0 && s.hp <= 0) { row(s.id).deaths++; const k = [...out.events].reverse().find((e) => e.type === 'hit' && e.on === s.id); if (k?.by) row(k.by).kills++; } }
    } });
    wins[r.winner] = (wins[r.winner] ?? 0) + 1;
  }
  console.log(`\n== ${map}, ${N} matches: side a (plain pilot) won ${wins.a}, side b (b1 5 cuts / b2 3 / b3 1) won ${wins.b}, draws ${wins.draw}`);
  console.log('ship  cuts allowed  cuts used (mean / max)  hits landed  kills  times hit  deaths  (per match)');
  for (const id of ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']) {
    const s = row(id), cap = sc.pilots?.[id]?.CTRL_CUTS ?? 0;
    console.log(`${id}    ${String(cap).padStart(5)}        ${(s.cutsSum / Math.max(1, s.turns)).toFixed(1).padStart(4)} / ${String(s.cutsMax).padEnd(14)}${(s.hits / N).toFixed(2).padStart(6)}      ${(s.kills / N).toFixed(2).padStart(5)}  ${(s.hitBy / N).toFixed(2).padStart(6)}     ${(s.deaths / N).toFixed(2)}`);
  }
}
