# One-off (slice 2, step 1): make sim.js read ship + weapon data instead of fixed constants.
p = 'sim.js'
s = open(p, 'rb').read().decode()


def rep(a, b):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, 1)


# ---- constants -> data ----
a = s.index("// ---- Placeholder space numbers (no source; tune freely) ----")
b = s.index("// ---------- tiny vector / quaternion helpers")
s = s[:a] + """// ---- Ship and weapon types live in data/ (ships.js, weapons.js) ----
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

""" + s[b:]

# ---- ships carry their type and one fire timer per mount ----
rep("""export function makeShip(pos, fwd, vel = [0, 0, 0], up = [0, 1, 0], meta = {}) {
  return { t: 0, pos: [...pos], vel: [...vel], q: qLookRotation(fwd, up), ctl: neutralControls(), hp: SHIP.HP, gunT: 0, id: meta.id, team: meta.team, name: meta.name };
}
export function cloneShip(s) { return { t: s.t, pos: [...s.pos], vel: [...s.vel], q: [...s.q], ctl: { ...s.ctl }, hp: s.hp, gunT: s.gunT ?? 0, id: s.id, team: s.team, name: s.name }; }""",
"""export function makeShip(pos, fwd, vel = [0, 0, 0], up = [0, 1, 0], meta = {}) {
  const type = meta.type ?? 'fighter', d = shipDef(type);
  return { t: 0, pos: [...pos], vel: [...vel], q: qLookRotation(fwd, up), ctl: neutralControls(), hp: d.hp, wt: d.mounts.map(() => 0), type, id: meta.id, team: meta.team, name: meta.name };
}
const timers = (s) => (s.wt ? [...s.wt] : defOf(s).mounts.map(() => 0));
export function cloneShip(s) { return { t: s.t, pos: [...s.pos], vel: [...s.vel], q: [...s.q], ctl: { ...s.ctl }, hp: s.hp, wt: timers(s), type: s.type, id: s.id, team: s.team, name: s.name }; }""")

# ---- physics uses the ship's own numbers ----
rep("""export function step(s, cmd, dt = SCRAMBLE.DT) {
  const ctl = lagControls(s.ctl, cmd, dt);""", """export function step(s, cmd, dt = SCRAMBLE.DT) {
  const D = defOf(s);
  const ctl = lagControls(s.ctl, cmd, dt);""")
rep("""    ctl.strafe * SHIP.A_RCS,
    ctl.vert * SHIP.A_RCS,
    -(ctl.main * SHIP.A_MAIN) + ctl.retro * SHIP.A_RETRO, // forward is -Z, retro pushes +Z""",
    """    ctl.strafe * D.A_RCS,
    ctl.vert * D.A_RCS,
    -(ctl.main * D.A_MAIN) + ctl.retro * D.A_RETRO, // forward is -Z, retro pushes +Z""")
rep("""    ctl.pitch * SHIP.PITCH_RATE_DEG * d2r,
    -ctl.yaw * SHIP.YAW_RATE_DEG * d2r,
    -ctl.roll * SHIP.ROLL_RATE_DEG * d2r,""", """    ctl.pitch * D.pitch * d2r,
    -ctl.yaw * D.yaw * d2r,
    -ctl.roll * D.roll * d2r,""")
rep("  return { t: s.t + dt, pos, vel, q, ctl, hp: s.hp, gunT: s.gunT ?? 0, id: s.id, team: s.team, name: s.name, acc, w };",
    "  return { t: s.t + dt, pos, vel, q, ctl, hp: s.hp, wt: timers(s), type: s.type, id: s.id, team: s.team, name: s.name, acc, w };")

# ---- guns: muzzle from the mount, lead from the weapon ----
rep("""export function muzzle(s) {
  const f = fwdOf(s.q);
  return { pos: add(s.pos, scl(f, SHIP.RADIUS + 1)), vel: add(s.vel, scl(f, GUN.SPEED)) };
}""", """// Where a fixed mount's round starts and how fast it goes (inherits the ship's velocity).
export function muzzle(s, mount = defOf(s).mounts[0]) {
  const w = WEAPONS[mount.weapon], f = fwdOf(s.q);
  return { pos: add(s.pos, qrot(s.q, mount.at)), vel: add(s.vel, scl(f, w.speed)) };
}""")
rep("export function leadPoint(shooter, target) {", "export function leadPoint(shooter, target, speed = GUN.SPEED, life = GUN.LIFE) {")
rep("  const a = dot(rv, rv) - GUN.SPEED * GUN.SPEED, b = 2 * dot(rp, rv), c = dot(rp, rp);",
    "  const a = dot(rv, rv) - speed * speed, b = 2 * dot(rp, rv), c = dot(rp, rp);")
rep("  if (!isFinite(t) || t <= 0 || t > GUN.LIFE) return null;", "  if (!isFinite(t) || t <= 0 || t > life) return null;")

# ---- turn resolution: every fixed mount fires on the ship's trigger; damage + hit radius from data ----
rep("""      const n = step(s, c); if (s.hp <= 0) n.hp = 0;
      n.gunT = Math.max(0, (s.gunT ?? 0) - dt);
      if (c.fire && s.hp > 0 && n.gunT <= 0) { const m = muzzle(n); bullets.push({ owner: s.id, team: s.team, pos: m.pos, vel: m.vel, age: 0 }); n.gunT = 1 / GUN.RATE; }
      return n;""", """      const n = step(s, c); if (s.hp <= 0) n.hp = 0;
      defOf(s).mounts.forEach((mount, k) => {
        const w = WEAPONS[mount.weapon];
        n.wt[k] = Math.max(0, n.wt[k] - dt);
        if (mount.type === 'fixed' && c.fire && s.hp > 0 && n.wt[k] <= 0) {
          const m = muzzle(n, mount);
          bullets.push({ owner: s.id, team: s.team, weapon: mount.weapon, damage: w.damage, life: w.life, pos: m.pos, vel: m.vel, age: 0 });
          n.wt[k] = 1 / w.rate;
        }
      });
      return n;""")
rep("""      const tgt = next.find((t) => t.team !== b.team && t.hp > 0 && segmentHits(b.pos, b.vel, t.pos, t.vel, dt, SHIP.HIT_RADIUS));
      if (tgt) { tgt.hp -= 1; events.push({ frame: i, type: 'hit', on: tgt.id, by: b.owner, pos: [...tgt.pos] }); continue; }""",
    """      const tgt = next.find((t) => t.team !== b.team && t.hp > 0 && segmentHits(b.pos, b.vel, t.pos, t.vel, dt, defOf(t).hitRadius));
      if (tgt) { tgt.hp -= b.damage; events.push({ frame: i, type: 'hit', on: tgt.id, by: b.owner, damage: b.damage, pos: [...tgt.pos] }); continue; }""")
rep("      if (b.age < GUN.LIFE) keep.push(b);", "      if (b.age < b.life) keep.push(b);")
rep("  return { ships: ships.map(cloneShip), bullets: bullets.map((b) => ({ team: b.team, pos: [...b.pos] })) };",
    "  return { ships: ships.map(cloneShip), bullets: bullets.map((b) => ({ team: b.team, weapon: b.weapon, pos: [...b.pos] })) };")
open(p, 'wb').write(s.encode())
print('sim.js patched')
