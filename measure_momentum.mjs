// Measures what one 2.3 s turn of each control actually buys, from the real sim.
import * as S from './sim.js';
const T = S.FRAMES_PER_TURN, f1 = (x) => x.toFixed(1);
const run = (cmd, frames, ship) => { let s = ship ?? S.makeShip([0,0,0],[0,0,-1],[0,0,-40]); for (let i = 0; i < frames; i++) s = S.step(s, cmd); return s; };
const N = S.neutralControls();
const coast = run(N, T);
for (const [name, c] of [['main 100%', { ...N, main: 1 }], ['retro 100%', { ...N, retro: 1 }], ['strafe 100%', { ...N, strafe: 1 }], ['vertical 100%', { ...N, vert: 1 }]]) {
  const s = run(c, T);
  const off = S.sub(s.pos, coast.pos);
  console.log(`${name.padEnd(14)} one turn: speed change ${f1(S.len(s.vel) - 40).padStart(6)} m/s, path moved ${f1(S.len(off)).padStart(5)} m vs coasting (coast travels ${f1(S.len(coast.pos))} m)`);
}
// rotation from rest, full stick, one turn
for (const k of ['pitch', 'yaw', 'roll']) {
  const s = run({ ...N, [k]: 1 }, T);
  const ang = k === 'roll' ? Math.acos(S.dot(S.upOf(s.q), [0,1,0])) : Math.acos(S.dot(S.fwdOf(s.q), [0,0,-1]));
  console.log(`${k.padEnd(6)} full, one turn from rest: ${f1(ang*180/Math.PI)} deg`);
}
// time to flip 180 deg with full pitch from rest
{ let s = S.makeShip([0,0,0],[0,0,-1]), i = 0; while (S.dot(S.fwdOf(s.q), [0,0,-1]) > -0.999 && i < 2000) { s = S.step(s, { ...N, pitch: 1 }); i++; }
  console.log(`flip 180 with full pitch (no counter-stick): ${f1(i * S.SCRAMBLE.DT)} s = ${(i / T).toFixed(2)} turns`); }
// stopping from 40 and 100 m/s: retro only vs (ideal) flip + main
for (const v0 of [40, 100]) {
  const retroT = v0 / S.SHIP.A_RETRO + S.SCRAMBLE.TC_THR, mainT = v0 / S.SHIP.A_MAIN + S.SCRAMBLE.TC_THR;
  console.log(`stop from ${v0} m/s: retro ${f1(retroT)} s (${(retroT / S.SCRAMBLE.TURN_SIM_TIME).toFixed(1)} turns), main after a flip ${f1(mainT)} s + flip`);
}
