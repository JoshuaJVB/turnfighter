// Exports with cut turns (docs/CUTS-PLAN.md step 2). node checks/parts_export_check.mjs
// Plays a 3v3 on Asteroid fields where every ship cuts every turn (the AI's inputs, then a sideways jink from a
// per-turn cut time, then back), records it, writes checks/fixtures/parts_export.json, and replays the file:
// the re-run must match the recorded start states (< 0.01 m, the file's rounding) and the parts must survive the file.
import fs from 'node:fs';
import * as S from '../sim.js';
import { planShip } from '../ai_zerog.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
import { createRecorder } from '../matchrec.js';
import { replayRecord } from '../replay.js';
import { applyBomberPreset, CURRENT } from '../tuning.js';

applyBomberPreset();
const scenario = 'instant3v3', seed = 'parts-1', map = 'fields', TURNS = 12;
const m = buildMatch(SCENARIOS[scenario], { approach: 'random', distance: 'medium', seed, map }); S.setRocks(m.rocks);
const rec = createRecorder({ game: 'node', scenario, seed, approach: 'random', approachResolved: m.approach, distance: 'medium', map, bombers: CURRENT,
  ships: m.ships.map((e) => ({ id: e.id, team: e.side, type: e.type })) });
let world = { ships: m.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
const last = Object.fromEntries(world.ships.map((s) => [s.id, { ...S.neutralControls(), main: 0.3 }])), tg = {};
let parts = 0, turnsPlayed = 0;
for (let t = 1; t <= TURNS; t++) {
  const live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0), cmds = {};
  for (const me of live('a').concat(live('b'))) {
    const r = planShip(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x !== me), last, { targetId: tg[me.id], rngKey: `${seed}:${t}:${me.id}`, mem: {}, sideMem: {} });
    const c1 = 0.3 + 0.1 * ((t * 7 + me.id.charCodeAt(1)) % 12), c2 = Math.min(2.2, c1 + 0.6); // cut times, 0.1 s steps
    cmds[me.id] = [{ t: 0, cmd: r.cmd }, { t: +c1.toFixed(1), cmd: { ...r.cmd, strafe: 1, yaw: 0.4 } }, { t: +c2.toFixed(1), cmd: r.cmd }];
    parts += 3; tg[me.id] = r.targetId;
  }
  const r = S.resolveTurn(world, cmds); rec.turn(t, 1, world.ships, cmds, tg, r.events); world = r.world; turnsPlayed++;
  for (const [id, o] of Object.entries(cmds)) last[id] = S.lastCmd(o);
  if (!live('a').length || !live('b').length) break;
}
rec.finish(null, turnsPlayed);
fs.mkdirSync('checks/fixtures', { recursive: true });
fs.writeFileSync('checks/fixtures/parts_export.json', JSON.stringify(rec.rec));
const file = JSON.parse(fs.readFileSync('checks/fixtures/parts_export.json', 'utf8'));
const stored = file.turns.flatMap((t) => Object.values(t.cmds)).reduce((n, a) => n + (Array.isArray(a[0]) ? a.length : 1), 0);
const rr = replayRecord(file);
console.log(`${turnsPlayed} turns, ${parts} parts flown, ${stored} parts in the file (v${file.v}, ${(JSON.stringify(file).length / 1024).toFixed(1)} KB)`);
console.log(`replay: max start-of-turn mismatch ${rr.maxErr.toFixed(4)} m ${rr.maxErr < 0.01 ? 'OK' : 'MISMATCH ' + JSON.stringify(rr.worst)}`);
console.log(stored === parts && rr.maxErr < 0.01 ? 'ALL PASS' : 'FAILED');
