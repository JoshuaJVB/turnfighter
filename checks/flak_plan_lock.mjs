// Do the turrets' shots depend on the target's plan this turn? (2026-11-30, TUNE.turretPlan)
// From AI v AI intercept turns where flak is fired: re-run the same turn with the most-targeted attacker flying
// different orders (coast, full main, strafe left, vert up) and compare every flak shell fired: when it appears,
// where, and its velocity. turretPlan on: identical across plans (locked at the turn start). Off: they follow you.
// Usage: node checks/flak_plan_lock.mjs [N=3]
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';
import * as S from '../sim.js';

const N = +(process.argv[2] ?? 3);
const ORDERS = [{}, { main: 1 }, { strafe: -1 }, { vert: 1 }];
const base = { main: 0, retro: 0, strafe: 0, vert: 0, pitch: 0, roll: 0, yaw: 0, fire: false };
const shellsFired = (world, r) => { const before = new Set(world.bullets.map((b) => b.bid)), out = new Map();
  r.hist.forEach((h, i) => { for (const b of h.bullets) if (b.kind === 'flak' && !before.has(b.bid) && !out.has(b.bid)) out.set(b.bid, `${i}|${b.pos.map((x) => x.toFixed(3))}|${b.vel.map((x) => x.toFixed(3))}`); });
  return out; };
for (const preset of ['preset-2026-11-30d', 'preset-2026-11-30e']) {
  applyBomberPreset(preset); if (process.env.SAT) S.TUNE.turretSat = +process.env.SAT;
  let turns = 0, same = 0, shells = 0;
  for (let k = 0; k < N; k++) runMatch({ scenario: SCENARIOS.intercept, seed: `pl-${k}`, map: 'open', planners: { a: planShip, b: planShip }, maxTurns: 12,
    onTurn: (out, _t, { world, cmds }) => {
      const fired = shellsFired(world, out); if (!fired.size) return;
      // the attacker nearest the bombers at the turn start
      const bs = world.ships.filter((s) => S.defOf(s).role === 'bomber' && s.hp > 0), att = world.ships.filter((s) => s.team === 'a' && s.hp > 0 && cmds[s.id]);
      if (!bs.length || !att.length) return;
      const tgt = att.reduce((x, y) => (Math.min(...bs.map((b) => S.len(S.sub(b.pos, x.pos)))) <= Math.min(...bs.map((b) => S.len(S.sub(b.pos, y.pos)))) ? x : y));
      const runs = ORDERS.map((o) => shellsFired(world, S.resolveTurn(world, { ...cmds, [tgt.id]: { ...base, ...o } })));
      const key = (m) => [...m.entries()].sort().join(';');
      turns++; shells += runs[0].size; if (runs.every((m) => key(m) === key(runs[0]))) same++;
    } });
  console.log(`${preset}: ${turns} turns with flak fired, salvo identical for all 4 plans of the nearest attacker in ${same} (${(100 * same / Math.max(1, turns)).toFixed(0)}%), ${shells} shells compared`);
}
