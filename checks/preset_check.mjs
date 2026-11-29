// The current preset through tuning.js must give the same intercept numbers as the sweep row it came from (preset-2026-11-29b)
// (diag lever "reach=3.2,lead,jink=15,rate=0.5,nimble=1.1"): compare one seeded match both ways.
import { runMatch } from '../match_runner.js';
import { planShip } from '../ai_zerog.js';
import { SCENARIOS } from '../data/scenarios.js';
import * as S from '../sim.js';
const mode = process.argv[2];
if (mode === 'preset') (await import('../tuning.js')).applyBomberPreset();
else { const { WEAPONS } = await import('../data/weapons.js'); const { BOMBER } = await import('../ai.js');
  WEAPONS.flak.life = 3.2; WEAPONS.flak.rate = 0.5; S.TUNE.turretLead = true; BOMBER.jink = 15;
  for (const m of S.defOf({ type: 'bomber' }).mounts) { m.azRate *= 1.1; m.elRate *= 1.1; m.azRateFiring = 1; m.elRateFiring = 1; } }
const r = runMatch({ scenario: SCENARIOS.intercept, seed: 'pc-1', planners: { a: planShip, b: planShip }, maxTurns: 20 });
console.log(mode, r.winner, r.turns, JSON.stringify(r.metrics.b.hitsFlak), JSON.stringify(r.metrics.a.kills));
