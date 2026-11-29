// Did the rocks matter in an exported match? node checks/rock_fight.mjs playtests/file.json
// Re-runs the export (replay.js), then per turn: how far the fight is from the rocks, rocks near each ship,
// line of sight blocked between opposing ships within 1 km, rock impacts.
import fs from 'node:fs';
import * as S from '../sim.js';
import { replayRecord } from '../replay.js';
import { applyBomberPreset } from '../tuning.js';

applyBomberPreset();
const rec = JSON.parse(fs.readFileSync(process.argv[2]));
const r = replayRecord(rec, { keepHist: true });
const rocks = r.rocks, A = rocks.areas ?? [];
console.log(`${rec.meta.map ?? 'open'}: ${rocks.length} rocks, ${A.length} areas, replay mismatch ${r.maxErr.toFixed(4)} m`);
const surf = (p) => Math.min(...rocks.map((k) => S.len(S.sub(p, k.pos)) - k.r));
const cnt = (p, R) => rocks.filter((k) => S.len(S.sub(p, k.pos)) - k.r < R).length;
let los = 0, losN = 0, impacts = 0;
for (const t of r.turns) {
  impacts += t.events.filter((e) => e.type === 'rock').length;
  for (let f = 0; f < t.hist.length; f += 23) {
    const sh = t.hist[f].ships.filter((s) => s.hp > 0);
    for (const a of sh) for (const b of sh) if (a.team === 'a' && b.team === 'b' && S.len(S.sub(a.pos, b.pos)) < 1000) { losN++; if (S.segmentRock(a.pos, S.sub(b.pos, a.pos))) los++; }
  }
  let closest = Infinity; const crowd = {};
  for (let f = 0; f < t.hist.length; f += 5) for (const s of t.hist[f].ships) if (s.hp > 0) { closest = Math.min(closest, surf(s.pos)); crowd[s.id] = Math.max(crowd[s.id] ?? 0, cnt(s.pos, 300)); }
  console.log(`turn ${t.n}: closest any ship got to a rock ${closest.toFixed(0)} m; most rocks within 300 m: ${Object.entries(crowd).map(([id, c]) => `${id} ${c}`).join(', ')}`);
}
console.log(`rock impacts ${impacts}; line of sight blocked in ${los} of ${losN} samples (opposing ships within 1 km)`);
const sh0 = r.turns[0].hist[0].ships;
const c = S.scl(sh0.reduce((s, x) => S.add(s, x.pos), [0, 0, 0]), 1 / sh0.length);
console.log('areas (centre distance from the starts\' midpoint, length): ' + A.map((a) => `${S.len(S.sub(a.ctr, c)).toFixed(0)} m / ${a.L.toFixed(0)} m`).join('; '));
