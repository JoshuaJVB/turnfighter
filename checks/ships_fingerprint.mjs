// Ships-only fingerprint (2026-11-30): like fingerprint.mjs but hashes only ship states and hit events, not bullets,
// so a change to how long rounds stay in memory shows up only if it changes what happens to ships.
// node checks/ships_fingerprint.mjs > a.txt  (then after the change)  diff a.txt b.txt
import { createHash } from 'node:crypto';
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';

applyBomberPreset();
const P = { a: planShip, b: planShip };
let all = createHash('sha1');
for (const sc of Object.keys(SCENARIOS)) for (const map of ['open', 'fields', 'bigrock']) for (const seed of ['fp-1', 'fp-2']) {
  const h = createHash('sha1'); let hits = 0;
  const r = runMatch({ scenario: SCENARIOS[sc], seed, map, planners: P, maxTurns: 12, onTurn: (out) => {
    h.update(JSON.stringify(out.hist[out.hist.length - 1].ships));
    const ev = out.events.filter((e) => e.type === 'hit').map((e) => [e.frame, e.on, e.by, e.damage]); hits += ev.length; h.update(JSON.stringify(ev));
  } });
  const d = h.digest('hex').slice(0, 12); all.update(d);
  console.log(`${sc} ${map} ${seed}: ${d} ${r.winner} ${r.turns} turns, ${hits} hits`);
}
console.log('ALL', all.digest('hex').slice(0, 12));
