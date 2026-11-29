// node checks/analyze_match.mjs match1.json [match2.json ...] [--team a]
// Reads exported matches and summarises how one side's FIGHTERS flew (default: side a = the player), in the terms
// the zero-g AI (ai_zerog.js ZG) is tuned with. Uses the recorded start-of-turn states and each turn's inputs.
// Relative to each ship's chosen target (rec 'tgt', else the nearest enemy):
//   by range band: mean closing speed, crossing (sideways) speed, own speed, and how often main / retro / RCS were used
//   retro onset: the range at which the ship first used retro > 0.5 after closing in from > 1200 m
//   dodges: turns with |strafe| or |vert| >= 0.8, and how many were followed by the opposite sign next turn (a flip)
//   hits: own fighters' hits by range band (from the turn's start range)
import fs from 'node:fs';
import { unpackOrder } from '../matchrec.js';
import { cmdAt } from '../sim.js';

const args = process.argv.slice(2);
const team = args.includes('--team') ? args[args.indexOf('--team') + 1] : 'a';
const files = args.filter((x, i) => x.endsWith('.json') && args[i - 1] !== '--team');
const BANDS = [[1200, Infinity, '>1200'], [800, 1200, '800-1200'], [400, 800, '400-800'], [0, 400, '<400']];
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), len = (a) => Math.sqrt(dot(a, a));
const band = (r) => BANDS.find(([lo, hi]) => r >= lo && r < hi)[2];
const acc = Object.fromEntries(BANDS.map((b) => [b[2], { n: 0, closing: 0, crossing: 0, speed: 0, main: 0, retro: 0, rcs: 0, hits: 0 }]));
let dodges = 0, flips = 0, retroOnsets = [], turnsSeen = 0, planS = [];
for (const f of files) {
  const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
  const teamOf = Object.fromEntries(rec.meta.ships.map((s) => [s.id, s.team])), typeOf = Object.fromEntries(rec.meta.ships.map((s) => [s.id, s.type]));
  const mine = rec.meta.ships.filter((s) => s.team === team && !/bomber/.test(s.type)).map((s) => s.id);
  const prev = {}, wasFar = {}, onsetDone = {};
  for (const t of rec.turns) {
    planS.push(t.planS);
    for (const id of mine) {
      const st = t.s[id], c = t.cmds[id] && cmdAt(unpackOrder(t.cmds[id]), 1); // cut turns: the first part
      if (!st || !c) continue;
      const enemies = Object.keys(t.s).filter((k) => teamOf[k] !== team);
      const tgtId = t.tgt[id] && t.s[t.tgt[id]] ? t.tgt[id] : enemies.sort((x, y) => len(sub(t.s[x].slice(0, 3), st.slice(0, 3))) - len(sub(t.s[y].slice(0, 3), st.slice(0, 3))))[0];
      if (!tgtId) continue;
      const tg = t.s[tgtId], to = sub(tg.slice(0, 3), st.slice(0, 3)), r = len(to), u = to.map((x) => x / r);
      const rv = sub(tg.slice(3, 6), st.slice(3, 6)), closing = -dot(rv, u), crossing = len(sub(rv, u.map((x) => x * dot(rv, u))));
      const b = acc[band(r)];
      b.n++; b.closing += closing; b.crossing += crossing; b.speed += len(st.slice(3, 6));
      b.main += c.main; b.retro += c.retro; b.rcs += (Math.abs(c.strafe) + Math.abs(c.vert)) / 2;
      b.hits += t.ev.filter((e) => e[1] === 'hit' && e[2] === id).length;
      turnsSeen++;
      if (r > 1200) wasFar[id] = true;
      if (wasFar[id] && !onsetDone[id] && c.retro > 0.5) { retroOnsets.push(Math.round(r)); onsetDone[id] = true; }
      const big = (v) => (Math.abs(v) >= 0.8 ? Math.sign(v) : 0);
      const d = [big(c.strafe), big(c.vert)];
      if (d[0] || d[1]) {
        dodges++;
        const p = prev[id];
        if (p && ((d[0] && p[0] === -d[0]) || (d[1] && p[1] === -d[1]))) flips++;
      }
      prev[id] = d;
    }
  }
}
console.log(`${files.length} match(es), side ${team} fighters, ${turnsSeen} ship-turns`);
console.log('range band   ship-turns  closing  crossing  speed   main  retro  rcs   hits');
for (const [, , k] of BANDS) {
  const b = acc[k]; if (!b.n) { console.log(`${k.padEnd(12)} 0`); continue; }
  const m = (x) => (x / b.n);
  console.log(`${k.padEnd(12)} ${String(b.n).padStart(10)}  ${m(b.closing).toFixed(0).padStart(7)}  ${m(b.crossing).toFixed(0).padStart(8)}  ${m(b.speed).toFixed(0).padStart(5)}  ${m(b.main).toFixed(2).padStart(5)}  ${m(b.retro).toFixed(2).padStart(5)}  ${m(b.rcs).toFixed(2).padStart(4)}  ${String(b.hits).padStart(5)}`);
}
console.log(`retro onset after closing from >1200 m: ${retroOnsets.length ? retroOnsets.join(', ') + ' m' : 'none seen'}`);
console.log(`full-RCS dodge turns: ${dodges}, followed by an opposite-sign flip: ${flips}`);
const ps = planS.filter((x) => x > 0).sort((a, b) => a - b);
if (ps.length) console.log(`planning time per turn: median ${ps[Math.floor(ps.length / 2)]} s`);
