// Intercept: the player's exported matches vs AI-vs-AI on the same scenario (2026-11-30, user: "is the real issue just
// that ai doesnt dodge the flak well/at all?"). Same measurements for both, on the attacking side (team a):
//   result and the turn each bomber died; attackers lost and what killed them (flak / gun / rock);
//   flak damage taken, and flak damage per attacker-turn spent within flak reach of a live bomber (exposure-normalised,
//   so a side that simply stays out of reach doesn't look like a better dodger); gun damage taken from escorts.
// Usage: node checks/intercept_compare.mjs [N ai matches, default 20] playtests/*intercept*.json
import fs from 'node:fs';
import { replayRecord } from '../replay.js';
import { runMatch } from '../match_runner.js';
import { SCENARIOS } from '../data/scenarios.js';
import { planShip } from '../ai_zerog.js';
import { applyBomberPreset } from '../tuning.js';
import * as S from '../sim.js';
import { WEAPONS } from '../data/weapons.js';

const args = process.argv.slice(2), N = +(args.find((a) => /^\d+$/.test(a)) ?? 20), files = args.filter((a) => a.endsWith('.json'));
const isBomber = (s) => s.type === 'bomber';

// one turn's measurements; ships0 = ships at the turn start, out = { hist, events }
function measureTurn(acc, ships0, out, turnNo) {
  const reach = WEAPONS.flak.speed * WEAPONS.flak.life;
  const last = out.hist[out.hist.length - 1].ships;
  for (const s of ships0) if (s.team === 'a' && s.hp > 0) {
    const bs = ships0.filter((b) => b.team === 'b' && isBomber(b) && b.hp > 0);
    if (bs.some((b) => S.len(S.sub(b.pos, s.pos)) <= reach)) acc.exposedTurns++;
    acc.attackerTurns++;
  }
  for (const e of out.events) {
    if (e.type !== 'hit') continue;
    const on = ships0.find((x) => x.id === e.on); if (!on) continue;
    if (on.team === 'a') { if (e.flak) acc.flakDmg += e.damage; else acc.gunDmg += e.damage; }
  }
  for (const s of ships0) {
    const after = last.find((x) => x.id === s.id);
    if (s.hp > 0 && after && after.hp <= 0) {
      if (s.team === 'a') {
        const killer = [...out.events].reverse().find((e) => (e.type === 'hit' || e.type === 'rock') && e.on === s.id);
        acc.lost[killer?.type === 'rock' ? 'rock' : killer?.flak ? 'flak' : 'gun']++;
      } else if (isBomber(s)) acc.bomberDeaths.push(turnNo);
    }
  }
}
const blank = () => ({ matches: 0, wins: 0, turns: 0, attackerTurns: 0, exposedTurns: 0, flakDmg: 0, gunDmg: 0, lost: { flak: 0, gun: 0, rock: 0 }, bomberDeaths: [] });
function report(name, a) {
  const med = (x) => { const s = [...x].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : '-'; };
  console.log(`${name}: ${a.matches} matches, attackers won ${a.wins}, mean length ${(a.turns / a.matches).toFixed(1)} turns`);
  console.log(`  bombers killed ${a.bomberDeaths.length} (${(a.bomberDeaths.length / a.matches).toFixed(2)}/match), turn of death median ${med(a.bomberDeaths)}`);
  console.log(`  attackers lost per match: flak ${(a.lost.flak / a.matches).toFixed(2)}, escort guns ${(a.lost.gun / a.matches).toFixed(2)}, rocks ${(a.lost.rock / a.matches).toFixed(2)}`);
  console.log(`  flak damage taken ${(a.flakDmg / a.matches).toFixed(2)}/match; per attacker-turn within flak reach ${(a.flakDmg / Math.max(1, a.exposedTurns)).toFixed(3)} (exposed ${a.exposedTurns} of ${a.attackerTurns} attacker-turns)`);
  console.log(`  escort gun damage taken ${(a.gunDmg / a.matches).toFixed(2)}/match`);
}

// ---- the player's files ----
const pl = blank();
for (const f of files) {
  const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (rec.meta.scenario !== 'intercept') continue;
  const res = replayRecord(rec, { keepHist: true });
  res.turns.forEach((t, ti) => measureTurn(pl, t.hist[0].ships, t, ti + 1));
  pl.matches++; pl.turns += res.turns.length; if (/SUCCESS/.test(rec.end?.title ?? '')) pl.wins++;
  console.log(`  ${f.split(/[\\/]/).pop()}: preset ${rec.meta.bombers}, drift ${res.maxErr.toFixed(3)} m, ${rec.end?.status}`);
}
report('PLAYER (you, side a)', pl);

// ---- AI vs AI, current bomber preset ----
applyBomberPreset();
const ai = blank();
for (let k = 0; k < N; k++) {
  let ships0 = null, turnNo = 0;
  const r = runMatch({ scenario: SCENARIOS.intercept, seed: `ic-${k}`, map: 'open', planners: { a: planShip, b: planShip }, maxTurns: 45,
    onTurn: (out) => { turnNo++; measureTurn(ai, out.hist[0].ships, out, turnNo); } });
  ai.matches++; ai.turns += r.turns; if (r.winner === 'a') ai.wins++;
}
report(`AI v AI (both sides ai_zerog, preset current, ${N} seeds)`, ai);
