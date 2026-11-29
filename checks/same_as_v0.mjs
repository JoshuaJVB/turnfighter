// The weight-set refactor must not change behaviour: ai.js with V0_WEIGHTS == ai_versions/v0.js, match for match.
import { runMatch } from '../match_runner.js';
import { searchManeuver as cur } from '../ai.js';
import { planShip as v0 } from '../ai_versions/v0.js';
import { SCENARIOS } from '../data/scenarios.js';
import { createHash } from 'node:crypto';
const h = (r) => createHash('sha1').update(JSON.stringify(r)).digest('hex').slice(0, 12);
let same = 0, n = 0;
for (const sc of ['instant3v3', 'intercept', 'escort']) for (const seed of ['eq-1', 'eq-2']) {
  const a = runMatch({ scenario: SCENARIOS[sc], seed, planners: { a: cur, b: cur }, maxTurns: 15 });
  const b = runMatch({ scenario: SCENARIOS[sc], seed, planners: { a: v0, b: v0 }, maxTurns: 15 });
  n++; if (h(a) === h(b)) same++; console.log(sc, seed, h(a), h(b));
}
console.log(`${same}/${n} identical`);
