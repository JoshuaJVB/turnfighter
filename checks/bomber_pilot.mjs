// Bomber pilot steps (ai_bomber.js, 2026-11-30): AI v AI on Intercept and Escort, N seeds each, per config.
// Per config and scenario: bomber side won, bombers killed / escaped per match, gun hits taken by bombers,
// attackers lost (flak / escort guns), bomber pair distance, flak shells per turn with an attacker in reach,
// bomber planning time. Configs are BZ overrides (or 'old' = the previous straight-line bomber).
// Usage: node checks/bomber_pilot.mjs [N=20] [config names...]
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';
import * as S from '../sim.js';
import { WEAPONS } from '../data/weapons.js';

export const CONFIGS = {
  old: { ON: false },
  prog: { W_GUNS: 0 },                        // step 1: progress only (should fly like the old bomber)
  form: { W_GUNS: 0, W_FORM: 1 },             // step 2
  guns: { W_GUNS: 1 },                        // step 3 (became the default)
  expose: { W_GUNS: 0, W_EXPOSE: 2 },         // step 4
};
const args = process.argv.slice(2), N = +(args.find((a) => /^\d+$/.test(a)) ?? 20);
const pick = args.filter((a) => !/^\d+$/.test(a));
applyBomberPreset();
if (process.env.SAT) S.TUNE.turretSat = +process.env.SAT; // saturation what-if
if (process.env.FLAK) Object.assign(WEAPONS.flak, JSON.parse(process.env.FLAK)); // e.g. FLAK='{"rate":3}'
const isB = (s) => S.defOf(s).role === 'bomber';
for (const name of pick.length ? pick : Object.keys(CONFIGS)) {
  const bz = CONFIGS[name];
  for (const sc of ['intercept', 'escort']) {
    const a = { bWon: 0, killed: 0, escaped: 0, gunHitsOnB: 0, lostFlak: 0, lostGun: 0, pairD: [], inReach: 0, shells: 0, ms: 0, calls: 0, turns: 0 };
    for (let k = 0; k < N; k++) {
      let bTeam = null, prevAlive = new Set();
      const plan = (me, h, f, ac, opts) => { if (isB(me)) { const t0 = performance.now(); const r = planShip(me, h, f, ac, { ...opts, bz }); a.ms += performance.now() - t0; a.calls++; return r; } return planShip(me, h, f, ac, opts); };
      const r = runMatch({ scenario: SCENARIOS[sc], seed: `bp-${k}`, map: 'open', planners: { a: plan, b: plan }, maxTurns: 45,
        onTurn: (out, _t, { world }) => {
          const s0 = world.ships, last = out.hist[out.hist.length - 1].ships;
          for (const id of prevAlive) if (!s0.some((x) => x.id === id)) a.escaped++; // alive at last turn's end, gone now = reached its exit
          prevAlive = new Set(last.filter((x) => isB(x) && x.hp > 0).map((x) => x.id));
          const bs = s0.filter((s) => isB(s) && s.hp > 0); bTeam ??= bs[0]?.team;
          if (bs.length === 2) a.pairD.push(S.len(S.sub(bs[0].pos, bs[1].pos)));
          const reach = S.reachOf(WEAPONS.flak);
          if (s0.some((s) => s.team !== bTeam && s.hp > 0 && !isB(s) && bs.some((b) => S.len(S.sub(b.pos, s.pos)) <= reach))) {
            a.inReach++; const before = new Set(out.hist[0].bullets.map((b) => b.bid)), n = new Set();
            for (const h of out.hist) for (const b of h.bullets) if (b.kind === 'flak' && !before.has(b.bid)) n.add(b.bid); a.shells += n.size;
          }
          for (const e of out.events) if (e.type === 'hit' && !e.flak && s0.find((x) => x.id === e.on && isB(x))) a.gunHitsOnB++;
          for (const s of s0) { const af = last.find((x) => x.id === s.id); if (!(s.hp > 0 && af && af.hp <= 0)) continue;
            if (isB(s)) { a.killed++; continue; }
            if (s.team === bTeam) continue;
            const kl = [...out.events].reverse().find((e) => e.type === 'hit' && e.on === s.id); if (kl?.flak) a.lostFlak++; else if (kl) a.lostGun++; }
        } });
      a.turns += r.turns; if (r.winner === bTeam) a.bWon++;
    }
    const mean = (x) => (x.length ? x.reduce((p, q) => p + q, 0) / x.length : NaN);
    console.log(`${name.padEnd(7)} ${sc.padEnd(9)} bomber side won ${a.bWon}/${N} | bombers killed ${(a.killed / N).toFixed(2)} escaped ${(a.escaped / N).toFixed(2)} /match | gun hits on bombers ${(a.gunHitsOnB / N).toFixed(1)}/match`
      + ` | attackers lost to flak ${(a.lostFlak / N).toFixed(2)} to escorts ${(a.lostGun / N).toFixed(2)} | bomber pair ${mean(a.pairD).toFixed(0)} m | flak ${(a.shells / Math.max(1, a.inReach)).toFixed(1)}/in-reach turn`
      + ` | ${(a.turns / N).toFixed(1)} turns | plan ${(a.ms / Math.max(1, a.calls)).toFixed(1)} ms/bomber`);
  }
}
