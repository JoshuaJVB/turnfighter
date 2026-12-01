// Match setup: turn a scenario + approach type + distance + seed into a list of ships.
// Method after Scramble's random scenarios (ScenarioDefinition.cs): both sides are placed around a meeting point
// at a chosen distance, and an APPROACH TYPE fixes where each side starts and which way it heads
// (Scramble: SQLApproachType HeadOn / Crossing / Merge / Bounced / Pursuing; escorts 200 m above their bombers).
// Our 6DoF twist: the whole setup is then turned to a random orientation in 3D, so an approach can come from
// any direction, and each group gets a random roll. Same seed = same match.
import * as S from './sim.js';
import { MAPS, mapOf } from './data/maps.js';

export const APPROACHES = {
  headon: 'Head-on',
  crossing: 'Crossing',
  merge: 'Merge',
  bounced: 'Bounced (they jump you from behind)',
  pursuing: 'Pursuing (you are behind them)',
};
export const DISTANCES = { near: 1000, medium: 1500, far: 2000 }; // m between the two groups at the start

function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// uniform random rotation (Shoemake)
function randomQ(r) {
  const u1 = r(), u2 = r() * Math.PI * 2, u3 = r() * Math.PI * 2;
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return [a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)];
}

// Formation slots (group-local metres: x right, y up, z back). Fighters: a V. Bombers: a loose pair.
const FIGHTER_V = [[0, 0, 0], [-80, 0, 40], [80, 0, 40], [-160, 0, 80], [160, 0, 80]];
const BOMBER_PAIR = [[0, 0, 0], [-130, 25, 70], [130, -25, 70]];

// Where the two groups start, in the setup's local frame (F = side A's forward, R = right, U = up), D = distance.
// Returns positions + headings for group A (the player's) and group B, and their start speeds.
function approachGeometry(type, D, r) {
  const F = [0, 0, -1], R = [1, 0, 0], U = [0, 1, 0];
  const at = (f, rt, u) => S.add(S.add(S.scl(F, f), S.scl(R, rt)), S.scl(U, u));
  const jitter = () => (r() - 0.5) * 0.2 * D; // a little sideways / vertical slop so no two starts are identical
  switch (type) {
    case 'headon': return { a: { pos: at(-D / 2, 0, 0), fwd: F }, b: { pos: at(D / 2, jitter(), jitter()), fwd: S.scl(F, -1) } };
    case 'crossing': return { a: { pos: at(-D / 2, 0, 0), fwd: F }, b: { pos: at(jitter() * 0.5, D / 2, jitter()), fwd: S.scl(R, -1) } };
    case 'merge': return { a: { pos: at(-D / 2, 0, 0), fwd: F }, b: { pos: at(D / 2, D * 0.25, jitter()), fwd: S.scl(F, -1) } };
    case 'bounced': return { a: { pos: at(D * 0.25, 0, 0), fwd: F }, b: { pos: at(-D * 0.75, jitter(), D * 0.2), fwd: F }, bFaster: 25 };
    case 'pursuing': return { a: { pos: at(-D * 0.75, jitter(), -D * 0.1), fwd: F }, b: { pos: at(D * 0.25, 0, 0), fwd: F }, aFaster: 25 };
    default: throw new Error(`unknown approach ${type}`);
  }
}

