// 1v1 drill: pilot X (side a) vs v1 (side b). Start 1500 m apart, b crossing at 150 m/s, a with 40 m/s toward b.
// Prints per turn: range, closing, crossing speed, a's speed, a's mode, hits. Then a summary over N geometries:
// turns until a first reaches a FIRING POSITION (range < 700 m and nose within 3 deg of the lead at turn end), and who won.
import * as S from '../sim.js';
import { planShip as v1 } from '../ai.js';
const X = (await import(process.argv[2] ? new URL('../' + process.argv[2], import.meta.url).href : '../ai_zerog.js')).planShip;
const N = +(process.argv[3] ?? 20), TRACE = process.argv[4] === 'trace';
S.setRocks([]);
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, S.dot(a, b)))) * 180 / Math.PI;
let firstPos = [], wins = { a: 0, b: 0, none: 0 };
for (let g = 0; g < N; g++) {
  const ang = (g / N) * Math.PI * 2, cross = [Math.cos(ang), Math.sin(ang) * 0.3, Math.sin(ang)];
  const crossN = S.norm(S.sub(cross, S.scl([0, 0, -1], S.dot(cross, [0, 0, -1]))));
  let ships = [S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, -40], [0, 1, 0], { id: 'a1', team: 'a', type: 'fighter', name: 'A1' }),
    S.makeShip([0, 0, -1500], crossN, S.scl(crossN, 150), [0, 1, 0], { id: 'b1', team: 'b', type: 'fighter', name: 'B1' })];
  let world = { ships, bullets: [] };
  const last = { a1: { ...S.neutralControls(), main: 0.3 }, b1: { ...S.neutralControls(), main: 0.3 } }, mem = { a1: {}, b1: {} }, tg = {};
  let fp = null, t;
  for (t = 1; t <= 20; t++) {
    const [a, b] = ['a1', 'b1'].map((id) => world.ships.find((s) => s.id === id));
    if (a.hp <= 0 || b.hp <= 0) break;
    const ra = X(a, [b], [], last, { targetId: tg.a1, rngKey: `d${g}:${t}:a1`, mem: mem.a1 });
    const rb = v1(b, [a], [], last, { targetId: tg.b1, rngKey: `d${g}:${t}:b1`, mem: mem.b1 });
    const out = S.resolveTurn(world, { a1: ra.cmd, b1: rb.cmd }); world = out.world; last.a1 = ra.cmd; last.b1 = rb.cmd;
    const [A, B] = ['a1', 'b1'].map((id) => world.ships.find((s) => s.id === id));
    const to = S.sub(B.pos, A.pos), d = S.len(to), u = S.scl(to, 1 / d), rv = S.sub(B.vel, A.vel);
    const closing = -S.dot(rv, u), crossing = S.len(S.sub(rv, S.scl(u, S.dot(rv, u))));
    const L = S.leadPoint(A, B), aimErr = deg(S.fwdOf(A.q), L ? L.dir : u);
    if (fp == null && d < 700 && aimErr < 3) fp = t;
    const hits = out.events.filter((e) => e.type === 'hit').map((e) => `${e.by}>${e.on}`).join(',');
    if (TRACE && g === +(process.env.TRACEG ?? 0)) console.log(`t${String(t).padStart(2)} range ${d.toFixed(0).padStart(5)} closing ${closing.toFixed(0).padStart(4)} crossing ${crossing.toFixed(0).padStart(4)} a-speed ${S.len(A.vel).toFixed(0).padStart(4)} aim ${aimErr.toFixed(1).padStart(5)} a:${(ra.mode ?? '-').padEnd(10)} ctl m${ra.cmd.main.toFixed(1)} r${ra.cmd.retro.toFixed(1)} s${ra.cmd.strafe.toFixed(1)} v${ra.cmd.vert.toFixed(1)} ${hits}`);
  }
  const [A, B] = ['a1', 'b1'].map((id) => world.ships.find((s) => s.id === id));
  if (A.hp > 0 && B.hp <= 0) wins.a++; else if (B.hp > 0 && A.hp <= 0) wins.b++; else wins.none++;
  firstPos.push(fp);
}
const got = firstPos.filter((x) => x != null);
console.log(`pilot ${process.argv[2] ?? 'ai_zerog.js'}: firing position reached in ${got.length}/${N} drills, mean turn ${(got.reduce((a, b) => a + b, 0) / Math.max(1, got.length)).toFixed(1)}; wins ${wins.a}, losses ${wins.b}, unresolved ${wins.none} (20 turns)`);
