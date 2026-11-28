# One-off: full-match replay (every turn back to back) with play/pause, timeline scrub, speed, follow-ship.
p = 'main.js'
s = open(p, 'rb').read().decode()


def rep(a, b, n=1):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, n)


# ---- record every turn ----
rep("let world, cmds, cmd, lastCmds,", "let matchLog = [], mr = null; // every resolved turn of this match; mr = full-match replay state\nlet world, cmds, cmd, lastCmds,")
rep("  turn = 1; phase = 'planning'; lastResult = null; replay = null; gameOver = null; plan = null;",
    "  turn = 1; phase = 'planning'; lastResult = null; replay = null; gameOver = null; plan = null; matchLog = []; mr = null;\n  document.getElementById('mrbar').style.display = 'none';")
rep("function endReplay() {\n  replay = null;\n  const r = lastResult;",
    "function endReplay() {\n  replay = null;\n  const r = lastResult;\n  if (!replayingOld) matchLog.push({ hist: r.hist, events: r.events, turn });")
# ---- result screen gets "Watch replay" ----
rep("      `<button id=\"btnRestart\">Play again</button> <button id=\"btnMenu2\">Menu</button>`;",
    "      `<button id=\"btnWatch\">Watch replay</button> <button id=\"btnRestart\">Play again</button> <button id=\"btnMenu2\">Menu</button>`;")
rep("    document.getElementById('btnMenu2').onclick = showMenu;",
    "    document.getElementById('btnMenu2').onclick = showMenu;\n    document.getElementById('btnWatch').onclick = startMatchReplay;")

# ---- full-match replay ----
rep("let replayingOld = false;", """let replayingOld = false;
// ---- full-match replay: all turns back to back. Space = play/pause, timeline scrubs, Tab / [ ] = ship to follow ----
function startMatchReplay() {
  if (!matchLog.length) return;
  const frames = [], events = [], turnStart = [];
  matchLog.forEach((t, k) => {
    const off = frames.length - (k ? 1 : 0);                // turns share their boundary frame
    turnStart.push(Math.max(0, off));
    t.hist.forEach((h, i) => { if (k && i === 0) return; frames.push(h); });
    for (const e of t.events) events.push({ ...e, frame: e.frame + off });
  });
  const ids = [...new Set(frames.flatMap((f) => f.ships.map((x) => x.id)))];
  mr = { frames, events, turnStart, ids, follow: ids.includes(sel) ? sel : ids[0], t: 0, playing: true, lastI: -1 };
  phase = 'matchReplay';
  document.getElementById('banner').style.display = 'none';
  setPlanVisible(false); document.getElementById('cockpit').classList.add('locked');
  const bar = document.getElementById('mrbar'), slider = document.getElementById('mrSlider');
  slider.max = frames.length - 1; slider.value = 0; bar.style.display = 'flex';
  for (const vw of Object.values(views)) setRibbon(vw.hist, [], 1, 0, 0);
}
function exitMatchReplay() {
  mr = null; phase = 'planning';
  document.getElementById('mrbar').style.display = 'none';
  // back to how the match ended
  for (const [id, vw] of Object.entries(views)) { const sh = shipById(id); vw.mesh.visible = vw.stick.visible = !!sh && sh.hp > 0; }
  placeShips(world.ships); setBullets(world.bullets);
  document.getElementById('banner').style.display = 'block';
}
function cycleFollow(dir) { if (!mr) return; const i = mr.ids.indexOf(mr.follow); mr.follow = mr.ids[(i + dir + mr.ids.length) % mr.ids.length]; }
document.getElementById('mrPlay').onclick = () => { if (mr) { if (mr.t >= (mr.frames.length - 1) * S.SCRAMBLE.DT) mr.t = 0; mr.playing = !mr.playing; } };
document.getElementById('mrExit').onclick = exitMatchReplay;
document.getElementById('mrPrev').onclick = () => cycleFollow(-1);
document.getElementById('mrNext').onclick = () => cycleFollow(1);
document.getElementById('mrSlider').addEventListener('input', (e) => { if (mr) { mr.t = +e.target.value * S.SCRAMBLE.DT; mr.playing = false; } });
function matchReplayFrame(dt) {
  const speed = parseFloat(document.getElementById('replaySpeed').value);
  if (mr.playing) mr.t += dt * speed;
  const n = mr.frames.length, fT = Math.min(mr.t / S.SCRAMBLE.DT, n - 1);
  if (fT >= n - 1) mr.playing = false;
  const i0 = Math.floor(fT), i1 = Math.min(n - 1, i0 + 1), u = fT - i0;
  const f0 = mr.frames[i0], f1 = mr.frames[i1];
  const states = f0.ships.map((h) => interpState(h, f1.ships.find((x) => x.id === h.id) ?? h, u));
  // ships not in this frame (escaped, or not yet...) are hidden
  for (const [id, vw] of Object.entries(views)) if (!states.some((x) => x.id === id)) vw.mesh.visible = vw.stick.visible = false;
  placeShips(states); setBullets(f0.bullets);
  // flashes only when playing forward through an event, not when scrubbing
  if (mr.playing && i0 > mr.lastI) for (const ev of mr.events) if (ev.frame > mr.lastI && ev.frame <= i0) spawnFlash(ev.pos, ev);
  mr.lastI = i0;
  // trails: the last turn's worth of path for every ship
  const from = Math.max(0, i0 - S.FRAMES_PER_TURN);
  for (const st of states) {
    const trail = mr.frames.slice(from, i0 + 1).map((h) => h.ships.find((x) => x.id === st.id)).filter(Boolean);
    if (trail.length > 1) setRibbon(views[st.id].hist, trail, 3, st.team === 'a' ? PAL.you.hist : PAL.foe.hist, 0.3);
  }
  const slider = document.getElementById('mrSlider'); if (document.activeElement !== slider) slider.value = i0;
  const turnIdx = mr.turnStart.filter((x) => x <= i0).length;
  const fol = states.find((x) => x.id === mr.follow);
  document.getElementById('mrInfo').textContent = `Turn ${turnIdx} / ${mr.turnStart.length} · following ${fol ? fol.name : mr.follow.toUpperCase() + ' (gone)'}`;
  document.getElementById('mrPlay').textContent = mr.playing ? 'Pause' : 'Play';
  return { states, a: fol ?? states[0] };
}""")
# ---- frame loop branch ----
rep("""  let states = world.ships;
  if (phase === 'replay' && replay) {""", """  let states = world.ships, mrA = null;
  if (phase === 'matchReplay' && mr) {
    const r = matchReplayFrame(dt); states = r.states; mrA = r.a;
  } else if (phase === 'replay' && replay) {""")
