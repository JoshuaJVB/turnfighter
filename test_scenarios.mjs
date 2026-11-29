// Every scenario, AI on both sides, played to its objective's result (same turn loop as the game: escapes,
// your bombers flown by the AI, objective checked after each turn). 4 seeds each, max 45 turns.
import * as S from './sim.js';
import { planShip } from './ai.js';
import { buildMatch } from './spawn.js';
import { evaluate } from './objectives.js';
import { SCENARIOS } from './data/scenarios.js';
const ROCKS = process.argv[2] !== 'norocks';
for (const [key, sc] of Object.entries(SCENARIOS)) {
  for (const seed of ['s1', 's2', 's3', 's4']) {
    const m = buildMatch(sc, { seed, rocks: ROCKS });
    S.setRocks(m.rocks); let rockHits = 0, planMs = 0;
    let world = { ships: m.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
    const exits = Object.fromEntries(m.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
    const escaped = [], last = {}, tg = {}; let res, t = 0;
    for (t = 1; t <= 45; t++) {
      const cmds = {}, live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0);
      const t0 = performance.now();
      for (const me of live('a').concat(live('b'))) { const foe = me.team === 'a' ? 'b' : 'a'; const r = planShip(me, live(foe), live(me.team).filter((x) => x.id !== me.id), last, { targetId: tg[me.id], exit: exits[me.id], rngKey: `${seed}:${t}:${me.id}` }); cmds[me.id] = r.cmd; tg[me.id] = r.targetId; }
      planMs = Math.max(planMs, performance.now() - t0);
      const r = S.resolveTurn(world, cmds); world = r.world; Object.assign(last, cmds); rockHits += r.events.filter((e) => e.type === 'rock').length;
      for (const sh of [...world.ships]) if (sh.hp > 0 && exits[sh.id] && S.len(S.sub(sh.pos, exits[sh.id])) <= 200) { escaped.push(sh); world.ships = world.ships.filter((x) => x.id !== sh.id); }
      res = evaluate(sc.objective, world.ships, escaped, m.ships);
      if (res.done) break;
    }
    console.log(`${key.padEnd(10)} ${seed} ${m.approach.padEnd(9)} -> ${res.done ? (res.win ? 'WIN ' : 'LOSS') : 'unfinished'} after ${Math.min(t, 45)} turns: ${res.done ? res.title : 'UNFINISHED'} | ${res.status} | rocks ${m.rocks.length}, ship-rock impacts ${rockHits}, slowest AI turn ${planMs.toFixed(0)} ms`);
  }
}