// scenario.groups: [{ side: 'a'|'b', role: 'main' | 'bombers' | 'escort', types: [...] }]
//  - the side's 'main' group (or its 'bombers' group if it has one) sits at that side's approach position
//  - an 'escort' group flies 200 m above its side's bombers (Scramble ESCORT_ALTITUDE_ABOVE_BOMBERS)
//  - bombers get an exit point straight ahead, far enough to cross the arena (BOMBER_RUN m from their start)
const BOMBER_RUN = 2600;
// mapDef: an unsaved map definition to use instead of MAPS[map] (tools/map_preview.html)
// burst thrusters (sim.js KICK): every fighter has them unless a scenario sets kicks: false (default since 2026-12-01,
// user: "make the kick apply to the rest of the scenarios and be a default part of the hud and game now")
export function buildMatch(scenario, { approach = 'random', distance = 'medium', seed = 1, rocks = true, map, mapDef } = {}) {
  const kicks = scenario.kicks ?? true;
  map = mapOf({ map, rocks });
  const r = rng(hashStr(String(seed)));
  const types = Object.keys(APPROACHES);
  const ap = approach === 'random' ? types[Math.floor(r() * types.length)] : approach;
  const D = DISTANCES[distance] ?? DISTANCES.medium;
  const geo = approachGeometry(ap, D, r);
  const Q = randomQ(r);                         // the whole setup, turned to a random 3D orientation
  const toWorld = (p) => S.qrot(Q, p);
  const ships = [];
  const count = { a: 0, b: 0, ab: 0, bb: 0 };
  for (const side of ['a', 'b']) {
    const g = geo[side], groups = scenario.groups.filter((x) => x.side === side);
    const roll = r() * Math.PI * 2;             // each side's formation gets its own random roll about its heading
    const fwdW = S.norm(toWorld(g.fwd));
    const upLocal = Math.abs(g.fwd[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const upW0 = S.norm(toWorld(upLocal));
    const upW = S.qrot(S.qFromAxisAngle(fwdW, roll), upW0);
    const rightW = S.norm(S.cross(fwdW, upW));
    const fq = S.qLookRotation(fwdW, upW);      // group frame -> world
    const anchor = toWorld(g.pos);
    const extra = side === 'a' ? (geo.aFaster ?? 0) : (geo.bFaster ?? 0);
    const hasBombers = groups.some((x) => x.role === 'bombers');
    for (const grp of groups) {
      const isBomb = grp.role === 'bombers';
      const slots = isBomb ? BOMBER_PAIR : FIGHTER_V;
      const lift = grp.role === 'escort' && hasBombers ? 200 : 0;
      grp.types.forEach((type, k) => {
        const local = S.add(slots[k % slots.length], [0, lift, 0]);
        const pos = S.add(anchor, S.qrot(fq, [local[0], local[1], local[2]]));
        const speed = (isBomb ? 60 : 40) + extra;
        const prefix = isBomb ? side + 'b' : side;
        const n = ++count[prefix];
        const id = `${prefix}${n}`;
        const e = { id, side, type, pos, fwd: fwdW, up: upW, vel: S.scl(fwdW, speed), name: id.toUpperCase(), ...(kicks && !isBomb ? { kicks: true } : {}) };
        if (isBomb) e.exit = S.add(pos, S.scl(fwdW, BOMBER_RUN));
        ships.push(e);
      });
    }
  }
  return { ships, approach: ap, distance, seed, D, map, rocks: placeTerrain(mapDef ?? MAPS[map] ?? MAPS.open, ships, D, String(seed)),
    waves: planWaves(scenario, seed), kicks };
}

// ---------- reinforcement waves (2026-11-30, user: "lets try mid-fight reinforcements first") ----------
// scenario.waves: [{ types, side: 'a' | 'b' | 'random', turn: [lo, hi] }]. The seed picks each wave's side and turn
// when the match is built (its own stream, so it moves nothing else). WHERE they come in is decided on their turn,
// from where the fight is then: WAVE.DIST from the middle of every live ship, heading for it, clear of rocks, the
// arena edge and every ship. Same match + same orders = same arrival, so the game, the harness and replays agree.
// A wave arriving on turn N is there at the START of turn N (planned like everyone else that turn).
// Early (user 2026-11-30, "bring the wave in early"): if its side has no live ships left, it comes at the start of
// the next turn instead, so nobody waits through empty turns. Arrivals are noted on the match (info.waveIn, wave -> turn).
export const WAVE = { DIST: 1800, SPEED: 60, CLEAR: 900 };
function planWaves(scenario, seed) {
  const r = rng(hashStr(String(seed) + ':waves'));
  return (scenario.waves ?? []).map((w, k) => {
    const side = w.side === 'random' ? (r() < 0.5 ? 'a' : 'b') : w.side;
    const [lo, hi] = Array.isArray(w.turn) ? w.turn : [w.turn, w.turn];
    return { k, side, types: [...w.types], turn: lo + Math.floor(r() * (hi - lo + 1)) };
  });
}
// waves that haven't arrived yet (objectives.js: a side isn't beaten while its reinforcements are on the way)
export const pendingWaves = (info) => (info.waves ?? []).filter((w) => info.waveIn?.[w.k] == null);
// the ships (buildMatch entry format) arriving at the start of turn t; ships = every ship in the world now
export function arrivals(info, t, ships) {
  const out = [];
  for (const w of info.waves ?? []) {
    if (info.waveIn?.[w.k] != null) continue;
    if (t < w.turn && ships.some((s) => s.team === w.side && s.hp > 0)) continue;
    (info.waveIn ??= {})[w.k] = t;
    const live = ships.filter((s) => s.hp > 0), taken = new Set([...info.ships.map((e) => e.id), ...ships.map((s) => s.id), ...out.map((e) => e.id)]);
    const M = S.scl(live.reduce((acc, s) => S.add(acc, s.pos), [0, 0, 0]), 1 / Math.max(1, live.length));
    const r = rng(hashStr(`${info.seed}:wave${w.k}`));
    let best = null;
    for (let tries = 0; tries < 60; tries++) {
      const d = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]; if (S.len(d) < 0.1 || S.len(d) > 1) continue;
      const at = S.add(M, S.scl(S.norm(d), WAVE.DIST));
      const room = Math.min(S.SCRAMBLE.BOUNDS_RADIUS - 300 - S.len(at), ...live.map((s) => S.len(S.sub(s.pos, at)) - WAVE.CLEAR),
        ...(info.rocks ?? []).map((k) => S.len(S.sub(k.pos, at)) - k.r - 250));
      if (!best || room > best.room) best = { at, room };
      if (room > 0) break;
    }
    const fwd = S.norm(S.sub(M, best.at)), up = S.norm(S.cross(S.cross(fwd, Math.abs(fwd[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), fwd));
    const fq = S.qLookRotation(fwd, up);
    let n = 0;
    w.types.forEach((type, j) => {
      let id; do id = `${w.side}${++n}`; while (taken.has(id));
      taken.add(id);
      const pos = S.add(best.at, S.qrot(fq, FIGHTER_V[j % FIGHTER_V.length]));
      out.push({ id, side: w.side, type, pos, fwd, up, vel: S.scl(fwd, WAVE.SPEED), name: id.toUpperCase(), wave: w.k, ...(info.kicks ? { kicks: true } : {}) });
    });
  }
  return out;
}

// ---------- terrain ----------
// Every feature draws from its own seeded stream, so adding a feature to a map never reshuffles the others,
// and 'open' (one clusters feature on the old ':rocks' stream) gives exactly the rocks matches had before maps.
const ARENA = S.SCRAMBLE.BOUNDS_RADIUS - 100; // rocks stay inside this
const segDist = (p, a, b) => { const ab = S.sub(b, a), t = Math.max(0, Math.min(1, S.dot(S.sub(p, a), ab) / S.dot(ab, ab))); return S.len(S.sub(p, S.add(a, S.scl(ab, t)))); };
// a rock may go here: clear of every ship's start (and the first 300 m ahead of it), the bombers' runs, other rocks
const clearOf = (ships, rocks) => (pos, rad) => S.len(pos) + rad <= ARENA + 40
  && ships.every((e) => S.len(S.sub(pos, e.pos)) > rad + 160 && segDist(pos, e.pos, S.add(e.pos, S.scl(e.fwd, 300))) > rad + 60
    && (!e.exit || segDist(pos, e.pos, e.exit) > rad + 90))
  && rocks.every((k) => S.len(S.sub(pos, k.pos)) > rad + k.r + 6);
function fightFrame(ships) {
  const mean = (side) => S.scl(ships.filter((e) => e.side === side).reduce((acc, e) => S.add(acc, e.pos), [0, 0, 0]), 1 / Math.max(1, ships.filter((e) => e.side === side).length));
  const A = mean('a'), B = mean('b'), M = S.scl(S.add(A, B), 0.5), u = S.norm(S.sub(B, A));
  const v = S.norm(S.cross(u, Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = S.cross(u, v);
  return { M, u, v, w };
}
function placeTerrain(map, ships, D, seed) {
  const rocks = [], F = fightFrame(ships);
  map.features.forEach((f, i) => {
    const r = rng(hashStr(seed + (f.kind === 'clusters' ? ':rocks' : `:map${i}:${f.kind}`)));
    const gen = FEATURES[f.kind]; if (!gen) throw new Error(`unknown map feature ${f.kind}`);
    gen(f, { r, rocks, ships, F, D, clear: clearOf(ships, rocks) });
  });
  return rocks;
}
const rot = (r) => [r() * 6.283, r() * 6.283, r() * 6.283];
const FEATURES = {
  clusters: (f, { r, rocks, ships }) => { rocks.push(...placeRocks(ships, r)); },
  areas: (f, { r, rocks, F, clear }) => {
    // several large, sprawling rock areas with open space between them (2026-11-29, user: "several large sprawling
    // areas with gaps between"; compact blobs read as "pickets"). Each area is a chain of knots laid by a wandering
    // walk along the area's long axis, so it sprawls and is uneven inside: dense knots, thin stretches, lanes between
    // knots, plus a light scatter over the whole area. The first area sits on the direct path between the starts.
    // Fully 3D (user: "all of these appear to be in one flat plane"): area centres spread up/down by `vertical`
    // (0 = flat in the approach plane, 1 = evenly in all directions), long axes tilt out of the plane by `tilt`,
    // knots wander in both cross directions; `depth` = area depth / width. Tuned with tools/map_preview.html.
    const rr = ([lo, hi]) => lo + r() * (hi - lo);
    const unit = () => { for (;;) { const p = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], n = S.len(p); if (n > 0.1 && n <= 1) return S.scl(p, 1 / n); } };
    // a random direction in the fight frame whose out-of-plane (w) part is scaled by k (0 = flat, 1 = any direction)
    const dirIn = (k) => { const d = unit(); return S.norm(S.add(S.add(S.scl(F.u, d[0]), S.scl(F.v, d[1])), S.scl(F.w, d[2] * Math.max(k, 1e-3)))); };
    const n = Math.round(rr(f.n)), areas = [];
    // `spread` is where areas start; when an area doesn't fit (big areas, many areas), the reach grows toward the
    // arena edge with every failed try instead of dropping the area (2026-11-29, user: 2500 m areas gave maps "1 field")
    for (let t = 0; areas.length < n && t < 600; t++) {
      const L = rr(f.size), Wd = L * rr(f.aspect), Dp = Wd * f.depth;
      const reach = f.spread + Math.max(0, ARENA - f.spread) * Math.min(1, t / 300);
      const ctr = !areas.length
        ? S.add(F.M, S.add(S.scl(F.v, (r() - 0.5) * 400), S.scl(F.w, (r() - 0.5) * 400 * f.vertical)))
        : S.add(F.M, S.scl(dirIn(f.vertical), reach * (0.35 + 0.65 * Math.cbrt(r()))));
      if (S.len(ctr) > ARENA - L * 0.3) continue;
      const R = L / 2;
      if (areas.some((o) => S.len(S.sub(o.ctr, ctr)) < o.R + R + f.gap)) continue;
      const ax = dirIn(f.tilt), ay = S.norm(S.cross(ax, Math.abs(S.dot(ax, F.w)) < 0.9 ? F.w : F.u)), az = S.cross(ax, ay);
      areas.push({ ctr, L, Wd, Dp, R, ax, ay, az });
    }
    Object.defineProperty(rocks, 'areas', { value: areas, configurable: true }); // for tools/checks only (not enumerable, not saved)
    const g = () => (r() + r() + r()) / 1.5 - 1; // -1..1, bunched toward 0
    const put = (pos, rad) => { if (clear(pos, rad)) { rocks.push({ pos, r: rad, shape: Math.floor(r() * ROCK_SHAPES), rot: rot(r) }); return true; } return false; };
    const size = () => f.rMin + Math.pow(r(), 2.2) * (f.rMax - f.rMin);
    const at = (A, x, y, z) => S.add(A.ctr, S.add(S.add(S.scl(A.ax, x), S.scl(A.ay, y)), S.scl(A.az, z)));
    for (const A of areas) {
      // the walk: knots from one end of the long axis to the other, wandering in both cross directions
      const k = Math.round(rr(f.knots)), step = A.L / Math.max(1, k - 1);
      let y = (r() - 0.5) * A.Wd * 0.4, z = (r() - 0.5) * A.Dp * 0.4;
      for (let i = 0; i < k; i++) {
        y = Math.max(-A.Wd / 2, Math.min(A.Wd / 2, y + (r() - 0.5) * A.Wd * f.wander));
        z = Math.max(-A.Dp / 2, Math.min(A.Dp / 2, z + (r() - 0.5) * A.Dp * f.wander));
        const c = at(A, -A.L / 2 + i * step + (r() - 0.5) * step * 0.5, y, z);
        const kr = rr(f.knotR), dens = rr(f.density), cnt = Math.round(f.perKm2 * dens * Math.PI * kr * kr / 1e6);
        if (r() < f.anchorChance) for (let t = 0; t < 10 && !put(S.add(c, S.scl([g(), g(), g()], kr * 0.4)), rr(f.anchorR)); t++);
        for (let j = 0; j < cnt; j++) for (let t = 0; t < 8; t++) {
          if (put(S.add(c, S.add(S.add(S.scl(A.ax, g() * kr), S.scl(A.ay, g() * kr)), S.scl(A.az, g() * kr * f.flat))), size())) break;
        }
      }
      // light scatter through the whole area, so knots are joined by thin debris rather than empty space
      const sc = Math.round(f.scatter * (A.L * A.Wd) / 1e6);
      for (let j = 0; j < sc; j++) for (let t = 0; t < 8; t++) {
        if (put(at(A, (r() - 0.5) * A.L, (r() - 0.5) * A.Wd, (r() - 0.5) * A.Dp), f.rMin + Math.pow(r(), 3) * (f.rMax - f.rMin) * 0.6)) break;
      }
    }
  },
  body: (f, { r, rocks, F, D, clear }) => {
    // near the middle of the fight; if it would sit on a start or a bomber run, slide it sideways, then shrink it
    let R = f.scale * D;
    for (let k = 0; k < 60; k++) {
      if (k && k % 20 === 0) R *= 0.8;
      const a = r() * 6.283, off = ((k % 20) / 20) * (R + 300);
      const pos = S.add(F.M, S.add(S.scl(F.v, Math.cos(a) * off), S.scl(F.w, Math.sin(a) * off)));
      if (clear(pos, R)) { rocks.push({ pos, r: R, shape: Math.floor(r() * ROCK_SHAPES), rot: rot(r), body: true }); return; }
    }
  },
  skirt: (f, { r, rocks, clear }) => {
    const body = rocks.find((k) => k.body); if (!body) return;
    for (let n = 0, tries = 0; n < f.count && tries < f.count * 30; tries++) {
      const dir = S.norm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]), rad = f.rMin + Math.pow(r(), 2) * (f.rMax - f.rMin);
      const pos = S.add(body.pos, S.scl(dir, body.r + rad + 15 + Math.pow(r(), 1.5) * f.depth));
      if (!clear(pos, rad)) continue;
      rocks.push({ pos, r: rad, shape: Math.floor(r() * ROCK_SHAPES), rot: rot(r) }); n++;
    }
  },
};

// Asteroid clusters: 4-6 clusters of 4-9 rocks inside the arena (1.3 km of the centre). Rocks keep clear of every
// ship's start (and the first 300 m ahead of it) and of the bombers' straight runs to their exits.
// r = collision radius (m); visual size is drawn a bit larger (see main.js). shape = which of the 10 rock meshes.
export const ROCK_SHAPES = 10;
function placeRocks(ships, r) {
  const rocks = [];
  const segDist = (p, a, b) => { const ab = S.sub(b, a), t = Math.max(0, Math.min(1, S.dot(S.sub(p, a), ab) / S.dot(ab, ab))); return S.len(S.sub(p, S.add(a, S.scl(ab, t)))); };
  const clear = (pos, rad) => ships.every((e) => S.len(S.sub(pos, e.pos)) > rad + 160 && segDist(pos, e.pos, S.add(e.pos, S.scl(e.fwd, 300))) > rad + 60
    && (!e.exit || segDist(pos, e.pos, e.exit) > rad + 90)) && rocks.every((k) => S.len(S.sub(pos, k.pos)) > rad + k.r + 6);
  const inBall = (R) => { for (;;) { const p = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]; if (S.len(p) <= 1) return S.scl(p, R); } };
  const nClusters = 4 + Math.floor(r() * 3);
  for (let c = 0; c < nClusters; c++) {
    const centre = inBall(1300), spread = 70 + r() * 150, n = 4 + Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      const rad = 10 + Math.pow(r(), 2.2) * 75;                 // mostly small, a few big ones
      for (let tries = 0; tries < 12; tries++) {
        const pos = S.add(centre, inBall(spread));
        if (S.len(pos) > 1400 || !clear(pos, rad)) continue;
        rocks.push({ pos, r: rad, shape: Math.floor(r() * ROCK_SHAPES), rot: [r() * 6.283, r() * 6.283, r() * 6.283] });
        break;
      }
    }
  }
  return rocks;
}