# camera / hud: follow the chosen ship in match replay
rep("  const a = states.find((x) => x.id === sel) ?? null;", "  const a = mrA ?? states.find((x) => x.id === sel) ?? null;")
# per-turn replay: match ships by id across frames (escapes change the list between turns)
rep("    states = hist[i0].ships.map((h, k) => interpState(h, hist[i1].ships[k], u));",
    "    states = hist[i0].ships.map((h) => interpState(h, hist[i1].ships.find((x) => x.id === h.id) ?? h, u));")
# phase label
rep("  ph.textContent = phase === 'planning' ? 'PLANNING' : replayingOld ? 'REPLAY (last turn)' : 'TURN RUNNING';",
    "  ph.textContent = phase === 'matchReplay' ? 'MATCH REPLAY' : phase === 'planning' ? 'PLANNING' : replayingOld ? 'REPLAY (last turn)' : 'TURN RUNNING';")
# keys during match replay: space = play/pause, tab / [ ] = follow
rep("  if (k === ' ' || k === 'enter') { e.preventDefault(); commitTurn(); }",
    """  if (phase === 'matchReplay') {
    if (k === ' ') { e.preventDefault(); document.getElementById('mrPlay').click(); }
    else if (k === 'tab' || k === ']') { e.preventDefault(); cycleFollow(e.shiftKey ? -1 : 1); }
    else if (k === '[') cycleFollow(-1);
    else if (k === 'escape') exitMatchReplay();
    return;
  }
  if (k === ' ' || k === 'enter') { e.preventDefault(); commitTurn(); }""")
rep("get gameOver() { return gameOver; },", "get gameOver() { return gameOver; }, get mr() { return mr; }, startMatchReplay, exitMatchReplay,")
open(p, 'wb').write(s.encode())
print('main.js patched')

p = 'index.html'
s = open(p, 'rb').read().decode()
rep('<div id="menu"></div>', """<div id="menu"></div>
<div id="mrbar"><button id="mrPlay">Pause</button><input type="range" id="mrSlider" min="0" max="1" value="0" step="1">
  <span id="mrInfo"></span><button id="mrPrev" title="Follow previous ship ([ or Shift+Tab)">◀ ship</button><button id="mrNext" title="Follow next ship (] or Tab)">ship ▶</button><button id="mrExit">Exit replay</button></div>""")
rep("  #menu { position:absolute;", """  #mrbar { position:absolute; left:50%; bottom:10px; transform:translateX(-50%); display:none; gap:8px; align-items:center; background:var(--panel); border:1px solid var(--line); border-radius:8px; padding:8px 10px; z-index:15; width:min(720px, 94vw); }
  #mrbar input[type=range] { flex:1; min-width:120px; }
  #mrbar #mrInfo { color:#c9d6e6; white-space:nowrap; font-size:12px; }
  #menu { position:absolute;""")
open(p, 'wb').write(s.encode())
print('index.html patched')
