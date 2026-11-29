// How do bombers die? Intercept, same AI on both sides (v1 world vs v2 world), N seeds.
// Per match: bomber lifetimes, damage to bombers and the range it was dealt from, turret shells fired, flak bursts,
// how far each burst was from the nearest enemy fighter (miss distance; blast radius is 60 m), flak damage done,
// and the share of attacker time spent within turret reach (1080 m) of a live bomber.
import * as S from '../sim.js';
import { buildMatch } from '../spawn.js';
import { SCENARIOS } from '../data/scenarios.js';
const ALL = { v1: (await import('../ai.js')).planShip, v2: (await import('../ai_zerog.js')).planShip, v3: (await import('../ai_squad.js')).planShip };
const AIs = process.env.ONLY ? { [process.env.ONLY]: ALL[process.env.ONLY] } : ALL;
// levers (env LEVER, comma list): reach=<flak life s> | lead | jink=<m/s>
import { WEAPONS } from '../data/weapons.js';
import { BOMBER } from '../ai.js';
for (const l of (process.env.LEVER || '').split(',').filter(Boolean)) {
  const [k, v] = l.split('=');
  if (k === 'reach') WEAPONS.flak.life = +v;
  else if (k === 'lead') S.TUNE.turretLead = true;
  else if (k === 'jink') BOMBER.jink = +v;
  else if (k === 'hp') S.defOf({ type: 'bomber' }).hp = +v;
  else if (k === 'rate') WEAPONS.flak.rate = +v;
  else if (k === 'preset') (await import('../tuning.js')).applyBomberPreset(v || undefined);
  else if (k === 'nimble') for (const m of S.defOf({ type: 'bomber' }).mounts) { m.azRate *= +v; m.elRate *= +v; m.azRateFiring = 1; m.elRateFiring = 1; }
}
if (process.env.LEVER) console.log(`levers: ${process.env.LEVER} (flak life ${WEAPONS.flak.life} s = reach ${(WEAPONS.flak.life * WEAPONS.flak.speed).toFixed(0)} m)`);
const N = +(process.argv[2] ?? 20);
// ZGW (JSON): pilot overrides for the ATTACKING side only (side a in intercept), e.g. flak-awareness options
const ZG_A = process.env.ZGW ? JSON.parse(process.env.ZGW) : undefined;
const isB = (s) => S.defOf(s).role === 'bomber';
for (const [name, P] of Object.entries(AIs)) {
  const tot = { life: [], escaped: 0, killed: 0, dmgOnB: 0, dmgOnBRanges: [], shells: 0, bursts: 0, miss: [], flakDmg: 0, inReach: 0, samples: 0, turns: 0, attackersLost: 0, killedByFlak: 0, killedByEscort: 0, killedByRock: 0 };
  for (let g = 0; g < N; g++) {
    const seed = `bd-${g}`, m = buildMatch(SCENARIOS.intercept, { seed, rocks: true }); S.setRocks(m.rocks);
    let world = { ships: m.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] };
    const exits = Object.fromEntries(m.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
    const last = Object.fromEntries(world.ships.map((s) => [s.id, { ...S.neutralControls(), main: 0.3 }])), tg = {}, mem = {}, born = {};
    let t;
    for (t = 1; t <= 45; t++) {
      const live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0), cmds = {};
      if (!live('b').some(isB) || !live('a').length) break;
      for (const me of live('a').concat(live('b'))) { const r = P(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x !== me), last, { targetId: tg[me.id], exit: exits[me.id], rngKey: `${seed}:${t}:${me.id}`, mem: (mem[me.id] ??= {}), sideMem: (mem['side:' + me.team] ??= {}), zg: (me.team === 'a' ? ZG_A : undefined) }); cmds[me.id] = r.cmd; tg[me.id] = r.targetId; }
      const scB = Object.fromEntries(world.ships.filter(isB).map((s) => [s.id, s.sc]));
      const out = S.resolveTurn(world, cmds);
      for (const s of out.world.ships.filter(isB)) tot.shells += s.sc - (scB[s.id] ?? 0);
      const hpNow = Object.fromEntries(world.ships.map((s) => [s.id, s.hp]));
      for (const e of out.events) {
        const fr = out.hist[e.frame].ships;
        if ((e.type === 'hit' || e.type === 'rock') && hpNow[e.on] != null && world.ships.find((x) => x.id === e.on)?.team === 'a') {
          const before = hpNow[e.on]; hpNow[e.on] -= e.damage;
          if (before > 0 && hpNow[e.on] <= 0) { if (e.type === 'rock') tot.killedByRock++; else if (e.flak) tot.killedByFlak++; else tot.killedByEscort++; }
        }
        if (e.type === 'burst') {
          tot.bursts++;
          const d = Math.min(...fr.filter((x) => x.team === 'a' && x.hp > 0).map((x) => S.len(S.sub(x.pos, e.pos))));
          if (isFinite(d)) tot.miss.push(d);
        }
        if (e.type === 'hit' && e.flak) tot.flakDmg += e.damage;
        if (e.type === 'hit' && !e.flak) {
          const on = fr.find((x) => x.id === e.on), by = fr.find((x) => x.id === e.by);
          if (on && isB(on) && by) { tot.dmgOnB += e.damage; tot.dmgOnBRanges.push(S.len(S.sub(on.pos, by.pos))); }
        }
      }
      for (let f = 5; f < out.hist.length; f += 10) for (const a of out.hist[f].ships.filter((x) => x.team === 'a' && x.hp > 0)) {
        tot.samples++;
        if (out.hist[f].ships.some((b) => isB(b) && b.hp > 0 && S.len(S.sub(b.pos, a.pos)) < WEAPONS.flak.life * WEAPONS.flak.speed)) tot.inReach++;
      }
      world = out.world; Object.assign(last, cmds);
      for (const sh of [...world.ships]) if (sh.hp > 0 && exits[sh.id] && S.len(S.sub(sh.pos, exits[sh.id])) <= 200) { tot.escaped++; tot.life.push(t); world.ships = world.ships.filter((x) => x.id !== sh.id); }
      for (const sh of world.ships.filter(isB)) if (sh.hp <= 0 && !born[sh.id]) { born[sh.id] = 1; tot.killed++; tot.life.push(t); }
    }
    tot.turns += t; tot.attackersLost += m.ships.filter((e) => e.side === 'a').length - world.ships.filter((s) => s.team === 'a' && s.hp > 0).length;
  }
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };
  const pct = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length * p)] : NaN; };
  console.log(`== ${name} on both sides, intercept, ${N} seeds`);
  console.log(`  bombers: killed ${tot.killed}, escaped ${tot.escaped}; median bomber life ${med(tot.life)} turns; attackers lost ${(tot.attackersLost / N).toFixed(2)} / 3 per match`);
  console.log(`  gun damage on bombers ${(tot.dmgOnB / N).toFixed(1)} per match, dealt from range median ${med(tot.dmgOnBRanges).toFixed(0)} m (10%-90%: ${pct(tot.dmgOnBRanges, 0.1).toFixed(0)}-${pct(tot.dmgOnBRanges, 0.9).toFixed(0)} m)`);
  console.log(`  turrets: ${(tot.shells / N).toFixed(0)} shells/match, ${(tot.bursts / N).toFixed(0)} bursts; burst miss distance median ${med(tot.miss).toFixed(0)} m (10%: ${pct(tot.miss, 0.1).toFixed(0)} m; blast 60 m); flak damage ${(tot.flakDmg / N).toFixed(2)} per match`);
  console.log(`  attackers killed by: flak ${tot.killedByFlak}, escort guns ${tot.killedByEscort}, rocks ${tot.killedByRock} (over ${N} matches)`);
  console.log(`  attacker time within turret reach of a live bomber: ${(100 * tot.inReach / tot.samples).toFixed(0)}%`);
}
