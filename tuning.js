// Bomber defence presets under test (checks/diag_bombers.mjs, v2 AI both sides, intercept). Versioned by name so an
// exported match replays with exactly the settings it was played with (rec.meta.bombers).
//  preset-2026-11-28: turrets lead their target, flak reach 1080 -> 1440 m (shell life 2.4 -> 3.2 s), turret slew x2
//    with no slowdown while firing, bombers jink (random 15 m/s sideways each turn + random full RCS). Flak killed 2.3
//    attackers per match: "a bit rough" in the user's playtest.
//  preset-2026-11-29: as above but fire rate 2 -> 1 shell/s per turret and slew x1.1. Tuned for the user's
//    target "bombers get about one kill": flak killed 81 attackers in 80 matches (1.01 per match; old bombers ~0.6).
//    Sweep: checks/bomber_sweep/. v2 attackers ignore flak, so a player who dodges should lose less.
//  preset-2026-11-29b (current): the AI got human-like eyesight (ai_zerog.js ZG.EYE 40), so attackers close in and
//    flak got twice as deadly (2.05 kills per match). Fire rate 1 -> 0.5 shell/s brings it back to 1.03 per match
//    (62 in 60); bombers live a median 8 turns (was 5) and ~22% survive. Sweep: checks/bomber_sweep_eye40/.
//  preset-2026-11-30: BARRAGE flak (user: "shoot much faster but with much smaller burst and greater spread,
//    giving more opportunities to dodge"). 3 shells/s per turret, blast 60 -> 25 m, fuse 15 m, 0.9 damage at the
//    centre, scatter 3 deg. checks/flak_barrage_sweep.mjs (variant c3), 20 AI v AI intercepts: flak kills 1.10 attackers
//    per match (was 0.75), but the share of flak damage no alternative plan could avoid fell 0.58 -> 0.37 and
//    "stuck" hit turns 46% -> 20%. Intercept is still won 20/20 by AI attackers (needs other levers).
//    Results: checks/flak_barrage/.
//  preset-2026-11-30b: the user's match on preset-2026-11-30 saw only 2-8 shells a turn (turrets rarely get
//    within 10 deg of a crossing fighter). Same flak + aim tolerance 30 deg (tail 10 deg) + turrets turn x2
//    (slew 1.1 -> 2.2). Sweep t4 (checks/flak_barrage/round3.txt), 20 AI v AI: 13.5 shells per in-reach turn (was 5.9),
//    flak kills 1.85 attackers/match, AI attackers win 17/20 (was 20/20), unavoidable flak share 0.42 (old flak 0.58).
//    The user's 4 intercepts re-flown: 10.3 shells per in-reach turn (was 4.0).
//  preset-2026-11-30c: the user's match on -30b: 50 bursts within 75 m of their fighters, only 4 inside the
//    25 m blast, 1.42 damage in total ("we made the flak useless"). Damage now full inside a 15 m core, fading to 0 at
//    35 m (sim.js flakDamage `core`), burst effects drawn at that size (fx.js). Sweep k1 (round4.txt), 20 AI v AI:
//    flak kills 2.50 attackers/match, AI attackers win only 7/20, unavoidable flak share 0.43. The AI loiters in
//    flak reach (~90% of turns); the user kills bombers in ~5-6 turns, so this is for the user to judge by playing.
//    Gentler fallback measured: k3 (blast 30, core 12): AI attackers win 13/20, unavoidable 0.42.
//  preset-2026-11-30d: -30c at half the fire rate (3 -> 1.5 shells/s per turret). User on -30c + the bomber
//    pilot: "really oppressive". Measured on the ship UNDER FIRE (checks/flak_target_options.mjs, flak_noexit.mjs):
//    turns where no simple plan avoids flak, your re-flown intercepts 26% -> 19%, AI 43% -> 35%; 20 AI intercepts:
//    attackers win 12/20 (was 8/20), flak damage per exposed turn 0.52 -> 0.39, shells per in-reach turn 16 -> 8.
//  preset-2026-11-30e: -30d with turrets that plan at the turn start (sim.js TUNE.turretPlan): they aim at
//    where each enemy would be holding its controls, so a player's plan can't drag the flak after it. Locked shots at
//    half rate were nearly harmless: flak killed 0.20 attackers/match, AI attackers won 20/20.
//  preset-2026-11-30f (current): -30e + saturation (sim.js TUNE.turretSat 1: shots spread over where the target could
//    get to) at 3 shells/s. checks/flak_sat/ (20 AI intercepts + escorts, flak_noexit on the user's 7 intercepts):
//    flak kills 1.40 attackers per intercept; turns with no clean simple plan for the ship under fire: user 19%, AI 11%
//    (unlocked presets: user 23-30%, AI 33-50%). Bomber side still wins only 1/20 intercepts, 6/20 escorts.
// The game applies CURRENT unless the URL has ?bombers=old. The harness and checks run the defaults unless they call it.
import * as S from './sim.js';
import { WEAPONS } from './data/weapons.js';
import { BOMBER } from './ai.js';

