// Zero-g pilot (draft v2). Flies the way the game's best pilot (the user) describes flying, 2026-11-28:
//  APPROACH  far out: put your momentum toward where the enemy is heading, and dodge with full RCS strafe/vertical,
//            then flip both the next turn to get back on course (a dodge pair; optionally another pair).
//  CLOSE     from about 800 m: kill the closing speed and turn what's left into motion perpendicular to the
//            target, then fight on RCS with the nose kept on the target.
// Also BDArmory's Newtonian AI (BDModuleOrbitalAI): manage RELATIVE VELOCITY as its own goal, separate from where
// the nose points. The nose always tracks the target's lead point; the thrusters work toward a wanted velocity.
//
// Same limits as the player: one set of controls for the whole 2.3 s turn (plus BRAKE). Each candidate is still
// predicted with the real sim and scored, as in ai.js; what changed is WHICH candidates exist (built from the wanted
// velocity, not random stick inputs) and the velocity goal in the score.
// All numbers below are first guesses to sweep (the user's 800 m is the starting switch range).
import * as S from './sim.js';
import { searchManeuver, aimCommand, makeRng, MODE_WEIGHTS, planBomber } from './ai.js';
import { WEAPONS } from './data/weapons.js';
import { planBomberPilot } from './ai_bomber.js';

export const ZG = {
  SWITCH: 800,        // m: approach -> close fight (user: "usually around 800")
  APP_CLOSE: 100,     // m/s closing speed wanted on the approach
  HOLD: 400,          // m: range the close fight settles toward
  HOLD_GAIN: 0.15,    // closing m/s per metre off HOLD in the close fight, capped at +-HOLD_MAX
  HOLD_MAX: 30,
  CROSS: 30,          // m/s of perpendicular drift wanted in the close fight
  DODGE_DEG: 25,      // dodge on the approach while a hostile fighter's nose is within this of me ...
  DODGE_RANGE: 1600,  // ... and it is this close
  W_VEL: 1.0,         // score per m/s between the end-of-turn relative velocity and the wanted one
  W_AIM: 5,           // score per degree nose-to-lead (as v1)
  EYE: 40,            // eyesight (2026-11-29: 40 puts the AI's median hit range at ~444 m vs the user's 453 m; 0 = the
                      // perfect-aim v2 that hit at up to 1.2 km): m/s of error in the target's estimated velocity per km of range (0 = perfect).
                      // A person judges a far target's motion badly; the AI shouldn't snipe at 1.2 km either.
  FLAK_DODGE: true,   // also do dodge pairs while inside a bomber's flak reach (2026-11-29: doesn't cut flak deaths,
                      // the blast outruns any dodge, but escorts kill 41 -> 24 attackers per 60 intercepts; test seeds:
                      // kills 1.77 vs 1.46 per match, same wins; checks/harness/judge_flakdodge.txt)
  W_FLAK: 0,          // flak awareness: score per check frame inside a bomber's flak reach, scaled by depth (0..1)
  GUARD_GAIN: 0.08,   // close escort: m/s of pull per metre from the station ...
  GUARD_MAX: 50,      // ... capped
  COAST_LOOK: 2,      // turns: if I coast on from the end of this turn, will I hit a rock within this many turns?
  W_ROCK_HIT: 3000,   // per hull point a planned rock impact costs (was ai.js rockImpact 400: cheaper than bad aim,
                      // so on the Big rock map the pilot accepted 1.5-damage bumps; ships have 3 hp) 2026-11-29
  SKIRT: 20,          // m/s outward drift on the rock-skirting candidates (0 = no skirting candidates)
  W_COAST: 5,         // ... penalty per m/s of speed toward that rock (2026-11-29, maps: big rocks need braking early)
  // Flight controller (docs/CUTS-PLAN.md step 4, 2026-11-29). Off = one fixed input set per turn (milestone-2 pilot).
  // On = each candidate is FLOWN by a rule re-decided every CTRL_STEP frames from the ship's own predicted state
  // (nose on the lead of the target's predicted path, thrust toward the wanted velocity from the current attitude,
  // sideways push away from a rock ahead); recorded as turn cuts, the same format the player cuts with.
  CTRL: false,
  CTRL_STEP: 5,       // frames between decisions: 5 x 0.02 s = 0.1 s, the player's cut snap
  CTRL_CUTS: null,    // pilot skill: at most this many cuts a turn (sets CTRL on and CTRL_STEP to the turn split into
                      // CTRL_CUTS + 1 equal parts, rounded up to the 0.1 s grid: 5 -> 0.4 s, 3 -> 0.6 s, 1 -> 1.2 s; 0 = off)
  CTRL_TAU_MIN: 0.5,  // s: the velocity goal is chased over the time left in the turn, but never faster than this
  CTRL_EPS: 0.04,     // a new decision within this of the current inputs (every axis) keeps the current ones: fewer parts
  CTRL_ROCK_LOOK: 1.5, // s of flight ahead checked for rocks; a rock there gets a full sideways push away from it
  // burst thruster (sim.js KICK, 2026-12-01): with a charge, the best plan is also tried with a kick in each direction at
  // each of KICK_TIMES (s into the turn); a kick plan must beat the best plain one by W_KICK score to spend a charge
  W_KICK: 60,
  KICK_TIMES: [0, 1.2],
};
const T = S.FRAMES_PER_TURN * S.SCRAMBLE.DT;
const AIM_SCALES = [0.15, 0.3, 0.5, 0.75, 1];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const deg = (a, b) => Math.acos(clamp(S.dot(a, b), -1, 1)) * 180 / Math.PI;
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];

