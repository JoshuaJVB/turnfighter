// Barrage flak sweep (2026-11-30, user: "make flak shoot much faster but with much smaller burst and greater spread,
// giving more opportunities to dodge ... cutting off the approaches"). AI v AI intercept, N seeds per variant, on top
// of the current bomber preset. Per variant:
//   attackers won, bombers killed / turn of death, attackers lost to flak / escorts, flak damage per attacker-turn in reach;
//   AVOIDABILITY: for every turn an attacker took flak damage, re-run that turn with ~25 alternative orders for that
//   ship (everyone else as played, guns as played; same set as checks/flak_dodge.mjs) and keep the least flak damage.
//   "unavoidable share" = sum(best alternative) / sum(taken): 0 = every hit could have been dodged, 1 = none could.
//   "stuck turns" = hit turns where the best alternative still took >= 80% of the damage.
// Usage: node checks/flak_barrage_sweep.mjs [N=20] [variant names...]
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';
import * as S from '../sim.js';
import { WEAPONS } from '../data/weapons.js';

// rate = shells/s per turret; blast = damage radius m (damage falls linearly to 0 there); fuse = proximity fuse m
// (keep <= blast); damage = at the burst centre; spread = shell scatter, degrees
export const VARIANTS = {
  now: {},                                                                          // preset-2026-11-29b as is (c3 became preset-2026-11-30)
  b1: { rate: 1.5, blast: 30, fuse: 18, damage: 0.6, spread: 3 },
  b2: { rate: 2, blast: 25, fuse: 15, damage: 0.5, spread: 3 },
  b3: { rate: 2, blast: 30, fuse: 18, damage: 0.4, spread: 4 },
  b4: { rate: 1.5, blast: 25, fuse: 15, damage: 0.7, spread: 2.5 },
  // round 2: barrage shapes with damage raised toward ~1 flak kill per match (round 1: 0.1-0.3)
  c1: { rate: 2, blast: 25, fuse: 15, damage: 1.0, spread: 2.5 },
  c2: { rate: 2, blast: 25, fuse: 15, damage: 1.3, spread: 2.5 },
  c3: { rate: 3, blast: 25, fuse: 15, damage: 0.9, spread: 3 },
  c4: { rate: 2, blast: 30, fuse: 18, damage: 1.0, spread: 2.5 },
  // round 3 (user's match 516240229: only 2-8 shells a turn; turrets rarely get within fireError of a crossing
  // fighter): c3 flak + turret aim tolerance (fe: dorsal/ventral, feTail: tail, degrees) and turn speed x slew
  t0: { rate: 3, blast: 25, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 10, feTail: 1, slew: 1 } }, // = c3
  t1: { rate: 3, blast: 25, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 20, feTail: 5, slew: 1 } },
  t2: { rate: 3, blast: 25, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 30, feTail: 10, slew: 1 } },
  t3: { rate: 3, blast: 25, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 20, feTail: 5, slew: 2 } },
  t4: { rate: 3, blast: 25, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 30, feTail: 10, slew: 2 } },
  // round 4 (user's match 687554138 on t4: 50 bursts within 75 m, 4 inside 25 m, 1.42 damage: "useless"):
  // full damage inside `core`, fading to 0 at blast
  k1: { rate: 3, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 30, feTail: 10, slew: 2 } },
  k2: { rate: 3, blast: 35, core: 15, fuse: 15, damage: 0.7, spread: 3, turret: { fe: 30, feTail: 10, slew: 2 } },
  k3: { rate: 3, blast: 30, core: 12, fuse: 12, damage: 0.9, spread: 3, turret: { fe: 30, feTail: 10, slew: 2 } },
  // round 5 (user 2026-11-30 on k1 + bomber pilot: "really oppressive ... cannot fly at all without getting flak or
  // flak next"): fewer shells, or shorter reach (life 3.2 s = 1440 m now)
  k1r15: { rate: 1.5, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 30, feTail: 10, slew: 2 } }, // user: slow the rate for point-blank
  r2: { rate: 2, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 30, feTail: 10, slew: 2 } },
  l24: { life: 2.4, rate: 3, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 30, feTail: 10, slew: 2 } },
  l2r2: { life: 2.2, rate: 2, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, turret: { fe: 30, feTail: 10, slew: 2 } },
};
const args = process.argv.slice(2), N = +(args.find((a) => /^\d+$/.test(a)) ?? 20);
// --oldbombers: the straight-line bomber (ai.js planBomber) instead of ai_bomber.js; --nogunsbz: bomber pilot without
// its turret-bearing term; --free: also measure, on every turn an attacker starts inside flak reach, the share of
// the ~25 alternative plans that take NO flak damage (user 2026-11-30: "I cannot fly at all without getting flak")
const pick = args.filter((a) => !/^\d+$/.test(a) && !a.startsWith('--'));
import { BZ } from '../ai_bomber.js';
if (args.includes('--oldbombers')) BZ.ON = false;
if (args.includes('--nogunsbz')) BZ.W_GUNS = 0;
const FREE = args.includes('--free');
const base = { main: 0, retro: 0, strafe: 0, vert: 0, pitch: 0, roll: 0, yaw: 0 };
const ALTS = [['coast', {}]];
for (const [k, v] of [['main', 1], ['retro', 1], ['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push([`${k}${v}`, { [k]: v }]);
for (const a of [['main', 1], ['retro', 1]]) for (const b of [['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push([`${a[0]}+${b[0]}${b[1]}`, { [a[0]]: a[1], [b[0]]: b[1] }]);
for (const [k, v] of [['pitch', 1], ['pitch', -1], ['yaw', 1], ['yaw', -1]]) { ALTS.push([`${k}${v}+main`, { [k]: v, main: 1 }]); ALTS.push([`${k}${v}+retro`, { [k]: v, retro: 1 }]); }
const flakOn = (r, id) => r.events.filter((e) => e.type === 'hit' && e.flak && e.on === id).reduce((a, e) => a + e.damage, 0);
const isBomber = (s) => s.type === 'bomber';
const newShells = (out) => { const before = new Set(out.hist[0].bullets.filter((b) => b.kind === 'flak').map((b) => b.bid)), n = new Set();
  for (const h of out.hist) for (const b of h.bullets) if (b.kind === 'flak' && !before.has(b.bid)) n.add(b.bid); return n.size; };
// the user's own flights: re-run each exported intercept with its recorded orders (everyone, bombers included) under the
// variant: how many shells would have come at that real approach, and how much flak damage (the plans don't react,
// so damage is a pessimistic guess; shell counts and near misses are the point)
import fs from 'node:fs';
import { buildMatch } from '../spawn.js';
import { unpackOrder } from '../matchrec.js';
const PLAYER = fs.readdirSync('playtests').filter((f) => /intercept.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync('playtests/' + f, 'utf8')));
function playerPaths(reach) {
  const p = { turns: 0, inReach: 0, shells: 0, near: 0, dmg: 0 };
  for (const rec of PLAYER) {
    const m = rec.meta, info = buildMatch(SCENARIOS[m.scenario], { approach: m.approach, distance: m.distance, seed: m.seed, rocks: m.rocks, map: m.map });
    for (const e of info.ships) e.type = m.ships?.find((x) => x.id === e.id)?.type ?? e.type;
    let world = { ships: info.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
    const exits = Object.fromEntries(info.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
    S.setRocks(info.rocks);
    for (const t of rec.turns) {
      const cmds = Object.fromEntries(Object.entries(t.cmds).map(([id, o]) => [id, unpackOrder(o)]));
      const out = S.resolveTurn(world, cmds);
      const inR = world.ships.some((s) => s.team === 'a' && s.hp > 0 && world.ships.some((b) => isBomber(b) && b.hp > 0 && S.len(S.sub(b.pos, s.pos)) <= reach));
      p.turns++; if (inR) { p.inReach++; p.shells += newShells(out); }
      for (const e of out.events) if (e.type === 'burst') for (const s of (out.hist[e.frame]?.ships ?? []).filter((x) => x.team === 'a' && x.hp > 0)) if (S.len(S.sub(e.pos, s.pos)) <= 2 * WEAPONS.flak.blast) p.near++;
      p.dmg += out.events.filter((e) => e.type === 'hit' && e.flak && world.ships.find((x) => x.id === e.on)?.team === 'a').reduce((x, e) => x + e.damage, 0);
      world = out.world;
      for (const s of [...world.ships]) if (s.hp > 0 && exits[s.id] && S.len(S.sub(s.pos, exits[s.id])) <= 200) world.ships = world.ships.filter((x) => x.id !== s.id);
    }
  }
  return p;
}

applyBomberPreset('preset-2026-11-29b'); // variants are relative to the preset they were swept from
const orig = { ...WEAPONS.flak };
const mountsOrig = S.defOf({ type: 'bomber' }).mounts.map((m) => ({ ...m }));
for (const name of pick.length ? pick : Object.keys(VARIANTS)) {
  const { turret, ...flak } = VARIANTS[name];
  delete WEAPONS.flak.core; Object.assign(WEAPONS.flak, orig, flak);
  S.defOf({ type: 'bomber' }).mounts.forEach((m, i) => { const o = mountsOrig[i]; Object.assign(m, o);
    if (turret) { m.fireError = m.name === 'tail' ? turret.feTail : turret.fe; m.azRate = o.azRate * turret.slew; m.elRate = o.elRate * turret.slew; } });
  const reach = WEAPONS.flak.speed * WEAPONS.flak.life;
  const a = { wins: 0, turns: 0, bKilled: 0, bTurn: [], lostFlak: 0, lostGun: 0, flakDmg: 0, exposed: 0, taken: 0, bestAlt: 0, hitTurns: 0, stuck: 0, shells: 0, inReachTurns: 0, inReachShells: 0, freeTurns: 0, freeSum: 0, noFree: 0 };
  const t0 = performance.now();
  for (let k = 0; k < N; k++) {
    let turnNo = 0;
    const r = runMatch({ scenario: SCENARIOS.intercept, seed: `bs-${k}`, map: 'open', planners: { a: planShip, b: planShip }, maxTurns: 45,
      onTurn: (out, _t, { world, cmds }) => {
        turnNo++;
        const ships0 = world.ships, last = out.hist[out.hist.length - 1].ships;
        const seen = new Set(); for (const h of out.hist) for (const b of h.bullets) if (b.kind === 'flak') seen.add(b.bid); a.shells += seen.size;
        for (const s of ships0) if (s.team === 'a' && s.hp > 0 && ships0.some((b) => isBomber(b) && b.hp > 0 && S.len(S.sub(b.pos, s.pos)) <= reach)) a.exposed++;
        if (ships0.some((s) => s.team === 'a' && s.hp > 0 && ships0.some((b) => isBomber(b) && b.hp > 0 && S.len(S.sub(b.pos, s.pos)) <= reach))) { a.inReachTurns++; a.inReachShells += newShells(out); }
        for (const s of ships0) {
          const after = last.find((x) => x.id === s.id);
          if (!(s.hp > 0 && after && after.hp <= 0)) continue;
          if (isBomber(s)) { a.bKilled++; a.bTurn.push(turnNo); continue; }
          if (s.team !== 'a') continue;
          const killer = [...out.events].reverse().find((e) => e.type === 'hit' && e.on === s.id);
          if (killer?.flak) a.lostFlak++; else if (killer) a.lostGun++;
        }
        if (FREE) for (const s of ships0) {
          if (s.team !== 'a' || s.hp <= 0 || !cmds[s.id] || !ships0.some((b) => isBomber(b) && b.hp > 0 && S.len(S.sub(b.pos, s.pos)) <= reach)) continue;
          let free = 0;
          for (const [, o] of ALTS) if (flakOn(S.resolveTurn(world, { ...cmds, [s.id]: { ...base, ...o, fire: S.lastCmd(cmds[s.id]).fire } }), s.id) === 0) free++;
          a.freeTurns++; a.freeSum += free / ALTS.length; if (free === 0) a.noFree++;
        }
        for (const s of ships0) {
          if (s.team !== 'a' || !cmds[s.id]) continue;
          const took = flakOn(out, s.id); if (took <= 0) continue;
          a.flakDmg += took; a.hitTurns++; a.taken += took;
          let best = took;
          for (const [, o] of ALTS) {
            const c = { ...cmds, [s.id]: { ...base, ...o, fire: S.lastCmd(cmds[s.id]).fire } };
            best = Math.min(best, flakOn(S.resolveTurn(world, c), s.id));
            if (best === 0) break;
          }
          a.bestAlt += best; if (best >= 0.8 * took) a.stuck++;
        }
      } });
    a.turns += r.turns; if (r.winner === 'a') a.wins++;
  }
  const med = (x) => { const s = [...x].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : '-'; };
  const f = WEAPONS.flak;
  console.log(`${name.padEnd(4)} rate ${f.rate} blast ${f.blast} fuse ${f.fuse} dmg ${f.damage} spread ${f.spread} | won ${a.wins}/${N}, ${(a.turns / N).toFixed(1)} turns, bombers killed ${(a.bKilled / N).toFixed(2)}/match (death turn median ${med(a.bTurn)})`
    + ` | lost to flak ${(a.lostFlak / N).toFixed(2)}, to escorts ${(a.lostGun / N).toFixed(2)} /match | flak dmg ${(a.flakDmg / N).toFixed(2)}/match, ${(a.flakDmg / Math.max(1, a.exposed)).toFixed(3)}/exposed turn`
    + ` | shells fired per in-reach turn ${(a.inReachShells / Math.max(1, a.inReachTurns)).toFixed(1)}`
    + (FREE ? ` | flak-free plans ${(100 * a.freeSum / Math.max(1, a.freeTurns)).toFixed(0)}% of alternatives, no free plan ${a.noFree}/${a.freeTurns} in-reach turns` : '')
    + ` | unavoidable share ${(a.bestAlt / Math.max(1e-9, a.taken)).toFixed(2)}, stuck ${a.stuck}/${a.hitTurns} hit turns | shells ${(a.shells / N).toFixed(0)}/match | ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  { const p = playerPaths(reach); console.log(`     your ${PLAYER.length} intercepts re-run: ${(p.shells / Math.max(1, p.inReach)).toFixed(1)} shells per in-reach turn, ${p.near} bursts within 2x blast of you, flak dmg ${p.dmg.toFixed(2)} (plans don't react)`); }
}
