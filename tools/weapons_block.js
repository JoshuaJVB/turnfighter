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
function turretAzEl(s, mount, point) {
  const q = mountQ(s, mount), inv = [-q[0], -q[1], -q[2], q[3]];
  const d = qrot(inv, sub(point, turretPos(s, mount)));
  return [Math.atan2(d[0], -d[2]) / d2r, Math.atan2(d[1], Math.hypot(d[0], d[2])) / d2r];
}
const weaponReach = (w) => w.speed * w.life;

// ---------- turn resolution ----------
// Runs every ship through one turn with all weapons. world = { ships: [...], bullets: [] }, cmds = { [shipId]: controls }.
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
  for (let i = 1; i <= FRAMES_PER_TURN; i++) {
    const next = ships.map((s) => {
      const c = s.hp > 0 ? (cmds[s.id] ?? neutralControls()) : neutralControls();
      const n = step(s, c); if (s.hp <= 0) n.hp = 0;
      defOf(s).mounts.forEach((mount, k) => {
        const w = WEAPONS[mount.weapon];
        n.wt[k] = Math.max(0, n.wt[k] - dt);
        if (s.hp <= 0) return;
        if (mount.type === 'turret') {
          const foes = ships.filter((t) => t.team !== s.team && t.hp > 0);
          const tp = turretPos(n, mount);
          const tgt = foes.length ? foes.reduce((x, y) => (len(sub(x.pos, tp)) < len(sub(y.pos, tp)) ? x : y)) : null;
          let [az, el] = n.ta[k];
          let trigger = false;
          if (tgt) {
            const [taz, tel] = turretAzEl(n, mount, tgt.pos);
            const daz = taz - az, del = tel - el;
            trigger = Math.hypot(daz, del) < mount.fireError && len(sub(tgt.pos, tp)) <= weaponReach(w);
            const azRate = mount.azRate * (trigger ? mount.azRateFiring ?? 1 : 1), elRate = mount.elRate * (trigger ? mount.elRateFiring ?? 1 : 1);
            az += Math.sign(daz) * Math.min(Math.abs(daz), azRate * dt);
            el += Math.sign(del) * Math.min(Math.abs(del), elRate * dt);
            az = Math.max(mount.azMin, Math.min(mount.azMax, az));
            el = Math.max(mount.elMin, Math.min(mount.elMax, el));
          }
          n.ta[k] = [az, el];
          if (trigger && n.wt[k] <= 0) { fireRound(n, mount, w, turretPos(n, mount), turretDir(n, mount, az, el), bullets); n.wt[k] = 1 / w.rate; }
        } else if (c.fire && n.wt[k] <= 0) {
          fireRound(n, mount, w, add(n.pos, qrot(n.q, mount.at)), fwdOf(n.q), bullets);
          n.wt[k] = 1 / w.rate;
        }
      });
      return n;
    });
    const keep = [];
    for (const b of bullets) {
      if (b.kind === 'flak') {
        // proximity fuse: burst once an enemy is inside fuse range, or at the end of the shell's life
        const near = next.some((t) => t.team !== b.team && t.hp > 0 && len(sub(t.pos, b.pos)) <= b.fuse);
        b.pos = add(b.pos, scl(b.vel, dt)); b.age += dt;
        if (near || b.age >= b.life) { flakBurst(b, next, i, events); continue; }
        keep.push(b); continue;
      }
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
// One trigger pull of a weapon: a single round (gun), a cone of pellets (pellets), or a fused shell (flak).
function fireRound(s, mount, w, pos, dir, bullets) {
  s.sc = (s.sc ?? 0) + 1;
  const r = rng(hashStr(s.id) ^ Math.imul(s.sc, 2654435761));
  const base = { owner: s.id, team: s.team, weapon: mount.weapon, age: 0, life: w.life };
  if (w.kind === 'pellets') {
    for (let p = 0; p < w.pellets; p++) {
      const d = spreadDir(dir, w.cone, r);
      bullets.push({ ...base, kind: 'gun', damage: w.damage, pos: [...pos], vel: add(s.vel, scl(d, w.speed)) });
    }
  } else if (w.kind === 'flak') {
    const d = w.spread ? spreadDir(dir, w.spread, r) : dir;
    bullets.push({ ...base, kind: 'flak', fuse: w.fuse, blast: w.blast, damage: w.damage, pos: [...pos], vel: add(s.vel, scl(d, w.speed)) });
  } else {
    bullets.push({ ...base, kind: 'gun', damage: w.damage, pos: [...pos], vel: add(s.vel, scl(dir, w.speed)) });
  }
}
// Flak damage falls off linearly from full at the burst to zero at the blast radius.
export function flakDamage(w, dist) { return dist >= w.blast ? 0 : w.damage * (1 - dist / w.blast); }
function flakBurst(b, ships, frame, events) {
  const hits = [];
  for (const t of ships) {
    if (t.team === b.team || t.hp <= 0) continue;
    const dmg = flakDamage(b, len(sub(t.pos, b.pos)));
    if (dmg > 0) { t.hp -= dmg; hits.push({ on: t.id, damage: dmg }); events.push({ frame, type: 'hit', on: t.id, by: b.owner, damage: dmg, pos: [...t.pos], flak: true }); }
  }
  events.push({ frame, type: 'burst', by: b.owner, pos: [...b.pos], hits });
}
function snapshot(ships, bullets) {
  return { ships: ships.map(cloneShip), bullets: bullets.map((b) => ({ team: b.team, weapon: b.weapon, kind: b.kind, pos: [...b.pos], vel: [...b.vel] })) };
}
