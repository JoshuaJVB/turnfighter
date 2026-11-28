// Roll 180 deg, then hold nose-up pitch: the nose should go toward WORLD DOWN.
import * as S from './sim.js';
let s = S.makeShip([0,0,0],[0,0,-1]);
s.q = S.qmul(s.q, S.qFromAxisAngle([0,0,1], Math.PI)); // inverted
console.log('inverted: ship up =', S.upOf(s.q).map(x=>x.toFixed(3)).join(','));
s.ctl = { ...s.ctl, pitch: 1 };
for (let i = 0; i < 25; i++) s = S.step(s, { ...S.neutralControls(), pitch: 1 });
console.log('after 0.5 s nose-up: fwd =', S.fwdOf(s.q).map(x=>x.toFixed(3)).join(','), '(y<0 means nose went world-down)');
