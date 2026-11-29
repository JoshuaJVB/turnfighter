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
// The game applies CURRENT unless the URL has ?bombers=old. The harness and checks run the defaults unless they call it.
import * as S from './sim.js';
import { WEAPONS } from './data/weapons.js';
import { BOMBER } from './ai.js';

export const PRESETS = {
  'preset-2026-11-28': { life: 3.2, rate: 2, slew: 2, jink: 15 },
  'preset-2026-11-29': { life: 3.2, rate: 1, slew: 1.1, jink: 15 },
  'preset-2026-11-29b': { life: 3.2, rate: 0.5, slew: 1.1, jink: 15 },
};
export const CURRENT = 'preset-2026-11-29b';

// The game's own values before any preset, captured on first use, so presets can be switched (replays of matches
// played on different presets in one run) and reset ('old' bombers).
let applied = null, base = null;
function capture() {
  if (base) return;
  base = { life: WEAPONS.flak.life, rate: WEAPONS.flak.rate, lead: S.TUNE.turretLead, jink: BOMBER.jink,
    mounts: S.defOf({ type: 'bomber' }).mounts.map((m) => ({ azRate: m.azRate, elRate: m.elRate, azRateFiring: m.azRateFiring, elRateFiring: m.elRateFiring })) };
}
export function resetBomberPreset() {
  capture();
  WEAPONS.flak.life = base.life; WEAPONS.flak.rate = base.rate; S.TUNE.turretLead = base.lead; BOMBER.jink = base.jink;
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
  WEAPONS.flak.life = p.life;
  WEAPONS.flak.rate = p.rate;
  for (const m of S.defOf({ type: 'bomber' }).mounts) { m.azRate *= p.slew; m.elRate *= p.slew; m.azRateFiring = 1; m.elRateFiring = 1; }
  BOMBER.jink = p.jink;
}
