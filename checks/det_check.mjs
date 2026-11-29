// Determinism: the same scenario + seed played twice in one process (with other matches in between) gives identical results.
import { runMatch } from '../match_runner.js';
import { planShip } from '../ai.js';
import { SCENARIOS } from '../data/scenarios.js';
import { createHash } from 'node:crypto';
const h = (r) => createHash('sha1').update(JSON.stringify(r)).digest('hex').slice(0, 12);
const P = { a: planShip, b: planShip };
const first = runMatch({ scenario: SCENARIOS.intercept, seed: 'det-1', planners: P, maxTurns: 12 });
runMatch({ scenario: SCENARIOS.instant3v3, seed: 'other', planners: P, maxTurns: 5 }); // something else in between
const second = runMatch({ scenario: SCENARIOS.intercept, seed: 'det-1', planners: P, maxTurns: 12 });
console.log('run 1', h(first), first.winner, first.turns, first.title);
console.log('run 2', h(second), second.winner, second.turns, second.title);
console.log(h(first) === h(second) ? 'IDENTICAL' : 'DIFFERENT');
console.log(JSON.stringify(first.metrics));
