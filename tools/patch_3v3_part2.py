# One-off: camera / HUD / info / keys / click selection / main loop for N ships. Run once after part 1.
p = 'main.js'
s = open(p, 'rb').read().decode()


def rep(a, b):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, 1)


rep("import { planEnemy } from './ai.js';", "import { planShip } from './ai.js';")

# ---------- camera: a = selected ship, b = its target (may be null) ----------
rep("  if (cam.padlock && b.hp > 0) {", "  if (cam.padlock && b && b.hp > 0) {")

# ---------- click a ship: own = select, enemy = target (Scramble: click to select) ----------
rep("renderer.domElement.addEventListener('pointerdown', (e) => { orbitDrag = { x: e.clientX, y: e.clientY }; renderer.domElement.setPointerCapture(e.pointerId); });",
    """renderer.domElement.addEventListener('pointerdown', (e) => { orbitDrag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; renderer.domElement.setPointerCapture(e.pointerId); });
const raycaster = new THREE.Raycaster();
function pickShip(clientX, clientY) {
  const r = renderer.domElement.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
  const meshes = Object.values(views).filter((vw) => vw.mesh.visible).map((vw) => vw.mesh);
  const hit = raycaster.intersectObjects(meshes, true)[0];
  if (hit) return hit.object.userData.shipId;
  // ships are small at range: fall back to the nearest ship within 24 px of the click
  let best = null, bestD = 24;
  for (const sh of world.ships) {
    if (sh.hp <= 0) continue;
    const p = v(sh.pos).project(camera); if (p.z > 1) continue;
    const d = Math.hypot((p.x * 0.5 + 0.5) * innerWidth - clientX, (-p.y * 0.5 + 0.5) * innerHeight - clientY);
    if (d < bestD) { bestD = d; best = sh.id; }
  }
  return best;
}""")
rep("renderer.domElement.addEventListener('pointerup', () => (orbitDrag = null));",
    """renderer.domElement.addEventListener('pointerup', (e) => {
  const click = orbitDrag && Math.hypot(e.clientX - orbitDrag.x0, e.clientY - orbitDrag.y0) < 5;
  orbitDrag = null;
  if (!click || phase !== 'planning') return;
  const id = pickShip(e.clientX, e.clientY), sh = id && shipById(id);
  if (!sh) return;
  if (sh.team === 'a') select(id); else setTarget(id);
});""")

# ---------- HUD for every ship ----------
a = s.index("function drawHud(a, b) {")
b = s.index("function drawInfo(a, b) {")
s = s[:a] + """function drawHud(states, a, b) {
  for (const st of states) {
    const id = 'ship_' + st.id;
    if (st.hp <= 0 && phase !== 'replay') { hideMarker(id); continue; }
    const isSel = st.id === sel, isTgt = b && st.id === b.id;
    const range = a ? S.len(S.sub(st.pos, a.pos)) : 0;
    if (st.team === 'a') marker(id, 'you', `<span style="font-size:${isSel ? 12 : 10}px">${isSel ? '▶ ' : ''}${st.name}</span>`, v(st.pos).add(new THREE.Vector3(0, 11, 0)), { clampEdge: isSel, edgeLabel: st.name });
    else marker(id, 'foe', `${isTgt ? '[ ◇ ]' : '◇'}<br><span style="font-size:11px">${st.name} ${range.toFixed(0)} m</span>`, v(st.pos), { clampEdge: true, edgeLabel: `${st.name} ${range.toFixed(0)} m${isTgt ? ' (target)' : ''}` });
  }
  if (!a) { ['pro', 'retro', 'nose', 'ghostEnd', 'foeEnd'].forEach(hideMarker); return; }
  const sp = S.len(a.vel);
  if (sp > 0.5) {
    marker('pro', 'pro', '⊕', v(S.add(a.pos, S.scl(S.norm(a.vel), 2000))));
    marker('retro', 'retro', '⊗', v(S.add(a.pos, S.scl(S.norm(a.vel), -2000))));
  } else { hideMarker('pro'); hideMarker('retro'); }
  marker('nose', 'nose', '+', v(S.add(a.pos, S.scl(S.fwdOf(a.q), 2000))));
  if (phase === 'planning' && plan && !gameOver) {
    marker('ghostEnd', 'you', `<span style="font-size:10px">${a.name} +2.3s</span>`, v(plan.g.pos).add(new THREE.Vector3(0, 9, 0)));
    if (plan.fg && b) marker('foeEnd', 'foe', `<span style="font-size:10px">${b.name} +2.3s?</span>`, v(plan.fg.pos).add(new THREE.Vector3(0, -12, 0))); else hideMarker('foeEnd');
  } else { hideMarker('ghostEnd'); hideMarker('foeEnd'); }
}

""" + s[b:]

