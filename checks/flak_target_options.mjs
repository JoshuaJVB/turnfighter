// Flak options for the ship UNDER FIRE (2026-11-30). Replaces the averaged "share of plans that avoid flak" (it pooled
// every attacker on every turn in reach, so the two fighters the turrets ignore counted as ~100% dodgeable and hid
// the targeted one having none - user: "the flak can mag dump into one ship and you still count it as 66% dodgable?").
//
// Per turn: every flak shell is attributed to the attacker nearest to it when it first appears (the sim's turret rule:
// each turret shoots at the nearest live enemy). The ship under fire = the attacker with the most shells aimed at it
// (fired this turn, or still flying from earlier turns). For that ship only: re-run the turn with ~23 simple alternative
// orders (everyone else as played) and count those with no flak damage this turn (the FLAK lamp dark).
// Reported over all turns with a ship under fire: turns with 0 clean options, turns with <= 2, the median count.
//
// Two sources per setting:
//   YOU: your exported intercepts (playtests/*intercept*.json), re-run on their recorded orders under the setting
//   AI:  N AI v AI intercepts (both sides ai_zerog + the bomber pilot)
// Settings: 'file' (each export's own preset, YOU only) and the barrage variants below, applied on preset-2026-11-29b.
// Usage: node checks/flak_target_options.mjs [N=10] [setting names...]
import fs from 'node:fs';
import * as S from '../sim.js';
import { WEAPONS } from '../data/weapons.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
import { unpackOrder } from '../matchrec.js';
import { applyBomberPreset } from '../tuning.js';
import { runMatch } from '../match_runner.js';
import { planShip } from '../ai_zerog.js';

const TUR4 = { fe: 30, feTail: 10, slew: 2 };
const SETTINGS = {
  file: null,                                                                                   // each export's own preset
  old: {},                                                                                      // preset-2026-11-29b: 0.5/s, 60 m blast
  c3: { rate: 3, blast: 25, fuse: 15, damage: 0.9, spread: 3 },                                 // = preset-2026-11-30
  t4: { rate: 3, blast: 25, fuse: 15, damage: 0.9, spread: 3, turret: TUR4 },                   // = preset-2026-11-30b
  k1: { rate: 3, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, turret: TUR4 },         // = preset-2026-11-30c (now)
  k3: { rate: 3, blast: 30, core: 12, fuse: 12, damage: 0.9, spread: 3, turret: TUR4 },
  r2: { rate: 2, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, turret: TUR4 },
};
const args = process.argv.slice(2), N = +(args.find((a) => /^\d+$/.test(a)) ?? 10);
const pick = args.filter((a) => !/^\d+$/.test(a));

