// Headless match runner: plays one whole match with an AI planner on each side, the same turn loop as the game
// (main.js commitTurn / endReplay): everyone assumes everyone else repeats last turn's controls (starting from
// main 0.3, as newGame sets), bombers that get within 200 m of their exit escape, the objective is checked after
// every turn. No DOM, so it runs in Node (the harness) as well as the browser.
//
// planners: { a: planShipFn, b: planShipFn } with the signature of ai.js planShip. Each AI plan gets
// rngKey = `${seed}:${turn}:${shipId}`, the same key the game uses, so a seed replays exactly.
//
// Returns { winner: 'a' | 'b' | 'draw', done, turns, title, status, approach, rocks, metrics: { a: {...}, b: {...} } }.
// Metrics per team (definitions in METRICS below) come from the resolved turns, not from what the AI intended.
import * as S from './sim.js';
import { buildMatch, arrivals, pendingWaves } from './spawn.js';
import { evaluate } from './objectives.js';

const ESCAPE_RADIUS = 200;        // main.js
const CONE_DEG = 5, CONE_RANGE = 1000; // "in his guns": within 5 deg of a hostile fighter's nose and 1000 m
const SAMPLE_EVERY = 5;           // frames between exposure samples (0.1 s)

export const METRICS = {
  shots: 'trigger pulls by this team\'s fighters (a shotgun blast is one pull)',
  hits: 'rounds from this team\'s fighters that struck a ship',
  hitsFlak: 'flak bursts by this team\'s turrets that damaged a ship',
  damage: 'hull points this team did (all weapons)',
  kills: 'enemy ships destroyed by this team',
  firstShotTurn: 'first turn a fighter of this team pulled the trigger (null = never)',
  firstHitTurn: 'first turn this team hit anything (null = never)',
  exposedS: 'ship-seconds this team\'s fighters spent inside a hostile fighter\'s gun cone (5 deg, 1000 m)',
  mutualS: 'ship-seconds where that hostile was also inside our gun cone (jousting)',
  meanRange: 'mean distance from each of this team\'s fighters to its nearest hostile (m)',
  rockImpacts: 'times this team\'s ships hit a rock',
  joustKills: 'kills by this team where the victim had the killer within 10 deg of its own nose',
  hitRanges: 'range (m) of every gun hit by the fighters of this team, shooter to target at the hit frame',
  focus: 'mean over turns of the most fighters of this team on one target (dogpiling)',
  modes: 'pilot-mode turns by this team (planners that report a mode)',
  predErr: 'mean metres between where opponents assumed this team\'s ships would end the turn (repeat last controls) and where they did end',
};

const isBomber = (s) => S.defOf(s).role === 'bomber';
const angDeg = (a, b) => Math.acos(Math.max(-1, Math.min(1, S.dot(a, b)))) * 180 / Math.PI;

function emptyMetrics() {
  return { shots: 0, hits: 0, hitsFlak: 0, damage: 0, kills: 0, firstShotTurn: null, firstHitTurn: null, exposedS: 0, mutualS: 0,
    rangeSum: 0, rangeN: 0, rockImpacts: 0, joustKills: 0, predErrSum: 0, predErrN: 0, modes: {}, focusSum: 0, focusN: 0, hitRanges: [] };
}

