# One-off (slice 2, step 6): asteroid clusters in the game: models, physics hookup, ghost warning, fx, menu toggle.
p = 'main.js'
s = open(p, 'rb').read().decode()


def rep(a, b, n=1):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, n)


rep("import { createFx } from './fx.js';", "import { createFx } from './fx.js';\nimport { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';")

# ---- replace the old decorative rocks with the real (colliding) asteroid clusters ----
a = s.index("// asteroids (scenery only")
b = s.index("// reference plane (height sticks land on it)")
s = s[:a] + """// asteroids: the Sosnowski "Asteroids Pack (rocky)" (CC-BY, models/CREDITS.md), web copy. Ten rock shapes, each
// centred and scaled to unit radius, drawn as one InstancedMesh per shape. Positions / sizes come from the match
// (spawn.js) and the same list is handed to the physics (S.setRocks), so what you see is what you hit.
const ROCK_VIS = 1 / 0.9;   // draw rocks a bit larger than their collision sphere (the mesh is lumpy, the sphere isn't)
let rockShapes = null, rockMeshes = [];
new GLTFLoader().load('models/asteroids_rocky.glb', (gltf) => {
  const shapes = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); g.computeBoundingSphere();
    const c = g.boundingSphere.center, r = g.boundingSphere.radius;
    g.translate(-c.x, -c.y, -c.z); g.scale(1 / r, 1 / r, 1 / r); g.computeBoundingSphere();
    const m = o.material.clone(); m.side = THREE.FrontSide;
    shapes.push({ geo: g, mat: m });
  });
  rockShapes = shapes; console.log(`[rocks] loaded ${shapes.length} rock shapes`);
  if (world) drawRocks(matchInfo?.rocks ?? []);
}, undefined, (e) => console.warn('[rocks] model failed to load', e));
function drawRocks(list) {
  for (const m of rockMeshes) { scene.remove(m); m.dispose(); }
  rockMeshes = [];
  if (!rockShapes || !list.length) return;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  rockShapes.forEach((sh, k) => {
    const mine = list.filter((r) => r.shape % rockShapes.length === k);
    if (!mine.length) return;
    const im = new THREE.InstancedMesh(sh.geo, sh.mat, mine.length);
    mine.forEach((r, i) => { Q.setFromEuler(E.set(...r.rot)); M.compose(v(r.pos), Q, new THREE.Vector3().setScalar(r.r * ROCK_VIS)); im.setMatrixAt(i, M); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); scene.add(im); rockMeshes.push(im);
  });
}
""" + s[b:]

# ---- per match: rocks into the physics and onto the screen ----
rep("  matchInfo = buildMatch(SCENARIOS[scenarioKey], { approach: match.approach, distance: match.distance, seed });",
    "  matchInfo = buildMatch(SCENARIOS[scenarioKey], { approach: match.approach, distance: match.distance, seed, rocks: match.rocks });\n  S.setRocks(matchInfo.rocks); drawRocks(matchInfo.rocks);")
rep("const match = { approach: URLP.get('approach') || 'random', distance: URLP.get('distance') || 'medium', seed: URLP.get('seed') || null };",
    "const match = { approach: URLP.get('approach') || 'random', distance: URLP.get('distance') || 'medium', seed: URLP.get('seed') || null, rocks: URLP.get('rocks') !== '0' };")
rep("console.log(`[match] ${scenarioKey}, approach ${matchInfo.approach}, distance ${match.distance}, seed ${seed}`);",
    "console.log(`[match] ${scenarioKey}, approach ${matchInfo.approach}, distance ${match.distance}, seed ${seed}, rocks ${matchInfo.rocks.length}`);")

# ---- ghost: warn when the plan hits a rock ----
rep("  plan = { ghost, foeProj, g, fg, winStart, winEnd, minErr, movingIndex: plan?.movingIndex ?? 0 };",
    """  const rk = ghost.findIndex((st) => st.rockHit);
  const rockHit = rk > 0 ? { frame: rk, ...ghost[rk].rockHit } : null;
  plan = { ghost, foeProj, g, fg, winStart, winEnd, minErr, rockHit, movingIndex: plan?.movingIndex ?? 0 };""")
rep("""  if (phase === 'planning' && plan && !gameOver) {
    marker('ghostEnd',""", """  if (phase === 'planning' && plan?.rockHit && !gameOver) marker('rockwarn', 'foe', `<span style="font-size:12px">⚠ ROCK −${plan.rockHit.damage.toFixed(1)} HP</span>`, v(plan.rockHit.pos));
  else hideMarker('rockwarn');
  if (phase === 'planning' && plan && !gameOver) {
    marker('ghostEnd',""")
rep("    h += row('End speed', `${S.len(plan.g.vel).toFixed(1)} m/s`);",
    "    h += row('End speed', `${S.len(plan.g.vel).toFixed(1)} m/s`);\n    if (plan.rockHit) h += row('ROCK IMPACT', `at ${(plan.rockHit.frame * S.SCRAMBLE.DT).toFixed(1)} s, −${plan.rockHit.damage.toFixed(1)} HP`, 'bad');")

# ---- menu toggle ----
rep("""    <label>Distance <select id="mDistance">${opt(DISTANCES, match.distance)}</select></label></div>""",
    """    <label>Distance <select id="mDistance">${opt(DISTANCES, match.distance)}</select></label>
    <label><input type="checkbox" id="mRocks" ${match.rocks ? 'checked' : ''}> Asteroid cover</label></div>""")
rep("match.approach = el.querySelector('#mApproach').value; match.distance = el.querySelector('#mDistance').value; match.seed = null;",
    "match.approach = el.querySelector('#mApproach').value; match.distance = el.querySelector('#mDistance').value; match.rocks = el.querySelector('#mRocks').checked; match.seed = null;")
rep("get mr() { return mr; }, fx,", "get mr() { return mr; }, fx, get rockMeshes() { return rockMeshes; }, get rockShapes() { return rockShapes; },")
open(p, 'wb').write(s.encode())
print('main.js patched')

p = 'index.html'
s = open(p, 'rb').read().decode()
rep('<script type="importmap">{ "imports": { "three": "./vendor/three.module.js" } }</script>',
    '<script type="importmap">{ "imports": { "three": "./vendor/three.module.js", "three/addons/": "./vendor/jsm/" } }</script>')
open(p, 'wb').write(s.encode())
print('index.html patched')

p = 'fx.js'
s = open(p, 'rb').read().decode()
rep("""    if (ev.type === 'burst') burst(ev.pos);
    else if (ev.type === 'hit' && !ev.flak) hit(ev.pos);   // flak damage already has its burst
    else if (ev.type === 'hit' && ev.flak) hit(ev.pos);""",
    """    if (ev.type === 'burst') burst(ev.pos);
    else if (ev.type === 'hit') hit(ev.pos);
    else if (ev.type === 'rock') { hit(ev.pos); live.push(sparks(ev.pos, 30, 60, 1.0, 0xd8c8b0, 0.08)); } // ship strikes rock
    else if (ev.type === 'rockhit') live.push(sparks(ev.pos, 5, 40, 0.35, 0xffe0b0, 0.04));             // round chips rock""")
open(p, 'wb').write(s.encode())
print('fx.js patched')
