// Re-run an exported match (matchrec.js format) from its seed and recorded inputs, no AI involved.
// Checks every turn's recorded start state against the re-run; returns per-turn histories for playback.
// DOM-free: works in Node (checks/replay_check.mjs) and the browser (the future replay viewer).
import * as S from './sim.js';
import { buildMatch, arrivals } from './spawn.js';
import { SCENARIOS } from './data/scenarios.js';
import { unpackOrder } from './matchrec.js';
import { applyBomberPreset, resetBomberPreset } from './tuning.js';

const ESCAPE_RADIUS = 200; // main.js

export function replayRecord(rec, { keepHist = false } = {}) {
  const m = rec.meta;
  // matches played with the bomber preset need it for an exact re-run (records from before it existed have no field)
  if (String(m.bombers ?? '').startsWith('preset')) applyBomberPreset(m.bombers); else resetBomberPreset();
  const info = buildMatch(SCENARIOS[m.scenario], { approach: m.approach, distance: m.distance, seed: m.seed, rocks: m.rocks, map: m.map });
  for (const e of info.ships) e.type = m.ships?.find((x) => x.id === e.id)?.type ?? e.type; // the types it was played with
  S.setRocks(info.rocks);
  let world = { ships: info.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name ?? e.id.toUpperCase(), kicks: e.kicks })), bullets: [] };
  const exits = Object.fromEntries(info.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
  let maxErr = 0, worst = null;
  const turns = [];
  for (const t of rec.turns) {
    for (const e of arrivals(info, t.n, world.ships)) world.ships.push(S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name, kicks: e.kicks })); // reinforcements
    // compare the recorded start-of-turn state with the re-run (positions in m, rounded to cm in the record)
    for (const [id, st] of Object.entries(t.s)) {
      const sh = world.ships.find((x) => x.id === id);
      const err = sh ? S.len(S.sub(sh.pos, st.slice(0, 3))) : Infinity;
      if (err > maxErr) { maxErr = err; worst = { turn: t.n, id }; }
    }
    const cmds = Object.fromEntries(Object.entries(t.cmds).map(([id, a]) => [id, unpackOrder(a)]));
    const r = S.resolveTurn(world, cmds);
    if (keepHist) turns.push({ n: t.n, hist: r.hist, events: r.events });
    world = r.world;
    for (const sh of [...world.ships]) if (sh.hp > 0 && exits[sh.id] && S.len(S.sub(sh.pos, exits[sh.id])) <= ESCAPE_RADIUS) world.ships = world.ships.filter((x) => x.id !== sh.id);
  }
  return { maxErr, worst, turns, rocks: info.rocks, approach: info.approach };
}
