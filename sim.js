// Deterministic 6DoF ship simulation. Used for BOTH the real turn and the ghost prediction,
// the same way Scramble's Aircraft.PredictFlightpath reuses FlightModel (Aircraft.cs:2516).
// Body frame: forward = -Z, up = +Y, right = +X (three.js convention).

// ---- Values taken from Scramble: Battle of Britain game data ----
export const SCRAMBLE = {
  TURN_SIM_TIME: 2.3,      // MatchRules.TurnSimTime (ScrambleEngineManager _defaultMatchRules)
  DT: 0.02,                // FlightModel.PhysicsTimestep
  BOUNDS_RADIUS: 4000,     // was 1500 (Scramble MatchRules.BoundsRadius), 2500; 2026-11-29 user: "we can make the arena bigger, most matches already go out of bounds" (exports reach 3.2 km); 4000 fits 8-9 field areas
  TC_ROT: 0.5,             // stick / pedal lag. Scramble's Spitfire is 1.0 (ControlInputTimeConstants); halved 2026-11-28 by the user
  TC_THR: 0.2,             // SpitfireAerodynamics.ControlInputTimeConstants Throttle
  ROLL_RATE_DEG: 89.7,     // SpitfireAerodynamics.MaxRollRateVsSpeed peak key
};
export const FRAMES_PER_TURN = Math.round(SCRAMBLE.TURN_SIM_TIME / SCRAMBLE.DT); // 115

// ---- Ship and weapon types live in data/ (ships.js, weapons.js) ----
import { SHIPS } from './data/ships.js';
import { WEAPONS } from './data/weapons.js';
export { SHIPS, WEAPONS };
// Resolved ship type: data plus derived accelerations. One object per type, built once.
const DEFS = {};
export function shipDef(type = 'fighter') {
  if (!DEFS[type]) {
    const d = SHIPS[type];
    if (!d) throw new Error(`unknown ship type ${type}`);
    DEFS[type] = { ...d, type, A_MAIN: d.main, A_RETRO: d.main * d.retroRatio, A_RCS: d.main * d.rcsRatio };
  }
  return DEFS[type];
}
export const defOf = (s) => shipDef(s.type ?? 'fighter');
// Back-compat views of the fighter + its gun (used by tools such as measure_momentum.mjs)
const F = shipDef('fighter');
export const SHIP = { A_MAIN: F.A_MAIN, A_RETRO: F.A_RETRO, A_RCS: F.A_RCS, RETRO_RATIO: F.retroRatio, RCS_RATIO: F.rcsRatio,
  PITCH_RATE_DEG: F.pitch, YAW_RATE_DEG: F.yaw, ROLL_RATE_DEG: F.roll, RADIUS: F.radius, HIT_RADIUS: F.hitRadius, HP: F.hp };
// Effective range (m) and the matching flight time: what the AI, lead point and aids treat as "in range". Weapons
// without `effective` (flak: its life is a fuse) use speed x life.
export const reachOf = (w) => w.effective ?? w.speed * w.life;
export const reachTime = (w) => reachOf(w) / w.speed;
export const GUN = { SPEED: WEAPONS.gun.speed, RATE: WEAPONS.gun.rate, LIFE: reachTime(WEAPONS.gun) };
// Round cleanup (docs/GUN-RANGE.md, 2026-11-30): gun rounds and pellets are removed once no live ship is within
// D metres (nothing can be hit there, and your camera sits on your ships), or at their life (a long backstop).
export const CULL = { D: 2000 };

// ---------- tiny vector / quaternion helpers (arrays, no allocations of note) ----------
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function qmul(a, b) { // [x,y,z,w]
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
export function qnorm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
export function qrot(q, v) { // rotate vector v by quaternion q
  const [x, y, z, w] = q;
  const ix = w * v[0] + y * v[2] - z * v[1];
  const iy = w * v[1] + z * v[0] - x * v[2];
  const iz = w * v[2] + x * v[1] - y * v[0];
  const iw = -x * v[0] - y * v[1] - z * v[2];
  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x,
  ];
}
export function qFromAxisAngle(axis, ang) { const s = Math.sin(ang / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(ang / 2)]; }
export function qLookRotation(fwd, up) { // quaternion whose -Z points along fwd
  const z = norm(scl(fwd, -1));
  let x = norm(cross(up, z));
  if (len(cross(up, z)) < 1e-6) x = [1, 0, 0];
  const y = cross(z, x);
  const m00 = x[0], m01 = y[0], m02 = z[0], m10 = x[1], m11 = y[1], m12 = z[1], m20 = x[2], m21 = y[2], m22 = z[2];
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]; }
  return qnorm(q);
}
export const fwdOf = (q) => qrot(q, [0, 0, -1]);
export const upOf = (q) => qrot(q, [0, 1, 0]);
export const rightOf = (q) => qrot(q, [1, 0, 0]);

