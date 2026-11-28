# One-off (slice 2, step 5): matches built by spawn.js, objectives, AI-flown player bombers, picker + result screens.
p = 'main.js'
s = open(p, 'rb').read().decode()


def rep(a, b, n=1):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, n)


rep("import { SCENARIOS } from './data/scenarios.js';",
    "import { SCENARIOS } from './data/scenarios.js';\nimport { buildMatch, APPROACHES, DISTANCES } from './spawn.js';\nimport { evaluate } from './objectives.js';")

# ---- match options from the URL or the picker; build from spawn.js ----
rep("""let scenarioKey = new URLSearchParams(location.search).get('scenario') || 'instant3v3';
if (!SCENARIOS[scenarioKey]) scenarioKey = 'instant3v3';""",
    """const URLP = new URLSearchParams(location.search);
let scenarioKey = SCENARIOS[URLP.get('scenario')] ? URLP.get('scenario') : 'instant3v3';
// approach: 'random' or a key of APPROACHES; distance: near / medium / far; seed: any string (same seed = same start)
const match = { approach: URLP.get('approach') || 'random', distance: URLP.get('distance') || 'medium', seed: URLP.get('seed') || null };
let matchInfo = null;                     // what spawn.js actually built (approach chosen, seed, start list)""")
rep("""function buildWorld(sc) {
  return { ships: sc.ships.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name ?? e.id.toUpperCase() })), bullets: [] };
}""", """function buildWorld(entries) {
  return { ships: entries.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name ?? e.id.toUpperCase() })), bullets: [] };
}
// Ships you command: your side's fighters. Your bombers fly themselves (AI) toward their exit.
const commandable = (sh) => sh.team === 'a' && S.defOf(sh).role !== 'bomber';""")
rep("const alive = (team) => world.ships.filter((s) => s.team === team && s.hp > 0);",
    "const alive = (team) => world.ships.filter((s) => s.team === team && s.hp > 0);\nconst mine = () => world.ships.filter((s) => commandable(s) && s.hp > 0);")
rep("""  world = buildWorld(SCENARIOS[scenarioKey]);
  exits = Object.fromEntries(SCENARIOS[scenarioKey].ships.filter((e) => e.exit).map((e) => [e.id, e.exit])); escaped = [];""",
    """  const seed = match.seed ?? String(Math.floor(Math.random() * 1e9));
  matchInfo = buildMatch(SCENARIOS[scenarioKey], { approach: match.approach, distance: match.distance, seed });
  world = buildWorld(matchInfo.ships);
  exits = Object.fromEntries(matchInfo.ships.filter((e) => e.exit).map((e) => [e.id, e.exit])); escaped = [];
  console.log(`[match] ${scenarioKey}, approach ${matchInfo.approach}, distance ${match.distance}, seed ${seed}`);""")
rep("for (const s of world.ships) { lastCmds[s.id] = { ...S.neutralControls(), main: 0.3 }; if (s.team === 'a') cmds[s.id] = { ...lastCmds[s.id] }; }",
    "for (const s of world.ships) { lastCmds[s.id] = { ...S.neutralControls(), main: 0.3 }; if (commandable(s)) cmds[s.id] = { ...lastCmds[s.id] }; }")
rep("  select('a1', true);\n  placeShips(world.ships);", "  select(mine()[0]?.id, true);\n  placeShips(world.ships);")
rep("  const s = shipById(id); if (!s || s.team !== 'a' || s.hp <= 0) return;", "  const s = shipById(id); if (!s || !commandable(s) || s.hp <= 0) return;")
rep("""function cycleSelection(dir = 1) {
  const mine = alive('a'); if (!mine.length) return;
  const i = mine.findIndex((s) => s.id === sel);
  select(mine[(i + dir + mine.length) % mine.length].id);
}""", """function cycleSelection(dir = 1) {
  const m = mine(); if (!m.length) return;
  const i = m.findIndex((s) => s.id === sel);
  select(m[(i + dir + m.length) % m.length].id);
}""")

# ---- ghosts: your fighters from your orders; everything else (incl. your bombers) "if it holds course" ----
rep("    if (s.team === 'a') plans[s.id] = S.predict(s, cmds[s.id]);\n    else projs[s.id] = S.predict(s, lastCmds[s.id]);",
    "    if (commandable(s)) plans[s.id] = S.predict(s, cmds[s.id]);\n    else projs[s.id] = S.predict(s, lastCmds[s.id]);")
rep("    const vw = views[s.id], path = s.team === 'a' ? plans[s.id] : projs[s.id];",
    "    const vw = views[s.id], path = plans[s.id] ?? projs[s.id];")
