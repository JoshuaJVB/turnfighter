// Match recorder: a small file per match that (1) replays the match exactly and (2) can be analysed even if the
// sim changes later. Kept small enough to share on Discord without Nitro (a 45-turn 3v3 is well under 100 KB).
//
// Format 'turnfighter-match' v2 (v1 = the same without cut turns; both load):
//   meta:   game code hash, date, scenario, seed, approach, distance, map (or rocks on/off before maps), ships [{id, team, type}],
//           bombers (preset name), enemyGhosts ('truth' = enemy ghosts drawn from the AI's real orders; absent = the
//           older 'repeats last turn' guess)
//   turns:  one entry per resolved turn:
//     n       turn number
//     planS   seconds the player spent planning this turn
//     cmds    { shipId: [main, retro, strafe, vert, pitch, roll, yaw, fire, brake] }  every ship, full precision
//             (exact inputs: with the seed these replay the match exactly, no AI needed)
//             v2: a turn cut into parts (docs/CUTS-PLAN.md) is a list of [t, main, ..., brake], one per part, t in s
//             from the start of the turn (first t = 0). An uncut turn is stored exactly as in v1.
//     tgt     { shipId: targetId } the player's chosen target per ship (AI targets for AI ships)
//     s       { shipId: [px,py,pz, vx,vy,vz, qx,qy,qz,qw, hp] } state at the START of the turn, rounded
//             (cm / mm/s / 1e-5; analysis can use these without re-running the sim)
//     ev      [[frame, type, by, on, damage]] hits and rock impacts this turn
//   end:    { done, title, status, turns }
export const CMD_KEYS = ['main', 'retro', 'strafe', 'vert', 'pitch', 'roll', 'yaw', 'fire', 'brake'];
const r2 = (x) => Math.round(x * 100) / 100, r5 = (x) => Math.round(x * 1e5) / 1e5;

// v2 + fire window (2026-11-30): an input set with a fire window (sim.js inFireWindow) gets it as a 10th element,
// [[a, b], ...] sim steps; files without it load as before.
// + kick (2026-12-01, sim.js KICK): an input set with a kick gets it as an 11th element (the 10th is the fire window or
// null).
export function packCmd(c) {
  const v = CMD_KEYS.map((k) => (k === 'fire' || k === 'brake' ? (c[k] ? 1 : 0) : c[k] ?? 0));
  if (c.kick) return [...v, c.fw ? c.fw.map((r) => [...r]) : null, c.kick];
  return c.fw ? [...v, c.fw.map((r) => [...r])] : v;
}
export function unpackCmd(a) {
  const c = {}; CMD_KEYS.forEach((k, i) => { c[k] = k === 'fire' || k === 'brake' ? !!a[i] : a[i]; });
  if (Array.isArray(a[CMD_KEYS.length])) c.fw = a[CMD_KEYS.length].map((r) => [...r]);
  if (typeof a[CMD_KEYS.length + 1] === 'string') c.kick = a[CMD_KEYS.length + 1];
  return c;
}
// A turn order: one input set, or a list of parts [{ t, cmd }] (sim.js cmdAt). One part is stored as a plain input set.
export function packOrder(o) { return Array.isArray(o) ? (o.length === 1 ? packCmd(o[0].cmd) : o.map((p) => [p.t, ...packCmd(p.cmd)])) : packCmd(o); }
export function unpackOrder(a) { return Array.isArray(a[0]) ? a.map(([t, ...c]) => ({ t, cmd: unpackCmd(c) })) : unpackCmd(a); }
export function packState(s) { const v = [...s.pos.map(r2), ...s.vel.map(r2), ...s.q.map(r5), r2(s.hp)]; return s.kc == null ? v : [...v, s.kc, s.kr]; } // + kick charges, turns to the next

export function createRecorder(meta) {
  const rec = { format: 'turnfighter-match', v: 2, meta: { ...meta, date: new Date().toISOString() }, turns: [], end: null };
  return {
    rec,
    turn(n, planS, ships, cmds, targets, events) {
      const s = {}, c = {}, tgt = {};
      for (const sh of ships) { if (sh.hp <= 0) continue; s[sh.id] = packState(sh); if (cmds[sh.id]) c[sh.id] = packOrder(cmds[sh.id]); if (targets[sh.id]) tgt[sh.id] = targets[sh.id]; }
      const ev = events.filter((e) => e.type === 'hit' || e.type === 'rock').map((e) => [e.frame, e.type, e.by ?? null, e.on, r2(e.damage)]);
      rec.turns.push({ n, planS: Math.round(planS * 10) / 10, cmds: c, tgt, s, ev });
    },
    finish(res, turns) { rec.end = { done: !!res?.done, title: res?.done ? res.title : 'UNFINISHED', status: res?.status ?? '', turns }; },
  };
}

// Browser download of the record as a .json file.
export function download(rec) {
  const m = rec.meta, name = `turnfighter_${m.scenario}_${String(m.seed).replace(/[^\w-]/g, '')}_${m.date.slice(0, 16).replace(/[:T]/g, '-')}.json`;
  const blob = new Blob([JSON.stringify(rec)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return { name, bytes: blob.size };
}

// Hash of the game's own code, so a record says which version played it (a replay needs the same sim).
export async function codeHash(files = ['sim.js', 'ai.js', 'ai_zerog.js', 'spawn.js', 'objectives.js', 'data/ships.js', 'data/weapons.js', 'data/scenarios.js', 'data/maps.js']) {
  let h = 2166136261;
  for (const f of files) {
    const t = await (await fetch(f, { cache: 'no-store' })).text();
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
