// Turn-1 AI orders for intercept seed det-b, computed in Node exactly as main.js commitTurn does. Compare with the browser.
import * as S from '../sim.js';
import { planShip } from '../ai.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
const m = buildMatch(SCENARIOS.intercept, { approach: 'random', distance: 'medium', seed: 'det-b', rocks: true });
S.setRocks(m.rocks);
const ships = m.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name }));
const exits = Object.fromEntries(m.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
const last = Object.fromEntries(ships.map((s) => [s.id, { ...S.neutralControls(), main: 0.3 }]));
const out = {};
for (const me of ships.filter((s) => s.team === 'b')) out[me.id] = JSON.stringify(planShip(me, ships.filter((s) => s.team === 'a'), ships.filter((s) => s.team === 'b' && s !== me), last, { exit: exits[me.id], rngKey: `det-b:1:${me.id}` }).cmd);
console.log(JSON.stringify(out));
