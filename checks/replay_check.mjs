// node checks/replay_check.mjs [match.json ...]
// With files: replays each exported match and reports the largest start-of-turn position mismatch (should be < 0.01 m,
// the record's rounding). Without: self-test, records a 45-turn AI-vs-AI 3v3 and an intercept, then replays them.
import fs from 'node:fs';
import * as S from '../sim.js';
import { planShip } from '../ai.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
import { createRecorder } from '../matchrec.js';
import { replayRecord } from '../replay.js';
function record(scenario, seed, turns) {
  const m = buildMatch(SCENARIOS[scenario], { approach: 'random', distance: 'medium', seed, rocks: true }); S.setRocks(m.rocks);
  const rec = createRecorder({ game: 'node', scenario, seed, approach: 'random', approachResolved: m.approach, distance: 'medium', rocks: true, ships: m.ships.map((e) => ({ id: e.id, team: e.side, type: e.type })) });
  let world = { ships: m.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
  const exits = Object.fromEntries(m.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
  const last = Object.fromEntries(world.ships.map((s) => [s.id, { ...S.neutralControls(), main: 0.3 }])), tg = {};
  for (let t = 1; t <= turns; t++) {
    const live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0), cmds = {};
    for (const me of live('a').concat(live('b'))) { const r = planShip(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x !== me), last, { targetId: tg[me.id], exit: exits[me.id], rngKey: `${seed}:${t}:${me.id}` }); cmds[me.id] = r.cmd; tg[me.id] = r.targetId; }
    const r = S.resolveTurn(world, cmds); rec.turn(t, 1, world.ships, cmds, tg, r.events); world = r.world; Object.assign(last, cmds);
    for (const sh of [...world.ships]) if (sh.hp > 0 && exits[sh.id] && S.len(S.sub(sh.pos, exits[sh.id])) <= 200) world.ships = world.ships.filter((x) => x.id !== sh.id);
    if (!world.ships.some((s) => s.team === 'a' && s.hp > 0) || !world.ships.some((s) => s.team === 'b' && s.hp > 0)) break;
  }
  rec.finish(null, turns); return rec.rec;
}
const files = process.argv.slice(2);
const recs = files.length ? files.map((f) => [f, JSON.parse(fs.readFileSync(f, 'utf8'))]) : [['self 3v3', record('instant3v3', 'rc-1', 45)], ['self intercept', record('intercept', 'rc-2', 45)]];
for (const [name, rec] of recs) {
  const r = replayRecord(rec);
  console.log(`${name}: ${rec.turns.length} turns, ${(JSON.stringify(rec).length / 1024).toFixed(1)} KB, max start-of-turn mismatch ${r.maxErr.toFixed(4)} m ${r.maxErr < 0.01 ? 'OK' : 'MISMATCH at ' + JSON.stringify(r.worst)}`);
}
