// Sweep bomber turret setups on the intercept scenario (AI on both sides). Prints shells fired, flak damage on
// your ships, and how long the bombers lasted. Usage: node sweep_turrets.mjs <arcs: scramble|hemi> <rate multiplier>
import * as S from './sim.js';
import { planShip } from './ai.js';
import { SCENARIOS } from './data/scenarios.js';
import { buildMatch } from './spawn.js';
// fixed setup so runs are comparable: crossing approach, medium distance, seed 'check'
const MATCH = buildMatch(SCENARIOS.intercept, { approach: 'crossing', seed: 'check' });
const [arcs, mult] = [process.argv[2] ?? 'scramble', +(process.argv[3] ?? 1)];
const B = S.SHIPS.bomber;
if (arcs === 'hemi') B.mounts = [
  { ...B.mounts[0], facing: [0, 0, -1], up: [0, 1, 0], azMin: -180, azMax: 180, elMin: 0, elMax: 88 },   // dorsal: whole upper hemisphere
  { ...B.mounts[1], facing: [0, 0, -1], up: [0, -1, 0], azMin: -180, azMax: 180, elMin: 0, elMax: 88 },  // ventral: whole lower hemisphere
  { ...B.mounts[2], elMin: -30, elMax: 30 },                                                            // tail: rear cone
];
B.mounts = B.mounts.map((m) => ({ ...m, azRate: m.azRate * mult, elRate: m.elRate * mult }));
// optional flak overrides: FLAK='fuse=80,blast=100,fuseMode=range'
if (process.env.FLAK) for (const kv of process.env.FLAK.split(',')) { const [k, v] = kv.split('='); S.WEAPONS.flak[k] = isNaN(+v) ? v : +v; }
const sc = SCENARIOS.intercept, exits = Object.fromEntries(MATCH.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
let world = { ships: MATCH.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
const last = {}, tg = {}; let burstsThatHit = 0, shells = 0, flakOnA = 0, bursts = 0, bomberDeath = {}, escaped = [];
for (let t = 0; t < 30; t++) {
  const cmds = {}, live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0);
  for (const me of live('a').concat(live('b'))) { const r = planShip(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x.id !== me.id), last, { targetId: tg[me.id], exit: exits[me.id] }); cmds[me.id] = r.cmd; tg[me.id] = r.targetId; }
  const before = world.ships.reduce((a, s) => a + (s.sc ?? 0) * (s.type === 'bomber'), 0);
  const r = S.resolveTurn(world, cmds);
  shells += r.world.ships.reduce((a, s) => a + (s.sc ?? 0) * (s.type === 'bomber'), 0) - before;
  for (const e of r.events) { if (e.type === 'burst') { bursts++; if (e.hits.length) burstsThatHit = (burstsThatHit ?? 0) + 1; } if (e.type === 'hit' && e.flak && e.on.startsWith('a')) flakOnA += e.damage; }
  world = r.world; Object.assign(last, cmds);
  for (const s of world.ships) if (s.type === 'bomber' && s.hp <= 0 && !bomberDeath[s.id]) bomberDeath[s.id] = t + 1;
  for (const s of [...world.ships]) if (s.hp > 0 && exits[s.id] && S.len(S.sub(s.pos, exits[s.id])) <= 200) { escaped.push(s.id); world.ships = world.ships.filter((x) => x.id !== s.id); }
  if (!live('a').length || !live('b').length) break;
}
const pl = world.ships.filter((s) => s.team === 'a').map((s) => `${s.id}:${Math.max(0, s.hp).toFixed(1)}`).join(' ');
console.log(`${arcs.padEnd(8)} rates x${String(mult).padEnd(3)} | shells ${String(shells).padStart(4)} bursts ${String(bursts).padStart(4)} (damaging ${burstsThatHit}) | flak dmg on your ships ${flakOnA.toFixed(2).padStart(5)} | bombers died ${JSON.stringify(bomberDeath)} escaped [${escaped}] | your hp ${pl}`);
