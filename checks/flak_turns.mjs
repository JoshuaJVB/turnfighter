// Per-turn flak story of an exported match (2026-11-30): for each turn, per attacker (side a): range to the nearest
// live bomber at the start and end, flak shells fired that turn, bursts and how close each burst came to that
// attacker (closest pass of any burst; blast radius from the file's preset), flak damage taken.
// Usage: node checks/flak_turns.mjs playtests/<file>.json
import fs from 'node:fs';
import { replayRecord } from '../replay.js';
import * as S from '../sim.js';

const rec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const res = replayRecord(rec, { keepHist: true }); // applies the file's bomber preset
const W = S.WEAPONS.flak;
console.log(`${process.argv[2].split(/[\\/]/).pop()}  preset ${rec.meta.bombers}: flak rate ${W.rate}/s per turret, blast ${W.blast} m, fuse ${W.fuse} m, dmg ${W.damage}, spread ${W.spread} deg, reach ${(W.speed * W.life).toFixed(0)} m`);
res.turns.forEach((t, ti) => {
  const h0 = t.hist[0].ships, hN = t.hist[t.hist.length - 1].ships;
  const shells = new Set(); for (const h of t.hist) for (const b of h.bullets) if (b.kind === 'flak') shells.add(b.bid);
  const bursts = t.events.filter((e) => e.type === 'burst');
  const lines = [];
  for (const s of h0.filter((x) => x.team === 'a' && x.hp > 0)) {
    const nb = (ships, id) => { const me = ships.find((x) => x.id === id); const bs = ships.filter((b) => b.type === 'bomber' && b.hp > 0); return me && bs.length ? Math.min(...bs.map((b) => S.len(S.sub(b.pos, me.pos)))) : NaN; };
    const near = bursts.map((e) => { const me = t.hist[e.frame]?.ships.find((x) => x.id === s.id); return me ? S.len(S.sub(e.pos, me.pos)) : Infinity; });
    const dmg = t.events.filter((e) => e.type === 'hit' && e.flak && e.on === s.id).reduce((a, e) => a + e.damage, 0);
    const within = near.filter((d) => d <= W.blast).length, within2 = near.filter((d) => d <= 2 * W.blast).length;
    lines.push(`${s.id} bomber ${nb(h0, s.id).toFixed(0)}->${nb(hN, s.id).toFixed(0)} m, closest burst ${Math.min(...near).toFixed(0)} m, bursts within blast ${within}, within 2x ${within2}, flak dmg ${dmg.toFixed(2)}`);
  }
  console.log(`T${t.n}: ${shells.size} shells in flight, ${bursts.length} bursts | ` + lines.join(' | '));
});