// Controls that push my velocity toward vWant over one turn: main/retro along the nose, strafe/vert sideways,
// with the nose turning toward aimDir. Uses the current attitude for the split (the sim prediction checks the rest).
function thrustFor(me, vWant, aimDir) {
  const D = S.defOf(me);
  const a = S.scl(S.sub(vWant, me.vel), 1 / T);
  const b = S.qrot(inv(me.q), a);              // body frame: +x right, +y up, -z forward
  const fwd = -b[2];
  const c = aimCommand(me, aimDir, S.neutralControls());
  c.main = fwd > 0 ? clamp(fwd / D.A_MAIN, 0, 1) : 0;
  c.retro = fwd < 0 ? clamp(-fwd / D.A_RETRO, 0, 1) : 0;
  c.strafe = clamp(b[0] / D.A_RCS, -1, 1);
  c.vert = clamp(b[1] / D.A_RCS, -1, 1);
  return c;
}

// Flight controller (ZG.CTRL): fly one candidate step by step. Every Z.CTRL_STEP frames it re-decides the inputs from
// the ship's OWN predicted state; other ships appear only as their predicted paths (tPath = the same guess the scorer
// uses), never their real orders for this turn. Returns the path and the inputs as turn parts [{ t, cmd }]; a decision
// within CTRL_EPS of the current inputs keeps them exactly, so the parts fly exactly this path (S.predict(me, parts)).
const DT = S.SCRAMBLE.DT;
// Lead for MY nose weapon (2026-11-29: before, every lead used the gun's 1000 m/s, so a shotgun pilot (900 m/s pellets)
// aimed for the wrong muzzle speed). For the gun this is exactly the old S.leadPoint default.
const noseWeapon = (s) => { const m = S.defOf(s).mounts.find((x) => x.type === 'fixed'); return WEAPONS[m ? m.weapon : 'gun']; };
const leadFor = (w) => (a, b) => S.leadPoint(a, b, w.speed, S.reachTime(w)); // effective range, not round life
const nearly = (a, b, e) => ['main', 'retro', 'strafe', 'vert', 'pitch', 'roll', 'yaw'].every((k) => Math.abs(a[k] - b[k]) <= e);
function flyController(me, cand, tPath, Z) {
  const lead = leadFor(noseWeapon(me));
  const D = S.defOf(me), N = S.FRAMES_PER_TURN, parts = [], path = [S.cloneShip(me)];
  let cur = me, cmd = null;
  for (let i = 1; i <= N; i++) {
    if ((i - 1) % Z.CTRL_STEP === 0) {
      const tp = tPath[i - 1], L = lead(cur, tp), aim = L ? L.dir : S.norm(S.sub(tp.pos, cur.pos));
      const tau = Math.max((N - i + 1) * DT, Z.CTRL_TAU_MIN);
      const c = aimCommand(cur, aim, S.neutralControls());
      c.pitch *= cand.k; c.yaw *= cand.k;
      const b = S.qrot(inv(cur.q), S.scl(S.sub(cand.vW, cur.vel), 1 / tau)), fwd = -b[2]; // wanted acceleration, body frame
      c.main = fwd > 0 ? clamp(fwd / D.A_MAIN, 0, 1) : 0;
      c.retro = fwd < 0 ? clamp(-fwd / D.A_RETRO, 0, 1) : 0;
      c.strafe = clamp(b[0] / D.A_RCS, -1, 1); c.vert = clamp(b[1] / D.A_RCS, -1, 1);
      if (cand.dg) { c.strafe = cand.dg[0]; c.vert = cand.dg[1]; }
      else if (Z.CTRL_ROCK_LOOK > 0 && S.getRocks().length) {
        const k = S.segmentRock(cur.pos, S.scl(cur.vel, Z.CTRL_ROCK_LOOK));
        if (k) { // push away from the rock, across my direction of travel
          const v = S.norm(cur.vel), rel = S.sub(cur.pos, k.pos);
          let off = S.sub(rel, S.scl(v, S.dot(rel, v)));
          if (S.len(off) < 1e-3) off = S.cross(v, Math.abs(v[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
          const a = S.qrot(inv(cur.q), S.norm(off));
          const m = Math.max(Math.abs(a[0]), Math.abs(a[1]), 1e-6);
          c.strafe = clamp(a[0] / m, -1, 1); c.vert = clamp(a[1] / m, -1, 1);
        }
      }
      if (!cmd || !nearly(c, cmd, Z.CTRL_EPS)) { cmd = c; parts.push({ t: +((i - 1) * DT).toFixed(1), cmd }); }
    }
    cur = S.step(cur, cmd); path.push(cur);
  }
  return { path, parts };
}

// an order (one input set or parts) with a kick starting at t s: added to the part that starts at t, or a new part
// there with the same inputs
export function withKick(order, t, dir) {
  const parts = Array.isArray(order) ? order.map((p) => ({ t: p.t, cmd: { ...p.cmd } })) : [{ t: 0, cmd: { ...order } }];
  const k = parts.findIndex((p) => S.stepOf(p.t) === S.stepOf(t));
  if (k >= 0) parts[k].cmd.kick = dir;
  else { const j = parts.filter((p) => S.stepOf(p.t) < S.stepOf(t)).length; parts.splice(j, 0, { t, cmd: { ...parts[j - 1].cmd, kick: dir } }); }
  return parts.length === 1 ? parts[0].cmd : parts;
}
// The velocity I want at the end of this turn (world frame), for the given phase and parameters.
function wantedVelocity(me, tgtEnd, tgt, p, Z) {
  const to = S.sub(tgtEnd.pos, me.pos), r = S.len(to), u = S.scl(to, 1 / r);
  if (p.phase === 'approach') return S.add(tgt.vel, S.scl(u, p.close));
  // close fight: closing speed toward HOLD range, plus perpendicular drift (keep the current crossing direction)
  const rv = S.sub(me.vel, tgt.vel);
  let perp = S.sub(rv, S.scl(u, S.dot(rv, u)));
  if (S.len(perp) < 1) { const right = S.qrot(me.q, [1, 0, 0]); perp = S.sub(right, S.scl(u, S.dot(right, u))); }
  perp = S.norm(perp);
  if (p.perpRot) perp = S.norm(S.qrot(S.qFromAxisAngle(u, p.perpRot), perp));
  const closing = clamp((r - p.hold) * Z.HOLD_GAIN, -Z.HOLD_MAX, Z.HOLD_MAX);
  return S.add(tgt.vel, S.add(S.scl(u, closing), S.scl(perp, p.cross)));
}

// Close escort: the guard station's velocity plus a pull toward where the station will be at the end of the turn.
function guardVelocity(me, g, k, Z) {
  const stationEnd = S.add(g.station, S.scl(g.vel, T));
  let pull = S.scl(S.sub(stationEnd, me.pos), Z.GUARD_GAIN * k);
  const n = S.len(pull); if (n > Z.GUARD_MAX) pull = S.scl(pull, Z.GUARD_MAX / n);
  return S.add(g.vel, pull);
}

export function planShip(me, hostiles, friends, assumedCmds, opts = {}) {
  if (S.defOf(me).role === 'bomber') return planBomberPilot(me, hostiles, friends, assumedCmds, opts); // ai_bomber.js (2026-11-30)
  if (!hostiles.length) return { cmd: { ...S.neutralControls() }, targetId: null };
  const mem = opts.mem ?? {};
  let Z = opts.zg ? { ...ZG, ...opts.zg } : ZG; // per-call overrides (sweeps, pilot skill) without touching the shared ZG
  if (Z.CTRL_CUTS != null) Z = { ...Z, CTRL: Z.CTRL_CUTS > 0, CTRL_STEP: 5 * Math.ceil(S.FRAMES_PER_TURN / (Z.CTRL_CUTS + 1) / 5) };
  const rnd = makeRng((opts.rngKey ?? `${me.id}:${me.t}`) + ':zg');
  // target: same rule as v1 (keep, else nearest bomber, else nearest)
  let target = hostiles.find((h) => h.id === opts.targetId);
  const bombers = hostiles.filter((h) => S.defOf(h).role === 'bomber');
  const pool = bombers.length ? bombers : hostiles;
  if (!target) target = pool.reduce((a, b) => (S.len(S.sub(a.pos, me.pos)) < S.len(S.sub(b.pos, me.pos)) ? a : b));
  const r = S.len(S.sub(target.pos, me.pos));
  // eyesight: the AI plans and aims against an ESTIMATE of the target's velocity, off by a random amount that grows
  // with range (seeded per turn and target, so matches stay reproducible). Everything below uses the estimate.
  if (Z.EYE > 0) {
    const er = makeRng((opts.rngKey ?? `${me.id}:${me.t}`) + ':eye:' + target.id);
    const g = () => (er() + er() + er() - 1.5) * 2;                  // roughly normal, sd ~1
    const err = S.scl([g(), g(), g()], Z.EYE * r / 1000 / Math.sqrt(3));
    target = { ...target, vel: S.add(target.vel, err) };
  }
  const tPath = S.predict(target, assumedCmds[target.id] ?? target.ctl), tEnd = tPath[S.FRAMES_PER_TURN];
  // opts.guard = { station, vel } (squadron tier, close escort): hold a station moving with the bombers instead of
  // flying at the target; the nose still tracks the target so it can shoot what comes near.
  const phase = opts.guard ? 'guard' : r > Z.SWITCH ? 'approach' : 'close';
  const lead = leadFor(noseWeapon(me));
  const L0 = lead(me, target), aimDir = L0 ? L0.dir : S.norm(S.sub(target.pos, me.pos));

  // dodge pairs on the approach: out one turn, back the next (the return is forced once a dodge is started)
  const fighters = hostiles.filter((h) => S.defOf(h).role !== 'bomber');
  const flakReach = WEAPONS.flak.speed * WEAPONS.flak.life;
  const flakBombers = hostiles.filter((h) => S.defOf(h).role === 'bomber' && S.defOf(h).mounts.some((m) => m.type === 'turret'));
  const inFlak = flakBombers.some((b) => S.len(S.sub(b.pos, me.pos)) < flakReach);
  const watched = (Z.FLAK_DODGE && inFlak) || fighters.some((h) => { const to = S.sub(me.pos, h.pos), d = S.len(to); return d < Z.DODGE_RANGE && deg(S.fwdOf(h.q), S.scl(to, 1 / d)) < Z.DODGE_DEG; });
  let dodges = [null];
  if (mem.dodge && mem.dodgeOut) dodges = [[-mem.dodge[0], -mem.dodge[1]]];               // return leg
  else if ((phase === 'approach' || phase === 'guard' || (Z.FLAK_DODGE && inFlak)) && watched) dodges = [null, [1, 1], [1, -1], [-1, 1], [-1, -1]];

  // candidates: the wanted-velocity controls for several parameter choices, each with the possible dodges
  const params = phase === 'guard' ? [0.5, 1, 1.5].map((k) => ({ phase, k }))
    : phase === 'approach'
    ? [0.6, 1, 1.4].map((k) => ({ phase, close: Z.APP_CLOSE * k }))
    : [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2].flatMap((rot) => [0.5, 1, 1.6].map((k) => ({ phase, hold: Z.HOLD, cross: Z.CROSS * k, perpRot: rot })));
  const cands = [];
  const T1 = S.FRAMES_PER_TURN * S.SCRAMBLE.DT, rocks0 = S.getRocks();
  for (const p of params) {
    const vW0 = p.phase === 'guard' ? guardVelocity(me, opts.guard, p.k, Z) : wantedVelocity(me, tEnd, target, p, Z);
    // skirt rocks: if flying the wanted velocity would hit a rock within (1 + COAST_LOOK) turns, also offer it with the
    // into-the-rock part removed plus a little outward drift (2026-11-29: every candidate chased the target, so on the
    // Big rock map the pilot had no plan that went around and kept bumping into it)
    const vWs = [vW0];
    if (Z.SKIRT && rocks0.length) {
      const k = S.segmentRock(me.pos, S.scl(vW0, T1 * (1 + Z.COAST_LOOK)));
      if (k) { const n = S.norm(S.sub(me.pos, k.pos)), into = S.dot(vW0, n); if (into < 0) vWs.push(S.add(S.sub(vW0, S.scl(n, into)), S.scl(n, Z.SKIRT))); }
    }
    for (const vW of vWs)
    for (const dg of dodges) {
      if (Z.CTRL) { for (const k of AIM_SCALES) cands.push({ ctrl: true, k, vW, dg }); continue; }
      const c0 = thrustFor(me, vW, aimDir);
      if (dg) { c0.strafe = dg[0]; c0.vert = dg[1]; }
      // turn-rate scales: the aim command comes from the START error and is held for the whole turn, so at full
      // strength it overshoots; offer gentler versions and let the prediction pick
      for (const k of AIM_SCALES) {
        const c = { ...c0, pitch: c0.pitch * k, yaw: c0.yaw * k };
        cands.push({ c, vW, dg });
        cands.push({ c: { ...c, main: clamp(c.main + (rnd() - 0.5) * 0.4, 0, 1), retro: clamp(c.retro + (rnd() - 0.5) * 0.4, 0, 1), pitch: clamp(c.pitch + (rnd() - 0.5) * 0.2, -1, 1), yaw: clamp(c.yaw + (rnd() - 0.5) * 0.2, -1, 1) }, vW, dg });
      }
    }
  }
  // (no BRAKE candidate: it points the nose along the velocity, away from the target; it won half the turns in the
  // first smoke run and the pilot stopped shooting)

  // score: the v1 attack scorer (aim, rocks, ram, gun-line exposure, spacing, bounds) through searchManeuver's
  // machinery is per-candidate private, so score here: v1 attack terms that matter + the velocity goal
  const W = MODE_WEIGHTS.attack;
  const rocks = S.getRocks();
  const hPaths = Object.fromEntries(hostiles.map((h) => [h.id, h === target ? tPath : S.predict(h, assumedCmds[h.id] ?? h.ctl)]));
  const fPaths = friends.map((f) => S.predict(f, assumedCmds[f.id] ?? f.ctl));
  let best = null;
  const scoreOf = (cand, path) => {
    let sc = 0;
    for (let i = 1; i < path.length; i++) if (path[i].rockHit) sc -= (Z.W_ROCK_HIT ?? W.rockImpact) * path[i].rockHit.damage;
    if (Z.COAST_LOOK && rocks.length) { // one-turn plans can't see a big rock until it's too late to stop
      const e = path[S.FRAMES_PER_TURN], k = S.segmentRock(e.pos, S.scl(e.vel, Z.COAST_LOOK * S.FRAMES_PER_TURN * S.SCRAMBLE.DT));
      if (k) sc -= Z.W_COAST * Math.max(0, S.dot(e.vel, S.norm(S.sub(k.pos, e.pos))));
    }
    for (const fi of [38, 77, S.FRAMES_PER_TURN]) {
      const e = path[fi], p = tPath[fi], w = fi === S.FRAMES_PER_TURN ? W.endW : 1;
      for (const k of (rocks.length ? S.rocksNear(e.pos, e.pos, W.rockClear) : rocks)) { const gap = S.len(S.sub(e.pos, k.pos)) - k.r - W.rockClear; if (gap < 0) sc += gap * W.rockGap; }
      const L = lead(e, p);
      sc -= w * deg(S.fwdOf(e.q), L ? L.dir : S.norm(S.sub(p.pos, e.pos))) * Z.W_AIM;
      for (const h of hostiles) {
        const hp = hPaths[h.id][fi], toH = S.sub(hp.pos, e.pos), dH = S.len(toH);
        const cl = -S.dot(S.sub(hp.vel, e.vel), S.scl(toH, 1 / dH));
        if (dH < W.ramDist) sc -= w * Math.max(0, cl) * W.ram;
        const hAng = deg(S.fwdOf(hp.q), S.scl(toH, -1 / dH));
        if (hAng < W.coneDeg && dH < W.coneRange) sc -= w * (W.coneDeg - hAng) * W.cone;
      }
      for (const fp of fPaths) { const dF = S.len(S.sub(fp[fi].pos, e.pos)); if (dF < W.spacingDist) sc -= w * (W.spacingDist - dF) * W.spacing; }
      if (S.len(e.pos) > S.SCRAMBLE.BOUNDS_RADIUS) sc -= w * (S.len(e.pos) - S.SCRAMBLE.BOUNDS_RADIUS);
      if (Z.W_FLAK) for (const b of flakBombers) { const d = S.len(S.sub(hPaths[b.id][fi].pos, e.pos)); if (d < flakReach) sc -= w * Z.W_FLAK * (1 - d / flakReach); }
    }
    // the velocity goal, at the end of the turn (dodge legs are exempt: they deliberately go off-plan for a turn)
    if (!cand.dg) sc -= S.len(S.sub(path[S.FRAMES_PER_TURN].vel, cand.vW)) * Z.W_VEL;
    return sc;
  };
  for (const cand of cands) {
    let path;
    if (cand.ctrl) { const f = flyController(me, cand, tPath, Z); path = f.path; cand.parts = f.parts; cand.c = f.parts[0].cmd; }
    else path = S.predict(me, cand.c);
    const sc = scoreOf(cand, path);
    if (!best || sc > best.sc) best = { sc, path, cand };
  }
  // burst thruster: the best plan with a kick added (same controls), if one is worth a charge
  if (me.kc > 0 && Z.W_KICK != null) {
    const base = best.cand.parts && best.cand.parts.length > 1 ? best.cand.parts : best.cand.c;
    let kb = null;
    for (const t of Z.KICK_TIMES) for (const dir of Object.keys(S.KICK_DIRS)) {
      const order = withKick(base, t, dir), path = S.predict(me, order), sc = scoreOf(best.cand, path) - Z.W_KICK;
      if (sc > best.sc && (!kb || sc > kb.sc)) kb = { sc, path, order };
    }
    if (kb) best = { sc: kb.sc, path: kb.path, cand: { ...best.cand, kickOrder: kb.order } };
  }
  // fire if the nose comes within fireDeg of the lead at a check frame (as v1)
  let fire = false;
  for (const fi of [38, 77, S.FRAMES_PER_TURN]) {
    const e = best.path[fi], L = lead(e, tPath[fi]);
    if (L && deg(S.fwdOf(e.q), L.dir) < W.fireDeg) fire = true;
  }
  const dg = best.cand.dg;
  if (dg) { mem.dodgeOut = !(mem.dodge && mem.dodgeOut); mem.dodge = dg; } else { mem.dodgeOut = false; mem.dodge = null; }
  const mode = best.cand.c.brake ? 'brake' : dg ? (mem.dodgeOut ? 'dodge out' : 'dodge back') : phase;
  if (best.cand.kickOrder) { const o = best.cand.kickOrder;
    return { cmd: Array.isArray(o) ? o.map((x) => ({ t: x.t, cmd: { ...x.cmd, fire } })) : { ...o, fire }, targetId: target.id, mode: 'kick', parts: Array.isArray(o) ? o.length : 1, path: best.path }; }
  if (best.cand.parts && best.cand.parts.length > 1) // controller: the turn as parts (the trigger decision is still one per turn)
    return { cmd: best.cand.parts.map((x) => ({ t: x.t, cmd: { ...x.cmd, fire } })), targetId: target.id, mode, parts: best.cand.parts.length, path: best.path };
  return { cmd: { ...best.cand.c, fire }, targetId: target.id, mode, parts: 1, path: best.path };
}
