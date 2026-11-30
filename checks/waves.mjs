// Reinforcement waves (2026-11-30, spawn.js waves, scenario reinforce3v3). AI v AI on N seeds:
//  - when / for whom each wave arrives, how far from the nearest ship, rock clearance
//  - does the wave reach the fight (damage dealt / taken by wave ships) and how the match ends vs plain 3v3 on the same seeds
//  - replays: the match is recorded (orders + start states, like matchrec) and re-run with replay.js; drift must be 0
// Usage: node checks/waves.mjs [N=20] [map=open]
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset, CURRENT } from '../tuning.js';
import { replayRecord } from '../replay.js';
import { packOrder, packState } from '../matchrec.js';
import * as S from '../sim.js';
import { buildMatch } from '../spawn.js';

applyBomberPreset();
const N = +(process.argv[2] ?? 20), map = process.argv[3] ?? 'open';
const P = { a: planShip, b: planShip }, MAXT = 30;
const rows = [];
let worstDrift = 0;
for (let k = 0; k < N; k++) {
  const seed = `wv-${k}`;
  const turns = [], waveIds = new Set(), arrive = {}, seen = new Set();
  const dmg = { by: 0, on: 0 };
  const S_ROCKS = buildMatch(SCENARIOS.reinforce3v3, { seed, map }).rocks;
  const r = runMatch({ scenario: SCENARIOS.reinforce3v3, seed, map, planners: P, maxTurns: MAXT,
    onTurn: (out, t, { world, cmds }) => {
      // ships in this turn's start world that were not there last turn = arrivals
      const prev = turns.at(-1);
      for (const s of world.ships) if (prev && !seen.has(s.id)) {
        waveIds.add(s.id);
        const others = world.ships.filter((o) => o.hp > 0 && o.id !== s.id && seen.has(o.id));
        arrive[s.id] = { t, near: Math.min(...others.map((o) => S.len(S.sub(o.pos, s.pos)))), team: s.team,
          rock: Math.min(Infinity, ...S_ROCKS.map((q) => S.len(S.sub(q.pos, s.pos)) - q.r)), edge: S.SCRAMBLE.BOUNDS_RADIUS - S.len(s.pos) };
      }
      for (const sh of world.ships) if (!prev) seen.add(sh.id);
      if (prev) for (const id of waveIds) seen.add(id);
      const s = {}, c = {};
      for (const sh of world.ships) if (sh.hp > 0) { s[sh.id] = packState(sh); if (cmds[sh.id]) c[sh.id] = packOrder(cmds[sh.id]); }
      turns.push({ n: t, cmds: c, s });
      for (const e of out.events) if (e.type === 'hit') { if (waveIds.has(e.by)) dmg.by += e.damage; if (waveIds.has(e.on)) dmg.on += e.damage; }
    } });
  const plain = runMatch({ scenario: SCENARIOS.instant3v3, seed, map, planners: P, maxTurns: MAXT });
  const rep = replayRecord({ meta: { scenario: 'reinforce3v3', seed, approach: 'random', distance: 'medium', map, bombers: CURRENT }, turns });
  worstDrift = Math.max(worstDrift, rep.maxErr);
  const w = r.waves[0], a = Object.values(arrive);
  rows.push({ seed, side: w.side, turn: w.turn, arrived: a.length, near: a.length ? Math.min(...a.map((x) => x.near)) : null,
    rock: a.length ? Math.min(...a.map((x) => x.rock)) : null, edge: a.length ? Math.min(...a.map((x) => x.edge)) : null,
    dmgBy: dmg.by, dmgOn: dmg.on, winner: r.winner, turns: r.turns, plainWinner: plain.winner, plainTurns: plain.turns, drift: rep.maxErr });
}
console.log('seed      side turn arrived nearest(m) rockGap(m) edgeGap(m) dmgBy dmgOn | winner turns | plain3v3 winner turns | drift');
for (const x of rows) console.log(`${x.seed.padEnd(9)} ${x.side.padEnd(4)} ${String(x.turn).padEnd(4)} ${String(x.arrived).padEnd(7)} ${String(x.near?.toFixed(0)).padEnd(10)} ${String(x.rock?.toFixed(0)).padEnd(10)} ${String(x.edge?.toFixed(0)).padEnd(10)} ${x.dmgBy.toFixed(1).padEnd(5)} ${x.dmgOn.toFixed(1).padEnd(5)} | ${x.winner.padEnd(6)} ${String(x.turns).padEnd(5)} | ${x.plainWinner.padEnd(15)} ${String(x.plainTurns).padEnd(5)} | ${x.drift.toFixed(4)}`);
const by = (side) => rows.filter((x) => x.side === side);
for (const side of ['a', 'b']) {
  const g = by(side); if (!g.length) continue;
  const wins = (arr, key) => arr.filter((x) => x[key] === side).length;
  console.log(`wave for ${side}: ${g.length} matches; that side won ${wins(g, 'winner')} (plain 3v3, same seeds: ${wins(g, 'plainWinner')}); draws ${g.filter((x) => x.winner === 'draw').length} (plain ${g.filter((x) => x.plainWinner === 'draw').length})`);
}
console.log(`mean turns: reinforcements ${(rows.reduce((s, x) => s + x.turns, 0) / N).toFixed(1)}, plain ${(rows.reduce((s, x) => s + x.plainTurns, 0) / N).toFixed(1)}; wave ships dealt ${(rows.reduce((s, x) => s + x.dmgBy, 0) / N).toFixed(2)} / took ${(rows.reduce((s, x) => s + x.dmgOn, 0) / N).toFixed(2)} dmg per match; matches where the wave arrived: ${rows.filter((x) => x.arrived).length}/${N}`);
console.log(`replay drift (worst, m): ${worstDrift}`);
