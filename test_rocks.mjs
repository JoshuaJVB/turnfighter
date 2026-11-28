// Asteroid checks: bounce + damage, ghost still exact with rocks, rounds blocked, turret won't fire through rock.
import * as S from './sim.js';
const f = (x, n = 2) => x.toFixed(n);
const mk = (id, team, type, pos, fwd, vel) => S.makeShip(pos, fwd, vel, undefined, { id, team, type });
// 1. head-on into a 40 m rock at 50 m/s
S.setRocks([{ pos: [0, 0, -300], r: 40 }]);
{
  const r = S.resolveTurn({ ships: [mk('a', 'a', 'fighter', [0, 0, 0], [0, 0, -1], [0, 0, -50])], bullets: [] }, {});
  const r2 = S.resolveTurn(r.world, {}), r3 = S.resolveTurn(r2.world, {}); const ev = [...r.events, ...r2.events, ...r3.events].filter((e) => e.type === 'rock');
  const s = r3.world.ships[0];
  console.log(`head-on 50 m/s: ${ev.length} impact, damage ${f(ev[0]?.damage ?? 0)} (expect 1 + 50/30 = 2.67), hp after ${f(s.hp)}, velocity after ${s.vel.map((x) => f(x, 1)).join(',')} (expect +15 back), gap to rock surface ${f(S.len(S.sub(s.pos, [0, 0, -300])) - 40 - 7, 1)} m (>= 0)`);
}
// 2. glancing: path passes 42.5 m from the centre (contact at 47 m = rock 40 + ship 7), drifting in at 3 m/s
{
  const r = S.resolveTurn({ ships: [mk('a', 'a', 'fighter', [-50, 0, -150], [0, 0, -1], [3, 0, -60])], bullets: [] }, {});
  const r2 = S.resolveTurn(r.world, {}); const ev = [...r.events, ...r2.events].filter((e) => e.type === 'rock');
  console.log(`glancing: ${ev.length} impact(s), damage ${ev.map((e) => f(e.damage)).join(', ')}, speed kept ${f(S.len(r2.world.ships[0].vel), 1)} m/s of 60.8`);
}
// 3. ghost vs real, flying a curving path past / into the rock
{
  const a = mk('a', 'a', 'fighter', [0, 30, 0], [0, 0, -1], [0, 0, -25]), cmd = { ...S.neutralControls(), main: 0.1, pitch: -0.15, yaw: 0.05 };
  let world = { ships: [a], bullets: [] }, maxGap = 0, hits = 0;
  for (let t = 0; t < 4; t++) { const g = S.predict(world.ships[0], cmd); const r = S.resolveTurn(world, { a: cmd }); hits += r.events.filter((e) => e.type === 'rock').length; const alive = r.world.ships[0].hp > 0; if (alive) maxGap = Math.max(maxGap, S.len(S.sub(g.at(-1).pos, r.world.ships[0].pos))); console.log(`  turn ${t + 1}: ghost hp ${f(g.at(-1).hp)}, real hp ${f(r.world.ships[0].hp)}, gap ${f(S.len(S.sub(g.at(-1).pos, r.world.ships[0].pos)))} m${alive ? '' : ' (ship destroyed: dead ships stop flying their orders)'}`); world = r.world; if (!alive) break; }
  console.log(`ghost vs real with a rock in the way: max gap while alive ${maxGap} m, rock impacts ${hits}`);
}
// 4. rounds: shooter fires at a target behind the rock, then with the rock removed
for (const rocks of [[{ pos: [0, 0, -300], r: 40 }], []]) {
  S.setRocks(rocks);
  const r = S.resolveTurn({ ships: [mk('s', 'a', 'fighter', [0, 0, 0], [0, 0, -1], [0, 0, 0]), mk('t', 'b', 'fighter', [0, 0, -600], [0, 0, -1], [0, 0, 0])], bullets: [] }, { s: { ...S.neutralControls(), fire: true } });
  console.log(`gun at a target behind ${rocks.length ? 'a rock' : 'NO rock'}: hits ${r.events.filter((e) => e.type === 'hit').length}, rounds stopped by rock ${r.events.filter((e) => e.type === 'rockhit').length}`);
}
// 5. turret line of sight: bomber tail turret, target straight behind, rock between
S.SHIPS.tt = { ...S.SHIPS.bomber };
for (const rocks of [[{ pos: [0, 0, 300], r: 40 }], []]) {
  S.setRocks(rocks);
  const b = mk('b', 'b', 'bomber', [0, 0, 0], [0, 0, -1], [0, 0, 0]), x = mk('x', 'a', 'fighter', [0, 0, 600], [0, 0, -1], [0, 0, 0]);
  let w = { ships: [b, x], bullets: [] }, shells = 0;
  for (let t = 0; t < 3; t++) { const before = w.ships[0].sc; const r = S.resolveTurn(w, {}); shells += r.world.ships[0].sc - before; w = r.world; }
  console.log(`bomber turrets, target straight behind ${rocks.length ? 'a rock' : 'with NO rock'}: shells fired ${shells}`);
}
// 6. determinism with rocks
S.setRocks([{ pos: [0, 0, -300], r: 40 }]);
{
  const build = () => ({ ships: [mk('a', 'a', 'fighter', [0, 0, 0], [0, 0, -1], [0, 0, -50]), mk('t', 'b', 'fighter', [0, 0, -600], [0, 0, 1], [0, 0, 0])], bullets: [] });
  const c = { a: { ...S.neutralControls(), fire: true } };
  const r1 = S.resolveTurn(build(), c), r2 = S.resolveTurn(build(), c);
  console.log(`determinism with rocks: identical = ${JSON.stringify(r1.hist) === JSON.stringify(r2.hist) && JSON.stringify(r1.events) === JSON.stringify(r2.events)}`);
}
S.setRocks([]);
