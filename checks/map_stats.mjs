// What does a map do to the fight? v2 pilot vs v2 pilot on each map, same seeds. node checks/map_stats.mjs [N] [scenario]
// Per map: rocks, line of sight blocked (share of samples where two opposing fighters are within 1000 m of each other
// and a rock sits between them), gun hit range, turns, rock impacts and rock kills (ships finished by a rock),
// draws, and AI planning time per ship-turn (more rocks = more collision checks in every predicted path).
import * as S from '../sim.js';
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { MAPS } from '../data/maps.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';

applyBomberPreset();
const N = +(process.argv[2] ?? 20), sc = process.argv[3] ?? 'instant3v3';
const isFighter = (s) => S.defOf(s).role !== 'bomber';
let planMs = 0, planN = 0;
const ZGW = process.env.ZGW ? JSON.parse(process.env.ZGW) : null; // pilot overrides, e.g. ZGW='{"COAST_LOOK":0}'
const timed = (me, h, f, a, o) => { const t = performance.now(); const r = planShip(me, h, f, a, ZGW ? { ...o, zg: ZGW } : o); planMs += performance.now() - t; planN++; return r; };
console.log(`${sc}, ${N} matches per map (seeds map-0..${N - 1}), v2 vs v2, max 45 turns${ZGW ? ', pilot ' + JSON.stringify(ZGW) : ''}`);
for (const map of (process.env.MAPS ?? Object.keys(MAPS).join(',')).split(',')) {
  planMs = 0; planN = 0;
  let rocks = 0, losN = 0, losBlocked = 0, turns = 0, impacts = 0, rockKills = 0, draws = 0;
  const hitRanges = [];
  for (let g = 0; g < N; g++) {
    const r = runMatch({ scenario: SCENARIOS[sc], seed: `map-${g}`, map, planners: { a: timed, b: timed },
      onTurn: (out) => {
        for (let f = 5; f < out.hist.length; f += 5) {
          const fs = out.hist[f].ships.filter((s) => s.hp > 0 && isFighter(s));
          for (const a of fs) for (const b of fs) {
            if (a.team !== 'a' || b.team !== 'b' || S.len(S.sub(a.pos, b.pos)) > 1000) continue;
            losN++; if (S.segmentRock(a.pos, S.sub(b.pos, a.pos))) losBlocked++;
          }
        }
        for (const e of out.events) if (e.type === 'rock') { impacts++; const s = out.world.ships.find((x) => x.id === e.on); if (s && s.hp <= 0 && s.hp > -e.damage) rockKills++; }
      } });
    rocks += r.rocks; turns += r.turns; if (r.winner === 'draw') draws++;
    for (const t of ['a', 'b']) hitRanges.push(...r.metrics[t].hitRanges);
  }
  hitRanges.sort((x, y) => x - y);
  const med = hitRanges.length ? hitRanges[Math.floor(hitRanges.length / 2)] : NaN;
  console.log(`${map.padEnd(8)} rocks ${(rocks / N).toFixed(0).padStart(3)} | LOS blocked ${(100 * losBlocked / Math.max(1, losN)).toFixed(1).padStart(4)}% of ${losN} close samples | gun hits ${hitRanges.length}, median ${med} m | turns ${(turns / N).toFixed(1)} | rock impacts ${impacts}, rock kills ${rockKills} | draws ${draws} | plan ${(planMs / planN).toFixed(1)} ms/ship-turn`);
}
