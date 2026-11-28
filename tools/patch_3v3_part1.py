# One-off: restructure main.js from 1v1 to N ships (state, turn flow, views, roster). Run once.
p = 'main.js'
s = open(p, 'rb').read().decode()


def rep(a, b):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, 1)


# ---------- 1. per-ship views instead of you/foe meshes ----------
rep("""const youMesh = makeShipMesh(PAL.you.body); scene.add(youMesh);
const foeMesh = makeShipMesh(PAL.foe.body); scene.add(foeMesh);
const youGhost = makeShipMesh(0, { ghost: true, ghostColor: PAL.you.ghost, ghostAlpha: 0.45 }); scene.add(youGhost);
const youMoving = makeShipMesh(0, { ghost: true, ghostColor: 0x5a9ad8, ghostAlpha: 0.22 }); scene.add(youMoving);
const foeGhost = makeShipMesh(0, { ghost: true, ghostColor: PAL.foe.ghost, ghostAlpha: 0.35 }); scene.add(foeGhost);
""", """// moving ghost: only for the selected ship (Scramble shows it for the selected aircraft)
const youMoving = makeShipMesh(0, { ghost: true, ghostColor: 0x5a9ad8, ghostAlpha: 0.22 }); scene.add(youMoving);
""")
rep("""const ribYou = makeRibbon(), ribFoe = makeRibbon(), ribHistYou = makeRibbon(), ribHistFoe = makeRibbon();
const coastLine = makeLine(PAL.you.proj, 0.5, true);
const foeCoastLine = makeLine(PAL.foe.proj, 0.35, true);
""", """const coastLine = makeLine(PAL.you.proj, 0.5, true);        // selected ship
const foeCoastLine = makeLine(PAL.foe.proj, 0.35, true);    // its target
""")
rep("""const stickYou = makeStick(PAL.you.stickHi, 0.5), stickFoe = makeStick(PAL.foe.stickHi, 0.5);
const stickGhost = makeStick(PAL.you.stickHi, 0.25), stickFoeGhost = makeStick(PAL.foe.stickHi, 0.2);
""", """const stickGhost = makeStick(PAL.you.stickHi, 0.25), stickFoeGhost = makeStick(PAL.foe.stickHi, 0.2);

// One view per ship: body, end-of-turn ghost, planned ribbon, last-turn ribbon, height stick.
const views = {};
function makeView(ship) {
  const pal = ship.team === 'a' ? PAL.you : PAL.foe;
  const mesh = makeShipMesh(pal.body); scene.add(mesh);
  mesh.traverse((o) => (o.userData.shipId = ship.id));
  const ghost = makeShipMesh(0, { ghost: true, ghostColor: pal.ghost, ghostAlpha: 0.4 }); scene.add(ghost);
  return views[ship.id] = { mesh, ghost, rib: makeRibbon(), hist: makeRibbon(), stick: makeStick(pal.stickHi, 0.5) };
}
function clearViews() {
  for (const vw of Object.values(views)) for (const o of [vw.mesh, vw.ghost, vw.rib, vw.hist, vw.stick]) scene.remove(o);
  for (const k of Object.keys(views)) delete views[k];
}
""")
# ---------- 2. firing aid: selected ship vs its target ----------
rep("  const L = world.b.hp > 0 ? S.leadPoint(g, e) : null;", "  const L = e && targetShip()?.hp > 0 ? S.leadPoint(g, e) : null;")
rep("  const g = plan.ghost[i], e = plan.foeProj[i], end = plan.g;", "  const g = plan.ghost[i], e = plan.foeProj?.[i], end = plan.g;")
# ---------- 3. bullets by team ----------
rep("""  for (const [pts, owner] of [[bulletsYou, 'a'], [bulletsFoe, 'b']]) {
    const arr = pts.geometry.attributes.position.array; let n = 0;
    for (const b of list) if (b.owner === owner && n < 600) { arr.set(b.pos, n * 3); n++; }""",
    """  for (const [pts, team] of [[bulletsYou, 'a'], [bulletsFoe, 'b']]) {
    const arr = pts.geometry.attributes.position.array; let n = 0;
    for (const b of list) if (b.team === team && n < 600) { arr.set(b.pos, n * 3); n++; }""")

# ---------- 4. game state + turn flow (replace whole block) ----------
a = s.index("// ---------------- game state ----------------")
b = s.index("// ---------------- cockpit controls ----------------")
s = s[:a] + open('tools/state_block.js', 'rb').read().decode() + s[b:]

# ---------- 5. controls: show the SELECTED ship's actual controls; roster refresh ----------
rep("""function onCmdChanged() { syncControls(); if (phase === 'planning') recomputePlan(); }""",
    """function onCmdChanged() { syncControls(); if (phase === 'planning') recomputePlan(); buildRosterSoon(); }
let rosterPending = false;
function buildRosterSoon() { if (rosterPending) return; rosterPending = true; requestAnimationFrame(() => { rosterPending = false; buildRoster(); }); }""")
rep("  actual = actual || world.a.ctl;", "  actual = actual || selShip()?.ctl || S.neutralControls();")
open(p, 'wb').write(s.encode())
print("part 1 ok")
