# One-off (slice 2, step 3): bomber look + turret barrels, per-weapon firing aid, exits / escape, scenario from URL.
p = 'main.js'
s = open(p, 'rb').read().decode()


def rep(a, b, n=1):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, n)


# ---- ship looks: the bomber is the fighter shape scaled up, plus flak turrets whose barrels follow the sim ----
rep("function makeShipMesh(bodyColor, opts = {}) {\n  const g = new THREE.Group();",
    """function makeShipMesh(bodyColor, opts = {}) {
  if (opts.look === 'bomber') return makeBomberMesh(bodyColor, opts);
  const g = new THREE.Group();""")
rep("const placeMesh = (mesh, st) =>", """// Bomber: the fighter shape at 2.3x, plus a dome + barrel per turret mount (barrels aimed every frame from st.ta).
function makeBomberMesh(bodyColor, opts) {
  const g = new THREE.Group();
  const inner = makeShipMesh(bodyColor, { ...opts, look: 'fighter' }); inner.scale.setScalar(2.3); g.add(inner);
  g.userData.plumes = inner.userData.plumes; g.userData.engineLight = inner.userData.engineLight;
  if (g.userData.engineLight) g.userData.engineLight.distance = 120;
  const def = opts.def; g.userData.turrets = [];
  const domeMat = opts.ghost ? inner.children[0].material : new THREE.MeshStandardMaterial({ color: 0x3a3f47, metalness: 0.6, roughness: 0.4 });
  def?.mounts.forEach((m, k) => {
    if (m.type !== 'turret') return;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.8, 14, 10), domeMat); dome.position.set(...m.at); g.add(dome);
    const pivot = new THREE.Group(); pivot.position.set(...m.at); g.add(pivot);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 6, 8), domeMat); barrel.rotation.x = -Math.PI / 2; barrel.position.z = -3; pivot.add(barrel);
    g.userData.turrets.push({ k, mount: m, pivot });
  });
  return g;
}
const NO_Q = { q: [0, 0, 0, 1], pos: [0, 0, 0] };
const FWD_LOCAL = new THREE.Vector3(0, 0, -1);
function aimTurrets(mesh, st) {
  for (const t of mesh.userData.turrets ?? []) {
    const ta = st.ta?.[t.k]; if (!ta) continue;
    const d = S.turretDir(NO_Q, t.mount, ta[0], ta[1]); // barrel direction in the ship's own frame
    t.pivot.quaternion.setFromUnitVectors(FWD_LOCAL, new THREE.Vector3(d[0], d[1], d[2]));
  }
}
const placeMesh = (mesh, st) =>""")
rep("  const mesh = makeShipMesh(pal.body); scene.add(mesh);",
    "  const def = S.defOf(ship);\n  const mesh = makeShipMesh(pal.body, { look: def.look, def }); scene.add(mesh);")
rep("  const ghost = makeShipMesh(0, { ghost: true, ghostColor: pal.ghost, ghostAlpha: 0.4 }); scene.add(ghost);",
    "  const ghost = makeShipMesh(0, { ghost: true, ghostColor: pal.ghost, ghostAlpha: 0.4, look: def.look, def }); scene.add(ghost);")

# ---- the firing aid / lead uses the selected ship's own fixed weapon (gun or shotgun) ----
rep("// ---------------- game state ----------------", """// ---------------- game state ----------------
// The weapon a ship aims with its nose (first fixed mount), for lead / firing-aid maths.
function noseWeapon(ship) { const m = ship && S.defOf(ship).mounts.find((x) => x.type === 'fixed'); return S.WEAPONS[m ? m.weapon : 'gun']; }""")
rep("  const L = e && targetShip()?.hp > 0 ? S.leadPoint(g, e) : null;",
    "  const wpn = noseWeapon(selShip());\n  const L = e && targetShip()?.hp > 0 ? S.leadPoint(g, e, wpn.speed, wpn.life) : null;")
rep("    const L = S.leadPoint(ghost[i], foeProj[i]);",
    "    const L = S.leadPoint(ghost[i], foeProj[i], noseWeapon(selShip()).speed, noseWeapon(selShip()).life);")
rep("  const L = b.hp > 0 ? S.leadPoint(a, b) : null;\n  const aimNow",
    "  const wpn = noseWeapon(selShip());\n  const L = b.hp > 0 ? S.leadPoint(a, b, wpn.speed, wpn.life) : null;\n  const aimNow")

# ---- scenario from the URL (?scenario=intercept) until the picker exists; exits + escape ----
rep("let scenarioKey = 'instant3v3';",
    """let scenarioKey = new URLSearchParams(location.search).get('scenario') || 'instant3v3';
if (!SCENARIOS[scenarioKey]) scenarioKey = 'instant3v3';
let exits = {}, escaped = [];            // bomber exit points (from the scenario) and ships that got out
const ESCAPE_RADIUS = 200;               // m from its exit point: the bomber has escaped and leaves the fight""")
rep("  world = buildWorld(SCENARIOS[scenarioKey]);",
    "  world = buildWorld(SCENARIOS[scenarioKey]);\n  exits = Object.fromEntries(SCENARIOS[scenarioKey].ships.filter((e) => e.exit).map((e) => [e.id, e.exit])); escaped = [];")
rep("    const r = planShip(me, alive('a'), alive('b').filter((f) => f.id !== me.id), lastCmds, { targetId: aiTargets[me.id] });",
    "    const r = planShip(me, alive('a'), alive('b').filter((f) => f.id !== me.id), lastCmds, { targetId: aiTargets[me.id], exit: exits[me.id] });")
rep("""  setBullets(world.bullets);
  if (!gameOver && (!alive('a').length || !alive('b').length)) {""", """  setBullets(world.bullets);
  // bombers that reached their exit leave the fight
  for (const sh of [...world.ships]) {
    if (sh.hp > 0 && exits[sh.id] && S.len(S.sub(sh.pos, exits[sh.id])) <= ESCAPE_RADIUS) {
      escaped.push(sh); world.ships = world.ships.filter((x) => x.id !== sh.id);
      for (const o of [views[sh.id].mesh, views[sh.id].ghost, views[sh.id].rib, views[sh.id].stick]) o.visible = false;
      console.log(`[turn ${turn}] ${sh.name} ESCAPED`);
    }
  }
  if (!gameOver && (!alive('a').length || !alive('b').length)) {""")
# roster: list escaped ships too
rep("""  world.ships.filter((s) => s.team === 'b').forEach((s) => {""",
    """  escaped.forEach((s) => { h += `<div class="rr foe dead">${s.name} <span class="tg">escaped</span></div>`; });
  world.ships.filter((s) => s.team === 'b').forEach((s) => {""")
# replay: carry turret angles through interpolation, aim barrels every frame
rep("ctl: h1.ctl, hp: h1.hp };\n}", "ctl: h1.ctl, hp: h1.hp, ta: h1.ta };\n}")
rep("  states.forEach((st, k) => setPlumes(views[st.id].mesh, st.hp > 0 ? st.ctl : S.neutralControls(), Math.sin(clockT * 50 + k)));",
    "  states.forEach((st, k) => { if (!views[st.id]) return; setPlumes(views[st.id].mesh, st.hp > 0 ? st.ctl : S.neutralControls(), Math.sin(clockT * 50 + k)); aimTurrets(views[st.id].mesh, st); });")
open(p, 'wb').write(s.encode())
print('main.js patched')
