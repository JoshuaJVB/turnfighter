// Step 2 checks: shotgun cone, flak falloff + fuse, turret slew / arc limits, determinism, ghost still exact.
import * as S from './sim.js';
const W = S.WEAPONS, f = (x, n = 2) => x.toFixed(n);
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, S.dot(S.norm(a), S.norm(b))))) * 180 / Math.PI;
// a test ship type: Scramble's third bomber turret (10 / 5 deg/s, +-45 az, 0..30 el, fires under 1 deg) on the tail
S.SHIPS.testTurret = { ...S.SHIPS.fighter, mounts: [{ weapon: 'flak', type: 'turret', at: [0, 2, 6], facing: [0, 0, 1], up: [0, 1, 0],
  azMin: -45, azMax: 45, elMin: 0, elMax: 30, azRate: 10, elRate: 5, fireError: 1 }] };
S.SHIPS.testShotgun = { ...S.SHIPS.fighter, mounts: [{ weapon: 'shotgun', type: 'fixed', at: [0, 0, -8] }] };
const mk = (id, team, type, pos, fwd, vel) => S.makeShip(pos, fwd, vel, undefined, { id, team, type });

// 1. Shotgun: one trigger pull from a ship at rest, look at the pellets on frame 1
{
  const a = mk('sg', 'a', 'testShotgun', [0, 0, 0], [0, 0, -1], [0, 0, 0]);
  const r = S.resolveTurn({ ships: [a], bullets: [] }, { sg: { ...S.neutralControls(), fire: true } });
  const pel = r.hist[1].bullets.filter((b) => b.weapon === 'shotgun');
  const angs = pel.map((b) => deg(b.vel, [0, 0, -1]));
  console.log(`shotgun: ${pel.length} pellets per pull (data ${W.shotgun.pellets}); angle off the nose max ${f(Math.max(...angs))} deg, mean ${f(angs.reduce((x, y) => x + y) / angs.length)} deg (cone half-angle ${W.shotgun.cone}); shots in one 2.3 s turn: ${r.hist.at(-1).ships[0].sc} (rate ${W.shotgun.rate}/s)`);
}
// 2. Flak falloff
console.log('flak damage at 0 / 15 / 30 / 45 / 60 / 75 m from the burst: ' + [0, 15, 30, 45, 60, 75].map((d) => f(S.flakDamage(W.flak, d))).join(' / '));
// 3. Turret: target flies across behind the turret ship; log slew, arc and trigger behaviour
{
  const gunner = mk('t', 'b', 'testTurret', [0, 0, 0], [0, 0, -1], [0, 0, 0]);
  const target = mk('x', 'a', 'fighter', [-300, 60, 500], [1, 0, 0], [120, 0, 0]); // crosses the tail arc left -> right
  let world = { ships: [gunner, target], bullets: [] };
  let maxDaz = 0, maxDel = 0, outOfArc = 0, prev = gunner.ta[0], bursts = 0, hits = 0, firedOutside = 0;
  for (let t = 0; t < 4; t++) {
    const r = S.resolveTurn(world, {});
    for (let i = 1; i < r.hist.length; i++) {
      const ta = r.hist[i].ships[0].ta[0];
      maxDaz = Math.max(maxDaz, Math.abs(ta[0] - prev[0]) / S.SCRAMBLE.DT); maxDel = Math.max(maxDel, Math.abs(ta[1] - prev[1]) / S.SCRAMBLE.DT);
      if (ta[0] < -45 - 1e-9 || ta[0] > 45 + 1e-9 || ta[1] < -1e-9 || ta[1] > 30 + 1e-9) outOfArc++;
      prev = ta;
    }
    bursts += r.events.filter((e) => e.type === 'burst').length; hits += r.events.filter((e) => e.type === 'hit').length;
    world = r.world;
  }
  console.log(`turret: fastest slew az ${f(maxDaz)} deg/s (limit 10), el ${f(maxDel)} deg/s (limit 5); frames outside its arcs: ${outOfArc}; flak bursts ${bursts}, damage events ${hits}, target hp ${f(world.ships[1].hp)}`);
}
// 4. Determinism: the same turn resolved twice must match exactly
{
  const build = () => ({ ships: [mk('sg', 'a', 'testShotgun', [0, 0, 0], [0, 0, -1], [0, 0, -40]), mk('t', 'b', 'testTurret', [30, 10, -400], [0, 0, -1], [0, 0, -20])], bullets: [] });
  const c = { sg: { ...S.neutralControls(), fire: true, main: 0.5 } };
  const r1 = S.resolveTurn(build(), c), r2 = S.resolveTurn(build(), c);
  console.log(`determinism: two runs identical = ${JSON.stringify(r1.hist) === JSON.stringify(r2.hist) && JSON.stringify(r1.events) === JSON.stringify(r2.events)}; events ${r1.events.length}`);
}
// 5. Ghost: a turret ship's predicted path vs the real turn (weapons must not move ships)
{
  const t = mk('t', 'b', 'testTurret', [0, 0, 0], [0, 0, -1], [0, 0, -30]), x = mk('x', 'a', 'fighter', [0, 50, 400], [0, 0, -1], [0, 0, -30]);
  const cmd = { ...S.neutralControls(), main: 0.4, pitch: 0.3, roll: 0.2 };
  const ghost = S.predict(t, cmd), r = S.resolveTurn({ ships: [t, x], bullets: [] }, { t: cmd });
  console.log(`ghost vs real for a turret ship that fired: gap ${S.len(S.sub(ghost.at(-1).pos, r.world.ships[0].pos))} m, bursts ${r.events.filter((e) => e.type === 'burst').length}`);
}
// 3b. Turret vs an easy target: sitting in its arc, drifting slowly. It should slew on, fire, and do damage.
{
  const gunner = mk('t', 'b', 'testTurret', [0, 0, 0], [0, 0, -1], [0, 0, 0]);
  const target = mk('x', 'a', 'fighter', [120, 150, 600], [0, 0, 1], [-10, 0, 15]);
  let world = { ships: [gunner, target], bullets: [] }, bursts = 0, dmg = 0, firstFireFrame = null;
  for (let t = 0; t < 3; t++) {
    const r = S.resolveTurn(world, {});
    for (const e of r.events) { if (e.type === 'burst') { bursts++; if (firstFireFrame === null) firstFireFrame = t * S.FRAMES_PER_TURN + e.frame; } if (e.type === 'hit') dmg += e.damage; }
    world = r.world;
  }
  const ta = world.ships[0].ta[0];
  console.log(`turret vs slow target in arc: ${bursts} bursts, ${f(dmg)} damage done over 3 turns (target hp ${f(world.ships[1].hp)}); first burst at ${f(firstFireFrame * S.SCRAMBLE.DT, 1)} s; turret now az ${f(ta[0], 1)} el ${f(ta[1], 1)}`);
}
// 4b. Determinism with hits in it: shotgun fighter close behind a target
{
  const build = () => ({ ships: [mk('sg', 'a', 'testShotgun', [0, 0, 0], [0, 0, -1], [0, 0, -40]), mk('v', 'b', 'fighter', [5, 3, -250], [0, 0, -1], [0, 0, -30])], bullets: [] });
  const c = { sg: { ...S.neutralControls(), fire: true } };
  const r1 = S.resolveTurn(build(), c), r2 = S.resolveTurn(build(), c);
  const dmg = r1.events.reduce((a, e) => a + (e.damage ?? 0), 0);
  console.log(`determinism with hits: identical = ${JSON.stringify(r1.hist) === JSON.stringify(r2.hist) && JSON.stringify(r1.events) === JSON.stringify(r2.events)}; pellet hits ${r1.events.length}, damage ${f(dmg)}, target hp ${f(r1.world.ships[1].hp)}`);
}
// 6. Shotgun falloff from spread alone: average pellets (of 12) hitting a still fighter dead ahead, 40 pulls each range
{
  const out = [];
  for (const d of [100, 250, 400, 600, 800, 1200]) {
    let hits = 0;
    for (let k = 0; k < 40; k++) {
      const sg = mk('sg' + k, 'a', 'testShotgun', [0, 0, 0], [0, 0, -1], [0, 0, 0]);
      const v = mk('v', 'b', 'fighter', [0, 0, -d], [0, 0, -1], [0, 0, 0]);
      v.hp = 1e9; // don't let it die mid-test
      // one pull: fire on frame 1 only, then let the pellets fly 3 s
      let w = { ships: [sg, v], bullets: [] };
      let r = S.resolveTurn(w, { [sg.id]: { ...S.neutralControls(), fire: true } });
      hits += r.events.filter((e) => e.type === 'hit').length;
      const firstPull = r.events.length; // pellets from later pulls in that same turn also counted; normalise below
      const pulls = r.world.ships[0].sc;
      w = r.world; r = S.resolveTurn(w, {}); hits += r.events.filter((e) => e.type === 'hit').length;
      out.pulls = (out.pulls ?? 0) + pulls;
    }
    out.push(`${d} m: ${(hits / out.pulls).toFixed(2)}`); out.pulls = 0;
  }
  console.log('shotgun pellets hitting per pull (of 12), spread only: ' + out.join(' | '));
}
