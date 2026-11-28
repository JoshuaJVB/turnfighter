// ---------------- game state ----------------
// world.ships: team 'a' = yours, team 'b' = enemy. cmds: your orders per ship. sel: selected ship id.
let world, cmds, cmd, lastCmds, targets, aiTargets, sel, turn, phase, lastResult, replay, plan, plans, projs, gameOver;
const shipById = (id) => world.ships.find((s) => s.id === id);
const alive = (team) => world.ships.filter((s) => s.team === team && s.hp > 0);
const selShip = () => shipById(sel);
function targetShip(id = sel) {
  const me = shipById(id); if (!me) return null;
  let t = shipById(targets[id]);
  if (!t || t.hp <= 0) { // default: nearest live enemy
    const foes = alive('b'); if (!foes.length) return null;
    t = foes.reduce((x, y) => (S.len(S.sub(x.pos, me.pos)) < S.len(S.sub(y.pos, me.pos)) ? x : y));
    targets[id] = t.id;
  }
  return t;
}
function newGame() {
  clearViews();
  const mk = (id, team, pos, fwd, vel) => S.makeShip(pos, fwd, vel, undefined, { id, team, name: id.toUpperCase() });
  world = { ships: [
    mk('a1', 'a', [0, 0, 0], [0, 0, -1], [0, 0, -40]), mk('a2', 'a', [-80, 0, 40], [0, 0, -1], [0, 0, -40]), mk('a3', 'a', [80, 0, 40], [0, 0, -1], [0, 0, -40]),
    mk('b1', 'b', [100, 120, -1100], [0, 0, 1], [0, 0, 30]), mk('b2', 'b', [20, 120, -1180], [0, 0, 1], [0, 0, 30]), mk('b3', 'b', [180, 120, -1180], [0, 0, 1], [0, 0, 30]),
  ], bullets: [] };
  world.ships.forEach(makeView);
  cmds = {}; lastCmds = {}; targets = {}; aiTargets = {};
  for (const s of world.ships) { lastCmds[s.id] = { ...S.neutralControls(), main: 0.3 }; if (s.team === 'a') cmds[s.id] = { ...lastCmds[s.id] }; }
  turn = 1; phase = 'planning'; lastResult = null; replay = null; gameOver = null; plan = null;
  document.getElementById('banner').style.display = 'none';
  select('a1', true);
  placeShips(world.ships);
}
function select(id, snap = false) {
  const s = shipById(id); if (!s || s.team !== 'a' || s.hp <= 0) return;
  sel = id; cmd = cmds[id];
  if (snap) cam.snapQ = true;
  syncControls(); if (phase === 'planning') recomputePlan(); buildRoster();
}
function cycleSelection(dir = 1) {
  const mine = alive('a'); if (!mine.length) return;
  const i = mine.findIndex((s) => s.id === sel);
  select(mine[(i + dir + mine.length) % mine.length].id);
}