// ---------- asteroids (static spheres) ----------
// Set once per match by the game: [{ pos: [x,y,z], r }]. Part of the physics, so the ghost predicts collisions exactly.
let ROCKS = [];
// Broad phase (2026-11-29, multi-band belt maps have ~900 rocks): a uniform grid; each rock is listed in every cell
// its sphere's box touches. Queries return candidate rocks in their ORIGINAL list order, so every result (which rock
// is hit first, collision order) is identical to checking the whole list: replays and old matches are unchanged.
const CELL = 150, GRID = new Map();
const ckey = (ix, iy, iz) => ((ix + 1024) * 2048 + (iy + 1024)) * 2048 + (iz + 1024);
export function setRocks(list) {
  ROCKS = (list ?? []).map((k, i) => ({ pos: [...k.pos], r: k.r, i }));
  GRID.clear();
  for (const k of ROCKS) forCells(k.pos, k.pos, k.r, (key) => { let c = GRID.get(key); if (!c) GRID.set(key, (c = [])); c.push(k); });
}
function forCells(a, b, pad, fn) { // every cell touching the box around points a and b, grown by pad
  const lo = [0, 1, 2].map((j) => Math.floor((Math.min(a[j], b[j]) - pad) / CELL)), hi = [0, 1, 2].map((j) => Math.floor((Math.max(a[j], b[j]) + pad) / CELL));
  const n = (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1);
  if (n > 400) return false; // a huge box: cheaper to scan the list
  for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) fn(ckey(x, y, z));
  return true;
}
// rocks that may come within `reach` of the box spanned by points a and b (a superset), in list order
export const BROAD = { on: true }; // checks/broadphase_check.mjs turns it off to prove results are identical
export function rocksNear(a, b = a, reach = 0) {
  if (!BROAD.on || ROCKS.length < 24) return ROCKS;
  const seen = new Set();
  if (!forCells(a, b, reach, (key) => { const c = GRID.get(key); if (c) for (const k of c) seen.add(k); })) return ROCKS;
  return seen.size ? [...seen].sort((x, y) => x.i - y.i) : [];
}
export const getRocks = () => ROCKS;
export const ROCK = { RESTITUTION: 0.3, DMG_BASE: 1, DMG_PER_MS: 1 / 30 }; // heavy damage: 1 + impact speed / 30
// Does the segment p -> p + d*t (t in 0..1) pass inside any rock? Returns the first rock or null.
export function segmentRock(p, d) {
  if (!ROCKS.length) return null;
  for (const k of rocksNear(p, add(p, d))) {
    const rp = sub(p, k.pos), dd = dot(d, d);
    let u = dd > 0 ? -dot(rp, d) / dd : 0; u = Math.max(0, Math.min(1, u));
    if (len(add(rp, scl(d, u))) <= k.r) return k;
  }
  return null;
}

// ---------- controls ----------
// Commands are set once per turn and held for the whole turn (as in Scramble).
export function neutralControls() {
  return { main: 0, retro: 0, strafe: 0, vert: 0, pitch: 0, roll: 0, yaw: 0, fire: false };
}
const AXES_THR = ['main', 'retro', 'strafe', 'vert'];
const AXES_ROT = ['pitch', 'roll', 'yaw'];

// ControlInputs.Integrate from Scramble: first-order lag toward the command.
function lagControls(actual, cmd, dt) {
  const out = { ...cmd };
  for (const k of AXES_THR) out[k] = actual[k] + (cmd[k] - actual[k]) * dt / SCRAMBLE.TC_THR;
  for (const k of AXES_ROT) out[k] = actual[k] + (cmd[k] - actual[k]) * dt / SCRAMBLE.TC_ROT;
  return out;
}

