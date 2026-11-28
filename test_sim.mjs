// Checks for sim.js. Prints measured numbers; a check is judged from the numbers, not a PASS word.
import * as S from './sim.js';

const f = (x) => x.toFixed(4);
const ship0 = () => S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, -50]);

// 1. Coast: speed constant, position = v t
{
  const st = S.predict(ship0(), S.neutralControls());
  const e = st[st.length - 1];
  console.log('coast frames', st.length - 1, 't', f(e.t), 'speed', f(S.len(e.vel)), 'z', f(e.pos[2]), 'expected z', f(-50 * S.SCRAMBLE.TURN_SIM_TIME));
}
// 2. Full main burn: dv over long run approaches A_MAIN * t minus lag deficit (A*TC)
{
  const cmd = { ...S.neutralControls(), main: 1 };
  let s = ship0();
  const N = 500; // 10 s
  for (let i = 0; i < N; i++) s = S.step(s, cmd);
  const dv = S.len(s.vel) - 50;
  const T = N * S.SCRAMBLE.DT;
  console.log('main 10s dv', f(dv), 'ideal A*t', f(S.SHIP.A_MAIN * T), 'ideal minus lag A*(t-TC)', f(S.SHIP.A_MAIN * (T - S.SCRAMBLE.TC_THR)), 'lagged throttle', f(s.ctl.main));
}
// 3. Retro, strafe, vertical directions in body frame
for (const [k, v] of [['retro', 1], ['strafe', 1], ['vert', 1]]) {
  let s = S.makeShip([0, 0, 0], [0, 0, -1]);
  const cmd = { ...S.neutralControls(), [k]: v };
  for (let i = 0; i < 100; i++) s = S.step(s, cmd);
  console.log(k, 'vel after 2s', s.vel.map(f).join(','));
}
// 4. Rotation rates at steady state (10 s held), and direction sense
for (const [k, axisName] of [['pitch', 'nose-up?'], ['yaw', 'nose-right?'], ['roll', 'right-wing-down?']]) {
  let s = S.makeShip([0, 0, 0], [0, 0, -1]);
  const cmd = { ...S.neutralControls(), [k]: 1 };
  for (let i = 0; i < 500; i++) s = S.step(s, cmd);
  const rate = S.len(s.w) * 180 / Math.PI;
  // direction after 0.5 s more from fresh state with ctl already at 1
  let t = S.makeShip([0, 0, 0], [0, 0, -1]); t.ctl = { ...t.ctl, [k]: 1 };
  for (let i = 0; i < 10; i++) t = S.step(t, cmd);
  console.log(k, 'rate deg/s', f(rate), axisName, 'fwd', S.fwdOf(t.q).map(f).join(','), 'right', S.rightOf(t.q).map(f).join(','));
}
// 5. Ghost vs real: predict() end state vs resolveTurn() end state with same commands
{
  const a = S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, -40], undefined, { id: 'a1', team: 'a' });
  const b = S.makeShip([0, 0, -800], [0, 0, 1], [0, 0, 20], undefined, { id: 'b1', team: 'b' });
  const cmdA = { main: 0.6, retro: 0, strafe: -0.4, vert: 0.3, pitch: 0.5, roll: -0.7, yaw: 0.2, fire: true };
  const cmdB = { ...S.neutralControls(), main: 0.3, yaw: 0.5 };
  let world = { ships: [a, b], bullets: [] };
  let maxGap = 0;
  for (let turn = 0; turn < 5; turn++) {
    const ghost = S.predict(world.ships[0], cmdA);
    const r = S.resolveTurn(world, { a1: cmdA, b1: cmdB });
    const gap = S.len(S.sub(ghost[ghost.length - 1].pos, r.world.ships[0].pos));
    maxGap = Math.max(maxGap, gap);
    world = r.world;
  }
  console.log('ghost-vs-real end position gap over 5 turns (m), max', maxGap);
}
// 6. Lead + bullets: stationary shooter, target crossing at 60 m/s, 500 m away, aim at lead point
{
  const mk = () => S.makeShip([0, 0, -500], [1, 0, 0], [60, 0, 0], undefined, { id: 't', team: 'b' });
  const tgt = mk();
  const shooter = S.makeShip([0, 0, 0], [0, 0, -1], undefined, undefined, { id: 's', team: 'a' });
  const L = S.leadPoint(shooter, tgt);
  shooter.q = S.qLookRotation(L.dir, [0, 1, 0]);
  const cmd = { ...S.neutralControls(), fire: true };
  const r = S.resolveTurn({ ships: [shooter, tgt], bullets: [] }, { s: cmd });
  console.log('lead time', f(L.t), 'hits on crossing target', r.events.length, 'target hp', r.world.ships[1].hp);
  const shooter2 = S.makeShip([0, 0, 0], [0, 0, -1], undefined, undefined, { id: 's', team: 'a' });
  const r2 = S.resolveTurn({ ships: [shooter2, mk()], bullets: [] }, { s: cmd });
  console.log('hits aiming straight at it (no lead)', r2.events.length);
}
// 7. No friendly fire: a ship firing straight through a wingman 200 m ahead
{
  const s1 = S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, 0], undefined, { id: 'a1', team: 'a' });
  const s2 = S.makeShip([0, 0, -200], [0, 0, -1], [0, 0, 0], undefined, { id: 'a2', team: 'a' });
  const r = S.resolveTurn({ ships: [s1, s2], bullets: [] }, { a1: { ...S.neutralControls(), fire: true } });
  console.log('friendly hits', r.events.length, 'wingman hp', r.world.ships[1].hp);
}