export function runMatch({ scenario, seed, rocks = true, map, approach = 'random', distance = 'medium', planners, maxTurns = 45, onTurn, pilots = false }) {
  // pilots: give AI ships the scenario's per-ship pilot skill (scenario.pilots); off by default so harness A/B runs stay as before
  const m = buildMatch(scenario, { approach, distance, seed, rocks, map });
  S.setRocks(m.rocks);
  let world = { ships: m.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name ?? e.id.toUpperCase(), kicks: e.kicks })), bullets: [] };
  const exits = Object.fromEntries(m.ships.filter((e) => e.exit).map((e) => [e.id, e.exit]));
  const escaped = [], last = {}, targets = {}, mem = {};
  for (const s of world.ships) last[s.id] = { ...S.neutralControls(), main: 0.3 };
  const team = Object.fromEntries(m.ships.map((e) => [e.id, e.side]));
  const M = { a: emptyMetrics(), b: emptyMetrics() };
  let res = null, turn;
  for (turn = 1; turn <= maxTurns; turn++) {
    for (const e of arrivals(m, turn, world.ships)) { // reinforcements (spawn.js)
      world.ships.push(S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name, kicks: e.kicks }));
      team[e.id] = e.side; last[e.id] = { ...S.neutralControls(), main: 0.3 };
    }
    const live = (tm) => world.ships.filter((s) => s.team === tm && s.hp > 0);
    const cmds = {};
    for (const me of live('a').concat(live('b'))) {
      const foe = me.team === 'a' ? 'b' : 'a';
      const r = planners[me.team](me, live(foe), live(me.team).filter((f) => f.id !== me.id), last,
        { targetId: targets[me.id], exit: exits[me.id], rngKey: `${seed}:${turn}:${me.id}`, mem: (mem[me.id] ??= {}), sideMem: (mem['side:' + me.team] ??= {}), zg: pilots ? scenario.pilots?.[me.id] : undefined });
      cmds[me.id] = r.cmd; targets[me.id] = r.targetId;
      if (r.mode) M[me.team].modes[r.mode] = (M[me.team].modes[r.mode] ?? 0) + 1;
    }
    for (const tm of ['a', 'b']) {
      const c = {};
      for (const s of live(tm)) if (!isBomber(s) && targets[s.id]) c[targets[s.id]] = (c[targets[s.id]] ?? 0) + 1;
      const mx = Math.max(0, ...Object.values(c));
      if (mx) { M[tm].focusSum += mx; M[tm].focusN++; }
    }
    // what the opponents assumed: every ship repeats last turn's controls
    const assumedEnd = {};
    for (const s of world.ships) if (s.hp > 0) assumedEnd[s.id] = S.predict(s, last[s.id])[S.FRAMES_PER_TURN].pos;
    const scBefore = Object.fromEntries(world.ships.map((s) => [s.id, s.sc ?? 0]));
    const out = S.resolveTurn(world, cmds);
    measureTurn(M, out, team, turn, scBefore, assumedEnd);
    onTurn?.(out, turn, { world, cmds }); // extra measurements (checks/map_stats.mjs); world = this turn's start
    world = out.world;
    for (const [id, o] of Object.entries(cmds)) last[id] = S.lastCmd(o); // a multi-part order repeats its last part
    for (const sh of [...world.ships]) {
      if (sh.hp > 0 && exits[sh.id] && S.len(S.sub(sh.pos, exits[sh.id])) <= ESCAPE_RADIUS) { escaped.push(sh); world.ships = world.ships.filter((x) => x.id !== sh.id); }
    }
    res = evaluate(scenario.objective, world.ships, escaped, m.ships, pendingWaves(m));
    if (res.done) break;
  }
  const turns = Math.min(turn, maxTurns);
  let winner = 'draw';
  if (res.done) {
    const bothGone = scenario.objective === 'attrition' && !world.ships.some((s) => s.hp > 0);
    winner = bothGone ? 'draw' : res.win ? 'a' : 'b';
  }
  return { winner, waves: m.waves, waveIn: m.waveIn ?? {}, done: res.done, turns, title: res.done ? res.title : 'UNFINISHED', status: res.status, approach: m.approach, rocks: m.rocks.length, metrics: finish(M) };
}

