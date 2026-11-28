// Each approach type must produce its geometry, from any 3D orientation (20 seeds each).
//  angle between headings | is B ahead of A (along A's heading) | is A ahead of B
import * as S from './sim.js';
import { buildMatch, APPROACHES } from './spawn.js';
import { SCENARIOS } from './data/scenarios.js';
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, S.dot(S.norm(a), S.norm(b))))) * 180 / Math.PI;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
for (const ap of Object.keys(APPROACHES)) {
  const hd = [], bAhead = [], aAhead = [], ups = new Set();
  for (let i = 0; i < 20; i++) {
    const m = buildMatch(SCENARIOS.instant3v3, { approach: ap, seed: 'g' + i });
    const A = m.ships.find((e) => e.id === 'a1'), B = m.ships.find((e) => e.id === 'b1');
    hd.push(deg(A.fwd, B.fwd));
    const ab = S.sub(B.pos, A.pos);
    bAhead.push(S.dot(ab, A.fwd) > 0); aAhead.push(S.dot(S.scl(ab, -1), B.fwd) > 0);
    ups.add(A.fwd.map((x) => Math.sign(Math.round(x * 3))).join(''));
  }
  console.log(`${ap.padEnd(9)} heading angle ${mean(hd).toFixed(0)} deg (range ${Math.min(...hd).toFixed(0)}-${Math.max(...hd).toFixed(0)}) | B ahead of A ${bAhead.filter(Boolean).length}/20 | A ahead of B ${aAhead.filter(Boolean).length}/20 | distinct start directions ${ups.size}`);
}
