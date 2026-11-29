// FROZEN baseline: the AI as of 2026-11-28 (slice 2 + keyed RNG). Do not edit; the harness compares new versions against it.
// Enemy planner. Same idea as Scramble's AIManager (AIManager.cs:1080): try candidate inputs,
// predict each with the real sim, keep the best. It does NOT see the player's plans: it assumes
// every opposing ship keeps last turn's commands.
import * as S from '../sim.js';

// Random draws are keyed, not global: each plan seeds its own generator from opts.rngKey (the game passes
// match seed : turn : ship id), so the same match seed always gives the same AI choices, whatever ran before.
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function makeRng(key) { let a = hashStr(String(key)); return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Rotation command that turns the nose toward world direction `dir` (body-frame error -> rates)
function aimCommand(s, dir, base) {
  const inv = [-s.q[0], -s.q[1], -s.q[2], s.q[3]];
  const d = S.qrot(inv, dir); // body frame, forward = -Z
  const pitchErr = Math.atan2(d[1], -d[2]);
  const yawErr = Math.atan2(d[0], -d[2]);
  return { ...base, pitch: clamp(pitchErr * 2.5, -1, 1), yaw: clamp(yawErr * 2.5, -1, 1), roll: 0 };
}

// me: the AI ship. hostiles: live opposing ships. friends: other live ships on my side.
// assumedCmds: { [id]: controls } guesses for everyone else. opts.targetId keeps last turn's target if still alive.
// Returns { cmd, targetId }.
export function planShip(me, hostiles, friends, assumedCmds, opts = {}) {
  // Bombers don't dogfight: they hold a course for their exit point; their turrets fight on their own (sim.js).
  if (S.defOf(me).role === 'bomber') return planBomber(me, opts.exit);
  const samples = opts.samples ?? 160;
  const rnd = makeRng(opts.rngKey ?? `${me.id}:${me.t}`), r11 = () => rnd() * 2 - 1;
  if (!hostiles.length) return { cmd: { ...S.neutralControls() }, targetId: null };
  // target: keep the old one if alive, else the nearest
  // keep last turn's target if alive; otherwise go for the nearest BOMBER if there is one (Scramble's
  // HeursiticNearBomber idea: bombers are the prize), else the nearest ship
  let target = hostiles.find((h) => h.id === opts.targetId);
  const bombers = hostiles.filter((h) => S.defOf(h).role === 'bomber');
  const pool = bombers.length ? bombers : hostiles;
  if (!target) target = pool.reduce((a, b) => (S.len(S.sub(a.pos, me.pos)) < S.len(S.sub(b.pos, me.pos)) ? a : b));
  const paths = {};
  for (const h of hostiles) paths[h.id] = S.predict(h, assumedCmds[h.id] ?? h.ctl);
  for (const f of friends) paths[f.id] = S.predict(f, assumedCmds[f.id] ?? f.ctl);
  const tPath = paths[target.id];
  const checkFrames = [38, 77, S.FRAMES_PER_TURN];
  const bestRange = 450;

  const rocks = S.getRocks();
  function score(cmd) {
    const path = S.predict(me, cmd);
    let sc = 0;
    // asteroids: the prediction includes collisions, so any planned impact is very expensive; also keep some room
    for (let i = 1; i < path.length; i++) if (path[i].rockHit) sc -= 400 * path[i].rockHit.damage;
    for (const fi of [38, 77, S.FRAMES_PER_TURN]) for (const k of rocks) {
      const gap = S.len(S.sub(path[fi].pos, k.pos)) - k.r - 60;
      if (gap < 0) sc += gap * 2;
    }
    for (const fi of checkFrames) {
      const e = path[fi], p = tPath[fi];
      const L = S.leadPoint(e, p);
      const toP = S.sub(p.pos, e.pos);
      const dist = S.len(toP);
      const aimDir = L ? L.dir : S.norm(toP);
      const ang = Math.acos(clamp(S.dot(S.fwdOf(e.q), aimDir), -1, 1)) * 180 / Math.PI;
      const w = fi === S.FRAMES_PER_TURN ? 1.5 : 1;
      sc -= w * ang * 1.0;                                    // nose on target (lead)
      sc -= w * Math.abs(dist - bestRange) * 0.06;           // stay at gun range
      const closing = -S.dot(S.sub(p.vel, e.vel), S.norm(toP));
      const wantClosing = clamp((dist - bestRange) * 0.12, -40, 60); // close in when far, open when near
      sc -= w * Math.abs(closing - wantClosing) * 0.5;
      // don't ram anyone, and stay out of every hostile's gun line
      for (const h of hostiles) {
        const hp = paths[h.id][fi], toH = S.sub(hp.pos, e.pos), dH = S.len(toH);
        const cl = -S.dot(S.sub(hp.vel, e.vel), S.norm(toH));
        if (dH < 200) sc -= w * Math.max(0, cl) * 1.5;
        const hAng = Math.acos(clamp(S.dot(S.fwdOf(hp.q), S.norm(S.scl(toH, -1))), -1, 1)) * 180 / Math.PI;
        if (hAng < 12 && dH < 1200) sc -= w * (12 - hAng) * 3;
      }
      for (const f of friends) { // keep spacing from wingmen
        const dF = S.len(S.sub(paths[f.id][fi].pos, e.pos));
        if (dF < 120) sc -= w * (120 - dF) * 0.5;
      }
      if (S.len(e.pos) > S.SCRAMBLE.BOUNDS_RADIUS) sc -= w * (S.len(e.pos) - S.SCRAMBLE.BOUNDS_RADIUS);
    }
    return { sc, path };
  }

  const cands = [];
  const L0 = S.leadPoint(me, target);
  const aimDir = L0 ? L0.dir : S.norm(S.sub(target.pos, me.pos));
  for (const main of [0, 0.4, 1]) for (const retro of [0, 1]) cands.push(aimCommand(me, aimDir, { ...S.neutralControls(), main, retro }));
  cands.push({ ...me.ctl, fire: false });
  for (let i = 0; i < samples; i++) {
    const base = i < samples / 2 ? aimCommand(me, aimDir, S.neutralControls()) : S.neutralControls();
    cands.push({
      main: clamp(rnd() < 0.3 ? 0 : rnd(), 0, 1), retro: rnd() < 0.7 ? 0 : rnd(),
      strafe: r11() * (rnd() < 0.5 ? 1 : 0), vert: r11() * (rnd() < 0.5 ? 1 : 0),
      pitch: clamp(base.pitch + r11() * 0.6, -1, 1), yaw: clamp(base.yaw + r11() * 0.6, -1, 1), roll: clamp(base.roll + r11() * 0.8, -1, 1),
      fire: false,
    });
  }
  let best = null;
  for (const c of cands) { const r = score(c); if (!best || r.sc > best.sc) best = { ...r, cmd: c }; }
  // fire if the nose comes within 6 deg of the target's lead at any check frame
  let fire = false;
  for (const fi of checkFrames) {
    const e = best.path[fi], p = tPath[fi];
    const L = S.leadPoint(e, p);
    if (L && Math.acos(clamp(S.dot(S.fwdOf(e.q), L.dir), -1, 1)) < 6 * Math.PI / 180) fire = true;
  }
  best.cmd.fire = fire;
  return { cmd: best.cmd, targetId: target.id };
}

// Bomber: hold a cruise velocity toward the exit (no drag in space, so it must burn to correct, then coast).
// Nose goes along the needed velocity change; once on course it points at the exit and coasts. No guns of its own.
const BOMBER_CRUISE = 60; // m/s, placeholder
export function planBomber(me, exit) {
  if (!exit) return { cmd: { ...S.neutralControls() }, targetId: null };
  let dir = S.norm(S.sub(exit, me.pos));
  for (const k of S.getRocks()) { // steer around a rock that sits on the way within 600 m
    const to = S.sub(k.pos, me.pos), along = S.dot(to, dir);
    if (along <= 0 || along > 600) continue;
    const off = S.sub(to, S.scl(dir, along)), miss = S.len(off), need = k.r + S.defOf(me).radius + 40;
    if (miss < need) dir = S.norm(S.sub(dir, S.scl(miss > 1e-3 ? S.scl(off, 1 / miss) : [0, 1, 0], (need - miss) / along)));
  }
  const dv = S.sub(S.scl(dir, BOMBER_CRUISE), me.vel), need = S.len(dv);
  if (need < 3) return { cmd: { ...aimCommand(me, dir, S.neutralControls()), roll: 0 }, targetId: null };
  const facing = S.dot(S.fwdOf(me.q), S.norm(dv)); // only burn once the nose is roughly along the correction
  const main = facing > 0.9 ? clamp(need / 15, 0.15, 1) : 0;
  return { cmd: { ...aimCommand(me, S.norm(dv), { ...S.neutralControls(), main }), roll: 0 }, targetId: null };
}
