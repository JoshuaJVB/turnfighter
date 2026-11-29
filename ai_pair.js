// Teamwork layer over the v2 pilot (docs/SQUADRON-PLAN.md, redo 2026-11-29). Options (opts.team):
//  seq     - plan teammates in sequence: each fighter sees the controls its teammates already chose THIS turn
//            (instead of assuming they repeat last turn), so the second pilot knows the first one's real path.
//  bracket - when a teammate already planned an attack on my target this turn, I don't attack the same way: I take a
//            station BRACKET_DEG around the target from that teammate (as seen from the target) at BRACKET_R and
//            keep my nose on it, so the target can't point at both of us (it needs angle / 90 deg/s to swing).
// Same limits as the player: one set of controls per turn; only my own side's choices are shared.
import * as S from './sim.js';
import { planShip as pilot } from './ai_zerog.js';

export const TEAM = { BRACKET_DEG: 120, BRACKET_R: 500 };
const T = S.FRAMES_PER_TURN * S.SCRAMBLE.DT;
const isBomber = (s) => S.defOf(s).role === 'bomber';

export function planShip(me, hostiles, friends, assumedCmds, opts = {}) {
  const team = opts.team ?? {};
  if (isBomber(me) || !hostiles.length || (!team.seq && !team.bracket)) return pilot(me, hostiles, friends, assumedCmds, opts);
  const side = opts.sideMem ?? {};
  const tag = me.t.toFixed(3);
  if (side.tag !== tag) { side.tag = tag; side.chosen = {}; }       // new turn: nobody has planned yet
  const assumed = { ...assumedCmds, ...side.chosen };                // teammates' real choices this turn
  let extra = {};
  if (team.bracket) {
    const target = hostiles.find((h) => h.id === opts.targetId) ?? hostiles.reduce((a, b) => (S.len(S.sub(a.pos, me.pos)) < S.len(S.sub(b.pos, me.pos)) ? a : b));
    const lead = Object.values(side.chosen).find((c) => c.targetId === target.id && c.id !== me.id);
    if (lead) {
      const f = friends.find((x) => x.id === lead.id);
      if (f) {
        const W = { ...TEAM, ...(team.W ?? {}) };
        const tEnd = S.predict(target, assumedCmds[target.id] ?? target.ctl)[S.FRAMES_PER_TURN];
        const lEnd = S.predict(f, lead.cmd)[S.FRAMES_PER_TURN];
        const uL = S.norm(S.sub(lEnd.pos, tEnd.pos)), uMe = S.norm(S.sub(me.pos, tEnd.pos));
        // rotate the lead's bearing by BRACKET_DEG about the axis that moves it toward my side (shortest trip for me)
        let axis = S.cross(uL, uMe); if (S.len(axis) < 1e-3) axis = S.cross(uL, Math.abs(uL[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
        const uB = S.qrot(S.qFromAxisAngle(S.norm(axis), W.BRACKET_DEG * Math.PI / 180), uL);
        const stationEnd = S.add(tEnd.pos, S.scl(uB, W.BRACKET_R));
        extra = { targetId: target.id, guard: { station: S.sub(stationEnd, S.scl(tEnd.vel, T)), vel: tEnd.vel } };
      }
    }
  }
  const r = pilot(me, hostiles, friends, assumed, { ...opts, ...extra });
  side.chosen[me.id] = { ...r.cmd, id: me.id, targetId: r.targetId, cmd: r.cmd };
  return extra.guard ? { ...r, mode: 'bracket' } : r;
}
