// Range at which each gun hit landed (shooter to target at the hit frame), split by who fired (side a vs b) and
// target kind, from exported matches. node checks/hit_ranges.mjs files...
import fs from 'node:fs';
import * as S from '../sim.js';
import { replayRecord } from '../replay.js';
const out = {};
for (const f of process.argv.slice(2)) {
  const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
  const team = Object.fromEntries(rec.meta.ships.map((s) => [s.id, s.team])), type = Object.fromEntries(rec.meta.ships.map((s) => [s.id, s.type]));
  const r = replayRecord(rec, { keepHist: true });
  for (const t of r.turns) for (const e of t.events) {
    if (e.type !== 'hit' || e.flak) continue;
    const fr = t.hist[e.frame].ships, a = fr.find((x) => x.id === e.by), b = fr.find((x) => x.id === e.on);
    if (!a || !b) continue;
    const k = `${team[e.by] === 'a' ? 'you (a)' : 'AI (b)'} -> ${/bomber/.test(type[e.on]) ? 'bomber' : 'fighter'}${type[e.by] === 'fighterShotgun' ? ' [shotgun]' : ''}`;
    (out[k] ??= []).push(S.len(S.sub(b.pos, a.pos)));
  }
}
for (const [k, v] of Object.entries(out)) { v.sort((x, y) => x - y); console.log(`${k.padEnd(28)} ${String(v.length).padStart(3)} hits, range median ${v[Math.floor(v.length / 2)].toFixed(0)} m, max ${v[v.length - 1].toFixed(0)} m`); }
