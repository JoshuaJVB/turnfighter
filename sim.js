// Deterministic 6DoF ship simulation. Used for BOTH the real turn and the ghost prediction,
// the same way Scramble's Aircraft.PredictFlightpath reuses FlightModel (Aircraft.cs:2516).
// Body frame: forward = -Z, up = +Y, right = +X (three.js convention).

// ---- Values taken from Scramble: Battle of Britain game data ----
export const SCRAMBLE = {
  TURN_SIM_TIME: 2.3,      // MatchRules.TurnSimTime (ScrambleEngineManager _defaultMatchRules)
  DT: 0.02,                // FlightModel.PhysicsTimestep
  BOUNDS_RADIUS: 1500,     // MatchRules.BoundsRadius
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
export const GUN = { SPEED: WEAPONS.gun.speed, RATE: WEAPONS.gun.rate, LIFE: WEAPONS.gun.life };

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

// id / team / name ride along on every state so multi-ship code can tell ships apart.
export function makeShip(pos, fwd, vel = [0, 0, 0], up = [0, 1, 0], meta = {}) {
  const type = meta.type ?? 'fighter', d = shipDef(type);
  return { t: 0, pos: [...pos], vel: [...vel], q: qLookRotation(fwd, up), ctl: neutralControls(), hp: d.hp, wt: d.mounts.map(() => 0), type, id: meta.id, team: meta.team, name: meta.name };
}
const timers = (s) => (s.wt ? [...s.wt] : defOf(s).mounts.map(() => 0));
export function cloneShip(s) { return { t: s.t, pos: [...s.pos], vel: [...s.vel], q: [...s.q], ctl: { ...s.ctl }, hp: s.hp, wt: timers(s), type: s.type, id: s.id, team: s.team, name: s.name }; }

// One fixed physics step. Returns a NEW state.
export function step(s, cmd, dt = SCRAMBLE.DT) {
  const D = defOf(s);
  const ctl = lagControls(s.ctl, cmd, dt);
  // body-frame acceleration
  const aBody = [
    ctl.strafe * D.A_RCS,
    ctl.vert * D.A_RCS,
    -(ctl.main * D.A_MAIN) + ctl.retro * D.A_RETRO, // forward is -Z, retro pushes +Z
  ];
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
  return { t: s.t + dt, pos, vel, q, ctl, hp: s.hp, wt: timers(s), type: s.type, id: s.id, team: s.team, name: s.name, acc, w };
}

// Predict `frames` states holding `cmd`. states[0] is the input state (like Scramble).
export function predict(s, cmd, frames = FRAMES_PER_TURN + 1) {
  const out = [cloneShip(s)];
  let cur = s;
  for (let i = 1; i < frames; i++) { cur = step(cur, cmd); out.push(cur); }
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

// ---------- turn resolution ----------
// Runs every ship through one turn with bullets. world = { ships: [...], bullets: [] }, cmds = { [shipId]: controls }.
// Bullets hit ships of the OTHER team only (no friendly fire in this PoC). Returns per-frame history for replay.
export function resolveTurn(world, cmds) {
  const hist = [], events = [];
  let ships = world.ships.map(cloneShip);
  let bullets = world.bullets.map((b) => ({ ...b, pos: [...b.pos], vel: [...b.vel] }));
  hist.push(snapshot(ships, bullets));
  const dt = SCRAMBLE.DT;
  for (let i = 1; i <= FRAMES_PER_TURN; i++) {
    const next = ships.map((s) => {
      const c = s.hp > 0 ? (cmds[s.id] ?? neutralControls()) : neutralControls();
      const n = step(s, c); if (s.hp <= 0) n.hp = 0;
      defOf(s).mounts.forEach((mount, k) => {
        const w = WEAPONS[mount.weapon];
        n.wt[k] = Math.max(0, n.wt[k] - dt);
        if (mount.type === 'fixed' && c.fire && s.hp > 0 && n.wt[k] <= 0) {
          const m = muzzle(n, mount);
          bullets.push({ owner: s.id, team: s.team, weapon: mount.weapon, damage: w.damage, life: w.life, pos: m.pos, vel: m.vel, age: 0 });
          n.wt[k] = 1 / w.rate;
        }
      });
      return n;
    });
    const keep = [];
    for (const b of bullets) {
      const tgt = next.find((t) => t.team !== b.team && t.hp > 0 && segmentHits(b.pos, b.vel, t.pos, t.vel, dt, defOf(t).hitRadius));
      if (tgt) { tgt.hp -= b.damage; events.push({ frame: i, type: 'hit', on: tgt.id, by: b.owner, damage: b.damage, pos: [...tgt.pos] }); continue; }
      b.pos = add(b.pos, scl(b.vel, dt)); b.age += dt;
      if (b.age < b.life) keep.push(b);
    }
    bullets = keep; ships = next;
    hist.push(snapshot(ships, bullets));
  }
  return { hist, events, world: { ships, bullets } };
}
function snapshot(ships, bullets) {
  return { ships: ships.map(cloneShip), bullets: bullets.map((b) => ({ team: b.team, weapon: b.weapon, pos: [...b.pos] })) };
}
