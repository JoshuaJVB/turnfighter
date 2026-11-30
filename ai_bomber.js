// Bomber pilot (2026-11-30, user: "give the bombers a proper flight ai"). Scramble's own bombers only fly level at full
// throttle and turn for home when badly hurt (BotPlayerManager.BomberLogic), so this is our design, built like the
// zero-g fighter pilot: each turn try a set of moves, predict each with the real sim, score, keep the best.
// Moves: a velocity goal for the end of the turn (toward the exit, or breaking BREAK_DEG up / down / left / right,
// at cruise or sprint speed) x where the nose points (along the goal, or tail toward the nearest attacker so the tail
// turret can bear). One input set held for the whole turn.
// Score terms (each switched on and measured on its own, checks/bomber_pilot.mjs):
//   W_PROG   progress toward the exit (distance made + speed along the run at the end)
//   W_FORM   stay ~FORM_D from the other bomber(s) at the end of the turn (overlapping flak)
//   W_GUNS   turrets that can reach the attackers, over the turn (bring guns to bear)
//   W_EXPOSE frames an attacker's nose is on its lead point to me (spoil the shot)
// Attackers and the wingman are predicted from their assumed orders (last turn's, the same guess every AI here uses).
import * as S from './sim.js';
import { aimCommand, planBomber } from './ai.js';
import { WEAPONS } from './data/weapons.js';

export const BZ = {
  ON: true,                // false = the old bomber (ai.js planBomber)
  CRUISE: 60, SPRINT: 1.4, // m/s and sprint multiple
  BREAK_DEG: [25, 50],
  // measured (checks/bomber_pilot/round1.txt, 20 intercepts + 20 escorts each): formation and exposure changed nothing
  // measurable (bombers already fly ~150 m apart; a bomber is too sluggish to spoil a shot). Bringing turrets to bear
  // was the only term with an effect on Intercept (bombers killed 0.45 -> 0.25/match, gun hits taken 16.6 -> 14.4,
  // flak 16.9 -> 18.0 shells per in-reach turn; Escort within noise). With it the bombers turn their tail to the
  // nearest attacker ~55% of turns and sprint. Default: guns on, the rest off.
  W_PROG: 1, W_FORM: 0, FORM_D: 150, FORM_TOL: 50, W_GUNS: 1, W_EXPOSE: 0, EXPOSE_DEG: 4,
  THREAT_R: 2000,          // attackers further than this are ignored
  EVERY: 5,                // frames between samples for the gun / exposure terms
};
const T = S.FRAMES_PER_TURN * S.SCRAMBLE.DT;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
const angDeg = (a, b) => Math.acos(clamp(S.dot(S.norm(a), S.norm(b)), -1, 1)) * 180 / Math.PI;

function thrustFor(me, vWant, aimDir) {
  const D = S.defOf(me), a = S.scl(S.sub(vWant, me.vel), 1 / T), b = S.qrot(inv(me.q), a), fwd = -b[2];
  const c = aimCommand(me, aimDir, S.neutralControls());
  c.main = fwd > 0 ? clamp(fwd / D.A_MAIN, 0, 1) : 0;
  c.retro = fwd < 0 ? clamp(-fwd / D.A_RETRO, 0, 1) : 0;
  c.strafe = clamp(b[0] / D.A_RCS, -1, 1);
  c.vert = clamp(b[1] / D.A_RCS, -1, 1);
  c.roll = 0;
  return c;
}
function exitDir(me, exit) { // straight at the exit, steering around a rock within 600 m (as ai.js planBomber)
  let dir = S.norm(S.sub(exit, me.pos));
  for (const k of S.getRocks()) {
    const to = S.sub(k.pos, me.pos), along = S.dot(to, dir);
    if (along <= 0 || along > 600) continue;
    const off = S.sub(to, S.scl(dir, along)), miss = S.len(off), need = k.r + S.defOf(me).radius + 40;
    if (miss < need) dir = S.norm(S.sub(dir, S.scl(miss > 1e-3 ? S.scl(off, 1 / miss) : [0, 1, 0], (need - miss) / along)));
  }
  return dir;
}
const rot = (v, axis, deg) => S.qrot(S.qFromAxisAngle(axis, deg * Math.PI / 180), v);
function turretsOn(st, point) { // how many turret arcs contain the point
  let n = 0;
  for (const m of S.defOf(st).mounts) {
    if (m.type !== 'turret') continue;
    const [az, el] = S.turretAzEl(st, m, point);
    if (az >= m.azMin && az <= m.azMax && el >= m.elMin && el <= m.elMax) n++;
  }
  return n;
}

