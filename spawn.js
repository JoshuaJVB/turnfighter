// Match setup: turn a scenario + approach type + distance + seed into a list of ships.
// Method after Scramble's random scenarios (ScenarioDefinition.cs): both sides are placed around a meeting point
// at a chosen distance, and an APPROACH TYPE fixes where each side starts and which way it heads
// (Scramble: SQLApproachType HeadOn / Crossing / Merge / Bounced / Pursuing; escorts 200 m above their bombers).
// Our 6DoF twist: the whole setup is then turned to a random orientation in 3D, so an approach can come from
// any direction, and each group gets a random roll. Same seed = same match.
import * as S from './sim.js';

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
export function buildMatch(scenario, { approach = 'random', distance = 'medium', seed = 1, rocks = true } = {}) {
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
        const e = { id, side, type, pos, fwd: fwdW, up: upW, vel: S.scl(fwdW, speed), name: id.toUpperCase() };
        if (isBomb) e.exit = S.add(pos, S.scl(fwdW, BOMBER_RUN));
        ships.push(e);
      });
    }
  }
  return { ships, approach: ap, distance, seed, D, rocks: rocks ? placeRocks(ships, rng(hashStr(String(seed) + ':rocks'))) : [] };
}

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
