// What do "no-exit" turns have in common? (2026-11-30; follows checks/flak_target_options.mjs, same rules.)
// A no-exit turn: the ship under fire (most flak shells aimed at it) has none of ~23 simple alternative orders that
// take no flak this turn. For each one, record:
//   range     : distance to the nearest live bomber at the turn start
//   shells    : aimed at it, split OLD (already flying at the turn start, fired on an earlier turn: their burst point
//               and time were set when fired, range fuse) and NEW (fired this turn, aimed at where it is going)
//   cause     : for the alternative that took the least flak: how much came from OLD vs NEW shells, and the earliest
//               damaging burst time in the turn
//   warned    : did the previous turn's NEXT FLAK lamp (played plan, everyone holding, enemy guns off) show damage
//               from those OLD shells?  escapable earlier: did ANY simple alternative on the previous turn keep both
//               that turn's FLAK and NEXT FLAK dark?
// Sources: your exported intercepts (recorded orders, each file's own preset) and N AI v AI intercepts (current preset).
// Usage: node checks/flak_noexit.mjs [N=10]
import fs from 'node:fs';
import * as S from '../sim.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
import { unpackOrder } from '../matchrec.js';
import { applyBomberPreset, CURRENT } from '../tuning.js';
import { runMatch } from '../match_runner.js';
import { planShip } from '../ai_zerog.js';