export function planBomberPilot(me, hostiles, friends, assumedCmds, opts = {}) {
  const exit = opts.exit, Z = opts.bz ? { ...BZ, ...opts.bz } : BZ;
  if (!Z.ON || !exit) return planBomber(me, exit, opts);
  const dir = exitDir(me, exit);
  const side = S.norm(S.cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), up = S.cross(side, dir);
  // attackers (fighters with a nose gun) near enough to matter, and my wingman bombers, from their assumed orders
  const threats = hostiles.filter((h) => h.hp > 0 && S.len(S.sub(h.pos, me.pos)) <= Z.THREAT_R && S.defOf(h).mounts.some((m) => m.type === 'fixed'))
    .map((h) => { const m = S.defOf(h).mounts.find((x) => x.type === 'fixed'), w = WEAPONS[m.weapon];
      return { h, w, path: S.predict(h, assumedCmds?.[h.id] ?? S.neutralControls()) }; });
  const wings = friends.filter((f) => f.id !== me.id && f.hp > 0 && S.defOf(f).role === 'bomber')
    .map((f) => S.predict(f, assumedCmds?.[f.id] ?? S.neutralControls()).at(-1));
  const nearest = threats.reduce((a, t) => (!a || S.len(S.sub(t.h.pos, me.pos)) < S.len(S.sub(a.h.pos, me.pos)) ? t : a), null);
  const flakReach = S.reachOf(WEAPONS.flak);

  const dirs = [dir];
  for (const a of Z.BREAK_DEG) for (const [axis, s] of [[up, 1], [up, -1], [side, 1], [side, -1]]) dirs.push(rot(dir, axis, s * a));
  let best = null;
  for (const d of dirs) for (const speed of [Z.CRUISE, Z.CRUISE * Z.SPRINT]) for (const tail of nearest ? [false, true] : [false]) {
    const vW = S.scl(d, speed), aim = tail ? S.norm(S.sub(me.pos, nearest.h.pos)) : d;
    const cmd = thrustFor(me, vW, aim), path = S.predict(me, cmd), end = path.at(-1);
    const prog = 0.5 * S.dot(S.sub(end.pos, me.pos), dir) / (Z.CRUISE * T) + 0.5 * S.dot(end.vel, dir) / Z.CRUISE;
    let form = 0;
    if (Z.W_FORM && wings.length) { const dW = Math.min(...wings.map((w) => S.len(S.sub(end.pos, w.pos)))); form = Math.max(0, Math.abs(dW - Z.FORM_D) - Z.FORM_TOL) / Z.FORM_D; }
    let guns = 0, expose = 0, n = 0;
    if ((Z.W_GUNS || Z.W_EXPOSE) && threats.length) {
      for (let i = Z.EVERY; i < path.length; i += Z.EVERY) for (const t of threats) {
        const st = path[i], tp = t.path[Math.min(i, t.path.length - 1)]; n++;
        if (Z.W_GUNS && S.len(S.sub(tp.pos, st.pos)) <= flakReach) guns += turretsOn(st, tp.pos) / 3;
        if (Z.W_EXPOSE) { const L = S.leadPoint(tp, st, t.w.speed, S.reachTime(t.w)); if (L && angDeg(S.fwdOf(tp.q), L.dir) < Z.EXPOSE_DEG) expose++; }
      }
      if (n) { guns /= n; expose /= n; }
    }
    const score = Z.W_PROG * prog - Z.W_FORM * form + Z.W_GUNS * guns - Z.W_EXPOSE * expose;
    if (!best || score > best.score) best = { score, cmd, why: { prog, form, guns, expose, tail, speed } };
  }
  return { cmd: best.cmd, targetId: null, why: best.why };
}
