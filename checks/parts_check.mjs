// Turn orders made of parts (docs/CUTS-PLAN.md step 1). node checks/parts_check.mjs
// 1) a one-part list flies exactly like the plain input set
// 2) a cut at 1.0 s: identical to the plain first input set up to the cut, then identical to flying the second input
//    set from the cut state (the same thing done by hand)
// 3) resolveTurn flies the same path as predict for a cut order
// 4) the boundary: step 50 (0.98-1.00 s) uses the first part, step 51 (from 1.00 s) the second
// 5) predictions longer than a turn keep flying the last part
import * as S from '../sim.js';

let fails = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); if (!cond) fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
S.setRocks([]);
const ship = () => S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, -80], [0, 1, 0], { id: 'a1', team: 'a', type: 'fighter' });
const A = { ...S.neutralControls(), main: 1, pitch: 0.5 };
const B = { ...S.neutralControls(), retro: 0.6, yaw: -1, strafe: 1 };
const N = S.FRAMES_PER_TURN, cutStep = S.stepOf(1.0);

const plainA = S.predict(ship(), A);
ok('one-part list = plain input set', same(S.predict(ship(), [{ t: 0, cmd: A }]), plainA));

const cut = S.predict(ship(), [{ t: 0, cmd: A }, { t: 1.0, cmd: B }]);
ok('before the cut: same as plain A', same(cut.slice(0, cutStep + 1), plainA.slice(0, cutStep + 1)), `states 0..${cutStep}`);
const byHand = S.predict(plainA[cutStep], B, N - cutStep + 1);
ok('after the cut: same as flying B from the cut state', same(cut.slice(cutStep).map((s) => s.pos), byHand.map((s) => s.pos)));
ok('the cut changes the path', S.len(S.sub(cut[N].pos, plainA[N].pos)) > 10, `end positions ${S.len(S.sub(cut[N].pos, plainA[N].pos)).toFixed(1)} m apart`);

const out = S.resolveTurn({ ships: [ship()], bullets: [] }, { a1: [{ t: 0, cmd: A }, { t: 1.0, cmd: B }] });
ok('resolveTurn = predict for a cut order', same(out.hist.map((h) => h.ships[0].pos), cut.map((s) => s.pos)));

const order = [{ t: 0, cmd: A }, { t: 1.0, cmd: B }];
ok('step 50 uses part 1, step 51 uses part 2', S.cmdAt(order, 50) === A && S.cmdAt(order, 51) === B);
ok('three parts pick the right one', (() => { const C = { ...S.neutralControls() }, o = [{ t: 0, cmd: A }, { t: 0.5, cmd: B }, { t: 1.5, cmd: C }];
  return S.cmdAt(o, 25) === A && S.cmdAt(o, 26) === B && S.cmdAt(o, 75) === B && S.cmdAt(o, 76) === C && S.lastCmd(o) === C; })());

const long = S.predict(ship(), order, 2 * N + 1);
ok('past the turn the last part keeps going', same(long.slice(N).map((s) => s.pos), S.predict(long[N], B, N + 1).map((s) => s.pos)));

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