function measureTurn(M, out, team, turn, scBefore, assumedEnd) {
  const { hist, events, world } = out;
  // shots: trigger pulls by fighters this turn
  for (const s of world.ships) {
    if (isBomber(s)) continue;
    const d = (s.sc ?? 0) - (scBefore[s.id] ?? 0);
    if (d > 0) { M[s.team].shots += d; if (M[s.team].firstShotTurn == null) M[s.team].firstShotTurn = turn; }
  }
  // hits, damage, kills, rock impacts
  const hpNow = {};
  for (const s of hist[0].ships) hpNow[s.id] = s.hp;
  const byId = (frame, id) => hist[Math.min(frame, hist.length - 1)].ships.find((x) => x.id === id);
  for (const e of events) {
    if (e.type === 'rock') { M[team[e.on]].rockImpacts++; continue; }
    if (e.type !== 'hit') continue;
    const tm = team[e.by]; if (!tm) continue;
    const shooter = byId(0, e.by);
    if (e.flak) M[tm].hitsFlak++; else if (shooter && !isBomber(shooter)) {
      M[tm].hits++;
      const a = byId(e.frame, e.by), b = byId(e.frame, e.on);
      if (a && b) M[tm].hitRanges.push(Math.round(S.len(S.sub(b.pos, a.pos))));
    }
    M[tm].damage += e.damage;
    if (M[tm].firstHitTurn == null) M[tm].firstHitTurn = turn;
    const before = hpNow[e.on]; hpNow[e.on] = before - e.damage;
    if (before > 0 && hpNow[e.on] <= 0) {
      M[tm].kills++;
      const v = byId(e.frame, e.on), k = byId(e.frame, e.by);
      if (v && k && angDeg(S.fwdOf(v.q), S.norm(S.sub(k.pos, v.pos))) < 10) M[tm].joustKills++;
    }
  }
  // exposure and range, sampled every SAMPLE_EVERY frames
  const dt = S.SCRAMBLE.DT * SAMPLE_EVERY;
  for (let f = SAMPLE_EVERY; f < hist.length; f += SAMPLE_EVERY) {
    const ships = hist[f].ships.filter((s) => s.hp > 0);
    for (const me of ships) {
      if (isBomber(me)) continue;
      const hostiles = ships.filter((h) => h.team !== me.team);
      if (!hostiles.length) continue;
      let nearest = Infinity, exposed = false, mutual = false;
      for (const h of hostiles) {
        const toMe = S.sub(me.pos, h.pos), d = S.len(toMe);
        nearest = Math.min(nearest, d);
        if (isBomber(h) || d > CONE_RANGE) continue;
        if (angDeg(S.fwdOf(h.q), S.scl(toMe, 1 / d)) < CONE_DEG) {
          exposed = true;
          if (angDeg(S.fwdOf(me.q), S.scl(toMe, -1 / d)) < CONE_DEG) mutual = true;
        }
      }
      M[me.team].rangeSum += nearest; M[me.team].rangeN++;
      if (exposed) M[me.team].exposedS += dt;
      if (mutual) M[me.team].mutualS += dt;
    }
  }
  // prediction error of the "repeat last controls" guess, for ships alive at the end of the turn
  for (const s of world.ships) {
    if (s.hp <= 0 || !assumedEnd[s.id]) continue;
    M[s.team].predErrSum += S.len(S.sub(s.pos, assumedEnd[s.id])); M[s.team].predErrN++;
  }
}

function finish(M) {
  const o = {};
  for (const [tm, x] of Object.entries(M)) {
    o[tm] = { shots: x.shots, hits: x.hits, hitsFlak: x.hitsFlak, damage: +x.damage.toFixed(2), kills: x.kills,
      firstShotTurn: x.firstShotTurn, firstHitTurn: x.firstHitTurn, exposedS: +x.exposedS.toFixed(1), mutualS: +x.mutualS.toFixed(1),
      meanRange: x.rangeN ? Math.round(x.rangeSum / x.rangeN) : null, rockImpacts: x.rockImpacts, joustKills: x.joustKills,
      predErr: x.predErrN ? +(x.predErrSum / x.predErrN).toFixed(1) : null, modes: x.modes, focus: x.focusN ? +(x.focusSum / x.focusN).toFixed(2) : null, hitRanges: x.hitRanges };
  }
  return o;
}
