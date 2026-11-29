// ai.js planShip (v1 default) must equal the aim-5 variant the held-out judgement measured.
import { runMatch } from '../match_runner.js';
import { planShip, searchManeuver, V0_WEIGHTS } from '../ai.js';
import { SCENARIOS } from '../data/scenarios.js';
const aim5 = (m, h, f, a, o) => searchManeuver(m, h, f, a, { ...o, weights: { ...V0_WEIGHTS, aim: 5 } });
let ok = 0;
for (const sc of ['instant3v3', 'intercept']) {
  const x = JSON.stringify(runMatch({ scenario: SCENARIOS[sc], seed: 'v1', planners: { a: planShip, b: planShip }, maxTurns: 10 }));
  const y = JSON.stringify(runMatch({ scenario: SCENARIOS[sc], seed: 'v1', planners: { a: aim5, b: aim5 }, maxTurns: 10 }));
  if (x === y) ok++;
}
console.log(`${ok}/2 identical`);
