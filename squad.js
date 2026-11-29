// Squadron tier, step 1: target assignment (docs/SQUADRON-PLAN.md).
// Once per side per turn, every fighter is given a target by a single additive score (Endless Sky's FindTarget
// idea) with a crowding penalty per teammate already on that target (FreeSpace 2 Open's max_attackers /
// (n+2)/2 idea). Greedy: the best (fighter, target) pair is fixed first, then scores are recomputed.
// Deterministic: ties break on ship id. Weights are first guesses to sweep (SQ).
import * as S from './sim.js';

export const SQ = {
  DIST: 0.1,        // score per metre of distance (closer is better)
  STICK: 60,        // keep last turn's target
  CROWD: 80,        // per teammate already assigned to that target
  BOMBER: 80,       // a bomber, for a side that has to kill bombers
  SUPPORT: 50,      // this enemy has a teammate in its guns
  PROTECT: 100,     // this enemy is attacking one of our bombers
  THREAT_DEG: 15, THREAT_RANGE: 900,         // "in its guns"
  BOMB_THREAT_DEG: 30, BOMB_THREAT_RANGE: 1200,
};
const isBomber = (s) => S.defOf(s).role === 'bomber';
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, S.dot(a, b)))) * 180 / Math.PI;
function pointsAt(h, x, maxDeg, maxRange) {
  const to = S.sub(x.pos, h.pos), d = S.len(to);
  return d < maxRange && deg(S.fwdOf(h.q), S.scl(to, 1 / d)) < maxDeg;
}

// fighters: my side's live fighters; hostiles: live enemies; ours: my side's live ships (incl. bombers);
// prev: { fighterId: targetId } from last turn. Returns { fighterId: targetId }.
export function assignTargets(fighters, hostiles, ours, prev = {}, W = SQ) {
  const out = {}, count = {};
  if (!hostiles.length) return out;
  const ourBombers = ours.filter(isBomber);
  const support = new Set(hostiles.filter((h) => !isBomber(h) && ours.some((f) => !isBomber(f) && pointsAt(h, f, W.THREAT_DEG, W.THREAT_RANGE))).map((h) => h.id));
  const protect = new Set(hostiles.filter((h) => !isBomber(h) && ourBombers.some((b) => pointsAt(h, b, W.BOMB_THREAT_DEG, W.BOMB_THREAT_RANGE))).map((h) => h.id));
  const base = (f, h) => -W.DIST * S.len(S.sub(h.pos, f.pos)) + (prev[f.id] === h.id ? W.STICK : 0) + (isBomber(h) ? W.BOMBER : 0)
    + (support.has(h.id) ? W.SUPPORT : 0) + (protect.has(h.id) ? W.PROTECT : 0);
  const left = [...fighters].sort((a, b) => (a.id < b.id ? -1 : 1));
  const hs = [...hostiles].sort((a, b) => (a.id < b.id ? -1 : 1));
  while (left.length) {
    let best = null;
    for (const f of left) for (const h of hs) {
      const sc = base(f, h) - W.CROWD * (count[h.id] ?? 0);
      if (!best || sc > best.sc) best = { sc, f, h };
    }
    out[best.f.id] = best.h.id; count[best.h.id] = (count[best.h.id] ?? 0) + 1;
    left.splice(left.indexOf(best.f), 1);
  }
  return out;
}