rep("    if (s.team === 'a') setRibbon(vw.rib, path, isSel ? 6 : 4, PAL.you.proj, isSel ? PAL.you.projA : 0.22);",
    "    if (s.team === 'a') setRibbon(vw.rib, path, isSel ? 6 : 4, PAL.you.proj, isSel ? PAL.you.projA : plans[s.id] ? 0.22 : 0.15);")

# ---- turn: AI flies the enemy AND your bombers ----
rep("  for (const s of alive('a')) turnCmds[s.id] = { ...cmds[s.id] };", "  for (const s of mine()) turnCmds[s.id] = { ...cmds[s.id] };")
rep("""  for (const me of alive('b')) {
    const r = planShip(me, alive('a'), alive('b').filter((f) => f.id !== me.id), lastCmds, { targetId: aiTargets[me.id], exit: exits[me.id] });""",
    """  const aiShips = alive('b').concat(alive('a').filter((x) => !commandable(x)));
  for (const me of aiShips) {
    const foe = me.team === 'a' ? 'b' : 'a';
    const r = planShip(me, alive(foe), alive(me.team).filter((f) => f.id !== me.id), lastCmds, { targetId: aiTargets[me.id], exit: exits[me.id] });""")
rep("AI planned ${alive('b').length} ships in", "AI planned ${aiShips.length} ships in")

# ---- end of match from the scenario's objective ----
rep("""  if (!gameOver && (!alive('a').length || !alive('b').length)) {
    const won = alive('a').length > 0;
    gameOver = !alive('a').length && !alive('b').length ? 'BOTH SQUADRONS DESTROYED' : won ? 'ENEMY SQUADRON DESTROYED' : 'YOUR SQUADRON WAS DESTROYED';
    const bn = document.getElementById('banner');
    bn.innerHTML = `<span style="color:${won ? '#9fe39f' : '#ff8b8b'}">${gameOver}</span><br><button id="btnRestart">Restart</button>`;
    bn.style.display = 'block';
    document.getElementById('btnRestart').onclick = newGame;
  }""", """  const res = evaluate(SCENARIOS[scenarioKey].objective, world.ships, escaped, matchInfo.ships);
  if (!gameOver && res.done) {
    gameOver = res.title;
    const bn = document.getElementById('banner');
    bn.innerHTML = `<span style="color:${res.win ? '#9fe39f' : '#ff8b8b'}">${res.title}</span>` +
      `<div class="bnsub">${res.status} · turn ${turn}</div>` +
      `<button id="btnRestart">Play again</button> <button id="btnMenu2">Menu</button>`;
    bn.style.display = 'block';
    document.getElementById('btnRestart').onclick = newGame;
    document.getElementById('btnMenu2').onclick = showMenu;
  }""")
rep("  if (!selShip() || selShip().hp <= 0) { const m = alive('a')[0]; if (m) sel = m.id; }",
    "  if (!selShip() || selShip().hp <= 0) { const m = mine()[0]; if (m) sel = m.id; }")

# ---- roster: your fighters (commandable), your bombers (AI), enemies ----
rep("""  let h = '<div class="rh">YOUR SHIPS <span>1-3 / Tab / click</span></div>';
  world.ships.filter((s) => s.team === 'a').forEach((s, i) => {""",
    """  let h = `<div class="rh">${SCENARIOS[scenarioKey].name.toUpperCase()}</div><div class="objline">${evaluate(SCENARIOS[scenarioKey].objective, world.ships, escaped, matchInfo.ships).status}</div>`;
  h += '<div class="rh" style="margin-top:4px">YOUR FIGHTERS <span>1-3 / Tab / click</span></div>';
  world.ships.filter(commandable).forEach((s, i) => {""")
rep("""  h += '<div class="rh" style="margin-top:6px">ENEMIES <span>click / F to target</span></div>';
  escaped.forEach((s) => { h += `<div class="rr foe dead">${s.name} <span class="tg">escaped</span></div>`; });""",
    """  const myBombers = world.ships.filter((s) => s.team === 'a' && !commandable(s)), myOut = escaped.filter((s) => s.team === 'a');
  if (myBombers.length || myOut.length) {
    h += '<div class="rh" style="margin-top:6px">YOUR BOMBERS <span>fly themselves</span></div>';
    myOut.forEach((s) => { h += `<div class="rr dead">${s.name} <span class="tg">got out</span></div>`; });
    myBombers.forEach((s) => { h += `<div class="rr ${s.hp <= 0 ? 'dead' : ''}" style="cursor:default">${s.name} <span class="hp">${pips(s.hp, '#3990FF', s)}</span><span class="tg">${s.hp <= 0 ? 'destroyed' : 'heading for exit'}</span></div>`; });
  }
  h += '<div class="rh" style="margin-top:6px">ENEMIES <span>click / F to target</span></div>';
  escaped.filter((s) => s.team === 'b').forEach((s) => { h += `<div class="rr foe dead">${s.name} <span class="tg">escaped</span></div>`; });""")
