// Flak options in an exported match (2026-11-30, user: "I cannot fly at all without getting flak or flak next in
// planning"). For every turn and each of the player's ships: ~25 simple alternative orders (same set as
// checks/flak_dodge.mjs) plus the order actually played, everyone else as recorded. For each, the two lamps the
// player sees while planning, computed the way the game's preview does (main.js runPreview / drawLamps):
//   FLAK      = flak damage to this ship this turn > 0
//   NEXT FLAK = shells already flying at this turn's end that damage this ship next turn if everyone holds their
//               last inputs (enemy guns off, as in the preview) > 0
// Reports how many alternatives keep each lamp dark, and both dark.
// Usage: node checks/flak_options.mjs playtests/<file>.json
import fs from 'node:fs';
import * as S from '../sim.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
import { unpackOrder } from '../matchrec.js';
import { applyBomberPreset, resetBomberPreset } from '../tuning.js';

const rec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), m = rec.meta;
if (String(m.bombers ?? '').startsWith('preset')) applyBomberPreset(m.bombers); else resetBomberPreset();
// what-ifs on top of the file's preset: FLAK='{"spread":1}' (WEAPONS.flak fields), TUR='{"fe":10,"feTail":1}' (aim tolerance)
if (process.env.FLAK) Object.assign(S.WEAPONS.flak, JSON.parse(process.env.FLAK));
if (process.env.TUR) { const t = JSON.parse(process.env.TUR); for (const mt of S.defOf({ type: 'bomber' }).mounts) { if (t.fe != null && mt.name !== 'tail') mt.fireError = t.fe; if (t.feTail != null && mt.name === 'tail') mt.fireError = t.feTail; } }
if (process.env.FLAK || process.env.TUR) console.log('what-if:', process.env.FLAK ?? '', process.env.TUR ?? '');
const base = { main: 0, retro: 0, strafe: 0, vert: 0, pitch: 0, roll: 0, yaw: 0 };
const ALTS = [['coast', {}]];
for (const [k, v] of [['main', 1], ['retro', 1], ['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push([`${k}${v}`, { [k]: v }]);
for (const a of [['main', 1], ['retro', 1]]) for (const b of [['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push([`${a[0]}+${b[0]}${b[1]}`, { [a[0]]: a[1], [b[0]]: b[1] }]);
for (const [k, v] of [['pitch', 1], ['pitch', -1], ['yaw', 1], ['yaw', -1]]) { ALTS.push([`${k}${v}+main`, { [k]: v, main: 1 }]); ALTS.push([`${k}${v}+retro`, { [k]: v, retro: 1 }]); }
// from 'burst' events: flak 'hit' events carry no shell id, so filtering them by e.bid always gave 0 (fixed 2026-11-30)
const flakOn = (r, id, only) => r.events.filter((e) => e.type === 'burst' && (!only || only.has(e.bid))).flatMap((e) => e.hits.filter((h) => h.on === id)).reduce((a, h) => a + h.damage, 0);
const gunsOff = (o) => (Array.isArray(o) ? o.map((p) => ({ t: p.t, cmd: { ...p.cmd, fire: false } })) : { ...o, fire: false });

const info = buildMatch(SCENARIOS[m.scenario], { approach: m.approach, distance: m.distance, seed: m.seed, rocks: m.rocks, map: m.map });
for (const e of info.ships) e.type = m.ships?.find((x) => x.id === e.id)?.type ?? e.type;
let world = { ships: info.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
S.setRocks(info.rocks);
console.log(`${process.argv[2].split(/[\\/]/).pop()}  preset ${m.bombers}`);
for (const t of rec.turns) {
  const cmds = Object.fromEntries(Object.entries(t.cmds).map(([id, o]) => [id, unpackOrder(o)]));
  const mine = world.ships.filter((s) => s.team === 'a' && s.hp > 0 && cmds[s.id]);
  const bombers = world.ships.filter((s) => S.defOf(s).role === 'bomber' && s.hp > 0);
  for (const s of mine) {
    const rng = Math.min(...bombers.map((b) => S.len(S.sub(b.pos, s.pos))));
    const lamps = (order) => {
      const c = { ...cmds, [s.id]: order };
      for (const id of Object.keys(c)) if (world.ships.find((x) => x.id === id)?.team === 'b') c[id] = gunsOff(c[id]);
      const r1 = S.resolveTurn(world, c);
      const flying = new Set(r1.world.bullets.filter((b) => b.kind === 'flak').map((b) => b.bid));
      const c2 = Object.fromEntries(Object.entries(c).map(([id, o]) => { const x = { ...S.lastCmd(o) }; delete x.fw; return [id, x]; }));
      const r2 = S.resolveTurn(r1.world, c2);
      return { now: flakOn(r1, s.id), next: flakOn(r2, s.id, flying) };
    };
    const played = lamps(cmds[s.id]);
    let darkNow = 0, darkNext = 0, darkBoth = 0;
    for (const [, o] of ALTS) { const L = lamps({ ...base, ...o, fire: S.lastCmd(cmds[s.id]).fire }); if (!L.now) darkNow++; if (!L.next) darkNext++; if (!L.now && !L.next) darkBoth++; }
    console.log(`T${t.n} ${s.id} ${rng.toFixed(0)} m from nearest bomber | played: FLAK ${played.now.toFixed(2)} NEXT ${played.next.toFixed(2)} | of ${ALTS.length} alternatives: FLAK dark ${darkNow}, NEXT FLAK dark ${darkNext}, both dark ${darkBoth}`);
  }
  world = S.resolveTurn(world, cmds).world;
}