export const PRESETS = {
  'preset-2026-11-28': { life: 3.2, rate: 2, slew: 2, jink: 15 },
  'preset-2026-11-29': { life: 3.2, rate: 1, slew: 1.1, jink: 15 },
  'preset-2026-11-29b': { life: 3.2, rate: 0.5, slew: 1.1, jink: 15 },
  'preset-2026-11-30': { life: 3.2, rate: 3, slew: 1.1, jink: 15, blast: 25, fuse: 15, damage: 0.9, spread: 3 },
  'preset-2026-11-30b': { life: 3.2, rate: 3, slew: 2.2, jink: 15, blast: 25, fuse: 15, damage: 0.9, spread: 3, fe: 30, feTail: 10 },
  'preset-2026-11-30c': { life: 3.2, rate: 3, slew: 2.2, jink: 15, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, fe: 30, feTail: 10 },
  'preset-2026-11-30d': { life: 3.2, rate: 1.5, slew: 2.2, jink: 15, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, fe: 30, feTail: 10 },
  'preset-2026-11-30e': { life: 3.2, rate: 1.5, slew: 2.2, jink: 15, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, fe: 30, feTail: 10, plan: true },
  'preset-2026-11-30f': { life: 3.2, rate: 3, slew: 2.2, jink: 15, blast: 35, core: 15, fuse: 15, damage: 0.9, spread: 3, fe: 30, feTail: 10, plan: true, sat: 1 },
};
export const CURRENT = 'preset-2026-11-30f';

// The game's own values before any preset, captured on first use, so presets can be switched (replays of matches
// played on different presets in one run) and reset ('old' bombers).
let applied = null, base = null;
function capture() {
  if (base) return;
  base = { sat: S.TUNE.turretSat, plan: S.TUNE.turretPlan, life: WEAPONS.flak.life, rate: WEAPONS.flak.rate, blast: WEAPONS.flak.blast, fuse: WEAPONS.flak.fuse, damage: WEAPONS.flak.damage, spread: WEAPONS.flak.spread, core: WEAPONS.flak.core, lead: S.TUNE.turretLead, jink: BOMBER.jink,
    mounts: S.defOf({ type: 'bomber' }).mounts.map((m) => ({ azRate: m.azRate, elRate: m.elRate, azRateFiring: m.azRateFiring, elRateFiring: m.elRateFiring, fireError: m.fireError })) };
}
export function resetBomberPreset() {
  capture();
  S.TUNE.turretSat = base.sat; S.TUNE.turretPlan = base.plan; WEAPONS.flak.life = base.life; WEAPONS.flak.rate = base.rate; WEAPONS.flak.blast = base.blast; WEAPONS.flak.fuse = base.fuse;
  WEAPONS.flak.damage = base.damage; WEAPONS.flak.spread = base.spread; WEAPONS.flak.core = base.core; S.TUNE.turretLead = base.lead; BOMBER.jink = base.jink;
  S.defOf({ type: 'bomber' }).mounts.forEach((m, i) => Object.assign(m, base.mounts[i]));
  applied = null;
}
export function applyBomberPreset(name = CURRENT) {
  if (applied === name) return;
  const p = PRESETS[name];
  if (!p) throw new Error(`unknown bomber preset ${name}`);
  resetBomberPreset();
  applied = name;
  S.TUNE.turretLead = true;
  S.TUNE.turretPlan = !!p.plan;
  S.TUNE.turretSat = p.sat ?? 0;
  WEAPONS.flak.life = p.life;
  WEAPONS.flak.rate = p.rate;
  for (const k of ['blast', 'fuse', 'damage', 'spread', 'core']) if (p[k] != null) WEAPONS.flak[k] = p[k]; // barrage presets
  for (const m of S.defOf({ type: 'bomber' }).mounts) {
    m.azRate *= p.slew; m.elRate *= p.slew; m.azRateFiring = 1; m.elRateFiring = 1;
    if (p.fe != null) m.fireError = m.name === 'tail' ? p.feTail : p.fe; // aim tolerance, degrees (barrage presets)
  }
  BOMBER.jink = p.jink;
}
