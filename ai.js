// Enemy planner. Same idea as Scramble's AIManager (AIManager.cs:1080): try candidate inputs,
// predict each with the real sim, keep the best. It does NOT see the player's plans: it assumes
// every opposing ship keeps last turn's commands.
import * as S from './sim.js';

// Random draws are keyed, not global: each plan seeds its own generator from opts.rngKey (the game passes
// match seed : turn : ship id), so the same match seed always gives the same AI choices, whatever ran before.
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function makeRng(key) { let a = hashStr(String(key)); return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Rotation command that turns the nose toward world direction `dir` (body-frame error -> rates)
export function aimCommand(s, dir, base) {
  const inv = [-s.q[0], -s.q[1], -s.q[2], s.q[3]];
  const d = S.qrot(inv, dir); // body frame, forward = -Z
  const pitchErr = Math.atan2(d[1], -d[2]);
  const yawErr = Math.atan2(d[0], -d[2]);
  return { ...base, pitch: clamp(pitchErr * 2.5, -1, 1), yaw: clamp(yawErr * 2.5, -1, 1), roll: 0 };
}

// The scorer's weights. V0 = the original fixed scorer (ai_versions/v0.js); pilot modes swap in their own set.
export const V0_WEIGHTS = {
  rockImpact: 400, rockClear: 60, rockGap: 2,          // planned rock impacts; keep this much clearance
  aim: 1.0,                                            // per degree between the nose and the target's lead point
  bestRange: 450, range: 0.06,                         // per metre away from the preferred range
  closing: 0.5, closingGain: 0.12, closingMin: -40, closingMax: 60, // wanted closing speed = gain * (range - best)
  cross: 0,                                            // per m/s of sideways (crossing) speed relative to the target
  ramDist: 200, ram: 1.5,                              // per m/s closing on anyone inside ramDist
  coneDeg: 12, coneRange: 1200, cone: 3,               // per degree inside a hostile's nose cone
  spacingDist: 120, spacing: 0.5,                      // per metre closer than spacingDist to a friend
  endW: 1.5,                                           // weight of the end-of-turn check vs the two mid-turn checks
  fireDeg: 6,                                          // pull the trigger if the nose comes this close to the lead
};

// ---- manoeuvre tier: sample control sets, predict each with the real sim, keep the best by the weight set ----
// me: the AI ship. hostiles: live opposing ships. friends: other live ships on my side.
// assumedCmds: { [id]: controls } guesses for everyone else. opts.targetId keeps last turn's target if still alive.
// Returns { cmd, targetId }.
export function searchManeuver(me, hostiles, friends, assumedCmds, opts = {}) {
  // Bombers don't dogfight: they hold a course for their exit point; their turrets fight on their own (sim.js).
  if (S.defOf(me).role === 'bomber') return planBomber(me, opts.exit, opts);
  const samples = opts.samples ?? 160;
  const W = opts.weights ?? V0_WEIGHTS;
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

  const rocks = S.getRocks();
  function score(cmd) {
    const path = S.predict(me, cmd);
    let sc = 0;
    // asteroids: the prediction includes collisions, so any planned impact is very expensive; also keep some room
    for (let i = 1; i < path.length; i++) if (path[i].rockHit) sc -= W.rockImpact * path[i].rockHit.damage;
    for (const fi of [38, 77, S.FRAMES_PER_TURN]) for (const k of (rocks.length ? S.rocksNear(path[fi].pos, path[fi].pos, W.rockClear) : rocks)) {
      const gap = S.len(S.sub(path[fi].pos, k.pos)) - k.r - W.rockClear;
      if (gap < 0) sc += gap * W.rockGap;
    }
    for (const fi of checkFrames) {
      const e = path[fi], p = tPath[fi];
      const L = S.leadPoint(e, p);
      const toP = S.sub(p.pos, e.pos);
      const dist = S.len(toP);
      const aimDir = L ? L.dir : S.norm(toP);
      const ang = Math.acos(clamp(S.dot(S.fwdOf(e.q), aimDir), -1, 1)) * 180 / Math.PI;
      const w = fi === S.FRAMES_PER_TURN ? W.endW : 1;
      sc -= w * ang * W.aim;                                    // nose on target (lead)
      sc -= w * Math.abs(dist - W.bestRange) * W.range;           // stay at gun range
      const closing = -S.dot(S.sub(p.vel, e.vel), S.norm(toP));
      const wantClosing = clamp((dist - W.bestRange) * W.closingGain, W.closingMin, W.closingMax); // close in when far, open when near
      sc -= w * Math.abs(closing - wantClosing) * W.closing;
      if (W.cross) { const rv = S.sub(p.vel, e.vel), u = S.scl(toP, 1 / dist); sc -= w * S.len(S.sub(rv, S.scl(u, S.dot(rv, u)))) * W.cross; }
      // don't ram anyone, and stay out of every hostile's gun line
      for (const h of hostiles) {
        const hp = paths[h.id][fi], toH = S.sub(hp.pos, e.pos), dH = S.len(toH);
        const cl = -S.dot(S.sub(hp.vel, e.vel), S.norm(toH));
        if (dH < W.ramDist) sc -= w * Math.max(0, cl) * W.ram;
        const hAng = Math.acos(clamp(S.dot(S.fwdOf(hp.q), S.norm(S.scl(toH, -1))), -1, 1)) * 180 / Math.PI;
        if (hAng < W.coneDeg && dH < W.coneRange) sc -= w * (W.coneDeg - hAng) * W.cone;
      }
      if (!PILOT.off.support) for (const f of friends) { // keep spacing from wingmen
        const dF = S.len(S.sub(paths[f.id][fi].pos, e.pos));
        if (dF < W.spacingDist) sc -= w * (W.spacingDist - dF) * W.spacing;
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
  // opts.aimScales (sweep option, off by default): also offer the aim command at gentler turn rates
  if (opts.aimScales) for (const k of opts.aimScales) for (const main of [0, 0.4, 1]) for (const retro of [0, 1]) { const c = aimCommand(me, aimDir, { ...S.neutralControls(), main, retro }); cands.push({ ...c, pitch: c.pitch * k, yaw: c.yaw * k }); }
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
    if (L && Math.acos(clamp(S.dot(S.fwdOf(e.q), L.dir), -1, 1)) < W.fireDeg * Math.PI / 180) fire = true;
  }
  best.cmd.fire = fire;
  return { cmd: best.cmd, targetId: target.id };
}

// ---- pilot tier: pick a mode each turn, then run the manoeuvre search with that mode's weights ----
// Modes (after Scramble's strategy stack, FreeSpace 2 Open's chase submodes and BDArmory's extend; numbers are ours):
//  attack  - default. Nose on the target's lead above all (aim weight swept: 5 best vs v0, checks/harness/).
//  evade   - a hostile is predicted to have me in its guns this turn and is ahead of me in the race to point:
//            get out of every gun cone, aim matters little.
//  support - a friend is in a hostile's guns and I'm not threatened: go for that hostile this turn.
//  extend  - overshoot (very close and closing fast): open the range, then come back. Holds 2 turns.
//  press   - stalemate breaker: no damage between me and my target for STALE_TURNS turns: close in and ignore
//            gun-line exposure. Holds 2 turns.
// Pilot memory (opts.mem, one object per ship kept by the caller) carries the mode across turns.
export const MODE_WEIGHTS = {
  attack: { ...V0_WEIGHTS, aim: 5 },
  evade: { ...V0_WEIGHTS, aim: 1, cone: 10, coneDeg: 15, range: 0, closing: 0.2 },
  support: { ...V0_WEIGHTS, aim: 5 },
  extend: { ...V0_WEIGHTS, aim: 0.5, bestRange: 700, range: 0.1, closing: 1, closingMin: -80 },
  press: { ...V0_WEIGHTS, aim: 5, cone: 0, bestRange: 250, closingMax: 80 },
};
export const PILOT = { THREAT_DEG: 8, THREAT_RANGE: 900, EXTEND_RANGE: 200, EXTEND_CLOSING: 50, STALE_TURNS: 5, HOLD_TURNS: 2, off: {} }; // off: { evade: true, ... } disables a mode (sweeps)
const deg = (a, b) => Math.acos(clamp(S.dot(a, b), -1, 1)) * 180 / Math.PI;

// Does `h` (flying its assumed controls) get me inside its gun cone at a check frame this turn?
function threatens(h, hPath, me, mePath) {
  for (const fi of [38, 77, S.FRAMES_PER_TURN]) {
    const to = S.sub(mePath[fi].pos, hPath[fi].pos), d = S.len(to);
    if (d < PILOT.THREAT_RANGE && deg(S.fwdOf(hPath[fi].q), S.scl(to, 1 / d)) < PILOT.THREAT_DEG) return true;
  }
  return false;
}
// Angle from a ship's nose to another ship's lead point right now (degrees): who is ahead in the race to point.
function angleToLead(a, b) { const L = S.leadPoint(a, b); return deg(S.fwdOf(a.q), L ? L.dir : S.norm(S.sub(b.pos, a.pos))); }

// v1 (default): the attack weights only. Held-out test vs v0 (checks/harness/judge_*): attack-only won all three
// scenarios; the full mode set was worse than attack-only in intercept and escort, so modes are opt-in (opts.modes).
export function planShip(me, hostiles, friends, assumedCmds, opts = {}) {
  if (!opts.modes) return searchManeuver(me, hostiles, friends, assumedCmds, { ...opts, weights: opts.weights ?? MODE_WEIGHTS.attack });
  return planPilot(me, hostiles, friends, assumedCmds, opts);
}
export function planPilot(me, hostiles, friends, assumedCmds, opts = {}) {
  if (S.defOf(me).role === 'bomber' || !hostiles.length) return searchManeuver(me, hostiles, friends, assumedCmds, opts);
  const mem = opts.mem ?? {};
  const fighters = hostiles.filter((h) => S.defOf(h).role !== 'bomber');
  const mePath = S.predict(me, assumedCmds[me.id] ?? me.ctl);          // where I'd go if I repeated last turn
  const paths = Object.fromEntries(hostiles.map((h) => [h.id, S.predict(h, assumedCmds[h.id] ?? h.ctl)]));
  let target = hostiles.find((h) => h.id === opts.targetId) ?? null;

  // stalemate bookkeeping: did anything happen between me and my target since last turn?
  const tHp = target ? target.hp : null;
  if (target && mem.tgtId === target.id && mem.tgtHp === tHp && mem.myHp === me.hp) mem.stale = (mem.stale ?? 0) + 1; else mem.stale = 0;

  let mode = null, why = '';
  // holding modes keep going for HOLD_TURNS unless I'm threatened
  const threats = fighters.filter((h) => threatens(h, paths[h.id], me, mePath));
  const losing = threats.filter((h) => angleToLead(h, me) <= angleToLead(me, h));
  if (losing.length && !PILOT.off.evade) {
    mode = 'evade'; why = `${losing.map((h) => h.id).join(',')} has the shot`;
  } else if (threats.length && !PILOT.off.turn) {
    // someone is pointing at me but I'm ahead in the race: fight him (the threat is the best target)
    target = threats.reduce((a, b) => (angleToLead(me, a) < angleToLead(me, b) ? a : b)); mode = 'attack'; why = `turn on ${target.id}`;
  } else if ((mem.mode === 'extend' || mem.mode === 'press') && (mem.held ?? 0) < PILOT.HOLD_TURNS) {
    mode = mem.mode; why = 'holding';
  } else {
    // a friend under a hostile's guns, and that hostile close enough for me to matter
    for (const f of friends) {
      const fPath = S.predict(f, assumedCmds[f.id] ?? f.ctl);
      const bad = fighters.find((h) => threatens(h, paths[h.id], f, fPath) && S.len(S.sub(h.pos, me.pos)) < 1200);
      if (bad) { target = bad; mode = 'support'; why = `${bad.id} on ${f.id}`; break; }
    }
    if (!mode && target) {
      const to = S.sub(target.pos, me.pos), d = S.len(to), cl = -S.dot(S.sub(target.vel, me.vel), S.scl(to, 1 / d));
      if (d < PILOT.EXTEND_RANGE && cl > PILOT.EXTEND_CLOSING && !PILOT.off.extend) { mode = 'extend'; why = `overshoot ${d.toFixed(0)} m at ${cl.toFixed(0)} m/s`; }
      else if (mem.stale >= PILOT.STALE_TURNS && !PILOT.off.press) { mode = 'press'; why = `no damage for ${mem.stale} turns`; mem.stale = 0; }
    }
    if (!mode) { mode = 'attack'; why = ''; }
  }
  mem.held = mode === mem.mode ? (mem.held ?? 0) + 1 : 1;
  mem.mode = mode;
  const r = searchManeuver(me, hostiles, friends, assumedCmds, { ...opts, targetId: target?.id ?? opts.targetId, weights: MODE_WEIGHTS[mode] });
  const t2 = hostiles.find((h) => h.id === r.targetId);
  mem.tgtId = r.targetId; mem.tgtHp = t2 ? t2.hp : null; mem.myHp = me.hp;
  return { ...r, mode, why };
}

// Bomber: hold a cruise velocity toward the exit (no drag in space, so it must burn to correct, then coast).
// Nose goes along the needed velocity change; once on course it points at the exit and coasts. No guns of its own.
const BOMBER_CRUISE = 60; // m/s, placeholder
// BOMBER.jink (experiment switch, default 0 = off): each turn the bomber adds a random sideways velocity of this many
// m/s to its course and fires its RCS fully in a random sideways direction, so attackers can't count on a straight line.
export const BOMBER = { jink: 0 };
export function planBomber(me, exit, opts = {}) {
  if (!exit) return { cmd: { ...S.neutralControls() }, targetId: null };
  let dir = S.norm(S.sub(exit, me.pos));
  for (const k of S.getRocks()) { // steer around a rock that sits on the way within 600 m
    const to = S.sub(k.pos, me.pos), along = S.dot(to, dir);
    if (along <= 0 || along > 600) continue;
    const off = S.sub(to, S.scl(dir, along)), miss = S.len(off), need = k.r + S.defOf(me).radius + 40;
    if (miss < need) dir = S.norm(S.sub(dir, S.scl(miss > 1e-3 ? S.scl(off, 1 / miss) : [0, 1, 0], (need - miss) / along)));
  }
  let vWant = S.scl(dir, BOMBER_CRUISE), jinkRcs = null;
  if (BOMBER.jink) {
    const rnd = makeRng((opts.rngKey ?? `${me.id}:${me.t}`) + ':jink'), a = rnd() * Math.PI * 2;
    const side = S.norm(S.cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), up = S.cross(side, dir);
    vWant = S.add(vWant, S.add(S.scl(side, Math.cos(a) * BOMBER.jink), S.scl(up, Math.sin(a) * BOMBER.jink)));
    jinkRcs = [rnd() < 0.5 ? -1 : 1, rnd() < 0.5 ? -1 : 1];
  }
  const dv = S.sub(vWant, me.vel), need = S.len(dv);
  const rcs = (c) => (jinkRcs ? { ...c, strafe: jinkRcs[0], vert: jinkRcs[1] } : c);
  if (need < 3) return { cmd: rcs({ ...aimCommand(me, dir, S.neutralControls()), roll: 0 }), targetId: null };
  const facing = S.dot(S.fwdOf(me.q), S.norm(dv)); // only burn once the nose is roughly along the correction
  const main = facing > 0.9 ? clamp(need / 15, 0.15, 1) : 0;
  return { cmd: rcs({ ...aimCommand(me, S.norm(dv), { ...S.neutralControls(), main }), roll: 0 }), targetId: null };
}
