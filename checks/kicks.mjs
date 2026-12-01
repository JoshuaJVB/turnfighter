// Burst thruster (sim.js KICK, 2026-12-01; on in every scenario since then). AI v AI on the 3v3:
//  1. does the AI use kicks, and what for (direction, when in the turn, range to its target)?
//  2. is a side that may kick (ZG.W_KICK = W) better than one that never does (W_KICK null), each way round?
//  3. replays: every match is recorded (orders + start states, as matchrec) and re-run with replay.js; drift must be
//     only the export's rounding (< 1 cm).
// Usage: node checks/kicks.mjs [N=20] [W=60] [map=open]
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset, CURRENT } from '../tuning.js';
import { replayRecord } from '../replay.js';
import { packOrder, packState } from '../matchrec.js';
import * as S from '../sim.js';

applyBomberPreset();
const N = +(process.argv[2] ?? 20), W = process.argv[3] === 'null' ? null : +(process.argv[3] ?? 60), map = process.argv[4] ?? 'open';
const pilot = (w) => (me, h, f, a, o) => planShip(me, h, f, a, { ...o, zg: { ...(o.zg ?? {}), W_KICK: w } });
let worstDrift = 0;
const res = { kickA: { wins: 0, losses: 0, draws: 0 }, kickB: { wins: 0, losses: 0, draws: 0 } };
const uses = { n: 0, dir: {}, at: {}, range: [], perShipTurns: 0 };
for (const [label, P, kicker] of [['kickA', { a: pilot(W), b: pilot(null) }, 'a'], ['kickB', { a: pilot(null), b: pilot(W) }, 'b']]) {
  for (let k = 0; k < N; k++) {
    const seed = `kk-${k}`, turns = [];
    const r = runMatch({ scenario: SCENARIOS.instant3v3, seed, map, planners: P, maxTurns: 30,
      onTurn: (out, t, { world, cmds }) => {
        const s = {}, c = {};
        for (const sh of world.ships) if (sh.hp > 0) { s[sh.id] = packState(sh); if (cmds[sh.id]) c[sh.id] = packOrder(cmds[sh.id]); }
        turns.push({ n: t, cmds: c, s });
        for (const sh of world.ships) {
          if (sh.hp <= 0 || sh.team !== kicker) continue;
          uses.perShipTurns++;
          const o = cmds[sh.id], parts = Array.isArray(o) ? o : [{ t: 0, cmd: o }];
          for (const p of parts) if (p.cmd.kick && sh.kc > 0) {
            uses.n++; uses.dir[p.cmd.kick] = (uses.dir[p.cmd.kick] ?? 0) + 1; uses.at[p.t] = (uses.at[p.t] ?? 0) + 1;
            const foes = world.ships.filter((x) => x.team !== sh.team && x.hp > 0);
            if (foes.length) uses.range.push(Math.min(...foes.map((x) => S.len(S.sub(x.pos, sh.pos)))));
          }
        }
      } });
    const rep = replayRecord({ meta: { scenario: 'instant3v3', seed, approach: 'random', distance: 'medium', map, bombers: CURRENT }, turns });
    worstDrift = Math.max(worstDrift, rep.maxErr);
    const o = res[label];
    if (r.winner === kicker) o.wins++; else if (r.winner === 'draw') o.draws++; else o.losses++;
  }
}
const rg = [...uses.range].sort((a, b) => a - b), q = (p) => rg.length ? rg[Math.floor(p * (rg.length - 1))].toFixed(0) : '-';
console.log(`W_KICK ${W}, ${N} seeds each way, map ${map}, 30-turn limit`);
console.log(`kicking side as a: won ${res.kickA.wins}, lost ${res.kickA.losses}, draws ${res.kickA.draws}`);
console.log(`kicking side as b: won ${res.kickB.wins}, lost ${res.kickB.losses}, draws ${res.kickB.draws}`);
console.log(`kicks used: ${uses.n} (${(100 * uses.n / Math.max(1, uses.perShipTurns)).toFixed(1)}% of ship-turns); by direction ${JSON.stringify(uses.dir)}; at s ${JSON.stringify(uses.at)}`);
console.log(`range to nearest enemy when kicking: 10% ${q(0.1)} m, median ${q(0.5)} m, 90% ${q(0.9)} m`);
console.log(`replay drift (worst, m): ${worstDrift}`);
