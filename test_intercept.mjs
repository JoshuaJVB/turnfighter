// Step 3 checks on the intercept test scenario, AI on both sides.
import * as S from './sim.js';
import { planShip } from './ai.js';
import { SCENARIOS } from './data/scenarios.js';
import { buildMatch } from './spawn.js';
// fixed setup so runs are comparable: crossing approach, medium distance, seed 'check'
const MATCH = buildMatch(SCENARIOS.intercept, { approach: 'crossing', seed: 'check' });
const sc = SCENARIOS.intercept, f = (x, n = 1) => x.toFixed(n);
const exits = Object.fromEntries(MATCH.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
const build = () => ({ ships: MATCH.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.id })), bullets: [] });
const azEl = (s, m, p) => { // same maths as sim.js turretAzEl
  const q = S.qmul(s.q, S.qLookRotation(m.facing, m.up)), inv = [-q[0], -q[1], -q[2], q[3]];
  const d = S.qrot(inv, S.sub(p, S.add(s.pos, S.qrot(s.q, m.at))));
  return [Math.atan2(d[0], -d[2]) * 180 / Math.PI, Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI];
};
function run(label, playerFights, turns = 30) {
  let world = build(); const last = {}, tg = {}; const escaped = []; let shells = 0, outside = 0, flakDmg = { a: 0 }, sgHits = 0, sgDmg = 0;
  for (let t = 0; t < turns; t++) {
    const cmds = {};
    const live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0);
    for (const me of world.ships.filter((s) => s.hp > 0)) {
      if (me.team === 'a' && !playerFights) { cmds[me.id] = { ...S.neutralControls(), main: 0.2 }; continue; } // player just flies off
      const r = planShip(me, live(me.team === 'a' ? 'b' : 'a'), live(me.team).filter((x) => x.id !== me.id), last, { targetId: tg[me.id], exit: exits[me.id] });
      cmds[me.id] = r.cmd; tg[me.id] = r.targetId;
    }
    const r = S.resolveTurn(world, cmds);
    // every new flak shell: was its turret's target inside that turret's arcs (+ fire tolerance)?
    for (let i = 1; i < r.hist.length; i++) {
      const prevCount = {}; for (const b of r.hist[i - 1].bullets) if (b.kind === 'flak') prevCount[b.owner] = (prevCount[b.owner] ?? 0) + 1;
      const nowCount = {}; for (const b of r.hist[i].bullets) if (b.kind === 'flak') nowCount[b.owner] = (nowCount[b.owner] ?? 0) + 1;
      for (const [owner, n] of Object.entries(nowCount)) if (n > (prevCount[owner] ?? 0)) {
        shells++;
        const s = r.hist[i].ships.find((x) => x.id === owner), d = S.defOf(s);
        const foes = r.hist[i - 1].ships.filter((x) => x.team !== s.team && x.hp > 0);
        // a shell left one of the turrets: check that SOME turret had a foe inside its arcs (+ its fire tolerance)
        const ok = d.mounts.some((m) => m.type === 'turret' && foes.some((fo) => { const [az, el] = azEl(s, m, fo.pos); return az >= m.azMin - m.fireError && az <= m.azMax + m.fireError && el >= m.elMin - m.fireError && el <= m.elMax + m.fireError; }));
        if (!ok) outside++;
      }
    }
    for (const e of r.events) if (e.type === 'hit') { if (e.flak && e.on.startsWith('a')) flakDmg.a += e.damage; if (e.by === 'a1' && !e.flak) { sgHits++; sgDmg += e.damage; } }
    world = r.world; Object.assign(last, cmds);
    for (const s of [...world.ships]) if (s.hp > 0 && exits[s.id] && S.len(S.sub(s.pos, exits[s.id])) <= 200) { escaped.push(`${s.id}@t${t + 1}`); world.ships = world.ships.filter((x) => x.id !== s.id); }
    if (!world.ships.some((s) => s.team === 'a' && s.hp > 0) || !world.ships.some((s) => s.team === 'b' && s.hp > 0)) break;
  }
  const hp = world.ships.map((s) => `${s.id}:${f(Math.max(0, s.hp))}`).join(' ');
  console.log(`${label}: escaped [${escaped.join(', ')}] | flak shells ${shells}, fired with no foe inside any turret arc: ${outside} | flak damage on your ships ${f(flakDmg.a, 2)} | A1 shotgun pellet hits ${sgHits} (${f(sgDmg, 2)} dmg) | end hp ${hp}`);
}
run('player flies off (bombers unopposed)', false);
run('AI flies your side too', true);
