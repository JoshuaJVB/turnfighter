// AI flight controller (docs/CUTS-PLAN.md step 4). node checks/ctrl_check.mjs [N]
// AI vs AI with ZG.CTRL on, on Open / Asteroid fields / Big rock. For every AI decision: the order it returns (turn
// parts) must fly EXACTLY the path it scored (S.predict(me, order) == planned path), and the ship must really fly it
// (resolveTurn end position == planned end, for ships alive at the end of the turn). Also: parts per turn, planning ms.
import * as S from '../sim.js';
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';
applyBomberPreset();
const N = +(process.argv[2] ?? 4);
let decisions = 0, exact = 0, flown = 0, flownOk = 0, partsSum = 0, maxParts = 0, ms = 0; const planned = {};
const P = (me, h, f, a, o) => {
  const t0 = performance.now(), r = planShip(me, h, f, a, { ...o, zg: { CTRL: true } }); ms += performance.now() - t0;
  if (S.defOf(me).role !== 'bomber' && r.path) {
    decisions++; const n = Array.isArray(r.cmd) ? r.cmd.length : 1; partsSum += n; maxParts = Math.max(maxParts, n);
    const p2 = S.predict(me, r.cmd);
    if (JSON.stringify(p2.map((s) => s.pos)) === JSON.stringify(r.path.map((s) => s.pos))) exact++;
    planned[me.id] = r.path[S.FRAMES_PER_TURN].pos;
  }
  return r;
};
for (const map of ['open', 'fields', 'bigrock']) for (let g = 0; g < N; g++) {
  runMatch({ scenario: SCENARIOS.instant3v3, seed: `ctrl-${g}`, map, planners: { a: P, b: P }, maxTurns: 20, onTurn: (out) => {
    for (const s of out.world.ships) if (planned[s.id] && s.hp > 0) { flown++; if (S.len(S.sub(s.pos, planned[s.id])) < 1e-9) flownOk++; }
    for (const k of Object.keys(planned)) delete planned[k];
  } });
}
console.log(`${decisions} AI decisions: order flies the scored path exactly in ${exact}; really flown as planned ${flownOk}/${flown}`);
console.log(`parts per turn: mean ${(partsSum / decisions).toFixed(1)}, max ${maxParts}; planning ${(ms / decisions).toFixed(1)} ms per ship-turn`);
console.log(exact === decisions && flownOk === flown ? 'ALL PASS' : 'FAILED');
