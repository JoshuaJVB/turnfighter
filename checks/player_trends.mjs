// Player trends across exported matches (2026-11-30, user: "are there trends in the player data or no?").
// One row per match in date order, from the records alone (no re-run): result, turns, damage dealt / taken by your
// fighters and by the enemy's, kills, hit ranges (shooter to target at the start of the hit's turn, plus the hit
// frame's straight-line estimate), planning time, and how you used the controls (cut turns, fire windows, throttle).
// Usage: node checks/player_trends.mjs playtests/*.json
import fs from 'node:fs';
import { unpackOrder } from '../matchrec.js';

const files = process.argv.slice(2).filter((f) => f.endsWith('.json'));
const len = (a) => Math.hypot(...a), sub = (a, b) => a.map((x, i) => x - b[i]);
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const DT = 0.02;
const rows = [];
for (const f of files) {
  const rec = JSON.parse(fs.readFileSync(f, 'utf8')), m = rec.meta;
  const team = Object.fromEntries(m.ships.map((s) => [s.id, s.team]));
  const r = { date: m.date.slice(5, 16).replace('T', ' '), sc: m.scenario, seed: m.seed, ap: m.approachResolved, map: m.map ?? (m.rocks ? 'rocks' : 'open'),
    turns: rec.turns.length, result: rec.end ? (rec.end.title) : 'unfinished', dmgYou: 0, dmgThem: 0, dmgOnYourFighters: 0, killsYou: 0, lostYou: 0,
    hitR: [], planS: [], cutTurns: 0, orderTurns: 0, fwTurns: 0, fireTurns: 0, firstHit: null, mainUse: 0, retroUse: 0, rcsUse: 0 };
  let hpPrev = null;
  for (const t of rec.turns) {
    if (t.n > 1) r.planS.push(t.planS);
    for (const [id, a] of Object.entries(t.cmds)) {
      if (team[id] !== 'a' || /bomber/.test(m.ships.find((s) => s.id === id)?.type ?? '')) continue;
      const o = unpackOrder(a), parts = Array.isArray(o) ? o.map((p) => p.cmd) : [o];
      r.orderTurns++; if (Array.isArray(o) && o.length > 1) r.cutTurns++;
      if (parts.some((c) => c.fire)) r.fireTurns++;
      if (parts.some((c) => c.fw && c.fw.length)) r.fwTurns++;
      r.mainUse += parts[0].main; r.retroUse += parts[0].retro; r.rcsUse += (Math.abs(parts[0].strafe) + Math.abs(parts[0].vert)) / 2;
    }
    for (const [fr, type, by, on, d] of t.ev) {
      if (type !== 'hit' || !by) continue;
      const own = by.split(':')[0];
      if (team[own] === 'a' && team[on] === 'b') { r.dmgYou += d; r.firstHit ??= t.n; const A = t.s[own], B = t.s[on]; if (A && B) r.hitR.push(len(sub(A.slice(0, 3), B.slice(0, 3))) ); }
      if (team[own] === 'b' && team[on] === 'a') { r.dmgThem += d; if (!/bomber/.test(m.ships.find((s) => s.id === on)?.type ?? '')) r.dmgOnYourFighters += d; }
    }
  }
  // kills / losses from who is missing (hp) at the end: last turn's start states + that turn's damage
  const last = rec.turns.at(-1), hp = Object.fromEntries(Object.entries(last.s).map(([id, s]) => [id, s[10]]));
  for (const [, type, , on, d] of last.ev) if (type === 'hit' || type === 'rock') hp[on] = (hp[on] ?? 0) - d;
  for (const s of m.ships) { const h = hp[s.id] ?? 0, dead = h <= 1e-6; if (dead && s.team === 'b') r.killsYou++; if (dead && s.team === 'a' && !/bomber/.test(s.type)) r.lostYou++; }
  rows.push(r);
}
rows.sort((a, b) => a.date.localeCompare(b.date));
const pad = (x, n) => String(x).padEnd(n);
console.log('date         scenario      approach  map     turns result                          dealt taken onFtrs killed lost hitR(med,m) 1stHit planS(med) cut% fw% fire% main retro rcs');
for (const r of rows) console.log([pad(r.date, 12), pad(r.sc, 13), pad(r.ap, 9), pad(r.map, 7), pad(r.turns, 5), pad(r.result.slice(0, 31), 31), pad(r.dmgYou.toFixed(1), 5), pad(r.dmgThem.toFixed(1), 5), pad(r.dmgOnYourFighters.toFixed(1), 6),
  pad(r.killsYou, 6), pad(r.lostYou, 4), pad(med(r.hitR)?.toFixed(0) ?? '-', 12), pad(r.firstHit ?? '-', 6), pad(med(r.planS)?.toFixed(0) ?? '-', 10),
  pad((100 * r.cutTurns / r.orderTurns).toFixed(0), 4), pad((100 * r.fwTurns / r.orderTurns).toFixed(0), 3), pad((100 * r.fireTurns / r.orderTurns).toFixed(0), 5),
  pad((r.mainUse / r.orderTurns).toFixed(2), 4), pad((r.retroUse / r.orderTurns).toFixed(2), 5), (r.rcsUse / r.orderTurns).toFixed(2)].join(' '));
