// Is RCS thrust in the SHIP's frame? Start at rest with different attitudes, hold full RCS for 1 s,
// compare the velocity gained with the ship's up / right / world up.
import * as S from './sim.js';
const f = (v) => v.map((x) => x.toFixed(2)).join(',');
const deg = (a, b) => (Math.acos(Math.max(-1, Math.min(1, S.dot(S.norm(a), S.norm(b))))) * 180 / Math.PI).toFixed(1);
const attitudes = {
  'level':            S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, 0], [0, 1, 0]),
  'rolled 90 right':  S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, 0], [1, 0, 0]),
  'inverted':         S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, 0], [0, -1, 0]),
  'nose up 60':       S.makeShip([0, 0, 0], [0, Math.sin(1.047), -Math.cos(1.047)], [0, 0, 0], [0, Math.cos(1.047), Math.sin(1.047)]),
};
for (const [name, ship] of Object.entries(attitudes)) {
  for (const [k, ref] of [['vert', S.upOf], ['strafe', S.rightOf]]) {
    let s = { ...ship, ctl: { ...ship.ctl, [k]: 1 } };
    for (let i = 0; i < 50; i++) s = S.step(s, { ...S.neutralControls(), [k]: 1 });
    console.log(`${name.padEnd(16)} ${k.padEnd(6)} dv ${f(s.vel).padEnd(20)} ship-${k === 'vert' ? 'up' : 'right'} ${f(ref(ship.q)).padEnd(18)} angle to ship axis ${deg(s.vel, ref(ship.q))} deg, to world up ${deg(s.vel, [0, 1, 0])} deg`);
  }
}
