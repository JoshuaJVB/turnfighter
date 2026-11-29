// How dense is an Asteroid fields map to fly through? node checks/field_density.mjs [N] ['{"n":[7,9],...}']
// Per map: areas placed vs asked, rocks, and the chance that a straight flight from a random point inside an area
// hits a rock within one turn (2.3 s) at the export speeds (p10 40, median 90, p90 200 m/s, 2026-11-29 playtests).
// Ship = 7 m sphere (fighter radius). Straight line = a turn with no rotation; real turns curve, so this is a guide.
import * as S from '../sim.js';
import { SCENARIOS } from '../data/scenarios.js';
import { MAPS } from '../data/maps.js';

if (process.env.BOUNDS) S.SCRAMBLE.BOUNDS_RADIUS = +process.env.BOUNDS; // try a bigger arena (env BOUNDS=4000)
const { buildMatch } = await import('../spawn.js'); // after the override: spawn.js reads the radius on load
const N = +(process.argv[2] ?? 20);
const over = process.argv[3] ? JSON.parse(process.argv[3]) : {};
const feat = { ...MAPS.fields.features[0], ...over, kind: 'areas' };
const SPEEDS = [40, 90, 200], TURN = S.SCRAMBLE.TURN_TIME ?? 2.3, SHIP_R = 7;
let r = 12345; const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
const unit = () => { for (;;) { const p = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1], n = S.len(p); if (n > 0.1 && n <= 1) return S.scl(p, 1 / n); } };
const segHits = (rocks, p, d, Lmax) => { // distance to first rock along p + d*t, or Infinity
  let best = Infinity;
  for (const k of rocks) {
    const m = S.sub(p, k.pos), b = S.dot(m, d), c = S.dot(m, m) - (k.r + SHIP_R) ** 2;
    if (c > 0 && b > 0) continue;
    const disc = b * b - c; if (disc < 0) continue;
    const t = -b - Math.sqrt(disc); if (t >= 0 && t <= Lmax && t < best) best = t;
  }
  return best;
};
const placed = [], rockN = [], hit = SPEEDS.map(() => 0); let samples = 0; const free = [];
// also split by how crowded the start point is: rocks within 150 m (thin < 3, medium 3-14, thick 15+)
const B = { thin: [0, 0], medium: [0, 0], thick: [0, 0] }, VB = 90;
for (let g = 0; g < N; g++) {
  const m = buildMatch(SCENARIOS.instant3v3, { seed: `dens-${g}`, mapDef: { features: [feat] } });
  const A = m.rocks.areas; placed.push(A.length); rockN.push(m.rocks.length);
  for (let s = 0; s < 300; s++) {
    const a = A[Math.floor(rnd() * A.length)];
    const p = S.add(a.ctr, S.add(S.add(S.scl(a.ax, (rnd() - 0.5) * a.L), S.scl(a.ay, (rnd() - 0.5) * a.Wd)), S.scl(a.az, (rnd() - 0.5) * a.Dp)));
    if (m.rocks.some((k) => S.len(S.sub(p, k.pos)) < k.r + SHIP_R)) continue; // started inside a rock
    const d = unit(), near = m.rocks.filter((k) => S.len(S.sub(k.pos, p)) < 2000 + k.r);
    const t = segHits(near, p, d, 2000); samples++; free.push(t);
    SPEEDS.forEach((v, i) => { if (t <= v * TURN) hit[i]++; });
    const c = near.filter((k) => S.len(S.sub(k.pos, p)) < 150 + k.r).length, b = B[c < 3 ? 'thin' : c < 15 ? 'medium' : 'thick'];
    b[0]++; if (t <= VB * TURN) b[1]++;
  }
}
free.sort((a, b) => a - b);
const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(`bounds ${S.SCRAMBLE.BOUNDS_RADIUS} m, settings: ${JSON.stringify(over)}`);
console.log(`areas asked ${JSON.stringify(feat.n)}, placed avg ${avg(placed)} (min ${Math.min(...placed)}, max ${Math.max(...placed)}); rocks avg ${avg(rockN)}`);
console.log(`straight 2.3 s flight from a random point inside an area hits a rock: ` + SPEEDS.map((v, i) => `${v} m/s ${(100 * hit[i] / samples).toFixed(0)}%`).join(', '));
console.log(`distance flown before the first rock: median ${free[Math.floor(free.length / 2)].toFixed(0)} m (${samples} samples)`);
console.log(`at ${VB} m/s by local crowding (rocks within 150 m): ` + Object.entries(B).map(([k, [n, h]]) => `${k} ${n ? (100 * h / n).toFixed(0) : '-'}% (${(100 * n / samples).toFixed(0)}% of the area)`).join(', '));