// recompute ghosts: the SAME sim the turn will run. Every one of your ships, plus every enemy "if it holds course".
function recomputePlan() {
  plans = {}; projs = {};
  for (const s of world.ships) {
    if (s.hp <= 0) continue;
    if (s.team === 'a') plans[s.id] = S.predict(s, cmds[s.id]);
    else projs[s.id] = S.predict(s, lastCmds[s.id]);
  }
  const ghost = plans[sel];
  if (!ghost) { plan = null; drawPlans(); return; }
  const tgt = targetShip(), foeProj = tgt ? projs[tgt.id] : null;
  const g = ghost[ghost.length - 1], fg = foeProj ? foeProj[foeProj.length - 1] : null;
  let winStart = null, winEnd = null, minErr = 180;
  if (foeProj) for (let i = 0; i < ghost.length; i++) {
    const L = S.leadPoint(ghost[i], foeProj[i]);
    if (!L) continue;
    const err = Math.acos(Math.max(-1, Math.min(1, S.dot(S.fwdOf(ghost[i].q), L.dir)))) * 180 / Math.PI;
    minErr = Math.min(minErr, err);
    if (err < 2.5) { if (winStart === null) winStart = i; winEnd = i; }
  }
  plan = { ghost, foeProj, g, fg, winStart, winEnd, minErr, movingIndex: plan?.movingIndex ?? 0 };
  drawPlans();
}
function drawPlans() {
  const tgt = targetShip();
  const show = phase === 'planning' && !gameOver;
  for (const s of world.ships) {
    const vw = views[s.id], path = s.team === 'a' ? plans[s.id] : projs[s.id];
    if (!path || s.hp <= 0) { vw.rib.visible = vw.ghost.visible = false; continue; }
    vw.rib.visible = vw.ghost.visible = show;
    const isSel = s.id === sel, isTgt = tgt && s.id === tgt.id;
    if (s.team === 'a') setRibbon(vw.rib, path, isSel ? 6 : 4, PAL.you.proj, isSel ? PAL.you.projA : 0.22);
    else setRibbon(vw.rib, path, isTgt ? 5 : 3.5, PAL.foe.proj, isTgt ? 0.45 : 0.2);
    placeMesh(vw.ghost, path[path.length - 1]);
    vw.ghost.traverse((o) => { if (o.material) o.material.opacity = isSel || isTgt ? 0.45 : 0.18; });
  }
  youMoving.visible = coastLine.visible = stickGhost.visible = show && !!plan;
  foeCoastLine.visible = stickFoeGhost.visible = show && !!plan?.fg;
  if (!plan) return;
  setLine(coastLine, [plan.g.pos, S.add(plan.g.pos, S.scl(plan.g.vel, S.SCRAMBLE.TURN_SIM_TIME))]);
  setStick(stickGhost, plan.g.pos);
  if (plan.fg) { setLine(foeCoastLine, [plan.fg.pos, S.add(plan.fg.pos, S.scl(plan.fg.vel, S.SCRAMBLE.TURN_SIM_TIME))]); setStick(stickFoeGhost, plan.fg.pos); }
}
function setPlanVisible(on) {
  if (!on) {
    for (const o of [youMoving, coastLine, foeCoastLine, stickGhost, stickFoeGhost]) o.visible = false;
    for (const vw of Object.values(views)) vw.rib.visible = vw.ghost.visible = false;
    setFiringAidVisible(false);
  } else drawPlans();
}
function placeShips(ships) {
  for (const s of ships) {
    const vw = views[s.id]; placeMesh(vw.mesh, s); setStick(vw.stick, s.pos);
    vw.mesh.visible = vw.stick.visible = s.hp > 0;
  }
  const me = ships.find((s) => s.id === sel);
  if (me) {
    setLine(velLine, [me.pos, S.add(me.pos, S.scl(me.vel, 1.0))]);
    setLine(noseLine, [me.pos, S.add(me.pos, S.scl(S.fwdOf(me.q), 300))]);
  }
}
// Scramble AircraftHasInteractedWarning: stick + pedals unchanged from last turn and guns off.
const noNewOrders = (id) => { const c = cmds[id], l = lastCmds[id]; return c.pitch === l.pitch && c.roll === l.roll && c.yaw === l.yaw && !c.fire; };