rep("""    const s = shipById(r.dataset.id); if (!s || s.hp <= 0) return;
    if (s.team === 'a') select(s.id); else setTarget(s.id);""",
    """    const s = shipById(r.dataset.id); if (!s || s.hp <= 0) return;
    if (commandable(s)) select(s.id); else if (s.team === 'b') setTarget(s.id);""")
# top bar totals from the match
rep("  const total = (t) => SCENARIOS[scenarioKey].ships.filter((e) => e.side === t).length;",
    "  const total = (t) => matchInfo.ships.filter((e) => e.side === t).length;")
rep("else if (['1', '2', '3'].includes(k)) { const mine = world.ships.filter((x) => x.team === 'a'); const m = mine[+k - 1]; if (m) select(m.id); }",
    "else if (['1', '2', '3'].includes(k)) { const m = world.ships.filter(commandable)[+k - 1]; if (m) select(m.id); }")

# ---- picker (menu) screen ----
rep("newGame();\ncam.snapQ = true;", """// ---------------- scenario picker ----------------
function showMenu() {
  const el = document.getElementById('menu');
  const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${typeof v === 'string' ? v : k[0].toUpperCase() + k.slice(1) + ' (' + v + ' m apart)'}</option>`).join('');
  el.innerHTML = `<div class="mbox"><div class="mtitle">TURNFIGHTER</div><div class="msub">pick a mission</div>
    <div class="mcards">${Object.entries(SCENARIOS).map(([k, sc]) => `<button class="mcard ${k === scenarioKey ? 'on' : ''}" data-k="${k}"><b>${sc.name}</b><span>${sc.blurb}</span></button>`).join('')}</div>
    <div class="mopts"><label>Approach <select id="mApproach"><option value="random">Random</option>${opt(APPROACHES, match.approach)}</select></label>
    <label>Distance <select id="mDistance">${opt(DISTANCES, match.distance)}</select></label></div>
    <button class="go" id="mStart">START</button></div>`;
  el.querySelectorAll('.mcard').forEach((b) => b.onclick = () => { scenarioKey = b.dataset.k; el.querySelectorAll('.mcard').forEach((x) => x.classList.toggle('on', x === b)); });
  el.querySelector('#mStart').onclick = () => {
    match.approach = el.querySelector('#mApproach').value; match.distance = el.querySelector('#mDistance').value; match.seed = null;
    el.style.display = 'none'; newGame();
  };
  el.style.display = 'flex';
}
document.getElementById('btnMenu').onclick = showMenu;

newGame();
if (!URLP.get('scenario')) showMenu(); // straight into a match only from a deep link like ?scenario=intercept
cam.snapQ = true;""")
rep("cmd: () => cmd, cmds: () => cmds,", "cmd: () => cmd, cmds: () => cmds, get matchInfo() { return matchInfo; }, get gameOver() { return gameOver; }, get escaped() { return escaped; }, match, showMenu, setScenario: (k) => { scenarioKey = k; },")
open(p, 'wb').write(s.encode())
print('main.js patched')

p = 'index.html'
s = open(p, 'rb').read().decode()
rep('<div id="banner"></div>', """<div id="banner"></div>
<div id="menu"></div>""")
rep("  #banner button { font-size:14px; margin-top:12px; }", """  #banner button { font-size:14px; margin-top:12px; }
  #banner .bnsub { font-size:13px; font-weight:400; letter-spacing:0; color:#c9d6e6; margin-top:6px; }
  #roster .objline { font-size:11px; color:#ffd84a; margin:1px 0 2px; }
  #menu { position:absolute; inset:0; display:none; align-items:center; justify-content:center; background:#02030acc; z-index:20; }
  #menu .mbox { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:18px 20px; width:min(560px, 92vw); text-align:center; }
  #menu .mtitle { font-size:26px; font-weight:800; letter-spacing:4px; color:#fff; } #menu .msub { color:#8394a8; margin-bottom:12px; }
  #menu .mcards { display:flex; flex-direction:column; gap:8px; margin-bottom:12px; }
  #menu .mcard { display:flex; flex-direction:column; align-items:flex-start; gap:2px; text-align:left; padding:10px 12px; }
  #menu .mcard b { font-size:15px; color:#fff; } #menu .mcard span { font-weight:400; color:#9aabbf; }
  #menu .mcard.on { border-color:#3990FF; background:#132238; }
  #menu .mopts { display:flex; gap:14px; justify-content:center; margin-bottom:14px; flex-wrap:wrap; }
  #menu select { margin-left:6px; }""")
rep('  <span>Replay speed', '  <button id="btnMenu" style="padding:3px 8px">Menu</button>\n  <span>Replay speed')
open(p, 'wb').write(s.encode())
print('index.html patched')
