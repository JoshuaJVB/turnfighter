// Behaviour fingerprint: AI vs AI (current zerog pilot) on every scenario x a few maps x seeds; hashes every turn's end
// state. Run before and after a refactor that must not change behaviour, and diff the output.
// node checks/fingerprint.mjs > before.txt   (then after the change)   diff before.txt after.txt
import { createHash } from 'node:crypto';
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';

applyBomberPreset();
// bullet ids (bid, display only) are left out so the hash covers behaviour, comparable with older runs
const noBid = (k, v) => (k === 'bid' ? undefined : v);
const P = { a: planShip, b: planShip };
let all = createHash('sha1');
for (const sc of Object.keys(SCENARIOS)) for (const map of ['open', 'fields', 'bigrock']) for (const seed of ['fp-1', 'fp-2']) {
  const h = createHash('sha1');
  const r = runMatch({ scenario: SCENARIOS[sc], seed, map, planners: P, maxTurns: 12, onTurn: (out) => h.update(JSON.stringify(out.hist[out.hist.length - 1], noBid)) });
  const d = h.update(JSON.stringify(r, noBid)).digest('hex').slice(0, 12);
  all.update(d);
  console.log(`${sc} ${map} ${seed}: ${d} ${r.winner} ${r.turns} turns`);
}
console.log('ALL', all.digest('hex').slice(0, 12));
