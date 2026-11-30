// Gun range research (2026-11-30): what does a longer gun round life cost? AI vs AI matches (same seeds) with the
// gun's life at 1.6 s (today), 4 s and 8 s; measures resolveTurn time and how many rounds are in flight.
// Note: changing life also changes AI decisions (leadPoint uses life), so matches diverge; this measures cost only.
// Usage: node checks/bullet_life_cost.mjs
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';
import * as S from '../sim.js';
import { WEAPONS } from '../data/weapons.js';

applyBomberPreset();
const P = { a: planShip, b: planShip };
// `node checks/bullet_life_cost.mjs current` measures the game as it is (no life override)
const LIVES = process.argv[2] === 'current' ? [null] : [1.6, 4, 8];
for (const life of LIVES) {
  if (life !== null) WEAPONS.gun.life = life;
  const times = [], counts = [];
  for (const sc of ['instant3v3', 'intercept']) for (const seed of ['bl-1', 'bl-2', 'bl-3']) {
    runMatch({ scenario: SCENARIOS[sc], seed, map: 'open', planners: P, maxTurns: 14, onTurn: (out) => {
      // time one extra resolve of the same turn start (the runner's own call isn't exposed)
      const peak = Math.max(...out.hist.map((h) => h.bullets.length)); counts.push(peak);
      // time the NEXT turn from this world, every live ship holding its controls with guns on (a busy turn)
      const cmds = Object.fromEntries(out.world.ships.filter((s) => s.hp > 0).map((s) => [s.id, { ...s.ctl, fire: true }]));
      const t0 = performance.now(); for (let k = 0; k < 5; k++) S.resolveTurn(out.world, cmds); times.push((performance.now() - t0) / 5);
    } });
  }
  counts.sort((a, b) => a - b);
  times.sort((a, b) => a - b);
  console.log(`gun life ${life ?? WEAPONS.gun.life + ' s backstop + cull ' + S.CULL.D + ' m'} s: peak rounds in flight per turn median ${counts[counts.length >> 1]} max ${counts[counts.length - 1]} | busy resolveTurn median ${times[times.length >> 1].toFixed(1)} ms max ${times[times.length - 1].toFixed(1)} ms`);
}