// ---------- burst thruster ("kick", docs/VARIETY-PLAN.md A, 2026-12-01) ----------
// A part of a turn order may carry cmd.kick = one of KICK_DIRS: when that part starts, if the ship has a charge, it
// spends it and pushes A m/s^2 along that body axis for STEPS sim steps (on top of its thrusters, no lag): 160 x 0.5 s
// = 80 m/s, more than a whole turn of full main (69 m/s). MAX charges; while not full, one comes back every RECHARGE
// turns (counted at the end of each turn). Only ships made with meta.kicks have it (scenario.kicks): the ship state
// then carries kc (charges), kr (turns to the next charge), kk (steps of push left), kd (its direction).
export const KICK = { A: 160, STEPS: 25, MAX: 2, RECHARGE: 4 };
export const KICK_DIRS = { fwd: [0, 0, -1], back: [0, 0, 1], left: [-1, 0, 0], right: [1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };
const kickState = (s) => (s.kc == null ? {} : { kc: s.kc, kr: s.kr, kk: s.kk ?? 0, kd: s.kd ?? null });
// the kick that STARTS at step i of an order (1-based, like cmdAt), or null
export function kickAt(order, i) {
  if (!order) return null;
  if (!Array.isArray(order)) return i === 1 ? order.kick ?? null : null;
  for (const p of order) if (p.cmd.kick && stepOf(p.t) + 1 === i) return p.cmd.kick;
  return null;
}

// id / team / name ride along on every state so multi-ship code can tell ships apart.
export function makeShip(pos, fwd, vel = [0, 0, 0], up = [0, 1, 0], meta = {}) {
  const type = meta.type ?? 'fighter', d = shipDef(type);
  return { t: 0, pos: [...pos], vel: [...vel], q: qLookRotation(fwd, up), ctl: neutralControls(), hp: d.hp, wt: d.mounts.map(() => 0),
    ta: d.mounts.map((m) => (m.type === 'turret' ? [m.restAz ?? 0, m.restEl ?? 0] : null)), sc: 0, type, id: meta.id, team: meta.team, name: meta.name,
    ...(meta.kicks ? { kc: KICK.MAX, kr: KICK.RECHARGE, kk: 0, kd: null } : {}) };
}
// per-mount fire timers and turret angles, plus the shot counter that seeds weapon spread
const timers = (s) => (s.wt ? [...s.wt] : defOf(s).mounts.map(() => 0));
const turretAngles = (s) => (s.ta ? s.ta.map((a) => (a ? [...a] : null)) : defOf(s).mounts.map((m) => (m.type === 'turret' ? [m.restAz ?? 0, m.restEl ?? 0] : null)));
export function cloneShip(s) { return { t: s.t, pos: [...s.pos], vel: [...s.vel], q: [...s.q], ctl: { ...s.ctl }, hp: s.hp, wt: timers(s), ta: turretAngles(s), sc: s.sc ?? 0, type: s.type, id: s.id, team: s.team, name: s.name, ...kickState(s) }; }

// One fixed physics step. Returns a NEW state.
// ---------- brake autopilot (cmd.brake) ----------
// Turn whichever end (nose or tail) is closer onto the direction of travel, then burn retro (nose forward) or main
// (tail forward) to stop, easing off near zero; RCS cancels sideways drift meanwhile. A pure function of the ship's
// state, evaluated every physics step, so the ghost predicts it exactly.
// Rotation gain 1.0 /s (rate per radian of error) gives ~0.7 damping with the 0.5 s stick lag.
export const BRAKE = { ALIGN_DEG: 12, ROT_GAIN: 1.0, STOP_SPEED: 0.3, EASE: 0.6 };
export function brakeCommand(s, base = neutralControls()) {
  const D = defOf(s), d2r = Math.PI / 180;
  const c = { ...base, main: 0, retro: 0, strafe: 0, vert: 0, pitch: 0, roll: 0, yaw: 0 };
  const sp = len(s.vel);
  if (sp < BRAKE.STOP_SPEED) return c;
  const vh = scl(s.vel, 1 / sp);
  const noseFirst = dot(fwdOf(s.q), vh) >= 0;            // nose is the closer end -> keep it forward, brake on retro
  const want = noseFirst ? vh : scl(vh, -1);              // where the nose should point
  const inv = [-s.q[0], -s.q[1], -s.q[2], s.q[3]];
  const d = qrot(inv, want);                              // in the ship's frame (forward = -Z)
  const pitchErr = Math.atan2(d[1], -d[2]), yawErr = Math.atan2(d[0], -d[2]);
  c.pitch = Math.max(-1, Math.min(1, BRAKE.ROT_GAIN * pitchErr / (D.pitch * d2r)));
  c.yaw = Math.max(-1, Math.min(1, BRAKE.ROT_GAIN * yawErr / (D.yaw * d2r)));
  const off = Math.acos(Math.max(-1, Math.min(1, dot(fwdOf(s.q), want)))) / d2r;
  if (off < BRAKE.ALIGN_DEG) {
    const A = noseFirst ? D.A_RETRO : D.A_MAIN;
    const thr = Math.max(0, Math.min(1, sp / (A * BRAKE.EASE)));
    if (noseFirst) c.retro = thr; else c.main = thr;
  }
  // sideways / vertical drift in the ship's frame, cancelled with RCS
  const vb = qrot(inv, s.vel);
  c.strafe = Math.max(-1, Math.min(1, -vb[0] / (D.A_RCS * BRAKE.EASE)));
  c.vert = Math.max(-1, Math.min(1, -vb[1] / (D.A_RCS * BRAKE.EASE)));
  return c;
}

// kick: the kick starting this step (kickAt), if any
export function step(s, cmd, dt = SCRAMBLE.DT, kick = null) {
  const D = defOf(s);
  if (cmd.brake) cmd = brakeCommand(s, cmd);
  const ctl = lagControls(s.ctl, cmd, dt);
  const ks = kickState(s);
  if (kick && ks.kc > 0 && KICK_DIRS[kick]) { ks.kc--; ks.kk = KICK.STEPS; ks.kd = kick; }
  // body-frame acceleration
  const aBody = [
    ctl.strafe * D.A_RCS,
    ctl.vert * D.A_RCS,
    -(ctl.main * D.A_MAIN) + ctl.retro * D.A_RETRO, // forward is -Z, retro pushes +Z
  ];
  if (ks.kk > 0) { const k = KICK_DIRS[ks.kd]; for (let j = 0; j < 3; j++) aBody[j] += k[j] * KICK.A; ks.kk--; }
  const acc = qrot(s.q, aBody);
  // semi-implicit Euler (velocity first) - exact for constant acceleration per step order
  const vel = add(s.vel, scl(acc, dt));
  const pos = add(s.pos, scl(add(s.vel, vel), dt / 2)); // trapezoid, like Scramble's integrator
  // body angular velocity: pitch about +X (nose up), yaw about -Y (nose right), roll about -Z... (right wing down)
  const d2r = Math.PI / 180;
  const w = [
    ctl.pitch * D.pitch * d2r,
    -ctl.yaw * D.yaw * d2r,
    -ctl.roll * D.roll * d2r,
  ];
  const wl = len(w);
  let q = s.q;
  if (wl > 1e-9) q = qnorm(qmul(s.q, qFromAxisAngle(scl(w, 1 / wl), wl * dt)));
  // asteroids: bounce off (keep 30% of the approach speed) and take heavy damage: 1 + impact speed / 30
  let p2 = pos, v2 = vel, hp = s.hp, rockHit = null;
  for (const k of ROCKS.length ? rocksNear(pos, pos, D.radius + 25) : ROCKS) { // +25: room for the push-out of an earlier rock
    const d = sub(p2, k.pos), dist = len(d), minD = k.r + D.radius;
    if (dist >= minD) continue;
    const n = dist > 1e-6 ? scl(d, 1 / dist) : [0, 1, 0];
    const vn = dot(v2, n);
    if (vn < 0) {
      const dmg = ROCK.DMG_BASE + -vn * ROCK.DMG_PER_MS;
      v2 = sub(v2, scl(n, (1 + ROCK.RESTITUTION) * vn));
      hp -= dmg; rockHit = { damage: dmg, speed: -vn, pos: add(k.pos, scl(n, k.r)) };
    }
    p2 = add(k.pos, scl(n, minD));
  }
  return { t: s.t + dt, pos: p2, vel: v2, q, ctl, hp, wt: timers(s), ta: turretAngles(s), sc: s.sc ?? 0, type: s.type, id: s.id, team: s.team, name: s.name, ...ks, acc, w, rockHit };
}

// Turn orders (docs/CUTS-PLAN.md, 2026-11-29). An order is either ONE input set held for the whole turn, or a list of
// parts [{ t, cmd }, ...]: sorted by t, the first at t = 0, t in seconds (whole sim steps; the UI snaps to 0.1 s).
// Step i (1-based) runs from time (i - 1) * DT and uses the last part whose t has been reached. Past the end of the
// turn (longer predictions) the last part keeps going: "repeat the last part".
export const stepOf = (t) => Math.round(t / SCRAMBLE.DT);
export function cmdAt(order, i) {
  if (!Array.isArray(order)) return order;
  let c = order[0].cmd;
  for (let k = 1; k < order.length && stepOf(order[k].t) <= i - 1; k++) c = order[k].cmd;
  return c;
}
// Optional fire window on an input set (2026-11-30, FREE brackets / SMART fire): fw = [[a, b], ...] sim steps (1-based,
// inclusive) of THIS turn in which the fixed guns may fire; the trigger (fire) must still be on. No fw = the whole turn.
export const inFireWindow = (fw, i) => fw.some(([a, b]) => i >= a && i <= b);
// (a kick is one-shot: it is never carried into the next turn or into a 'repeats last turn' guess)
export const lastCmd = (order) => { const c = Array.isArray(order) ? order[order.length - 1].cmd : order; if (!c?.kick) return c; const { kick, ...rest } = c; return rest; };
// Predict `frames` states flying `order` (one input set or a list of parts). states[0] is the input state (like Scramble).
export function predict(s, order, frames = FRAMES_PER_TURN + 1) {
  const out = [cloneShip(s)];
  let cur = s;
  for (let i = 1; i < frames; i++) { cur = step(cur, cmdAt(order, i), SCRAMBLE.DT, kickAt(order, i)); out.push(cur); }
  return out;
}

// ---------- guns ----------
// Where a fixed mount's round starts and how fast it goes (inherits the ship's velocity).
export function muzzle(s, mount = defOf(s).mounts[0]) {
  const w = WEAPONS[mount.weapon], f = fwdOf(s.q);
  return { pos: add(s.pos, qrot(s.q, mount.at)), vel: add(s.vel, scl(f, w.speed)) };
}
// Closest approach of a straight segment (bullet over dt, relative to a target also moving) to target centre.
export function segmentHits(bPos, bVel, tPos, tVel, dt, radius) {
  const rp = sub(bPos, tPos), rv = sub(bVel, tVel);
  const vv = dot(rv, rv);
  let u = vv > 0 ? -dot(rp, rv) / vv : 0;
  u = Math.max(0, Math.min(dt, u));
  return len(add(rp, scl(rv, u))) <= radius;
}

// Lead point: where to aim so a round fired now meets a target that coasts at constant velocity.
// Tuning switches for experiments (checks/diag_bombers.mjs). Defaults = the game as it is.
// turretPlan (2026-11-30, user: "other ships dont get to do it, no reason flak should be able to ... have their shots
// locked in in the pre-planning phase like everything else the ai does"): turrets choose targets and aim from where
// each enemy will be if it HOLDS its controls from the start of the turn (the same guess every AI here makes), not from
// where it really is as the turn plays, so your plan this turn cannot pull the flak after you. Shells still burst on
// their range fuse, or early on the proximity fuse when anything really flies near them.
// turretSat (2026-11-30, user: "saturating an area that the target *could* manouver to is fine"): with turretPlan, each
// shell aims at a point spread over where the target could get to by the time it arrives: a disc across the line of
// fire around the held-controls prediction, radius turretSat x (1/2 x the target's main thrust x t^2), t = time from
// the turn start to the shell's arrival (capped SAT_T_MAX). The pattern is fixed per shot number (deterministic,
// shown in the preview, the same whatever you plan); its range fuse is set to that point. 0 = off.
export const TUNE = { turretLead: false, turretPlan: false, turretSat: 0 };
const SAT_T_MAX = 3; // s
const frac = (x) => x - Math.floor(x);
// aim point for the next shot of ship s at a turret aiming at aimAt (a predicted target state tgt), frame i
function saturate(s, tp, aimAt, tgt, w, i) {
  const tau = Math.min(SAT_T_MAX, i * SCRAMBLE.DT + len(sub(aimAt, tp)) / w.speed);
  const R = TUNE.turretSat * 0.5 * defOf(tgt).A_MAIN * tau * tau;
  const n = (s.sc ?? 0) + 1, u1 = frac(n * 0.6180339887 + (hashStr(s.id) % 997) / 997), u2 = frac(n * 0.7548776662);
  const los = norm(sub(aimAt, tp)), e1 = norm(cross(los, Math.abs(los[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(los, e1);
  const r = R * Math.sqrt(u1), a = 2 * Math.PI * u2;
  return add(aimAt, add(scl(e1, r * Math.cos(a)), scl(e2, r * Math.sin(a))));
}

export function leadPoint(shooter, target, speed = GUN.SPEED, life = GUN.LIFE) {
  const rp = sub(target.pos, shooter.pos), rv = sub(target.vel, shooter.vel);
  // |rp + rv t| = GUN.SPEED * t
  const a = dot(rv, rv) - speed * speed, b = 2 * dot(rp, rv), c = dot(rp, rp);
  let t;
  if (Math.abs(a) < 1e-6) t = -c / b;
  else {
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const r1 = (-b - Math.sqrt(disc)) / (2 * a), r2 = (-b + Math.sqrt(disc)) / (2 * a);
    t = Math.min(...[r1, r2].filter((x) => x > 0));
  }
  if (!isFinite(t) || t <= 0 || t > life) return null;
  return { t, point: add(shooter.pos, add(rp, scl(rv, t))), dir: norm(add(rp, scl(rv, t))) };
}

// ---------- weapons ----------
// Deterministic randomness: pellet / flak spread comes from a hash of (ship id, shot number), so the same turn
// always resolves the same way (replays and the "last turn" view stay exact).
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// A direction within `halfAngleDeg` of `dir`, uniform over the cone's disc.
function spreadDir(dir, halfAngleDeg, r) {
  const ang = Math.sqrt(r()) * halfAngleDeg * Math.PI / 180, rot = r() * Math.PI * 2;
  const ref = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(dir, ref)), w = cross(dir, u);
  return norm(add(scl(dir, Math.cos(ang)), add(scl(u, Math.sin(ang) * Math.cos(rot)), scl(w, Math.sin(ang) * Math.sin(rot)))));
}
const d2r = Math.PI / 180;
// Turret frame: the mount's base orientation on the hull. `facing` = barrel direction at az 0 / el 0, `up` = its "up".
function mountQ(s, mount) { return qmul(s.q, qLookRotation(mount.facing ?? [0, 0, -1], mount.up ?? [0, 1, 0])); }
// Barrel direction in the world for local azimuth / elevation (deg). az + = to the mount's right, el + = up.
export function turretDir(s, mount, az, el) {
  const local = [Math.sin(az * d2r) * Math.cos(el * d2r), Math.sin(el * d2r), -Math.cos(az * d2r) * Math.cos(el * d2r)];
  return qrot(mountQ(s, mount), local);
}
export const turretPos = (s, mount) => add(s.pos, qrot(s.q, mount.at));
// Azimuth / elevation (deg) of a world point, seen from a mount.
export function turretAzEl(s, mount, point) {
  const q = mountQ(s, mount), inv = [-q[0], -q[1], -q[2], q[3]];
  const d = qrot(inv, sub(point, turretPos(s, mount)));
  return [Math.atan2(d[0], -d[2]) / d2r, Math.atan2(d[1], Math.hypot(d[0], d[2])) / d2r];
}
const weaponReach = reachOf;

// ---------- turn resolution ----------
// Runs every ship through one turn with all weapons. world = { ships: [...], bullets: [] }, cmds = { [shipId]: order } (one input set or a list of parts, see cmdAt).
// No friendly fire. Returns per-frame history for replay plus events (hits, flak bursts).
// Fixed mounts fire on the ship's trigger. Turrets work like Scramble's (Turret.cs): each picks the nearest live
// enemy, slews toward where it IS (no lead) at its own rates inside its arcs, and fires while its aim error is
// under the threshold and the target is within the weapon's reach.
export function resolveTurn(world, cmds) {
  const hist = [], events = [];
  let ships = world.ships.map(cloneShip);
  let bullets = world.bullets.map((b) => ({ ...b, pos: [...b.pos], vel: [...b.vel] }));
  hist.push(snapshot(ships, bullets));
  const dt = SCRAMBLE.DT;
  // TUNE.turretPlan: everyone's path if they hold their turn-start controls (only the turrets look at it)
  const held = TUNE.turretPlan ? Object.fromEntries(ships.map((s) => [s.id, predict(s, { ...s.ctl, fire: false })])) : null;
  for (let i = 1; i <= FRAMES_PER_TURN; i++) {
    const next = ships.map((s) => {
      const c = s.hp > 0 ? (cmdAt(cmds[s.id], i) ?? neutralControls()) : neutralControls();
      const n = step(s, c, dt, s.hp > 0 ? kickAt(cmds[s.id], i) : null); if (s.hp <= 0) n.hp = 0;
      if (n.rockHit && s.hp > 0) events.push({ frame: i, type: 'rock', on: s.id, damage: n.rockHit.damage, pos: n.rockHit.pos });
      defOf(s).mounts.forEach((mount, k) => {
        const w = WEAPONS[mount.weapon];
        n.wt[k] = Math.max(0, n.wt[k] - dt);
        if (s.hp <= 0) return;
        if (mount.type === 'turret') {
          // the foes as the turret sees them: real (old behaviour) or as predicted at the turn start (turretPlan)
          const foes = ships.filter((t) => t.team !== s.team && t.hp > 0).map((t) => (held ? held[t.id][i - 1] : t));
          const tp = turretPos(n, mount);
          const tgt = foes.length ? foes.reduce((x, y) => (len(sub(x.pos, tp)) < len(sub(y.pos, tp)) ? x : y)) : null;
          let [az, el] = n.ta[k];
          let trigger = false;
          // aim point: where the target IS (Scramble's turrets), or with TUNE.turretLead where its shell will meet it
          const L = tgt && TUNE.turretLead ? leadPoint({ pos: tp, vel: n.vel }, tgt, w.speed, reachTime(w)) : null;
          const aimAt = L ? L.point : tgt?.pos;
          if (tgt) {
            const [taz, tel] = turretAzEl(n, mount, aimAt);
            const daz = taz - az, del = tel - el;
            trigger = Math.hypot(daz, del) < mount.fireError && len(sub(aimAt, tp)) <= weaponReach(w) && !segmentRock(tp, sub(aimAt, tp));
            const azRate = mount.azRate * (trigger ? mount.azRateFiring ?? 1 : 1), elRate = mount.elRate * (trigger ? mount.elRateFiring ?? 1 : 1);
            az += Math.sign(daz) * Math.min(Math.abs(daz), azRate * dt);
            el += Math.sign(del) * Math.min(Math.abs(del), elRate * dt);
            az = Math.max(mount.azMin, Math.min(mount.azMax, az));
            el = Math.max(mount.elMin, Math.min(mount.elMax, el));
          }
          n.ta[k] = [az, el];
          if (trigger && n.wt[k] <= 0) {
            const p0 = turretPos(n, mount), P = held && TUNE.turretSat > 0 ? saturate(n, p0, aimAt, tgt, w, i) : null;
            fireRound(n, mount, w, p0, P ? norm(sub(P, p0)) : turretDir(n, mount, az, el), bullets, len(sub(P ?? aimAt, p0)));
            n.wt[k] = 1 / w.rate;
          }
        } else if (c.fire && (!c.fw || inFireWindow(c.fw, i)) && n.wt[k] <= 0) {
          fireRound(n, mount, w, add(n.pos, qrot(n.q, mount.at)), fwdOf(n.q), bullets);
          n.wt[k] = 1 / w.rate;
        }
      });
      return n;
    });
    const keep = [];
    for (const b of bullets) {
      const hitRock = ROCKS.length ? segmentRock(b.pos, scl(b.vel, dt)) : null;
      if (hitRock && b.kind !== 'flak') { events.push({ frame: i, type: 'rockhit', pos: [...b.pos] }); continue; }
      if (hitRock && b.kind === 'flak') { flakBurst(b, next, i, events); continue; }
      if (b.kind === 'flak') {
        // proximity fuse: burst once an enemy is inside fuse range, or at the end of the shell's life
        const near = next.some((t) => t.team !== b.team && t.hp > 0 && len(sub(t.pos, b.pos)) <= b.fuse);
        b.pos = add(b.pos, scl(b.vel, dt)); b.age += dt;
        if (near || b.age >= b.life || (b.burstAge != null && b.age >= b.burstAge)) { flakBurst(b, next, i, events); continue; }
        keep.push(b); continue;
      }
      const tgt = next.find((t) => t.team !== b.team && t.hp > 0 && segmentHits(b.pos, b.vel, t.pos, t.vel, dt, defOf(t).hitRadius));
      if (tgt) { tgt.hp -= b.damage; events.push({ frame: i, type: 'hit', on: tgt.id, by: b.owner, damage: b.damage, pos: [...tgt.pos] }); continue; }
      b.pos = add(b.pos, scl(b.vel, dt)); b.age += dt;
      if (b.age < b.life && next.some((t) => t.hp > 0 && dot(sub(t.pos, b.pos), sub(t.pos, b.pos)) <= CULL.D * CULL.D)) keep.push(b);
    }
    bullets = keep; ships = next;
    hist.push(snapshot(ships, bullets));
  }
  // kick charges come back at the end of the turn (so the next turn's planning sees them)
  for (const s of ships) if (s.kc != null) { if (s.kc < KICK.MAX && --s.kr <= 0) { s.kc++; s.kr = KICK.RECHARGE; } else if (s.kc >= KICK.MAX) s.kr = KICK.RECHARGE; }
  return { hist, events, world: { ships, bullets } };
}
// One trigger pull of a weapon: a single round (gun), a cone of pellets (pellets), or a fused shell (flak).
function fireRound(s, mount, w, pos, dir, bullets, targetRange = null) {
  s.sc = (s.sc ?? 0) + 1;
  const r = rng(hashStr(s.id) ^ Math.imul(s.sc, 2654435761));
  // bid: this round's id (shooter : shot number [: pellet]), the same in a preview run and the real turn, so the
  // danger display can match a predicted round to the real one (docs/DANGER-PLAN.md step 3). Display only.
  const base = { owner: s.id, team: s.team, weapon: mount.weapon, age: 0, life: w.life, bid: `${s.id}:${s.sc}` };
  if (w.kind === 'pellets') {
    for (let p = 0; p < w.pellets; p++) {
      const d = spreadDir(dir, w.cone, r);
      bullets.push({ ...base, bid: `${base.bid}:${p}`, kind: 'gun', damage: w.damage, pos: [...pos], vel: add(s.vel, scl(d, w.speed)) });
    }
  } else if (w.kind === 'flak') {
    const d = w.spread ? spreadDir(dir, w.spread, r) : dir;
    // fuseMode 'range': the turret sets the shell to burst at the target's distance when fired (time fuse);
    // the proximity fuse still works too. Default: proximity only.
    const burstAge = w.fuseMode === 'range' && targetRange != null ? targetRange / w.speed : null;
    bullets.push({ ...base, kind: 'flak', fuse: w.fuse, blast: w.blast, core: w.core, damage: w.damage, burstAge, pos: [...pos], vel: add(s.vel, scl(d, w.speed)) });
  } else {
    bullets.push({ ...base, kind: 'gun', damage: w.damage, pos: [...pos], vel: add(s.vel, scl(dir, w.speed)) });
  }
}
// Flak damage falls off linearly from full at the burst to zero at the blast radius.
// Flak damage by distance from the burst: full `damage` inside `core` (default 0: the old pure falloff), then falling
// linearly to 0 at `blast` (user 2026-11-30: near bursts chipped 0.03-0.2, "we made the flak useless").
export function flakDamage(w, dist) {
  const core = w.core ?? 0;
  return dist >= w.blast ? 0 : dist <= core ? w.damage : w.damage * (w.blast - dist) / (w.blast - core);
}
function flakBurst(b, ships, frame, events) {
  const hits = [];
  for (const t of ships) {
    if (t.team === b.team || t.hp <= 0) continue;
    const dmg = flakDamage(b, len(sub(t.pos, b.pos)));
    if (dmg > 0) { t.hp -= dmg; hits.push({ on: t.id, damage: dmg }); events.push({ frame, type: 'hit', on: t.id, by: b.owner, damage: dmg, pos: [...t.pos], flak: true }); }
  }
  events.push({ frame, type: 'burst', by: b.owner, pos: [...b.pos], hits, bid: b.bid });
}
function snapshot(ships, bullets) {
  return { ships: ships.map(cloneShip), bullets: bullets.map((b) => ({ team: b.team, owner: b.owner, weapon: b.weapon, kind: b.kind, pos: [...b.pos], vel: [...b.vel], bid: b.bid })) };
}
