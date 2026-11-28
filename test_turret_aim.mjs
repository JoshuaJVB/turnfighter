// Does a turret's barrel (turretDir) actually point where its aim maths (turretAzEl) says the target is?
// For each bomber mount and several attitudes: pick points, compute az/el, rebuild the barrel, measure the angle off.
import * as S from './sim.js';
const D = S.shipDef('bomber'); let worst = 0; const rows = [];
const atts = { level: [[0, 0, -1], [0, 1, 0]], 'rolled 90': [[0, 0, -1], [1, 0, 0]], 'nose up 40': [[0, 0.64, -0.77], [0, 0.77, 0.64]], 'heading +X': [[1, 0, 0], [0, 1, 0]] };
for (const [an, [fwd, up]] of Object.entries(atts)) {
  const s = S.makeShip([10, 20, 30], fwd, [0, 0, 0], up, { id: 't', team: 'b', type: 'bomber' });
  D.mounts.forEach((m) => {
    let w = 0;
    for (const p of [[60, 30, 10], [-50, 40, -70], [5, -60, 80], [80, 5, -5], [-30, -20, 90]]) {
      const pt = S.add(s.pos, p), tp = S.turretPos(s, m);
      const q = S.qmul(s.q, S.qLookRotation(m.facing, m.up)), inv = [-q[0], -q[1], -q[2], q[3]];
      const d = S.qrot(inv, S.sub(pt, tp));
      const az = Math.atan2(d[0], -d[2]) * 180 / Math.PI, el = Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI;
      const bar = S.turretDir(s, m, az, el);
      const off = Math.acos(Math.max(-1, Math.min(1, S.dot(bar, S.norm(S.sub(pt, tp)))))) * 180 / Math.PI;
      w = Math.max(w, off);
    }
    worst = Math.max(worst, w); rows.push(`${an.padEnd(11)} ${m.name.padEnd(8)} worst barrel error ${w.toFixed(3)} deg`);
  });
}
console.log(rows.join('\n')); console.log('WORST', worst.toFixed(3));
