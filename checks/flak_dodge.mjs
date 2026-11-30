// Flak dodge check (2026-11-29). For every turn in an exported match where one of your ships took flak damage:
// when were the shells that hit it fired (this turn or an earlier one), and could ANY simple plan this turn have
// avoided the damage? Re-runs that turn with the recorded orders for everyone else and ~25 alternative orders for
// the hit ship (full thrust each way, combos, turns), and reports the least flak damage any of them takes.
// Usage: node checks/flak_dodge.mjs playtests/<export>.json [...]
import fs from 'fs';
import * as S from '../sim.js';
import { replayRecord } from '../replay.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
import { unpackOrder } from '../matchrec.js';

const DT = S.SCRAMBLE.DT;
const base = { main: 0, retro: 0, strafe: 0, vert: 0, pitch: 0, roll: 0, yaw: 0 };
const ALTS = [['coast', {}]];
for (const [k, v] of [['main', 1], ['retro', 1], ['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push([`${k}${v > 0 ? '+' : '-'}`, { [k]: v }]);
for (const a of [['main', 1], ['retro', 1]]) for (const b of [['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push([`${a[0]}+${b[0]}${b[1] > 0 ? '+' : '-'}`, { [a[0]]: a[1], [b[0]]: b[1] }]);
for (const [k, v] of [['pitch', 1], ['pitch', -1], ['yaw', 1], ['yaw', -1]]) { ALTS.push([`${k}${v > 0 ? '+' : '-'}+main`, { [k]: v, main: 1 }]); ALTS.push([`${k}${v > 0 ? '+' : '-'}+retro`, { [k]: v, retro: 1 }]); }

for (const file of process.argv.slice(2)) {
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  const res = replayRecord(rec, { keepHist: true });
  console.log(`\n${file.split(/[\\/]/).pop()}  drift ${res.maxErr.toFixed(3)} m, ${res.turns.length} turns, bombers ${rec.meta.bombers ?? 'old'}`);
  // first frame of every shell across the match (absolute frame = turn index * N + i)
  const N = res.turns[0].hist.length - 1, born = new Map();
  res.turns.forEach((t, ti) => t.hist.forEach((h, i) => { for (const b of h.bullets) if (b.kind === 'flak' && !born.has(b.bid)) born.set(b.bid, ti * N + i); }));
  // re-run world turn by turn so we can try alternatives at each turn's start
  const m = rec.meta, info = buildMatch(SCENARIOS[m.scenario], { approach: m.approach, distance: m.distance, seed: m.seed, rocks: m.rocks, map: m.map });
  for (const e of info.ships) e.type = m.ships?.find((x) => x.id === e.id)?.type ?? e.type;
  let world = { ships: info.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
  const exits = Object.fromEntries(info.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
  S.setRocks(info.rocks); // replayRecord left the file's bomber preset applied
  const rows = []; let prev = null; // { world, cmds, r } of the turn before
  rec.turns.forEach((t, ti) => {
    const cmds = Object.fromEntries(Object.entries(t.cmds).map(([id, a]) => [id, unpackOrder(a)]));
    const r = S.resolveTurn(world, cmds);
    const flakOn = {};
    for (const e of r.events) if (e.type === 'burst') for (const h of e.hits) {
      const sh = world.ships.find((x) => x.id === h.on); if (!sh || sh.team !== 'a') continue;
      (flakOn[h.on] ??= []).push({ dmg: h.damage, frame: e.frame, firedAgo: (ti * N + e.frame - (born.get(e.bid) ?? ti * N + e.frame)) * DT, prevTurn: (born.get(e.bid) ?? Infinity) < ti * N + 1 });
    }
    for (const [id, hits] of Object.entries(flakOn)) {
      const sh = world.ships.find((x) => x.id === id);
      if (!cmds[id]) continue; // your bombers fly themselves; only ships you order
      const took = hits.reduce((a, h) => a + h.dmg, 0);
      let best = { dmg: took, name: 'as played' };
      for (const [name, o] of ALTS) {
        const c = { ...cmds, [id]: { ...base, ...o, fire: S.lastCmd(cmds[id]).fire } };
        const rr = S.resolveTurn(world, c);
        const d = rr.events.filter((e) => e.type === 'hit' && e.flak && e.on === id).reduce((a, e) => a + e.damage, 0);
        if (d < best.dmg - 1e-9) best = { dmg: d, name };
      }
      // with the warning one turn earlier: change the turn BEFORE (alternative orders) and hold them into this turn;
      // flak damage on this ship over both turns, vs as played
      let early = '';
      if (prev && hits.some((h) => h.prevTurn) && prev.cmds[id]) {
        const flakDmg = (rr) => rr.events.filter((e) => e.type === 'hit' && e.flak && e.on === id).reduce((a, e) => a + e.damage, 0);
        const played = flakDmg(prev.r) + took;
        let eb = { dmg: played, name: 'as played' };
        for (const [name, o] of ALTS) {
          const alt = { ...base, ...o, fire: S.lastCmd(prev.cmds[id]).fire };
          const r1 = S.resolveTurn(prev.world, { ...prev.cmds, [id]: alt }), r2 = S.resolveTurn(r1.world, { ...cmds, [id]: { ...alt } });
          const d = flakDmg(r1) + flakDmg(r2);
          if (d < eb.dmg - 1e-9) eb = { dmg: d, name };
        }
        early = `  | over both turns: played ${played.toFixed(2)}, best changing the turn before ${eb.dmg.toFixed(2)} (${eb.name})`;
      }
      rows.push({ early, turn: t.n, id, speed: S.len(sh.vel).toFixed(0), hits: hits.map((h) => `${h.dmg.toFixed(2)}@${(h.frame * DT).toFixed(1)}s fired ${h.firedAgo.toFixed(1)}s before${h.prevTurn ? ' (prev turn)' : ''}`).join('; '), took: took.toFixed(2), best: `${best.dmg.toFixed(2)} (${best.name})` });
    }
    prev = { world, cmds, r };
    world = r.world;
    for (const s of [...world.ships]) if (s.hp > 0 && exits[s.id] && S.len(S.sub(s.pos, exits[s.id])) <= 200) world.ships = world.ships.filter((x) => x.id !== s.id);
  });
  for (const r of rows) console.log(`  T${r.turn} ${r.id} ${r.speed} m/s  took ${r.took}  best alternative ${r.best}  | ${r.hits}${r.early}`);
  if (!rows.length) console.log('  no flak damage on ships you order');
}
