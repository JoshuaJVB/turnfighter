// The rock grid (sim.js rocksNear) must not change any result. Plays AI-vs-AI matches with the grid on and off and
// compares every frame of every ship (positions, velocities, hp) as exact numbers, plus wall time.
// node checks/broadphase_check.mjs [N per map]
import * as S from '../sim.js';
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { MAPS } from '../data/maps.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';
applyBomberPreset();
const N = +(process.argv[2] ?? 4);
function play(sc, map, seed) {
  let h = 0; const mix = (x) => { h = Math.imul(h ^ (Math.round(x * 1e9) | 0), 16777619) >>> 0; };
  const t = performance.now();
  const r = runMatch({ scenario: SCENARIOS[sc], seed, map, maxTurns: 20, planners: { a: planShip, b: planShip },
    onTurn: (out) => { for (const f of out.hist) for (const s of f.ships) { s.pos.forEach(mix); s.vel.forEach(mix); mix(s.hp); } } });
  return { h, turns: r.turns, ms: performance.now() - t };
}
let bad = 0;
for (const map of Object.keys(MAPS).filter((k) => k !== 'empty')) for (const sc of ['instant3v3', 'intercept']) for (let g = 0; g < N; g++) {
  S.BROAD.on = false; const off = play(sc, map, `bp-${g}`);
  S.BROAD.on = true; const on = play(sc, map, `bp-${g}`);
  const same = off.h === on.h && off.turns === on.turns; if (!same) bad++;
  console.log(`${map.padEnd(8)} ${sc.padEnd(10)} seed bp-${g}: ${same ? 'identical' : 'DIFFERENT'} (${on.turns} turns) | grid off ${(off.ms / 1000).toFixed(1)} s, on ${(on.ms / 1000).toFixed(1)} s`);
}
console.log(bad ? `${bad} matches DIFFER` : 'all identical');