const base = { main: 0, retro: 0, strafe: 0, vert: 0, pitch: 0, roll: 0, yaw: 0 };
const ALTS = [{}];
for (const [k, v] of [['main', 1], ['retro', 1], ['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push({ [k]: v });
for (const a of [['main', 1], ['retro', 1]]) for (const b of [['strafe', 1], ['strafe', -1], ['vert', 1], ['vert', -1]]) ALTS.push({ [a[0]]: a[1], [b[0]]: b[1] });
for (const [k, v] of [['pitch', 1], ['pitch', -1], ['yaw', 1], ['yaw', -1]]) { ALTS.push({ [k]: v, main: 1 }); ALTS.push({ [k]: v, retro: 1 }); }
const flakOn = (r, id) => r.events.filter((e) => e.type === 'hit' && e.flak && e.on === id).reduce((a, e) => a + e.damage, 0);
const isB = (s) => S.defOf(s).role === 'bomber';

applyBomberPreset('preset-2026-11-29b');
const orig = { ...WEAPONS.flak }, mountsOrig = S.defOf({ type: 'bomber' }).mounts.map((m) => ({ ...m }));
function applySetting(v) {
  const { turret, ...flak } = v;
  delete WEAPONS.flak.core; Object.assign(WEAPONS.flak, orig, flak);
  S.defOf({ type: 'bomber' }).mounts.forEach((m, i) => { const o = mountsOrig[i]; Object.assign(m, o);
    if (turret) { m.fireError = m.name === 'tail' ? turret.feTail : turret.fe; m.azRate = o.azRate * turret.slew; m.elRate = o.elRate * turret.slew; } });
}

// one turn: attribute shells, pick the ship under fire, count its clean options
function turnOptions(acc, world, cmds, out, aimedAt, tag = '') {
  const shipsAt = (i) => out.hist[i].ships;
  out.hist.forEach((h, i) => { for (const b of h.bullets) if (b.kind === 'flak' && !aimedAt.has(b.bid)) {
    const foes = shipsAt(i).filter((s) => s.team !== b.team && s.hp > 0);
    if (foes.length) aimedAt.set(b.bid, foes.reduce((x, y) => (S.len(S.sub(x.pos, b.pos)) < S.len(S.sub(y.pos, b.pos)) ? x : y)).id);
  } });
  const count = {};
  for (const bid of new Set(out.hist.flatMap((h) => h.bullets.filter((b) => b.kind === 'flak').map((b) => b.bid)))) { const t = aimedAt.get(bid); if (t) count[t] = (count[t] ?? 0) + 1; }
  const cands = world.ships.filter((s) => s.team === 'a' && s.hp > 0 && cmds[s.id] && count[s.id]);
  if (!cands.length) return;
  const tgt = cands.reduce((x, y) => (count[x.id] >= count[y.id] ? x : y));
  let clean = 0;
  for (const o of ALTS) if (flakOn(S.resolveTurn(world, { ...cmds, [tgt.id]: { ...base, ...o, fire: S.lastCmd(cmds[tgt.id]).fire } }), tgt.id) === 0) clean++;
  acc.turns++; acc.counts.push(clean); if (clean === 0) acc.zero++; if (clean <= 2) acc.le2++;
  acc.shells.push(count[tgt.id]); acc.took += flakOn(out, tgt.id);
  if (process.env.VERBOSE) console.log(`   ${tag} under fire: ${tgt.id} (${count[tgt.id]} shells; others ${Object.entries(count).filter(([id]) => id !== tgt.id).map(([id, n]) => id + ' ' + n).join(', ') || '-'}), clean options ${clean}/${ALTS.length}`);
}
const blank = () => ({ turns: 0, zero: 0, le2: 0, counts: [], shells: [], took: 0, matches: 0 });
const med = (x) => { const s = [...x].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : NaN; };
const line = (who, a) => `${who.padEnd(4)} ${a.matches} matches, ${a.turns} turns with a ship under fire: NO clean option ${a.zero} (${(100 * a.zero / Math.max(1, a.turns)).toFixed(0)}%), <= 2 clean ${a.le2} (${(100 * a.le2 / Math.max(1, a.turns)).toFixed(0)}%), median clean ${med(a.counts)}/${ALTS.length} | shells at it median ${med(a.shells)}/turn | flak it took ${(a.took / Math.max(1, a.turns)).toFixed(2)}/turn`;

const files = fs.readdirSync('playtests').filter((f) => /intercept.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync('playtests/' + f, 'utf8')));
for (const name of pick.length ? pick : Object.keys(SETTINGS)) {
  const v = SETTINGS[name];
  // YOU: recorded orders
  const you = blank();
  for (const rec of files) {
    const m = rec.meta;
    if (v) applySetting(v); else if (String(m.bombers ?? '').startsWith('preset')) applyBomberPreset(m.bombers);
    const info = buildMatch(SCENARIOS[m.scenario], { approach: m.approach, distance: m.distance, seed: m.seed, rocks: m.rocks, map: m.map });
    for (const e of info.ships) e.type = m.ships?.find((x) => x.id === e.id)?.type ?? e.type;
    let world = { ships: info.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
    const exits = Object.fromEntries(info.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
    S.setRocks(info.rocks);
    const aimedAt = new Map();
    for (const t of rec.turns) {
      const cmds = Object.fromEntries(Object.entries(t.cmds).map(([id, o]) => [id, unpackOrder(o)]));
      const out = S.resolveTurn(world, cmds);
      turnOptions(you, world, cmds, out, aimedAt, `seed ${m.seed} T${t.n}`);
      world = out.world;
      for (const s of [...world.ships]) if (s.hp > 0 && exits[s.id] && S.len(S.sub(s.pos, exits[s.id])) <= 200) world.ships = world.ships.filter((x) => x.id !== s.id);
    }
    you.matches++;
  }
  console.log(`${name.padEnd(4)} ${line('YOU', you)}`);
  if (!v) continue;
  // AI v AI
  applySetting(v);
  const ai = blank();
  for (let k = 0; k < N; k++) {
    const aimedAt = new Map();
    runMatch({ scenario: SCENARIOS.intercept, seed: `to-${k}`, map: 'open', planners: { a: planShip, b: planShip }, maxTurns: 45,
      onTurn: (out, _t, { world, cmds }) => turnOptions(ai, world, cmds, out, aimedAt) });
    ai.matches++;
  }
  console.log(`${name.padEnd(4)} ${line('AI', ai)}`);
}