const N = +(process.argv[2] ?? 10);
// what-if: FLAK='{"rate":2}' is applied on top of the preset (yours: each file's own; AI: current), and
// YOU then re-runs your recorded orders under it
const FLAK = process.env.FLAK ? JSON.parse(process.env.FLAK) : null;
const preset = (name) => { applyBomberPreset(name); if (FLAK) Object.assign(S.WEAPONS.flak, FLAK); if (process.env.SAT) S.TUNE.turretSat = +process.env.SAT; }; // SAT=0.5: saturation what-if
if (FLAK) console.log('what-if:', process.env.FLAK);
const base = { main: 0, retro: 0, strafe: 0, vert: 0, pitch: 0, roll: 0, yaw: 0 };
const ALTS = [{}];
for (const [k, v] of [['main', 1], ['retro', 1], ['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push({ [k]: v });
for (const a of [['main', 1], ['retro', 1]]) for (const b of [['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push({ [a[0]]: a[1], [b[0]]: b[1] });
for (const [k, v] of [['pitch', 1], ['pitch', -1], ['yaw', 1], ['yaw', -1]]) { ALTS.push({ [k]: v, main: 1 }); ALTS.push({ [k]: v, retro: 1 }); }
const DT = S.SCRAMBLE.DT;
const isB = (s) => S.defOf(s).role === 'bomber';
// flak hits on ship id as { frame, damage, bid }: from 'burst' events (the 'hit' events carry no shell id)
const flakHits = (r, id) => r.events.filter((e) => e.type === 'burst').flatMap((e) => e.hits.filter((h) => h.on === id).map((h) => ({ frame: e.frame, damage: h.damage, bid: e.bid })));
const gunsOffB = (world, c) => Object.fromEntries(Object.entries(c).map(([id, o]) => [id, world.ships.find((x) => x.id === id)?.team === 'b'
  ? (Array.isArray(o) ? o.map((p) => ({ t: p.t, cmd: { ...p.cmd, fire: false } })) : { ...o, fire: false }) : o]));
const hold = (c) => Object.fromEntries(Object.entries(c).map(([id, o]) => { const x = { ...S.lastCmd(o) }; delete x.fw; return [id, x]; }));
const alt = (cmds, id, o) => ({ ...cmds, [id]: { ...base, ...o, fire: S.lastCmd(cmds[id]).fire } });

// previous-turn lamps for ship id: { flak this turn, next-turn damage from shells flying at its end (only those in `which`, if given) }
function lamps(world, cmds, id, which) {
  const c = gunsOffB(world, cmds), r1 = S.resolveTurn(world, c);
  const flying = new Set(r1.world.bullets.filter((b) => b.kind === 'flak').map((b) => b.bid));
  const r2 = S.resolveTurn(r1.world, hold(c));
  const nx = flakHits(r2, id).filter((e) => flying.has(e.bid) && (!which || which.has(e.bid))).reduce((a, e) => a + e.damage, 0);
  return { now: flakHits(r1, id).reduce((a, e) => a + e.damage, 0), next: nx };
}

function study(rows, world, cmds, out, aimedAt, prev, tag) {
  out.hist.forEach((h) => { for (const b of h.bullets) if (b.kind === 'flak' && !aimedAt.has(b.bid)) {
    const foes = h.ships.filter((s) => s.team !== b.team && s.hp > 0);
    if (foes.length) aimedAt.set(b.bid, foes.reduce((x, y) => (S.len(S.sub(x.pos, b.pos)) < S.len(S.sub(y.pos, b.pos)) ? x : y)).id);
  } });
  const old = new Set(world.bullets.filter((b) => b.kind === 'flak').map((b) => b.bid));
  const count = {};
  for (const bid of new Set(out.hist.flatMap((h) => h.bullets.filter((b) => b.kind === 'flak').map((b) => b.bid)))) { const t = aimedAt.get(bid); if (t) (count[t] ??= { old: 0, new: 0 })[old.has(bid) ? 'old' : 'new']++; }
  const cands = world.ships.filter((s) => s.team === 'a' && s.hp > 0 && cmds[s.id] && count[s.id]);
  if (!cands.length) return;
  const tgt = cands.reduce((x, y) => (count[x.id].old + count[x.id].new >= count[y.id].old + count[y.id].new ? x : y));
  let best = null, clean = 0;
  for (const o of ALTS) {
    const hits = flakHits(S.resolveTurn(world, alt(cmds, tgt.id, o)), tgt.id), dmg = hits.reduce((a, e) => a + e.damage, 0);
    if (dmg === 0) clean++;
    if (!best || dmg < best.dmg) best = { dmg, hits };
  }
  if (clean > 0) return rows.push({ tag, exit: true });
  const oldD = best.hits.filter((e) => old.has(e.bid)).reduce((a, e) => a + e.damage, 0), newD = best.dmg - oldD;
  const range = Math.min(...world.ships.filter((s) => isB(s) && s.hp > 0).map((b) => S.len(S.sub(b.pos, tgt.pos))));
  const firstT = Math.min(...best.hits.map((e) => e.frame)) * DT;
  let warned = null, escapable = null;
  const oldHit = new Set(best.hits.filter((e) => old.has(e.bid)).map((e) => e.bid));
  if (prev && oldHit.size && prev.cmds[tgt.id]) {
    warned = lamps(prev.world, prev.cmds, tgt.id, oldHit).next > 0;
    escapable = ALTS.some((o) => { const L = lamps(prev.world, alt(prev.cmds, tgt.id, o), tgt.id); return L.now === 0 && L.next === 0; });
  }
  rows.push({ tag, exit: false, id: tgt.id, range, shOld: count[tgt.id].old, shNew: count[tgt.id].new, oldD, newD, firstT, warned, escapable });
}

function report(name, rows) {
  const nx = rows.filter((r) => !r.exit), n = nx.length, pct = (k) => `${k} (${(100 * k / Math.max(1, n)).toFixed(0)}%)`;
  const med = (x) => { const s = [...x].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : NaN; };
  console.log(`\n${name}: ${rows.length} turns with a ship under fire, ${n} no-exit (${(100 * n / Math.max(1, rows.length)).toFixed(0)}%)`);
  if (!n) return;
  const band = (lo, hi) => nx.filter((r) => r.range >= lo && r.range < hi).length, all = (lo, hi) => rows.filter((r) => r.range == null || true).length;
  const pb = nx.filter((r) => r.newD > 0 && r.oldD === 0 && r.range < 600).length;
  console.log(`  point-blank (only shells fired this turn, < 600 m): ${pct(pb)} = ${(100 * pb / Math.max(1, rows.length)).toFixed(0)}% of all under-fire turns`);
  console.log(`  range to nearest bomber: <500 m ${band(0, 500)}, 500-900 ${band(500, 900)}, 900-1200 ${band(900, 1200)}, >=1200 ${band(1200, 1e9)} | median ${med(nx.map((r) => r.range)).toFixed(0)} m`);
  const onlyOld = nx.filter((r) => r.oldD > 0 && r.newD === 0).length, onlyNew = nx.filter((r) => r.newD > 0 && r.oldD === 0).length;
  console.log(`  least-damage plan's flak came from: only OLD shells (fired an earlier turn) ${pct(onlyOld)}, only NEW (fired this turn) ${pct(onlyNew)}, both ${pct(n - onlyOld - onlyNew)}`);
  console.log(`  earliest damaging burst in the turn: < 0.5 s ${pct(nx.filter((r) => r.firstT < 0.5).length)}, 0.5-1.2 s ${pct(nx.filter((r) => r.firstT >= 0.5 && r.firstT < 1.2).length)}, >= 1.2 s ${pct(nx.filter((r) => r.firstT >= 1.2).length)}`);
  console.log(`  shells aimed at it: old median ${med(nx.map((r) => r.shOld))}, new median ${med(nx.map((r) => r.shNew))}; least damage median ${med(nx.map((r) => r.oldD + r.newD)).toFixed(2)}`);
  const w = nx.filter((r) => r.warned !== null);
  console.log(`  of ${w.length} hit by OLD shells: NEXT FLAK lamp lit on the previous turn ${w.filter((r) => r.warned).length}, a simple plan on the previous turn kept both lamps dark ${w.filter((r) => r.escapable).length}`);
  if (process.env.VERBOSE) for (const r of nx) console.log(`   ${r.tag} ${r.id} ${r.range.toFixed(0)} m, shells old ${r.shOld} new ${r.shNew}, least dmg old ${r.oldD.toFixed(2)} new ${r.newD.toFixed(2)}, first ${r.firstT.toFixed(2)} s, warned ${r.warned}, escapable earlier ${r.escapable}`);
}

// your matches
const rowsYou = [];
for (const f of fs.readdirSync('playtests').filter((x) => /intercept.*\.json$/.test(x))) {
  const rec = JSON.parse(fs.readFileSync('playtests/' + f, 'utf8')), m = rec.meta;
  if (process.env.CUR) preset(CURRENT); else if (String(m.bombers ?? '').startsWith('preset')) preset(m.bombers); // CUR=1: re-run your orders under the current preset
  const info = buildMatch(SCENARIOS[m.scenario], { approach: m.approach, distance: m.distance, seed: m.seed, rocks: m.rocks, map: m.map });
  for (const e of info.ships) e.type = m.ships?.find((x) => x.id === e.id)?.type ?? e.type;
  let world = { ships: info.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
  const exits = Object.fromEntries(info.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
  S.setRocks(info.rocks);
  const aimedAt = new Map(); let prev = null;
  for (const t of rec.turns) {
    const cmds = Object.fromEntries(Object.entries(t.cmds).map(([id, o]) => [id, unpackOrder(o)]));
    const out = S.resolveTurn(world, cmds);
    study(rowsYou, world, cmds, out, aimedAt, prev, `${m.seed} T${t.n} (${m.bombers})`);
    prev = { world, cmds }; world = out.world;
    for (const s of [...world.ships]) if (s.hp > 0 && exits[s.id] && S.len(S.sub(s.pos, exits[s.id])) <= 200) world.ships = world.ships.filter((x) => x.id !== s.id);
  }
}
report('YOU (your intercept exports, their own presets)', rowsYou);

preset(CURRENT);
const rowsAi = [];
for (let k = 0; k < N; k++) {
  const aimedAt = new Map(); let prev = null, n = 0;
  runMatch({ scenario: SCENARIOS.intercept, seed: `nx-${k}`, map: 'open', planners: { a: planShip, b: planShip }, maxTurns: 45,
    onTurn: (out, _t, { world, cmds }) => { n++; study(rowsAi, world, cmds, out, aimedAt, prev, `nx-${k} T${n}`); prev = { world, cmds }; } });
}
report(`AI v AI (${CURRENT}, ${N} intercepts)`, rowsAi);