# ---------- info panel: selected vs its target ----------
rep("""function drawInfo(a, b) {
  const rel = S.sub(b.pos, a.pos), range = S.len(rel), relV = S.sub(b.vel, a.vel);
  const closing = -S.dot(relV, S.norm(rel));
  const L = b.hp > 0 ? S.leadPoint(a, b) : null;""", """function drawInfo(a, b) {
  const row = (k, val, cls = '') => `<div><span class="k">${k}</span><span class="${cls}">${val}</span></div>`;
  drawTopbar();
  if (!a) { document.getElementById('info').innerHTML = ''; return; }
  if (!b) { document.getElementById('info').innerHTML = `<div style="color:#fff;font-weight:700">${a.name}</div>` + row('Speed', `${S.len(a.vel).toFixed(1)} m/s`); return; }
  const rel = S.sub(b.pos, a.pos), range = S.len(rel), relV = S.sub(b.vel, a.vel);
  const closing = -S.dot(relV, S.norm(rel));
  const L = b.hp > 0 ? S.leadPoint(a, b) : null;""")
rep("""  const row = (k, val, cls = '') => `<div><span class="k">${k}</span><span class="${cls}">${val}</span></div>`;
  let h = '';
  h += row('Speed',""", """  let h = `<div style="color:#fff;font-weight:700;margin-bottom:2px">${a.name} <span style="color:#7d8ea3;font-weight:400">vs</span> <span style="color:#ff8b8b">${b.name}</span></div>`;
  h += row('Speed',""")
rep("""    h += '<div style="margin-top:6px;color:#8fb3e6">This plan (vs enemy holding course)</div>';""",
    """    h += `<div style="margin-top:6px;color:#8fb3e6">This plan (vs ${b.name} holding course)</div>`;""")
rep("""  document.getElementById('info').innerHTML = h;
  const pips = (hp, col) => Array.from({ length: S.SHIP.HP }, (_, i) => `<i style="background:${i < hp ? col : '#2a3646'}"></i>`).join('');
  document.getElementById('hpYou').innerHTML = pips(a.hp, '#3990FF');
  document.getElementById('hpFoe').innerHTML = pips(b.hp, '#FF394B');
  document.getElementById('turnNo').textContent = turn;""", """  document.getElementById('info').innerHTML = h;
}
function drawTopbar() {
  document.getElementById('hpYou').textContent = `${alive('a').length} / 3`;
  document.getElementById('hpFoe').textContent = `${alive('b').length} / 3`;
  document.getElementById('turnNo').textContent = turn;""")

# ---------- keys: 1-3 select, Tab cycle, F boresight target ----------
rep("  if (k === ' ' || k === 'enter') { e.preventDefault(); commitTurn(); }",
    """  if (k === ' ' || k === 'enter') { e.preventDefault(); commitTurn(); }
  else if (k === 'tab') { e.preventDefault(); cycleSelection(e.shiftKey ? -1 : 1); }
  else if (['1', '2', '3'].includes(k)) { const mine = world.ships.filter((x) => x.team === 'a'); const m = mine[+k - 1]; if (m) select(m.id); }
  else if (k === 'f') boresightTarget();""")

