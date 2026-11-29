// v3 = squadron tier on top of the v2 zero-g pilot (docs/SQUADRON-PLAN.md). Every fighter of a side computes the same
// side-wide plan from the same inputs and flies its own part of it with the v2 pilot. The plan is cached per turn in
// the side's shared memory (opts.sideMem), which also keeps last turn's assignment for stickiness.
//  step 1: target assignment (squad.js)
//  step 2: escort roles for a side with bombers: about a third CLOSE escort (hold a station between the bombers and
//          the nearest threat; engage only threats inside ENGAGE m of a bomber), the rest FREE escort (assigned
//          targets, with "attacking our bombers" weighted up).
import * as S from './sim.js';
import { planShip as pilot } from './ai_zerog.js';
import { assignTargets, SQ } from './squad.js';

export const ESC = { CLOSE_FRAC: 1 / 3, GUARD_DIST: 250, ENGAGE: 1200 };
const isBomber = (s) => S.defOf(s).role === 'bomber';

function sidePlan(me, hostiles, friends, prev, W, E) {
  const ours = [me, ...friends];
  const fighters = ours.filter((s) => !isBomber(s)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const assign = assignTargets(fighters, hostiles, ours, prev, W);
  const guard = {}, role = {};
  const bombers = ours.filter(isBomber);
  const threats = hostiles.filter((h) => !isBomber(h));
  if (E && bombers.length && threats.length && fighters.length) {
    const c = S.scl(bombers.reduce((a, b) => S.add(a, b.pos), [0, 0, 0]), 1 / bombers.length);
    const v = S.scl(bombers.reduce((a, b) => S.add(a, b.vel), [0, 0, 0]), 1 / bombers.length);
    const threat = threats.reduce((a, b) => (S.len(S.sub(a.pos, c)) < S.len(S.sub(b.pos, c)) ? a : b));
    const station = S.add(c, S.scl(S.norm(S.sub(threat.pos, c)), E.GUARD_DIST));
    const nClose = Math.max(1, Math.round(fighters.length * E.CLOSE_FRAC));
    const byDist = [...fighters].sort((a, b) => S.len(S.sub(a.pos, c)) - S.len(S.sub(b.pos, c)) || (a.id < b.id ? -1 : 1));
    const near = bombers.some((b) => S.len(S.sub(threat.pos, b.pos)) < E.ENGAGE);
    for (const f of byDist.slice(0, nClose)) {
      role[f.id] = 'close';
      assign[f.id] = threat.id;
      if (!near) guard[f.id] = { station, vel: v };
    }
    for (const f of byDist.slice(nClose)) role[f.id] = 'free';
  }
  return { assign, guard, role };
}

export function planShip(me, hostiles, friends, assumedCmds, opts = {}) {
  if (isBomber(me) || !hostiles.length) return pilot(me, hostiles, friends, assumedCmds, opts);
  const side = opts.sideMem ?? {};
  const turnTag = me.t.toFixed(3);                   // all ships share the sim clock: one plan per turn
  if (side.tag !== turnTag) {
    side.prev = side.plan?.assign ?? {};
    side.plan = sidePlan(me, hostiles, friends, side.prev, opts.sq ? { ...SQ, ...opts.sq } : SQ, opts.esc === false ? null : { ...ESC, ...(opts.esc ?? {}) });
    side.tag = turnTag;
  }
  const P = side.plan;
  const r = pilot(me, hostiles, friends, assumedCmds, { ...opts, targetId: P.assign[me.id] ?? opts.targetId, guard: P.guard[me.id] });
  return { ...r, mode: P.role[me.id] ? `${P.role[me.id]}${P.guard[me.id] ? ' (guard)' : ''}` : r.mode };
}