function commitTurn() {
  if (phase !== 'planning' || gameOver) return;
  const turnCmds = {};
  for (const s of alive('a')) turnCmds[s.id] = { ...cmds[s.id] };
  const t0 = performance.now();
  for (const me of alive('b')) {
    const r = planShip(me, alive('a'), alive('b').filter((f) => f.id !== me.id), lastCmds, { targetId: aiTargets[me.id] });
    turnCmds[me.id] = r.cmd; aiTargets[me.id] = r.targetId;
  }
  const aiMs = performance.now() - t0;
  const res = S.resolveTurn(world, turnCmds);
  // check: every one of your ships must end exactly where its ghost said
  let gap = 0;
  for (const s of res.world.ships) if (plans[s.id]) gap = Math.max(gap, S.len(S.sub(s.pos, plans[s.id][plans[s.id].length - 1].pos)));
  console.log(`[turn ${turn}] max ghost-vs-real gap ${gap.toFixed(6)} m, AI planned ${alive('b').length} ships in ${aiMs.toFixed(0)} ms, hits`, res.events.map((e) => `${e.by}>${e.on}`).join(',') || '-');
  lastResult = { ...res, cmds: turnCmds, startWorld: world, gap };
  world = res.world;
  for (const [id, c] of Object.entries(turnCmds)) lastCmds[id] = { ...c };
  startReplay(lastResult);
}
function startReplay(r) {
  phase = 'replay'; replay = { r, t: 0, firedEvents: new Set() };
  setPlanVisible(false);
  document.getElementById('cockpit').classList.add('locked');
}
function endReplay() {
  replay = null;
  const r = lastResult;
  for (const s of world.ships) setRibbon(views[s.id].hist, r.hist.map((h) => h.ships.find((x) => x.id === s.id)), 3, s.team === 'a' ? PAL.you.hist : PAL.foe.hist, s.hp > 0 ? 0.3 : 0.12);
  setBullets(world.bullets);
  if (!gameOver && (!alive('a').length || !alive('b').length)) {
    const won = alive('a').length > 0;
    gameOver = !alive('a').length && !alive('b').length ? 'BOTH SQUADRONS DESTROYED' : won ? 'ENEMY SQUADRON DESTROYED' : 'YOUR SQUADRON WAS DESTROYED';
    const bn = document.getElementById('banner');
    bn.innerHTML = `<span style="color:${won ? '#9fe39f' : '#ff8b8b'}">${gameOver}</span><br><button id="btnRestart">Restart</button>`;
    bn.style.display = 'block';
    document.getElementById('btnRestart').onclick = newGame;
  }
  turn += replayingOld ? 0 : 1; replayingOld = false;
  phase = 'planning';
  document.getElementById('cockpit').classList.remove('locked');
  placeShips(world.ships);
  if (!selShip() || selShip().hp <= 0) { const m = alive('a')[0]; if (m) sel = m.id; }
  if (cmds[sel]) cmd = cmds[sel];
  syncControls(); recomputePlan(); setPlanVisible(!gameOver); buildRoster();
}
let replayingOld = false;
function replayLast() {
  if (phase !== 'planning' || !lastResult) return;
  replayingOld = true; startReplay(lastResult);
}

// ---------------- roster (your ships + enemies) ----------------
function buildRoster() {
  const el = document.getElementById('roster'); if (!el || !world) return;
  const pips = (hp, col) => Array.from({ length: S.SHIP.HP }, (_, i) => `<i style="background:${i < hp ? col : '#2a3646'}"></i>`).join('');
  let h = '<div class="rh">YOUR SHIPS <span>1-3 / Tab / click</span></div>';
  world.ships.filter((s) => s.team === 'a').forEach((s, i) => {
    const dead = s.hp <= 0, t = dead ? null : targetShip(s.id);
    const warn = !dead && noNewOrders(s.id);
    h += `<div class="rr ${s.id === sel ? 'sel' : ''} ${dead ? 'dead' : ''}" data-id="${s.id}"><b>${i + 1}</b> ${s.name} <span class="hp">${pips(s.hp, '#3990FF')}</span>` +
      `<span class="tg">${dead ? 'destroyed' : '→ ' + (t ? t.name : '-')}</span>${cmds[s.id]?.fire && !dead ? '<span class="fire">GUNS</span>' : ''}` +
      `${warn ? '<span class="warn" title="No new orders: stick and pedals unchanged from last turn and guns off">⚠ no new orders</span>' : ''}</div>`;
  });
  h += '<div class="rh" style="margin-top:6px">ENEMIES <span>click / F to target</span></div>';
  world.ships.filter((s) => s.team === 'b').forEach((s) => {
    h += `<div class="rr foe ${s.hp <= 0 ? 'dead' : ''} ${targetShip()?.id === s.id ? 'tgt' : ''}" data-id="${s.id}">${s.name} <span class="hp">${pips(s.hp, '#FF394B')}</span>${targetShip()?.id === s.id ? '<span class="tg">your target</span>' : ''}</div>`;
  });
  el.innerHTML = h;
  el.querySelectorAll('.rr').forEach((r) => r.onclick = () => {
    const s = shipById(r.dataset.id); if (!s || s.hp <= 0) return;
    if (s.team === 'a') select(s.id); else setTarget(s.id);
  });
}
function setTarget(id) {
  const s = shipById(id); if (!s || s.team !== 'b' || s.hp <= 0 || !sel) return;
  targets[sel] = id; recomputePlan(); buildRoster();
}
// Scramble: target the enemy closest to the centre of the camera view (GetEnemyAnglesList / boresight)
function boresightTarget() {
  const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
  let best = null, bestAng = Infinity;
  for (const s of alive('b')) { const a = fwd.angleTo(v(s.pos).sub(camera.position)); if (a < bestAng) { bestAng = a; best = s; } }
  if (best) setTarget(best.id);
}