# ---------- main loop: all ships ----------
a = s.index("function interpState(h0, h1, u) {")
b = s.index("newGame();\ncam.snapQ = true;")
s = s[:a] + """function interpState(h0, h1, u) {
  return { id: h1.id, team: h1.team, name: h1.name, pos: S.add(h0.pos, S.scl(S.sub(h1.pos, h0.pos), u)), vel: S.add(h0.vel, S.scl(S.sub(h1.vel, h0.vel), u)), q: qq(h0.q).slerp(qq(h1.q), u).toArray(), ctl: h1.ctl, hp: h1.hp };
}
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now; clockT += dt; // rAF time can precede `last` on the first frame
  let states = world.ships;
  if (phase === 'replay' && replay) {
    const speed = parseFloat(document.getElementById('replaySpeed').value);
    replay.t += dt * speed;
    const fT = replay.t / S.SCRAMBLE.DT, hist = replay.r.hist;
    const i0 = Math.min(hist.length - 1, Math.floor(fT)), i1 = Math.min(hist.length - 1, i0 + 1), u = clamp(fT - i0, 0, 1);
    states = hist[i0].ships.map((h, k) => interpState(h, hist[i1].ships[k], u));
    setBullets(hist[i0].bullets);
    for (const ev of replay.r.events) if (ev.frame <= i0 && !replay.firedEvents.has(ev)) { replay.firedEvents.add(ev); spawnFlash(ev.pos); }
    placeShips(states);
    for (const st of states) {   // growing trails
      const trail = hist.slice(0, i0 + 1).map((h) => h.ships.find((x) => x.id === st.id)).concat([st]);
      setRibbon(views[st.id].hist, trail, 3, st.team === 'a' ? PAL.you.hist : PAL.foe.hist, 0.3);
    }
    const me = states.find((x) => x.id === sel);
    if (me) syncControls(me.ctl);
    if (i0 >= hist.length - 1) endReplay();
  } else if (plan) {
    // moving ghost loops along the selected ship's planned path (Scramble EnableMovingGhost)
    const n = plan.ghost.length, u = ((clockT / S.SCRAMBLE.TURN_SIM_TIME) % 1 + 1) % 1, i = clamp(Math.floor(u * (n - 1)), 0, n - 1);
    placeMesh(youMoving, plan.ghost[i]);
    plan.movingIndex = i;
  }
  states.forEach((st, k) => setPlumes(views[st.id].mesh, st.hp > 0 ? st.ctl : S.neutralControls(), Math.sin(clockT * 50 + k)));
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i]; f.t += dt; const sc = 4 + f.t * 40; f.m.scale.set(sc, sc, sc); f.m.material.opacity = Math.max(0, 1 - f.t / 0.5);
    if (f.t > 0.5) { scene.remove(f.m); flashes.splice(i, 1); }
  }
  applyHeldKeys(dt);
  const a = states.find((x) => x.id === sel) ?? null;
  const tgt = targetShip(), b = tgt ? states.find((x) => x.id === tgt.id) : null;
  if (a) updateCamera(dt, a, b);
  updateFiringAid(plan?.movingIndex ?? 0, dt);
  updateDust();
  drawHud(states, a, b); drawInfo(a, b);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

""" + s[b:]
rep("window.__tf = { get world() { return world; }, get plan() { return plan; }, get phase() { return phase; }, get lastResult() { return lastResult; }, cmd: () => cmd, onCmdChanged, commitTurn, cam, newGame, aimRings };",
    "window.__tf = { get world() { return world; }, get plan() { return plan; }, get plans() { return plans; }, get phase() { return phase; }, get lastResult() { return lastResult; }, get sel() { return sel; }, get targets() { return targets; }, cmd: () => cmd, cmds: () => cmds, onCmdChanged, commitTurn, cam, newGame, aimRings, select, setTarget, boresightTarget, pickShip, targetShip };")
open(p, 'wb').write(s.encode())
print("part 2 ok")
