import * as THREE from 'three';
import * as S from './sim.js';
import { planShip } from './ai_zerog.js'; // zero-g pilot draft v2 (beat v1 on held-out seeds: checks/harness/judge_v2_vs_v1.txt)
import { SCENARIOS } from './data/scenarios.js';
import { buildMatch, arrivals, pendingWaves, APPROACHES, DISTANCES } from './spawn.js';
import { evaluate } from './objectives.js';
import { createFx } from './fx.js';
import { createRecorder, download as downloadMatch, codeHash } from './matchrec.js';
import { applyBomberPreset, resetBomberPreset, CURRENT as BOMBER_CURRENT } from './tuning.js';
import { replayRecord } from './replay.js';
import { MAPS, mapOf } from './data/maps.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ---------------- palette (Scramble StreamingAssets/Config/Palette*.txt) ----------------
const PAL = {
  you: { proj: 0x3990FF, projA: 0x96 / 255, hist: 0x3990FF, histA: 0xC8 / 255, ghost: 0x3192CC, ghostA: 0x5F / 255, moving: 0x1B486C, stickHi: 0x64FFFF, body: 0x5c86b8 },
  foe: { proj: 0xFF394B, projA: 0x96 / 255, hist: 0xFF3942, histA: 0xC8 / 255, ghost: 0xE20400, ghostA: 0xA0 / 255, moving: 0xFDC0CA, stickHi: 0xFF696C, body: 0xb85c5c },
  gaining: 0x47d147, // FlightPathConfig GainingSpeedTint
  stress: 0xff9537,  // FlightPathConfig StressColor (used here for "losing speed")
};
const v = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const qq = (a) => new THREE.Quaternion(a[0], a[1], a[2], a[3]);

// ---------------- renderer / scene ----------------
const view = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
view.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02030a);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.5, 200000);
// centre the 3D view in the space ABOVE the cockpit panel
function fitView() {
  renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight;
  const panel = document.getElementById('cockpit');
  let shift = 0;
  if (panel) {
    // shrink the cockpit to fit narrow windows
    panel.style.transform = 'translateX(-50%)';
    const k = Math.min(1, (innerWidth - 16) / panel.offsetWidth);
    panel.style.transform = `translateX(-50%) scale(${k})`; panel.style.transformOrigin = 'bottom center';
    shift = Math.round((panel.offsetHeight * k + 10) * 0.5);
  }
  camera.setViewOffset(innerWidth, innerHeight, 0, shift, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
}
addEventListener('resize', fitView); fitView();

const sunDir = new THREE.Vector3(0.6, 0.35, 0.7).normalize();
const sun = new THREE.DirectionalLight(0xfff2e0, 2.6); sun.position.copy(sunDir.clone().multiplyScalar(1000)); scene.add(sun);
scene.add(new THREE.HemisphereLight(0x4060a0, 0x101018, 0.6));
scene.add(new THREE.AmbientLight(0x202838, 0.5));

// deterministic RNG for scenery
let sSeed = 7; const srnd = () => { sSeed = (sSeed * 16807) % 2147483647; return sSeed / 2147483647; };

// stars
{
  const n = 4000, p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = srnd() * 2 - 1, th = srnd() * Math.PI * 2, r = 90000;
    const s = Math.sqrt(1 - u * u);
    p.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th)], i * 3);
    const b = 0.4 + srnd() * 0.6, tint = srnd();
    c.set([b * (tint > 0.8 ? 1 : 0.85), b * 0.9, b * (tint < 0.2 ? 0.7 : 1)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true })));
}
// distant planet + sun disc: a big fixed orientation cue
{
  const planet = new THREE.Mesh(new THREE.SphereGeometry(9000, 64, 32), new THREE.MeshStandardMaterial({ color: 0x3b5d7a, roughness: 1 }));
  planet.position.set(-50000, -26000, -70000); scene.add(planet);
  const atm = new THREE.Mesh(new THREE.SphereGeometry(9400, 64, 32), new THREE.MeshBasicMaterial({ color: 0x6fa8ff, transparent: true, opacity: 0.12, side: THREE.BackSide }));
  atm.position.copy(planet.position); scene.add(atm);
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), new THREE.MeshBasicMaterial({ color: 0xfff4d6 }));
  sunDisc.position.copy(sunDir.clone().multiplyScalar(85000)); scene.add(sunDisc);
}
// asteroids: the Sosnowski "Asteroids Pack (rocky)" (CC-BY, models/CREDITS.md), web copy. Ten rock shapes, each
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
// reference plane (height sticks land on it) + arena bounds
{
  const grid = new THREE.PolarGridHelper(S.SCRAMBLE.BOUNDS_RADIUS, 16, 10, 96, 0x1d3a5a, 0x12243a);
  grid.material.transparent = true; grid.material.opacity = 0.45; scene.add(grid);
  const bounds = new THREE.Mesh(new THREE.SphereGeometry(S.SCRAMBLE.BOUNDS_RADIUS, 32, 16), new THREE.MeshBasicMaterial({ color: 0x3355aa, wireframe: true, transparent: true, opacity: 0.05 }));
  scene.add(bounds);
}
// dust motes around the camera, fixed in the world: shows your own motion
const DUST_N = 700, DUST_R = 160;
const dustPos = new Float32Array(DUST_N * 3), dustWorld = [];
for (let i = 0; i < DUST_N; i++) dustWorld.push(new THREE.Vector3((srnd() * 2 - 1) * DUST_R, (srnd() * 2 - 1) * DUST_R, (srnd() * 2 - 1) * DUST_R));
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x8899aa, size: 0.6, transparent: true, opacity: 0.55 }));
dust.frustumCulled = false; scene.add(dust);
function updateDust() {
  const c = camera.position, span = DUST_R * 2;
  for (let i = 0; i < DUST_N; i++) {
    const w = dustWorld[i];
    let x = w.x - c.x, y = w.y - c.y, z = w.z - c.z;
    x = ((x % span) + span * 1.5) % span - DUST_R; y = ((y % span) + span * 1.5) % span - DUST_R; z = ((z % span) + span * 1.5) % span - DUST_R;
    dustPos[i * 3] = c.x + x; dustPos[i * 3 + 1] = c.y + y; dustPos[i * 3 + 2] = c.z + z;
  }
  dustGeo.attributes.position.needsUpdate = true;
}

// ---------------- ship model ----------------
// The fighter model (2026-12-01, built by the user in Blender: models/fighter_v1.glb, source models/src/fighter_v1.blend).
// Same axes as the sim (nose -Z, up +Y, metres). Empties under 'Mounts' carry extras { kind: main | retro | rcs | gun,
// group }; each mount's local +Y is the way its exhaust (or round) leaves. Loaded before anything is drawn; if it
// fails, the old procedural fighter is used.
const FIGHTER_MODEL = await new GLTFLoader().loadAsync('models/fighter_v1.glb').then((g) => g.scene, (e) => { console.warn('[ship] fighter_v1.glb failed, using the old shape', e); return null; });
const TEAM_PAINT = new Set(['Material', '']); // hull parts painted in the team colour (the rest keep their own materials)
const RCS_TORQUE_LOOK = 0.6; // RCS jets that would turn the ship the commanded way also glow, at this share (readability)
function makeFighterModel(bodyColor, opts) {
  const g = new THREE.Group(), m = FIGHTER_MODEL.clone(true); g.add(m);
  const ghostMat = opts.ghost ? new THREE.MeshBasicMaterial({ color: opts.ghostColor, transparent: true, opacity: opts.ghostAlpha, depthWrite: false }) : null;
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.4, roughness: 0.5 });
  const mounts = [];
  m.traverse((o) => {
    if (o.isMesh) {
      if (ghostMat) o.material = ghostMat;
      else if (TEAM_PAINT.has(o.material?.name ?? '')) o.material = paint;
    } else if (o.userData?.kind) mounts.push(o);
  });
  if (opts.ghost) return g;
  m.updateMatrixWorld(true);
  const pl = { jets: [] };
  const cone = (len, r, color) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, len, 10, 1, true), plumeMat(color)); c.geometry.translate(0, -len / 2, 0); c.rotation.x = Math.PI; return c; }; // tip at the mount, opening along +Y
  const SIZE = { main: [10, 1.4, 0x7fb6ff], retro: [5, 0.55, 0xffb36b], rcs: [3, 0.28, 0xe8f2ff] };
  for (const o of mounts) {
    const kind = o.userData.kind; if (!SIZE[kind]) continue;
    const holder = new THREE.Group(); o.add(holder); const c = cone(...SIZE[kind]); holder.add(c);
    // body-frame exhaust direction and position (the model sits at the group origin, unrotated)
    const pos = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), ex = new THREE.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())).normalize();
    const f = ex.clone().negate(), torque = new THREE.Vector3().crossVectors(pos, f); // push and turning moment this jet gives
    pl.jets.push({ kind, mesh: c, f, torque: torque.lengthSq() > 1e-6 ? torque.normalize() : null });
  }
  const main = mounts.find((o) => o.userData.kind === 'main');
  // kick: the same big cone + glow as before
  const kc = cone(34, 4.2, 0xffc27a); kc.rotation.set(0, 0, 0); kc.geometry.translate(0, 0, 0); pl.kick = kc; kc.visible = false; g.add(kc);
  pl.kickGlow = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), plumeMat(0xfff0d0)); pl.kickGlow.material.opacity = 0.55; pl.kickGlow.visible = false; g.add(pl.kickGlow);
  g.userData.plumes = pl;
  const light = new THREE.PointLight(0x7fb6ff, 0, 40); light.position.copy(main ? new THREE.Vector3().setFromMatrixPosition(main.matrixWorld) : new THREE.Vector3(0, 0, 9)); light.position.z += 1; g.add(light); g.userData.engineLight = light;
  const kl = new THREE.PointLight(0xffb060, 0, 160); g.add(kl); g.userData.kickLight = kl;
  return g;
}
function plumeMat(color) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }); }
function makeShipMesh(bodyColor, opts = {}) {
  if (opts.look === 'bomber') return makeBomberMesh(bodyColor, opts);
  if (FIGHTER_MODEL && opts.look !== 'fighterOld') return makeFighterModel(bodyColor, opts);
  const g = new THREE.Group();
  const mat = opts.ghost
    ? new THREE.MeshBasicMaterial({ color: opts.ghostColor, transparent: true, opacity: opts.ghostAlpha, depthWrite: false })
    : new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.4, roughness: 0.5 });
  const dark = opts.ghost ? mat : new THREE.MeshStandardMaterial({ color: 0x22262c, metalness: 0.6, roughness: 0.4 });
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 2.0, 13, 8), mat); fus.rotation.x = -Math.PI / 2; fus.position.z = -1; g.add(fus);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(15, 0.35, 4.5), mat); wing.position.set(0, -0.2, 2.5); g.add(wing);
  for (const sx of [-1, 1]) { const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3, 4), mat); tip.position.set(sx * 7.5, 0.6, 3.2); g.add(tip); }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 3.5), mat); fin.position.set(0, 1.8, 4.2); g.add(fin);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), opts.ghost ? mat : new THREE.MeshStandardMaterial({ color: 0x9fd8ff, metalness: 0.9, roughness: 0.1, emissive: 0x112233 }));
  canopy.scale.set(0.9, 0.8, 2.2); canopy.position.set(0, 0.9, -2.5); g.add(canopy);
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.2, 1.4, 10, 1, true), dark); noz.rotation.x = Math.PI / 2; noz.position.z = 6.1; g.add(noz);
  if (opts.ghost) return g;
  // thruster plumes, scaled every frame from the *actual* (lagged) controls
  const pl = {};
  const cone = (len, r, color) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, len, 10, 1, true), plumeMat(color)); m.geometry.translate(0, -len / 2, 0); return m; };
  // main: points +Z
  pl.main = cone(10, 1.2, 0x7fb6ff); pl.main.rotation.x = Math.PI / 2; pl.main.position.z = 6.8; g.add(pl.main);
  // retro: two at the nose pointing -Z
  pl.retro = [];
  for (const sx of [-1, 1]) { const m = cone(5, 0.45, 0xffb36b); m.rotation.x = -Math.PI / 2; m.position.set(sx * 1.2, 0, -6.5); g.add(m); pl.retro.push(m); }
  // RCS: strafe + pushes +X so the jet on the LEFT fires toward -X
  const rcs = (dir, pos) => { const m = cone(3.5, 0.3, 0xe8f2ff); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir); m.position.copy(pos); g.add(m); return m; };
  pl.sx = [rcs(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(-1.6, 0, -3)), rcs(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(-7.8, 0, 3))];
  pl.sxn = [rcs(new THREE.Vector3(1, 0, 0), new THREE.Vector3(1.6, 0, -3)), rcs(new THREE.Vector3(1, 0, 0), new THREE.Vector3(7.8, 0, 3))];
  pl.vy = [rcs(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1.2, -3)), rcs(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -0.6, 3.5))];
  pl.vyn = [rcs(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1.4, -3)), rcs(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 3.4, 4.5))];
  // kick (burst thruster, user 2026-12-01: "a big burst of thrust"): one big hot cone + glow, pointed opposite the push and
  // fading over the 0.5 s burn (setPlumes, from the state's kk / kd)
  pl.kick = cone(34, 4.2, 0xffc27a); pl.kick.visible = false; g.add(pl.kick);
  pl.kickGlow = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), plumeMat(0xfff0d0)); pl.kickGlow.material.opacity = 0.55; pl.kickGlow.visible = false; g.add(pl.kickGlow);
  g.userData.plumes = pl;
  const light = new THREE.PointLight(0x7fb6ff, 0, 40); light.position.z = 9; g.add(light); g.userData.engineLight = light;
  const kl = new THREE.PointLight(0xffb060, 0, 160); g.add(kl); g.userData.kickLight = kl;
  return g;
}
const KICK_UP = new THREE.Vector3(0, -1, 0);
function setPlumes(mesh, ctl, flicker, st = null) {
  const pl = mesh.userData.plumes; if (!pl) return;
  if (pl.kick) { // burst thruster burning: exhaust opposite the push, full size at the start, shrinking as it burns out
    const u = st?.kk > 0 && S.KICK_DIRS[st.kd] ? st.kk / S.KICK.STEPS : 0, on = u > 0;
    pl.kick.visible = pl.kickGlow.visible = on; mesh.userData.kickLight.intensity = on ? 900 * u : 0;
    if (on) {
      const k = S.KICK_DIRS[st.kd], ex = new THREE.Vector3(-k[0], -k[1], -k[2]), s = (0.55 + 0.45 * u) * (0.9 + 0.1 * flicker);
      pl.kick.quaternion.setFromUnitVectors(KICK_UP, ex); pl.kick.position.copy(ex).multiplyScalar(4); pl.kick.scale.set(s, s * (0.6 + 0.4 * u), s);
      pl.kickGlow.position.copy(ex).multiplyScalar(7); pl.kickGlow.scale.setScalar(0.6 + 0.8 * u); mesh.userData.kickLight.position.copy(ex).multiplyScalar(8);
    }
  }
  const f = 0.85 + 0.15 * flicker;
  const sc = (m, x) => { m.visible = x > 0.02; m.scale.set(0.4 + 0.6 * x, x * f, 0.4 + 0.6 * x); };
  if (pl.jets) { // the model's mount points: main / retro by throttle; RCS by the push (and turn) they'd give
    const t = new THREE.Vector3(ctl.strafe, ctl.vert, 0), w = new THREE.Vector3(ctl.pitch, -ctl.yaw, -ctl.roll); // body frame, as sim.js step
    const wl = Math.min(1, w.length()); if (wl > 1e-6) w.normalize();
    for (const j of pl.jets) {
      const x = j.kind === 'main' ? ctl.main : j.kind === 'retro' ? ctl.retro
        : Math.min(1, Math.max(0, j.f.dot(t)) + (j.torque && wl > 1e-6 ? RCS_TORQUE_LOOK * wl * Math.max(0, j.torque.dot(w)) : 0));
      sc(j.mesh, x);
    }
    mesh.userData.engineLight.intensity = ctl.main * 60 * f; return;
  }
  sc(pl.main, ctl.main); pl.retro.forEach((m) => sc(m, ctl.retro));
  pl.sx.forEach((m) => sc(m, Math.max(0, ctl.strafe))); pl.sxn.forEach((m) => sc(m, Math.max(0, -ctl.strafe)));
  pl.vy.forEach((m) => sc(m, Math.max(0, ctl.vert))); pl.vyn.forEach((m) => sc(m, Math.max(0, -ctl.vert)));
  mesh.userData.engineLight.intensity = ctl.main * 60 * f;
}
// Bomber: the fighter shape at 2.3x, plus a dome + barrel per turret mount (barrels aimed every frame from st.ta).
function makeBomberMesh(bodyColor, opts) {
  const g = new THREE.Group();
  const inner = makeShipMesh(bodyColor, { ...opts, look: 'fighterOld' }); inner.scale.setScalar(2.3); g.add(inner); // the bomber keeps the old shape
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
const placeMesh = (mesh, st) => { mesh.position.set(st.pos[0], st.pos[1], st.pos[2]); mesh.quaternion.set(st.q[0], st.q[1], st.q[2], st.q[3]); };

// moving ghost: only for the selected ship (Scramble shows it for the selected aircraft)
const youMoving = makeShipMesh(0, { ghost: true, ghostColor: 0x5a9ad8, ghostAlpha: 0.22 }); scene.add(youMoving);

// ---------------- ribbons, lines, sticks ----------------
// Ribbon is oriented by the ship's right vector, so it shows roll as well as path.
function makeRibbon() {
  const geo = new THREE.BufferGeometry();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  mesh.frustumCulled = false; scene.add(mesh); return mesh;
}
function setRibbon(mesh, states, halfW, color, alpha, fac = null) { // fac(i): extra alpha factor per sample (turn cuts: the edited part brighter)
  const n = states.length, pos = new Float32Array(n * 2 * 3), col = new Float32Array(n * 2 * 4), idx = [];
  const c = new THREE.Color(color), cg = new THREE.Color(PAL.gaining), cl = new THREE.Color(PAL.stress), tmp = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const s = states[i], r = S.rightOf(s.q);
    const a = S.add(s.pos, S.scl(r, -halfW)), b = S.add(s.pos, S.scl(r, halfW));
    pos.set(a, i * 6); pos.set(b, i * 6 + 3);
    // tint by speed change across the sample (Scramble tints its ribbons by gaining / losing speed)
    const j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1);
    const dv = (S.len(states[j].vel) - S.len(states[k].vel)) / Math.max(1, j - k) / S.SCRAMBLE.DT; // m/s^2 along speed
    tmp.copy(c).lerp(dv > 0 ? cg : cl, Math.min(1, Math.abs(dv) / 15) * 0.8);
    const u = i / (n - 1);
    const fade = Math.min(1, u / 0.05, (1 - u) / 0.05 + 0.6); // KnownGradientAlpha-ish: fade in at start
    const al = alpha * fade * (fac ? fac(i) : 1);
    col.set([tmp.r, tmp.g, tmp.b, al], i * 8); col.set([tmp.r, tmp.g, tmp.b, al], i * 8 + 4);
    if (i < n - 1) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  mesh.geometry.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
  mesh.geometry = g;
}
function makeLine(color, opacity, dashed = false) {
  const mat = dashed ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 6, gapSize: 5, depthWrite: false })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const l = new THREE.Line(new THREE.BufferGeometry(), mat); l.frustumCulled = false; scene.add(l); return l;
}
function setLine(line, pts) {
  line.geometry.dispose(); line.geometry = new THREE.BufferGeometry().setFromPoints(pts.map((p) => (p.isVector3 ? p : v(p))));
  if (line.material.isLineDashedMaterial) line.computeLineDistances();
}
// height stick + base ring (Scramble HeightStickColors)
function makeStick(color, opacity) {
  const g = new THREE.Group();
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -1, 0)]), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  const ringPts = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * Math.PI * 2; ringPts.push(new THREE.Vector3(Math.cos(a) * 6, 0, Math.sin(a) * 6)); }
  const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  g.add(line, ring); g.userData = { line, ring }; scene.add(g); return g;
}
function setStick(st, p) {
  st.position.set(p[0], p[1], p[2]);
  st.userData.line.scale.y = p[1] === 0 ? 0.001 : p[1];
  st.userData.ring.position.y = -p[1];
}

const coastLine = makeLine(PAL.you.proj, 0.5, true);        // selected ship
const foeCoastLine = makeLine(PAL.foe.proj, 0.35, true);    // its target
// High speed (user 2026-11-29): warn when stopping from the end of your plan takes more than 2 turns of full brake.
// The sim's own brake autopilot (sim.js brakeCommand, cmd.brake) is run from the plan's end state until the ship is
// below STOP.SPEED, so it's what pressing BRAKE next turn would really do. In the world: the brake path from the end
// of your plan, a tick where 2 turns run out and a bar where you'd stop, labelled "STOP 2.6T" (FUI / phase line).
// On the HUD: an Evangelion-style caution panel (hard frame, condensed type, hazard stripes inside the panel).
// SHOW: turns from which the stop marker shows; CAUTION / WARN: amber panel / red panel; MAX: give up (turns);
// SPEED: m/s counted as stopped (the brake eases off near zero, so the last metres per second take long).
const STOP = { SHOW: 1, CAUTION: 1.5, WARN: 2, MAX: 8, SPEED: 1, BAR: 30 };
const brakeLine = makeLine(PAL.you.proj, 0.3);              // end of plan -> 2-turn point (or stop)
const overLine = makeLine(PAL.foe.proj, 0.85, true);        // past 2 turns -> stop point
const stopBar = makeLine(PAL.you.proj, 0.9), twoTick = makeLine(PAL.foe.proj, 0.9);
for (const o of [brakeLine, overLine, stopBar, twoTick]) o.visible = false;
let stopInfo = null;
function computeStop() {
  if (!plan?.g) return null;
  const N = S.FRAMES_PER_TURN, cmdB = { ...S.neutralControls(), brake: true }, pts = [plan.g.pos];
  let cur = plan.g, f = 0, at2 = null;
  while (f < N * STOP.MAX && S.len(cur.vel) >= STOP.SPEED) {
    cur = S.step(cur, cmdB); f++;
    if (f === N * STOP.WARN) at2 = { pos: cur.pos, k: pts.length };
    if (f % 5 === 0 || (at2 && at2.k === pts.length)) pts.push(cur.pos);
  }
  pts.push(cur.pos);
  return { turns: f / N, stopped: S.len(cur.vel) < STOP.SPEED, pos: cur.pos, pts, at2, speed: S.len(plan.g.vel), dist: S.len(S.sub(cur.pos, plan.g.pos)) };
}
function drawStop(show) {
  const st = show ? stopInfo : null, on = !!st && st.turns >= STOP.SHOW, warn = on && st.turns > STOP.WARN;
  brakeLine.visible = stopBar.visible = on; overLine.visible = twoTick.visible = warn;
  const el = document.getElementById('caution');
  const lvl = !st ? '' : st.turns > STOP.WARN ? 'warn' : st.turns > STOP.CAUTION ? 'caution' : '';
  el.className = lvl; el.style.display = lvl ? 'block' : 'none';
  if (lvl) {
    el.querySelector('.tag').textContent = lvl === 'warn' ? 'WARNING' : 'CAUTION';
    el.querySelector('.big').textContent = 'HIGH SPEED';
    el.querySelector('.sub').textContent = `${st.stopped ? st.turns.toFixed(1) : `>${STOP.MAX}`} TURNS TO STOP · ${st.speed.toFixed(0)} M/S · ${st.dist.toFixed(0)} M`;
  }
  if (!on) { hideMarker('stopmk'); return; }
  const cut = warn ? st.at2.k + 1 : st.pts.length;
  setLine(brakeLine, st.pts.slice(0, cut));
  if (warn) setLine(overLine, st.pts.slice(st.at2.k));
  stopBar.material.color.setHex(warn ? PAL.foe.proj : PAL.you.proj);
  stopFace();
}
// bars across the brake path, turned to face the camera (every frame while planning)
function stopFace() {
  const st = stopInfo; if (!st || !stopBar.visible) return;
  const bar = (line, p, w) => {
    const dir = S.norm(S.sub(st.pos, st.pts[0])), view = S.sub([camera.position.x, camera.position.y, camera.position.z], p);
    const side = S.scl(S.norm(S.cross(dir, view)), w / 2);
    setLine(line, [S.sub(p, side), S.add(p, side)]);
  };
  bar(stopBar, st.pos, STOP.BAR);
  if (twoTick.visible) bar(twoTick, st.at2.pos, STOP.BAR * 0.6);
  const warn = st.turns > STOP.WARN;
  marker('stopmk', warn ? 'foe' : 'you', `<span style="font:${warn ? 700 : 400} 11px Consolas,monospace;letter-spacing:1px;opacity:${warn ? 1 : 0.7}">STOP ${st.stopped ? st.turns.toFixed(1) : '>' + STOP.MAX}T</span>`, v(st.pos).add(new THREE.Vector3(0, 14, 0)));
}

// Firing aid = Scramble FiringAid.cs, values from level0: shown in planning while guns are ON.
const FA = { DEFAULT: 0xff9400, GOOD: 0x0cc003, LINE_LEN: 500, LINE_ALPHA: 0.5, RING_STEP: 5, RING_COUNT: 3, RING_THICK: 0.8, SPIN_HZ: 6 };
const gunLine = makeLine(FA.DEFAULT, FA.LINE_ALPHA);          // from the MOVING ghost, solid
const finalGunLine = makeLine(FA.DEFAULT, FA.LINE_ALPHA, true); // from the end-of-turn ghost, dashed
finalGunLine.material.dashSize = 20; finalGunLine.material.gapSize = 30;
function makeDashedRing(radius) {
  // 16 dashes with small gaps (Scramble dash size 5 / spacing 0.5), camera-facing, 0.8 m thick
  const g = new THREE.Group(), n = 16, mat = new THREE.MeshBasicMaterial({ color: FA.DEFAULT, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, len = Math.PI * 2 / n * 0.9;
    g.add(new THREE.Mesh(new THREE.RingGeometry(radius - FA.RING_THICK / 2, radius + FA.RING_THICK / 2, 6, 1, a0, len), mat));
  }
  g.userData.mat = mat; g.userData.spin = new THREE.Group(); scene.add(g); return g;
}
const aimRings = Array.from({ length: FA.RING_COUNT }, (_, i) => makeDashedRing(FA.RING_STEP * (i + 1)));
let aimSpin = 0;
function setFiringAidVisible(on) { gunLine.visible = finalGunLine.visible = on; aimRings.forEach((r) => (r.visible = on)); }
// i = moving-ghost frame. Aim point in the shooter's moving frame (bullets inherit ship velocity), at the same frame.
function updateFiringAid(i, dt) {
  const on = phase === 'planning' && !gameOver && cmd.fire && plan;
  setFiringAidVisible(!!on);
  if (!on) return;
  const g = plan.ghost[i], e = plan.foeProj?.[i], end = plan.g;
  setLine(gunLine, [g.pos, S.add(g.pos, S.scl(S.fwdOf(g.q), FA.LINE_LEN))]);
  setLine(finalGunLine, [end.pos, S.add(end.pos, S.scl(S.fwdOf(end.q), FA.LINE_LEN))]);
  const wpn = noseWeapon(selShip());
  const L = e && targetShip()?.hp > 0 ? S.leadPoint(g, e, wpn.speed, S.reachTime(wpn)) : null;
  aimRings.forEach((r) => (r.visible = !!L));
  if (!L) return;
  const rel = S.sub(L.point, g.pos), f = S.fwdOf(g.q);
  let err = S.len(S.cross(f, rel)); if (S.dot(rel, f) < 0) err = -err; // EngagementDefinition.AimingError
  aimSpin += dt * FA.SPIN_HZ * (Math.PI * 2 / 16);
  let first = true;
  aimRings.forEach((r, k) => {
    r.position.copy(v(L.point)); r.quaternion.copy(camera.quaternion);
    const good = first && err >= 0 && err < FA.RING_STEP * (k + 1);
    if (good) { first = false; r.rotateZ(aimSpin); }
    r.userData.mat.color.setHex(good ? FA.GOOD : FA.DEFAULT);
  });
  plan.aimErrNow = err;
}
const stickGhost = makeStick(PAL.you.stickHi, 0.25), stickFoeGhost = makeStick(PAL.foe.stickHi, 0.2);

// Lollipops: threats only (user 2026-11-29: nothing on your own ribbon). A ring with a stalk down to the y = 0 plane,
// like the height sticks; used for close passes (and flak bursts). Ring geometry is in the ring's local XY plane.
const LOLLI = { RING_R: 8 };
const lolliRingGeo = (() => { const pts = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * LOLLI.RING_R, Math.sin(a) * LOLLI.RING_R, 0)); } return new THREE.BufferGeometry().setFromPoints(pts); })();
const Z_AXIS = new THREE.Vector3(0, 0, 1);

// One view per ship: body, end-of-turn ghost, planned ribbon, last-turn ribbon, height stick.
const views = {};
function makeView(ship) {
  const pal = ship.team === 'a' ? PAL.you : PAL.foe;
  const def = S.defOf(ship);
  const mesh = makeShipMesh(pal.body, { look: def.look, def }); scene.add(mesh);
  mesh.traverse((o) => (o.userData.shipId = ship.id));
  const ghost = makeShipMesh(0, { ghost: true, ghostColor: pal.ghost, ghostAlpha: 0.4, look: def.look, def }); scene.add(ghost);
  return views[ship.id] = { mesh, ghost, rib: makeRibbon(), hist: makeRibbon(), stick: makeStick(pal.stickHi, 0.5) };
}
function clearViews() {
  for (const vw of Object.values(views)) for (const o of [vw.mesh, vw.ghost, vw.rib, vw.hist, vw.stick]) scene.remove(o);
  for (const k of Object.keys(views)) delete views[k];
}

// bullets, flak bursts, hit sparks: NFC-style effects (fx.js)
const fx = createFx(scene, camera);
if (new URLSearchParams(location.search).get('guns')) fx.setGunStyle(new URLSearchParams(location.search).get('guns'));
function setBullets(list) { fx.setBullets(list); }
function spawnFlash(p, ev) { fx.spawn(ev ?? { type: 'hit', pos: p }); }

// ---------------- game state ----------------
// The weapon a ship aims with its nose (first fixed mount), for lead / firing-aid maths.
function noseWeapon(ship) { const m = ship && S.defOf(ship).mounts.find((x) => x.type === 'fixed'); return S.WEAPONS[m ? m.weapon : 'gun']; }
const URLP = new URLSearchParams(location.search);

// "Could shoot" lines (docs/DANGER-PLAN.md step 2). You know where every enemy flies this turn (its committed
// orders drive the ghosts) but not whether it fires. So: a round every 1 / rate s along each enemy's path, as if it
// were firing, flying straight (rocks stop it). Drawn only when it passes within DANGER.R of one of your planned
// paths; where a round is within DANGER.CLOSE hit radii of your ship at the same moment, a red ring on your ribbon.
// R: draw the part of a round's path within R of your ribbon; RT: only rounds that come within RT of your ship at the
// same moment (a round crossing your ribbon when you're not there isn't a threat); CLOSE: ring if within CLOSE hit radii.
const DANGER = { R: +(URLP.get('dangerR') ?? 150), RT: +(URLP.get('dangerRT') ?? 100), CLOSE: 3, RINGS: 8 };
// Timing (user 2026-11-29: "not all of these lines are going to be a danger at the same time"): everything follows
// the moving ghost's clock (or the scrub time). A line is faint unless its dangerous moment (closest pass to you) is
// near the shown time; a bright head marks where each round would be at that time; rings light up when you reach them.
// NEAR: s within which a line is at its brightest; FADE: s over which it fades; DIM / LIT: faint and brightest line
// level (display brightness, 0-1); TAIL: faint tail behind each round's head, m (user: a 50 m streak read as a laser;
// the head is a dot like the real rounds' default look in fx.js, so a predicted round looks like the one it becomes).
const DANGER_T = { NEAR: 0.15, FADE: 0.25, DIM: 0.28, LIT: 0.6, TAIL: 8 };
const couldLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.8, dashSize: 12, gapSize: 9, depthWrite: false }));
couldLines.frustumCulled = false; couldLines.visible = false; scene.add(couldLines);
const couldHeads = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffb0a0, transparent: true, opacity: 0.45, depthWrite: false }));
couldHeads.frustumCulled = false; couldHeads.visible = false; scene.add(couldHeads);
const couldDots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffb0a0, size: 5, sizeAttenuation: false, transparent: true, depthWrite: false }));
couldDots.frustumCulled = false; couldDots.visible = false; scene.add(couldDots);
const FOE_RGB = new THREE.Color(PAL.foe.proj);
const dangerLevel = (dt) => (dt <= DANGER_T.NEAR ? 1 : Math.max(0, 1 - (dt - DANGER_T.NEAR) / DANGER_T.FADE)); // 1 = now, 0 = not now
const closeRings = Array.from({ length: DANGER.RINGS }, () => {
  const r = new THREE.Line(lolliRingGeo, new THREE.LineBasicMaterial({ color: PAL.foe.proj, transparent: true, opacity: 0.9, depthWrite: false })); r.visible = false; scene.add(r);
  r.userData.stick = makeStick(PAL.foe.stickHi, 0.45); r.userData.stick.visible = false; return r;
});
let danger = null; // { segs: [[p, q], ...], close: [{ pos, vel, t, by }] }
function rockCut(p, d) { // fraction of segment p -> p + d before it enters a rock (1 = clear)
  const k = S.segmentRock(p, d); if (!k) return 1;
  const rp = S.sub(p, k.pos), a = S.dot(d, d), b = 2 * S.dot(rp, d), c = S.dot(rp, rp) - k.r * k.r, disc = b * b - 4 * a * c;
  return disc < 0 ? 1 : Math.max(0, Math.min(1, (-b - Math.sqrt(disc)) / (2 * a)));
}
function couldShots() {
  const DT = S.SCRAMBLE.DT, N = S.FRAMES_PER_TURN, segs = [], close = [], rounds = [];
  // the selected ship only (all three squadron ribbons together covered the screen); Tab to see another ship's
  const myPaths = plans[sel] ? [{ id: sel, path: plans[sel], hr: S.defOf(shipById(sel)).hitRadius }] : [];
  const pts = myPaths.flatMap((me) => me.path.filter((_, j) => j % 3 === 0).map((st) => st.pos)); // your ribbons, sampled
  const nearYou = (p) => pts.some((q) => Math.abs(p[0] - q[0]) < DANGER.R && Math.abs(p[1] - q[1]) < DANGER.R && Math.abs(p[2] - q[2]) < DANGER.R && S.len(S.sub(p, q)) < DANGER.R);
  for (const s of world.ships) {
    const path = projs[s.id];
    if (!path || s.team === 'a' || s.hp <= 0) continue;
    const mk = S.defOf(s).mounts.findIndex((x) => x.type === 'fixed'); if (mk < 0) continue;
    const m = S.defOf(s).mounts[mk], w = S.WEAPONS[m.weapon], fires = [];
    // the sim's trigger timer exactly (sim.js:333, 356): tick down, fire when it reaches 0, reset to 1 / rate
    let wt = s.wt?.[mk] ?? 0;
    for (let f = 1; f <= N; f++) { wt = Math.max(0, wt - DT); if (wt <= 0) { fires.push(f); wt = 1 / w.rate; } }
    for (const f of fires) {
      const st = path[f], p0 = S.add(st.pos, S.qrot(st.q, m.at)), vel = S.add(st.vel, S.scl(S.fwdOf(st.q), w.speed));
      const reach = S.reachTime(w), life = reach * rockCut(p0, S.scl(vel, reach)), end = S.add(p0, S.scl(vel, life)), d = S.sub(end, p0), dd = S.dot(d, d);
      const round = { by: s.id, f, p0, vel, life, tc: null }; rounds.push(round);
      let threat = false;
      for (const me of myPaths) {
        let best = null; // same moment: the round vs your ship at that frame (this turn only)
        for (let j = f; j <= N && (j - f) * DT <= life; j++) {
          const gap = S.len(S.sub(S.add(p0, S.scl(vel, (j - f) * DT)), me.path[j].pos));
          if (!best || gap < best.gap) best = { gap, j };
        }
        if (!best || best.gap > DANGER.RT) continue;
        threat = true; round.tc = best.j * DT; // its dangerous moment: closest pass to you
        if (best.gap < DANGER.CLOSE * me.hr) close.push({ pos: me.path[best.j].pos, vel: me.path[best.j].vel, t: best.j * DT, by: s.id, on: me.id, gap: best.gap });
      }
      if (!threat) continue;
      // draw only the stretches of the round's path that pass within R of your ribbon (sampled every ~15 m)
      const nS = Math.max(1, Math.ceil(Math.sqrt(dd) / 15));
      let run = null;
      for (let q = 0; q <= nS; q++) {
        const p = S.add(p0, S.scl(d, q / nS));
        if (nearYou(p)) { if (!run) run = [p, p]; else run[1] = p; }
        else if (run) { segs.push({ a: run[0], b: run[1], round }); run = null; }
      }
      if (run) segs.push({ a: run[0], b: run[1], round });
    }
  }
  // one ring per ship per 0.25 s window (the closest pass in it), closest first
  close.sort((a, b) => a.gap - b.gap);
  const kept = [];
  for (const c of close) if (!kept.some((k) => k.on === c.on && Math.abs(k.t - c.t) < 0.25)) kept.push(c);
  const drawn = [...new Set(segs.map((sg) => sg.round))];
  return { segs, close: kept.slice(0, DANGER.RINGS), rounds, drawn };
}
let dangerShown = false;
function drawDanger(show) {
  dangerShown = show;
  couldLines.visible = show && !!danger?.segs.length;
  couldHeads.visible = couldDots.visible = couldLines.visible;
  closeRings.forEach((r, k) => {
    const c = show && danger?.close[k]; r.visible = r.userData.stick.visible = !!c; if (!c) return;
    r.position.set(c.pos[0], c.pos[1], c.pos[2]); r.scale.setScalar(1.4); setStick(r.userData.stick, c.pos);
    const dir = v(c.vel); if (dir.lengthSq() > 1e-6) r.quaternion.setFromUnitVectors(Z_AXIS, dir.normalize());
  });
  for (let k = 0; k < DANGER.RINGS; k++) if (!show || !danger?.close[k]) hideMarker('close' + k);
  drawPreview(show);
  if (!couldLines.visible) return;
  couldLines.geometry.dispose();
  const g = new THREE.BufferGeometry().setFromPoints(danger.segs.flatMap((sg) => [v(sg.a), v(sg.b)]));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(danger.segs.length * 6), 3));
  couldLines.geometry = g; couldLines.computeLineDistances();
  couldHeads.geometry.dispose();
  couldHeads.geometry = new THREE.BufferGeometry(); couldHeads.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, danger.drawn.length) * 6), 3));
  couldDots.geometry.dispose();
  couldDots.geometry = new THREE.BufferGeometry(); couldDots.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, danger.drawn.length) * 3), 3));
  dangerTime(plan ? plan.movingIndex * S.SCRAMBLE.DT : 0);
}
// Every frame while planning: t = the time the moving / scrub ghost shows.
function dangerTime(t) {
  if (!dangerShown) return;
  previewTime(t);
  if (!danger) return;
  if (couldLines.visible) {
    const col = couldLines.geometry.attributes.color.array;
    danger.segs.forEach((sg, k) => {
      // display level from DIM to LIT; vertex colours are linear, so undo the display gamma (^2.2) or "faint" isn't faint
      const L = (DANGER_T.DIM + (DANGER_T.LIT - DANGER_T.DIM) * dangerLevel(Math.abs(t - sg.round.tc))) ** 2.2;
      for (let e = 0; e < 2; e++) col.set([FOE_RGB.r * L, FOE_RGB.g * L, FOE_RGB.b * L], k * 6 + e * 3);
    });
    couldLines.geometry.attributes.color.needsUpdate = true;
    // heads: a short tracer streak where each drawn round would be at time t (fired by then, still flying), for the
    // rounds whose dangerous moment is near t
    const pos = couldHeads.geometry.attributes.position.array; let n = 0;
    for (const r of danger.drawn) {
      const age = t - r.f * S.SCRAMBLE.DT;
      if (age < 0 || age > r.life || Math.abs(t - r.tc) > DANGER_T.NEAR + DANGER_T.FADE) continue;
      const head = S.add(r.p0, S.scl(r.vel, age)), back = Math.min(DANGER_T.TAIL, age * S.len(r.vel));
      pos.set(S.sub(head, S.scl(S.norm(r.vel), back)), 6 * n); pos.set(head, 6 * n + 3); couldDots.geometry.attributes.position.array.set(head, 3 * n); n++;
    }
    couldHeads.geometry.setDrawRange(0, 2 * n); couldHeads.geometry.attributes.position.needsUpdate = true;
    couldDots.geometry.setDrawRange(0, n); couldDots.geometry.attributes.position.needsUpdate = true;
  }
  danger.close.forEach((c, k) => {
    const L = dangerLevel(Math.abs(t - c.t)), r = closeRings[k];
    r.material.opacity = 0.25 + 0.7 * L; r.scale.setScalar(1.4 * (1 + 0.25 * (L === 1 ? 1 : 0)));
    marker('close' + k, 'foe', `<span style="font:${L === 1 ? 600 : 400} 11px Consolas,monospace;opacity:${0.45 + 0.55 * L}">${c.t.toFixed(1)}</span>`, v(c.pos).add(new THREE.Vector3(0, LOLLI.RING_R * 1.4 + 6, 0)));
  });
}
// Flak + rounds already in flight (docs/DANGER-PLAN.md step 4). A short while after an edit, the real turn is run once
// with everyone's orders, except that every AI ship's guns are off (so it never shows whether they fire). Turrets fire
// on their own, so the flak shells and bursts in that run are exactly what will happen with your current plan (they
// aim at the nearest of your ships and fuse at its range). Rounds already flying at the start of the turn are known
// too: drawn solid (tracked). Same filters and clock as the could-shoot lines: selected ship, nearby, by time.
const FLAK_COL = 0xffb23b, PREVIEW_DELAY = 120, BURSTS = 10;
const flakLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: FLAK_COL, transparent: true, opacity: 0.6, dashSize: 8, gapSize: 7, depthWrite: false }));
flakLines.frustumCulled = false; flakLines.visible = false; scene.add(flakLines);
const flakDots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffd08a, size: 7, sizeAttenuation: false, transparent: true, depthWrite: false }));
flakDots.frustumCulled = false; flakDots.visible = false; scene.add(flakDots);
flakDots.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 64), 3));
const trackLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
trackLines.frustumCulled = false; trackLines.visible = false; scene.add(trackLines);
const trackDots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffb0a0, size: 5, sizeAttenuation: false, transparent: true, depthWrite: false }));
trackDots.frustumCulled = false; trackDots.visible = false; scene.add(trackDots);
trackDots.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 256), 3));
// a burst: one camera-facing ring of the blast radius with an X at the burst point, and a stalk to the plane
// (three rings as a wire sphere filled the screen when a burst was near the camera)
const burstX = new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([x, y]) => new THREE.Vector3(x * 0.25 * LOLLI.RING_R, y * 0.25 * LOLLI.RING_R, 0)));
const burstMarks = Array.from({ length: BURSTS }, () => {
  const g = new THREE.Group(), mat = new THREE.LineBasicMaterial({ color: FLAK_COL, transparent: true, opacity: 0.8, depthWrite: false });
  g.add(new THREE.Line(lolliRingGeo, mat), new THREE.LineSegments(burstX, mat));
  g.visible = false; scene.add(g); g.userData = { mat, stick: makeStick(FLAK_COL, 0.45) }; g.userData.stick.visible = false; return g;
});
let preview = null, previewTimer = null;
function schedulePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(runPreview, PREVIEW_DELAY); }
const gunsOff = (o) => (Array.isArray(o) ? o.map((p) => ({ t: p.t, cmd: { ...p.cmd, fire: false } })) : { ...o, fire: false });
function runPreview() {
  if (phase !== 'planning' || gameOver || !world || !plans[sel]) { preview = null; drawPreview(dangerShown); return; }
  const t0 = performance.now(), c = {};
  for (const s of mine()) c[s.id] = orderFor(s.id);
  for (const [id, o] of Object.entries(aiPlan?.turn === turn ? aiPlan.cmds : {})) c[id] = gunsOff(o);
  const r = S.resolveTurn(world, c), DT = S.SCRAMBLE.DT, me = plans[sel];
  const seen = new Map(); // bid -> { f0, from, f1, to, kind, team }
  r.hist.forEach((h, i) => { for (const b of h.bullets) { const e = seen.get(b.bid); if (e) { e.f1 = i; e.to = b.pos; } else seen.set(b.bid, { f0: i, from: b.pos, f1: i, to: b.pos, kind: b.kind, team: b.team }); } });
  const nearMe = (p, i) => S.len(S.sub(p, me[Math.min(i, me.length - 1)].pos));
  // flak bursts near the selected ship at that moment (or hitting it), with each shell's path from where it was fired
  const bursts = [];
  for (const e of r.events) {
    if (e.type !== 'burst' || shipById(e.by)?.team === 'a') continue;
    const sh = seen.get(e.bid), d = nearMe(e.pos, e.frame), hit = e.hits.find((h) => h.on === sel);
    if (d > DANGER.R && !hit) continue;
    bursts.push({ pos: e.pos, t: e.frame * DT, from: sh?.from ?? e.pos, t0: (sh?.f0 ?? e.frame) * DT, dmg: hit?.damage ?? 0, gap: d, bid: e.bid });
  }
  // shells fired this turn that burst NEXT turn (user 2026-11-29: "I spend a turn advancing, then the next turn there's
  // an aoe I can't avoid"). Next turn starts from each ship's last inputs, so run it once more with everyone holding
  // them (AI guns off, as above): where and when those shells burst if you keep your current controls - the time fuse
  // was set when fired, the proximity fuse can set one off earlier if you fly near it (a first try that assumed you
  // coast was 31-46 m and 0.1 s off on 3 of 6 shells for exactly that reason). t = 2.3 + time into next turn.
  const TT = (me.length - 1) * DT, flying = new Set(r.world.bullets.filter((b) => b.kind === 'flak' && b.team !== 'a').map((b) => b.bid));
  if (flying.size) {
    const c2 = {};
    for (const [id, o] of Object.entries(c)) { c2[id] = { ...S.lastCmd(o) }; delete c2[id].fw; } // this turn's fire window means nothing next turn
    const r2 = S.resolveTurn(r.world, c2), me2 = r2.hist.map((h) => h.ships.find((x) => x.id === sel)?.pos);
    for (const e of r2.events) {
      if (e.type !== 'burst' || !flying.has(e.bid) || !me2[e.frame]) continue;
      const gap = S.len(S.sub(e.pos, me2[e.frame])), hit = e.hits.find((h) => h.on === sel);
      if (gap > DANGER.R && !hit) continue;
      const sh = seen.get(e.bid);
      bursts.push({ pos: e.pos, t: TT + e.frame * DT, from: sh?.from ?? e.pos, t0: (sh?.f0 ?? 0) * DT, dmg: hit?.damage ?? 0, next: e.frame * DT, gap, bid: e.bid });
    }
  }
  bursts.sort((a, b) => a.gap - b.gap);
  // enemy rounds already flying at the start of the turn (tracked): their real path this turn, if they come near you
  const tracked = [], tsegs = [], pts = me.filter((_, j) => j % 3 === 0).map((st) => st.pos);
  const nearRib = (q) => pts.some((r) => S.len(S.sub(q, r)) < DANGER.R);
  for (const b of world.bullets) {
    if (b.team === 'a' || b.kind === 'flak') continue;
    const e = seen.get(b.bid), end = e ? e.f1 : 0, to = e ? e.to : b.pos;
    let best = 1e9, tc = 0;
    for (let i = 0; i <= end; i++) { const d = nearMe(S.add(b.pos, S.scl(b.vel, i * DT)), i); if (d < best) { best = d; tc = i * DT; } }
    if (best > DANGER.RT) continue;
    const tr = { from: b.pos, to, vel: b.vel, t1: end * DT, tc, bid: b.bid }; tracked.push(tr);
    const d = S.sub(to, b.pos), nS = Math.max(1, Math.ceil(S.len(d) / 15)); let run = null;
    for (let q = 0; q <= nS; q++) { const x = S.add(b.pos, S.scl(d, q / nS)); if (nearRib(x)) { if (!run) run = [x, x]; else run[1] = x; } else if (run) { tsegs.push({ a: run[0], b: run[1], tr }); run = null; } }
    if (run) tsegs.push({ a: run[0], b: run[1], tr });
  }
  preview = { turn, bursts: bursts.slice(0, BURSTS), tracked, tsegs, ms: performance.now() - t0, shells: [...seen.values()].filter((x) => x.kind === 'flak').length };
  drawPreview(dangerShown);
}
function drawPreview(show) {
  const p = show && preview?.turn === turn ? preview : null;
  flakLines.visible = flakDots.visible = !!p?.bursts.length;
  trackLines.visible = !!p?.tsegs.length; trackDots.visible = !!p?.tracked.length;
  burstMarks.forEach((g, k) => {
    const b = p?.bursts[k]; g.visible = g.userData.stick.visible = !!b;
    if (!b) { hideMarker('burst' + k); return; }
    g.position.set(...b.pos); g.scale.setScalar(S.WEAPONS.flak.blast / LOLLI.RING_R); setStick(g.userData.stick, b.pos);
  });
  if (!p) return;
  flakLines.geometry.dispose(); flakLines.geometry = new THREE.BufferGeometry().setFromPoints(p.bursts.flatMap((b) => [v(b.from), v(b.pos)])); flakLines.computeLineDistances();
  trackLines.geometry.dispose(); trackLines.geometry = new THREE.BufferGeometry().setFromPoints(p.tsegs.flatMap((sg) => [v(sg.a), v(sg.b)]));
  trackLines.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Math.max(1, p.tsegs.length) * 6), 3));
  previewTime(plan ? plan.movingIndex * S.SCRAMBLE.DT : 0);
}
const HIT_YELLOW = 0xffd84a, PAL_FOE_HEX = 0xff394b; // burst rings: will hit you / ghost inside it now
function previewTime(t) {
  const p = preview?.turn === turn ? preview : null;
  if (!p) return;
  const fp = flakDots.geometry.attributes.position.array; let n = 0;
  p.bursts.forEach((b, k) => {
    const L = dangerLevel(Math.abs(t - b.t)), g = burstMarks[k];
    // colour (user 2026-11-30): amber = passes near you; bright YELLOW = it will hit you; RED = this moment, your moving
    // ghost is inside it as it bursts (this turn's bursts only: the ghost never reaches next turn)
    const boom = b.dmg > 0 && b.next == null && t >= b.t - 0.1 && t <= b.t + 0.3, col = boom ? PAL_FOE_HEX : b.dmg > 0 ? HIT_YELLOW : FLAK_COL;
    if (g.userData.col !== col) { g.userData.col = col; g.userData.mat.color.setHex(col); g.userData.stick.userData.line.material.color.setHex(col); g.userData.stick.userData.ring.material.color.setHex(col); }
    g.userData.mat.opacity = b.dmg > 0 ? 0.55 + 0.45 * L : 0.2 + 0.75 * L; g.quaternion.copy(camera.quaternion);
    if (t >= b.t0 && t <= b.t && n < 64) { const u = b.t > b.t0 ? (t - b.t0) / (b.t - b.t0) : 1; fp.set(S.add(b.from, S.scl(S.sub(b.pos, b.from), u)), 3 * n++); }
    const lab = b.next != null ? `next turn ${b.next.toFixed(1)}${b.dmg ? ` <b>−${b.dmg.toFixed(1)} HP</b> if you hold` : ''}`
      : `${b.t.toFixed(1)}${b.dmg ? ` <b>−${b.dmg.toFixed(1)} HP</b>` : ''}`;
    marker('burst' + k, 'flakmk', `<span style="font:${L === 1 || b.dmg > 0 ? 600 : 400} 11px Consolas,monospace;color:#${col.toString(16).padStart(6, '0')};opacity:${b.dmg > 0 ? 1 : 0.45 + 0.55 * L}">${lab}</span>`, v(b.pos).add(new THREE.Vector3(0, S.WEAPONS.flak.blast + 8, 0)));
  });
  flakDots.geometry.setDrawRange(0, n); flakDots.geometry.attributes.position.needsUpdate = true;
  if (p.tsegs.length) {
    const col = trackLines.geometry.attributes.color.array; // solid (tracked = real), brighter than the could-shoot lines
    p.tsegs.forEach((sg, k) => { const L = (0.4 + 0.5 * dangerLevel(Math.abs(t - sg.tr.tc))) ** 2.2; for (let e = 0; e < 2; e++) col.set([FOE_RGB.r * L, FOE_RGB.g * L, FOE_RGB.b * L], k * 6 + e * 3); });
    trackLines.geometry.attributes.color.needsUpdate = true;
  }
  const tp = trackDots.geometry.attributes.position.array; let m = 0;
  for (const b of p.tracked) if (t <= b.t1 && m < 256) tp.set(S.add(b.from, S.scl(b.vel, t)), 3 * m++);
  trackDots.geometry.setDrawRange(0, m); trackDots.geometry.attributes.position.needsUpdate = true;
}
// Tracked during the turn (docs/DANGER-PLAN.md step 5). While a turn plays, every real enemy round that comes near
// the selected ship (same filters as planning: within RT of it at the same moment, drawn only within R of its path)
// gets a solid line from where it is now to where it really ends this turn (hit, expiry, turn end); flak shells get
// an amber line to their real burst and the blast ring. A round shows only once it has been fired. The dashed
// "could shoot" lines stay until the moment their round would have been fired: fired -> the solid line takes over;
// not fired -> the dashed line fades out.
const LIVE_MAX = 512, LIVE_FADE = 0.35; // segments; s for an unfired prediction to fade
const liveLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
liveLines.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LIVE_MAX * 6), 3));
liveLines.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(LIVE_MAX * 6), 3));
liveLines.frustumCulled = false; liveLines.visible = false; scene.add(liveLines);
const FLAK_RGB = new THREE.Color(FLAK_COL);
let live = null; // { rounds: [{ f0, f1, from, to, tc, flak, runs: [[ua, ub]], burst }], could: { segs, fired } | null }
function startLive(r, withCould) {
  const hist = r.hist, DT = S.SCRAMBLE.DT, me = hist.map((h) => h.ships.find((x) => x.id === sel)?.pos);
  if (!me[0]) { live = null; return; }
  const seen = new Map();
  hist.forEach((h, i) => { for (const b of h.bullets) { const e = seen.get(b.bid); if (e) { e.f1 = i; e.to = b.pos; } else seen.set(b.bid, { f0: i, f1: i, from: b.pos, to: b.pos, vel: b.vel, kind: b.kind, team: b.team, owner: b.owner }); } });
  const bursts = new Map(r.events.filter((e) => e.type === 'burst').map((e) => [e.bid, e]));
  const pts = me.filter((_, j) => j % 3 === 0);
  const nearRib = (q) => pts.some((p) => Math.abs(p[0] - q[0]) < DANGER.R && Math.abs(p[1] - q[1]) < DANGER.R && Math.abs(p[2] - q[2]) < DANGER.R && S.len(S.sub(p, q)) < DANGER.R);
  const rounds = [];
  for (const [bid, e] of seen) {
    if (e.team === 'a') continue;
    const flak = e.kind === 'flak', bu = flak ? bursts.get(bid) : null;
    let tc;
    if (flak) { // bursts near you at that moment (or hitting you), as in the preview
      if (!bu) continue;
      if (S.len(S.sub(bu.pos, me[Math.min(bu.frame, me.length - 1)])) > DANGER.R && !bu.hits.some((h) => h.on === sel)) continue;
      tc = bu.frame * DT;
    } else {
      let best = 1e9; tc = 0;
      for (let i = e.f0; i <= e.f1; i++) { const d = S.len(S.sub(S.add(e.from, S.scl(e.vel, (i - e.f0) * DT)), me[i])); if (d < best) { best = d; tc = i * DT; } }
      if (best > DANGER.RT) continue;
    }
    const to = bu ? bu.pos : e.to, d = S.sub(to, e.from), nS = Math.max(1, Math.ceil(S.len(d) / 15)), runs = []; let run = null;
    for (let q = 0; q <= nS; q++) { const u = q / nS; if (nearRib(S.add(e.from, S.scl(d, u)))) { if (!run) run = [u, u]; else run[1] = u; } else if (run) { runs.push(run); run = null; } }
    if (run) runs.push(run);
    // flak: the whole shell path (the burst ring shows where it ends); rounds: only the stretches near you
    rounds.push({ f0: e.f0, f1: bu ? bu.frame : e.f1, from: e.from, to, tc, flak, runs: flak ? [[0, 1]] : runs.filter((x) => x[1] > x[0]), burst: bu, dmg: bu?.hits.find((h) => h.on === sel)?.damage ?? 0 });
  }
  // which predicted rounds were really fired: same shooter, same step (a real round is in hist from its fire step)
  const fired = new Set([...seen.values()].filter((e) => e.kind !== 'flak').map((e) => `${e.owner}@${e.f0}`));
  live = { rounds, could: withCould && danger?.segs.length ? { segs: danger.segs, fired } : null, bursts: rounds.filter((x) => x.burst).slice(0, BURSTS) };
  if (live.could) { // reuse the planning geometry; heads, dots and rings are predictions of where you'd be hit: off
    couldLines.visible = true; couldHeads.visible = couldDots.visible = false;
  }
  liveLines.visible = true;
}
function stopLive() {
  live = null; liveLines.visible = false;
  burstMarks.forEach((g, k) => { g.visible = g.userData.stick.visible = false; hideMarker('burst' + k); });
}
function liveTime(fT) {
  if (!live) return;
  const DT = S.SCRAMBLE.DT, t = fT * DT, pos = liveLines.geometry.attributes.position.array, col = liveLines.geometry.attributes.color.array;
  let n = 0;
  for (const r of live.rounds) {
    if (fT < r.f0 || fT > r.f1) continue;
    const uc = r.f1 > r.f0 ? (fT - r.f0) / (r.f1 - r.f0) : 1, rgb = r.flak ? FLAK_RGB : FOE_RGB;
    const L = (0.4 + 0.5 * dangerLevel(Math.abs(t - r.tc))) ** 2.2, d = S.sub(r.to, r.from);
    for (const [ua, ub] of r.runs) {
      if (ub <= uc || n >= LIVE_MAX) continue;
      pos.set(S.add(r.from, S.scl(d, Math.max(ua, uc))), 6 * n); pos.set(S.add(r.from, S.scl(d, ub)), 6 * n + 3);
      for (let e = 0; e < 2; e++) col.set([rgb.r * L, rgb.g * L, rgb.b * L], 6 * n + 3 * e);
      n++;
    }
  }
  liveLines.geometry.setDrawRange(0, 2 * n); liveLines.geometry.attributes.position.needsUpdate = liveLines.geometry.attributes.color.needsUpdate = true;
  // blast rings: from when the shell is fired until a moment after it bursts
  burstMarks.forEach((g, k) => {
    const b = live.bursts[k], on = b && t >= b.f0 * DT && t <= b.tc + 0.4;
    g.visible = g.userData.stick.visible = !!on;
    if (!on) { hideMarker('burst' + k); return; }
    const L = dangerLevel(Math.abs(t - b.tc));
    g.position.set(...b.to); g.scale.setScalar(S.WEAPONS.flak.blast / LOLLI.RING_R); g.quaternion.copy(camera.quaternion); setStick(g.userData.stick, b.to);
    g.userData.mat.opacity = 0.2 + 0.75 * L;
    marker('burst' + k, 'flakmk', `<span style="font:${L === 1 ? 600 : 400} 11px Consolas,monospace;color:#ffb23b;opacity:${0.45 + 0.55 * L}">${b.tc.toFixed(1)}${b.dmg ? ` <b>−${b.dmg.toFixed(1)} HP</b>` : ''}</span>`, v(b.to).add(new THREE.Vector3(0, S.WEAPONS.flak.blast + 8, 0)));
  });
  // predictions: as in planning until their fire moment; then gone if fired (the solid line took over), fading if not
  const c = live.could;
  if (c) {
    const cc = couldLines.geometry.attributes.color.array;
    c.segs.forEach((sg, k) => {
      const tf = sg.round.f * DT, wasFired = c.fired.has(`${sg.round.by}@${sg.round.f}`);
      let L = DANGER_T.DIM + (DANGER_T.LIT - DANGER_T.DIM) * dangerLevel(Math.abs(t - sg.round.tc));
      if (t >= tf) L = wasFired ? 0 : L * Math.max(0, 1 - (t - tf) / LIVE_FADE);
      L = L ** 2.2;
      for (let e = 0; e < 2; e++) cc.set([FOE_RGB.r * L, FOE_RGB.g * L, FOE_RGB.b * L], k * 6 + e * 3);
    });
    couldLines.geometry.attributes.color.needsUpdate = true;
  }
}
// bomber defence preset under test (tuning.js); ?bombers=old plays the previous bombers
const BOMBER_PRESET = URLP.get('bombers') !== 'old';
if (BOMBER_PRESET) applyBomberPreset();
console.log(`[bombers] ${BOMBER_PRESET ? 'preset: turret lead, 1440 m flak, 1 shell/s, turrets x1.1, jinking' : 'old bombers'}`);
let scenarioKey = SCENARIOS[URLP.get('scenario')] ? URLP.get('scenario') : 'instant3v3';
// approach: 'random' or a key of APPROACHES; distance: near / medium / far; seed: any string (same seed = same start)
const match = { approach: URLP.get('approach') || 'random', distance: URLP.get('distance') || 'medium', seed: URLP.get('seed') || null, rocks: URLP.get('rocks') !== '0', map: MAPS[URLP.get('map')] ? URLP.get('map') : null };
let matchInfo = null;                     // what spawn.js actually built (approach chosen, seed, start list)
let exits = {}, escaped = [];            // bomber exit points (from the scenario) and ships that got out
const ESCAPE_RADIUS = 200;               // m from its exit point: the bomber has escaped and leaves the fight
// A scenario's ship list -> live sim ships (side 'a' = player, 'b' = AI)
function buildWorld(entries) {
  return { ships: entries.map((e) => S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name ?? e.id.toUpperCase(), kicks: e.kicks })), bullets: [] };
}
// Ships you command: your side's fighters. Your bombers fly themselves (AI) toward their exit.
const commandable = (sh) => sh.team === 'a' && S.defOf(sh).role !== 'bomber';
// world.ships: team 'a' = yours, team 'b' = enemy. cmds: your orders per ship. sel: selected ship id.
let recorder = null, planStart = 0, CODE = '?'; // match recorder (Export match), when this turn's planning began, game code hash
codeHash().then((h) => { CODE = h; }).catch(() => {});
let matchLog = [], mr = null; // every resolved turn of this match; mr = full-match replay state
let aiMem = {}; // per-ship AI pilot memory (dodge pairs)
const partSel = {}; // ship id -> which part of its turn the cockpit edits (turn cuts)
let world, cmds, cmd, lastCmds, targets, aiTargets, sel, turn, phase, lastResult, replay, plan, plans, projs, gameOver;
const shipById = (id) => world.ships.find((s) => s.id === id);
const alive = (team) => world.ships.filter((s) => s.team === team && s.hp > 0);
const mine = () => world.ships.filter((s) => commandable(s) && s.hp > 0);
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
  const seed = match.seed ?? String(Math.floor(Math.random() * 1e9));
  matchInfo = buildMatch(SCENARIOS[scenarioKey], { approach: match.approach, distance: match.distance, seed, map: mapOf(match) });
  // played loadout (scenario.playTypes, none set today). Types don't move spawns or the map.
  for (const e of matchInfo.ships) e.type = SCENARIOS[scenarioKey].playTypes?.[e.id] ?? e.type;
  S.setRocks(matchInfo.rocks); drawRocks(matchInfo.rocks);
  // approach is stored as the SETTING (e.g. 'random'), not the resolved type: buildMatch draws from the seed to resolve it
  recorder = createRecorder({ game: CODE, bombers: BOMBER_PRESET ? BOMBER_CURRENT : 'old', enemyGhosts: 'truth', // AI plans first; red ghosts = its real orders (2026-11-29)
    scenario: scenarioKey, seed, approach: match.approach, approachResolved: matchInfo.approach, distance: match.distance, map: matchInfo.map,
    ships: matchInfo.ships.map((e) => ({ id: e.id, team: e.side, type: e.type })) });
  planStart = performance.now();
  world = buildWorld(matchInfo.ships);
  exits = Object.fromEntries(matchInfo.ships.filter((e) => e.exit).map((e) => [e.id, e.exit])); escaped = [];
  console.log(`[match] ${scenarioKey}, approach ${matchInfo.approach}, distance ${match.distance}, map ${matchInfo.map}, seed ${seed}, rocks ${matchInfo.rocks.length}`);
  world.ships.forEach(makeView);
  cmds = {}; lastCmds = {}; targets = {}; aiTargets = {}; aiMem = {};
  // turn 1: ships you command start with the main throttle at 0 (user 2026-11-29; was 30%); AI-flown ships keep 30%
  for (const s of world.ships) { lastCmds[s.id] = { ...S.neutralControls(), main: commandable(s) ? 0 : 0.3 }; if (commandable(s)) cmds[s.id] = [{ t: 0, cmd: { ...lastCmds[s.id] } }]; }
  for (const k of Object.keys(partSel)) delete partSel[k];
  turn = 1; phase = 'planning'; lastResult = null; replay = null; gameOver = null; plan = null; matchLog = []; mr = null; aiPlan = null;
  planAI();
  document.getElementById('mrbar').style.display = 'none'; document.getElementById('cockpit').classList.remove('mr');
  document.getElementById('banner').style.display = 'none';
  select(mine()[0]?.id, true);
  placeShips(world.ships);
  for (const k in fireWins) delete fireWins[k]; undoReset();
}
function select(id, snap = false) {
  const s = shipById(id); if (!s || !commandable(s) || s.hp <= 0) return;
  sel = id; partSel[id] = clamp(partSel[id] ?? 0, 0, cmds[id].length - 1); cmd = cmds[id][partSel[id]].cmd;
  if (snap) cam.snapQ = true;
  syncControls(); if (phase === 'planning') recomputePlan(); buildRoster();
}
// ---- turn cuts (docs/CUTS-PLAN.md step 3). Each of your ships' orders is a list of parts [{ t, cmd }], t in s from
// the start of the turn, snapped to 0.1 s; the cockpit edits ONE part (partSel). One part = exactly the old single order.
const CUT_SNAP = 0.1, TURN_T = S.SCRAMBLE.TURN_SIM_TIME;
const orderOf = (id) => (cmds[id].length === 1 ? cmds[id][0].cmd : cmds[id]);
// ---- fire mode (user 2026-11-30): a toggle switch per ship. FREE = the trigger fires the whole part, or only inside
// brackets you drag on the FIRE strip under the turn bar. SMART = fires only at moments the scope says a round hits
// (inside the red ring: the green track). Both become a fire window on the order (sim.js inFireWindow), so the turn,
// the previews and the replay file all agree; the trigger still has to be pulled. Brackets clear every turn.
const fireMode = {}, fireWins = {}; // fireWins[id] = [[t0, t1], ...] seconds, FREE only
const modeOf = (id) => fireMode[id] ?? 'smart'; // SMART by default (user 2026-11-30)
// SMART fires when a round would pass CLOSE, not only on a sure hit (user 2026-11-30: "only shoot when shots might be
// *close*"): the miss angle is inside CLOSE_X target sizes plus the weapon's spread cone. That ring is drawn dashed on
// the scope. CLOSE_X is a first guess, to tune by playing.
const SMART_FIRE = { CLOSE_X: 3 };
const smartDeg = (o, cone) => SMART_FIRE.CLOSE_X * o.r + cone; // radius of the SMART ring at that moment, degrees
const hitCache = new Map();
function hitFrames(id) { // sim steps where a round fired then would hit this ship's target (its known path)
  const me = shipById(id), tgt = targetShip(id), path = plans[id], foe = tgt ? projs[tgt.id] : null;
  if (!me || !tgt || !path || !foe) return [];
  const key = `${turn}|${tgt.id}|${JSON.stringify(cmds[id])}`, c = hitCache.get(id);
  if (c?.key === key) return c.f;
  const mount = S.defOf(me).mounts.find((x) => x.type === 'fixed'), cone = mount ? S.WEAPONS[mount.weapon].cone ?? 0 : 0, f = [];
  for (let i = 1; i < path.length; i++) { const o = noseVsLead(path, foe, i, me, tgt); if (o && Math.hypot(o.x, o.y) <= smartDeg(o, cone)) f.push(i); }
  hitCache.set(id, { key, f }); return f;
}
const runsOf = (frames) => { const out = []; for (const i of frames) { const r = out[out.length - 1]; if (r && i === r[1] + 1) r[1] = i; else out.push([i, i]); } return out; };
function fireWindow(id) { // null = whole turn
  if (modeOf(id) === 'smart') return runsOf(hitFrames(id));
  const w = fireWins[id]; if (!w?.length) return null;
  return w.map(([a, b]) => [S.stepOf(a) + 1, S.stepOf(b)]).filter(([a, b]) => b >= a);
}
function orderFor(id) { // the order as the sim gets it: orderOf + the fire window on every part
  const fw = fireWindow(id), add = (c) => (fw ? { ...c, fw } : { ...c });
  return cmds[id].length === 1 ? add(cmds[id][0].cmd) : cmds[id].map((x) => ({ t: x.t, cmd: add(x.cmd) }));
}
const partAt = (parts, t) => { let k = 0; while (k + 1 < parts.length && parts[k + 1].t <= t + 1e-9) k++; return k; };
const snapT = (t, lo, hi) => +clamp(Math.round(t / CUT_SNAP) * CUT_SNAP, lo, hi).toFixed(1);
function selectPart(k) {
  const p = cmds[sel]; if (!p) return;
  partSel[sel] = clamp(k, 0, p.length - 1); cmd = p[partSel[sel]].cmd; onCmdChanged();
}
// cut the selected ship's turn at time t: the new part starts with the inputs of the part it splits, so nothing moves
// until you edit it; the cockpit then edits the new part (you cut to change what comes after)
function cutAt(t) {
  const p = cmds[sel]; if (!p || phase !== 'planning') return;
  t = snapT(t, CUT_SNAP, TURN_T - CUT_SNAP);
  const j = p.findIndex((x) => Math.abs(x.t - t) < 1e-6); if (j >= 0) return selectPart(j);
  const k = partAt(p, t), { kick, ...c } = p[k].cmd; p.splice(k + 1, 0, { t, cmd: c }); selectPart(k + 1); // a kick stays on its own part
}
// remove cut k (k >= 1): the part before it carries on to the next cut
function removeCut(k) {
  const p = cmds[sel]; if (!p || k < 1 || k >= p.length || phase !== 'planning') return;
  p.splice(k, 1); selectPart(partSel[sel] >= k ? partSel[sel] - 1 : partSel[sel]);
}
function moveCut(k, t) {
  const p = cmds[sel]; if (!p || k < 1 || k >= p.length || phase !== 'planning') return;
  const lo = p[k - 1].t + CUT_SNAP, hi = (p[k + 1]?.t ?? TURN_T) - CUT_SNAP;
  if (lo > hi + 1e-9) return;
  const nt = snapT(t, lo, hi); if (nt !== p[k].t) { p[k].t = nt; onCmdChanged(); }
}
function cycleSelection(dir = 1) {
  const m = mine(); if (!m.length) return;
  const i = m.findIndex((s) => s.id === sel);
  select(m[(i + dir + m.length) % m.length].id);
}

// recompute ghosts: the SAME sim the turn will run. Every one of your ships, plus every enemy flying its committed orders.
function recomputePlan() {
  plans = {}; projs = {};
  for (const s of world.ships) {
    if (s.hp <= 0) continue;
    if (commandable(s)) plans[s.id] = S.predict(s, orderOf(s.id));
    else projs[s.id] = S.predict(s, (aiPlan?.turn === turn && aiPlan.cmds[s.id]) || lastCmds[s.id]);
  }
  danger = couldShots(); schedulePreview();
  const ghost = plans[sel];
  if (!ghost) { plan = null; drawPlans(); return; }
  const tgt = targetShip(), foeProj = tgt ? projs[tgt.id] : null;
  const g = ghost[ghost.length - 1], fg = foeProj ? foeProj[foeProj.length - 1] : null;
  let winStart = null, winEnd = null, minErr = 180;
  if (foeProj) for (let i = 0; i < ghost.length; i++) {
    const L = S.leadPoint(ghost[i], foeProj[i], noseWeapon(selShip()).speed, S.reachTime(noseWeapon(selShip())));
    if (!L) continue;
    const err = Math.acos(Math.max(-1, Math.min(1, S.dot(S.fwdOf(ghost[i].q), L.dir)))) * 180 / Math.PI;
    minErr = Math.min(minErr, err);
    if (err < 2.5) { if (winStart === null) winStart = i; winEnd = i; }
  }
  const rk = ghost.findIndex((st) => st.rockHit);
  const rockHit = rk > 0 ? { frame: rk, ...ghost[rk].rockHit } : null;
  plan = { ghost, foeProj, g, fg, winStart, winEnd, minErr, rockHit, movingIndex: plan?.movingIndex ?? 0 };
  computeAim();
  drawPlans();
}
// Aim scope (user 2026-11-29: "in 3d space it can be kind of hard to figure out the aim"). A console MFD centred on the
// lead point (where your rounds meet the target): your nose's track over the turn, in your ship's own axes (up = pitch
// up, right = yaw right), so a miss reads as "a bit high and left". The circle is the target's real hit sphere at that
// range (atan(hit radius / range)), the green part of the track is where a round fired then would hit. The cue re-flies
// your plan with ONE more tap of pitch and of yaw on the part you're editing and solves how many taps close the gap.
function noseVsLead(path, foe, f, me = selShip(), tgt = targetShip()) {
  // a round fired at frame f flies straight from the muzzle (as the sim fires it, the could-shoot lines match it to 0 m)
  // against the target's KNOWN path (the AI commits first); past the turn's end the target is extrapolated in a straight
  // line. Closest approach is solved inside each step (rounds cover ~20 m a step). The miss is put in the shooter's own
  // axes at the moment of firing (right = yaw, up = pitch) as an angle at that range: where the nose was, relative to
  // where it had to be. (First version used the lead point, which assumes the target flies straight: wrong vs a
  // manoeuvring AI - a "hit" on the scope missed in the real turn.)
  const m = S.defOf(me).mounts.find((x) => x.type === 'fixed'); if (!m) return null;
  const w = S.WEAPONS[m.weapon], DT = S.SCRAMBLE.DT, g = path[f], N = foe.length - 1, last = foe[N];
  const p0 = S.add(g.pos, S.qrot(g.q, m.at)), vel = S.add(g.vel, S.scl(S.fwdOf(g.q), w.speed));
  const tp = (j) => (j <= N ? foe[j].pos : S.add(last.pos, S.scl(last.vel, (j - N) * DT)));
  const rp = (j) => S.add(p0, S.scl(vel, (j - f) * DT));
  let best = null;
  for (let j = f, jMax = f + Math.ceil(S.reachTime(w) / DT); j < jMax; j++) {
    const a0 = S.sub(rp(j), tp(j)), d = S.sub(S.sub(rp(j + 1), tp(j + 1)), a0), dd = S.dot(d, d);
    const u = dd > 0 ? clamp(-S.dot(a0, d) / dd, 0, 1) : 0, mv = S.add(a0, S.scl(d, u)), L = S.len(mv);
    if (!best || L < best.L) best = { L, mv, j: j + u };
    else if (L > best.L + 300) break; // past the closest pass
  }
  const range = S.len(S.scl(vel, (best.j - f) * DT)) || 1, r2d = 180 / Math.PI;
  const right = S.qrot(g.q, [1, 0, 0]), up = S.qrot(g.q, [0, 1, 0]);
  const rel = S.sub(foe[Math.min(f, N)].pos, g.pos), fw = S.fwdOf(g.q), along = S.dot(rel, fw);
  return { x: Math.atan2(S.dot(best.mv, right), range) * r2d, y: Math.atan2(S.dot(best.mv, up), range) * r2d, r: Math.atan(S.defOf(tgt).hitRadius / range) * r2d, range, missM: best.L,
    tx: Math.atan2(S.dot(rel, right), along) * r2d, ty: Math.atan2(S.dot(rel, up), along) * r2d, tBehind: along <= 0 };
}
let aim = null;
function computeAim() {
  aim = null;
  if (!plan?.foeProj || !targetShip() || targetShip().hp <= 0) return;
  const pts = [];
  for (let i = 0; i < plan.ghost.length; i++) { const o = noseVsLead(plan.ghost, plan.foeProj, i); if (o) pts.push({ i, ...o, d: Math.hypot(o.x, o.y), hit: o.missM <= S.defOf(targetShip()).hitRadius }); }
  if (!pts.length) { aim = { pts, out: true }; return; }
  // trigger moments: the sim's own fire timer (sim.js: tick down, fire at 0, reset to 1 / rate), as the could-shoot
  // lines do. A round only leaves the barrel then, so those are the moments that count (a shotgun fires every 0.67 s;
  // a green stretch of track between two pulls hits nothing). Guns off all turn: shown as if they were on.
  const parts = cmds[sel], k = partSel[sel] ?? 0, me = selShip(), D = S.defOf(me), mk = D.mounts.findIndex((m) => m.type === 'fixed');
  const fires = [], gunsOff = !parts.some((p) => p.cmd.fire);
  if (mk >= 0) {
    const w = S.WEAPONS[D.mounts[mk].weapon], order = orderFor(sel); let wt = me.wt?.[mk] ?? 0;
    for (let f = 1; f < plan.ghost.length; f++) { wt = Math.max(0, wt - S.SCRAMBLE.DT); const oc = S.cmdAt(order, f); if ((gunsOff || oc.fire) && (!oc.fw || S.inFireWindow(oc.fw, f)) && wt <= 0) { const o = pts.find((p) => p.i === f); if (o) fires.push(o); wt = 1 / w.rate; } }
  }
  const cone = mk >= 0 ? S.WEAPONS[D.mounts[mk].weapon].cone ?? 0 : 0;
  // the cue solves for the best trigger moment your inputs can still change (0.4 s or more into the part you're editing;
  // at the very start the nose is where it is)
  const pool = fires.length ? fires : pts, reach = pool.filter((p) => p.i * S.SCRAMBLE.DT >= parts[k].t + 0.4);
  const best = (reach.length ? reach : pool).reduce((a, b) => (b.missM < a.missM ? b : a));
  // the cue: effect of one tap on the part you're editing, at that frame (re-flown, so cuts and roll count)
  const tapEffect = (key, tap) => {
    const sgn = parts[k].cmd[key] + tap <= 1 ? 1 : -1, pp = parts.map((p) => ({ t: p.t, cmd: { ...p.cmd } }));
    pp[k].cmd[key] += sgn * tap;
    const o = noseVsLead(S.predict(me, pp.length === 1 ? pp[0].cmd : pp), plan.foeProj, best.i);
    return o ? [(o.x - best.x) * sgn, (o.y - best.y) * sgn] : [0, 0];
  };
  const P = tapEffect('pitch', KEY_TAP), Y = tapEffect('yaw', KEY_TAP * YAW_KEY_FACTOR), det = P[0] * Y[1] - P[1] * Y[0];
  let cue = null;
  if (Math.abs(det) > 1e-9) { // solve taps: P * a + Y * b = -(best.x, best.y)
    const a = (-best.x * Y[1] + best.y * Y[0]) / det, b = (-best.y * P[0] + best.x * P[1]) / det;
    cue = { pitch: a, yaw: b };
  }
  aim = { pts, fires, cone, gunsOff, best, cue, lateFrame: parts[k].t > best.i * S.SCRAMBLE.DT };
}
// Gun camera (user 2026-11-29: the plot "does not feel intuitive at all ... it just kind of spirals around"). The view
// down your nose at one moment, the moving ghost's (or the scrub time): crosshair = where the nose points; diamond +
// circle = where it has to point for a round fired NOW to hit (the target's known path, same maths as before, 10/10
// against real turns); red triangle = where the target actually is now. Fixed field of view (GCAM.FOV each side), so
// nothing zooms under you; off-view marks sit on the edge. It loops with the moving ghost; a trigger pull flashes the
// crosshair (green = that round hits). Press S: the nose comes up, the diamond drops - like any flight game.
const GCAM = { FOV: 10 };
// Two aim views, click the MFD to switch GUN CAM <-> SCOPE. First meant as a temporary A/B; the user kept both
// (2026-11-29, docs/STYLE.md "Open: aiming"): each must be clearly labelled.
let aimMode = 'scope'; // scope first: the more general view (user 2026-11-30)
function aimCueHtml() {
  const b = aim.best, miss = b.hit ? 0 : b.missM - S.defOf(targetShip()).hitRadius, t = (b.i * S.SCRAMBLE.DT).toFixed(1);
  const hits = aim.fires.filter((o) => o.hit).length;
  let cue = (aim.fires.length ? `${aim.gunsOff ? 'GUNS OFF · ' : ''}HITS ${hits}/${aim.fires.length} PULLS<br>` : '') + (miss === 0 ? `BEST ${t} s · ON` : `BEST ${t} s · ${miss.toFixed(0)} M OFF`);
  if (miss > 0 && aim.lateFrame) cue += ' · EDIT AN EARLIER PART';
  else if (miss > 0 && aim.cue) {
    const tap = (n, pos, neg) => (Math.abs(n) < 0.05 ? '' : `${n > 0 ? pos : neg}×${Math.abs(n) < 10 ? Math.abs(n).toFixed(1) : Math.round(Math.abs(n))}`);
    const parts = [tap(aim.cue.pitch, 'S', 'W'), tap(aim.cue.yaw, 'E', 'Q')].filter(Boolean);
    if (parts.length) cue += `<br><span style="color:#ffd84a">${parts.join(' · ')} TAPS</span>`;
  }
  return cue;
}
function drawAim() {
  const svg = document.getElementById('aimSvg'), cueEl = document.getElementById('aimCue'), scaleEl = document.getElementById('aimScale'), nameEl = document.getElementById('aimName');
  if (!svg) return;
  if (nameEl) nameEl.textContent = aimMode === 'gcam' ? 'GUN CAM ⇄' : 'SCOPE ⇄';
  // each view says what it is (user 2026-11-29: "each need to be clearly labeled so that people dont get confused")
  const subEl = document.getElementById('aimSub');
  if (subEl) subEl.textContent = aimMode === 'gcam' ? 'Your sight at the best shot · put + on ◇' : 'Your nose path over the turn · click to switch';
  const show = phase === 'planning' && !gameOver && aim;
  if (!show || !aim.pts.length) { svg.innerHTML = `<text y="4" text-anchor="middle" font-size="12" fill="#56677c">${!targetShip() ? 'NO TARGET' : show ? 'OUT OF GUN RANGE' : ''}</text>`; cueEl.textContent = ''; scaleEl.textContent = ''; return; }
  if (aimMode === 'gcam') drawGunCam(svg, scaleEl); else drawScope(svg, scaleEl);
  cueEl.innerHTML = aimCueHtml();
  aimTime(plan?.movingIndex ?? 0);
}
// Gun camera, FROZEN on the best trigger pull (user: the looping version made fine-tuning harder). The view down your
// nose at that moment: crosshair = where the nose points; diamond + ring = where it has to point for that round to hit;
// red triangle = where the target is then. Scrub the turn bar to look at another moment; let go and it returns to the
// best pull. Fixed field of view. Along the bottom: every trigger pull of the turn (green = hits), the shown one boxed.
function drawGunCam(svg, scaleEl) {
  const u = 90 / GCAM.FOV, N = S.FRAMES_PER_TURN;
  let h = '';
  for (let d = 2.5; d < GCAM.FOV; d += 2.5) { const q = d * u; h += `<path d="M${q},-3 v6 M${-q},-3 v6 M-3,${q} h6 M-3,${-q} h6" stroke="#2a3646"/>`; }
  h += `<g id="gcTgt"><path d="M0,-7 L6,4 L-6,4 Z" fill="none" stroke="#FF394B" stroke-width="1.5"/></g>`;
  h += `<g id="gcAim"><circle id="gcRing" fill="#ffd84a18" stroke="#ffd84a" stroke-width="1.5"/><path d="M0,-6 L6,0 L0,6 L-6,0 Z" fill="none" stroke="#ffd84a" stroke-width="1.5"/></g>`;
  h += `<g id="gcX" stroke="#c9d6e6" stroke-width="1.5"><line x1="-16" y1="0" x2="-5" y2="0"/><line x1="5" y1="0" x2="16" y2="0"/><line x1="0" y1="-16" x2="0" y2="-5"/><line x1="0" y1="5" x2="0" y2="16"/><circle r="1.5" fill="#c9d6e6" stroke="none"/></g>`;
  h += `<text id="gcT" x="-94" y="-86" font-size="11" fill="#56677c"></text>`;
  h += `<line x1="-90" y1="88" x2="90" y2="88" stroke="#1d2938"/>`;
  for (const o of aim.fires) { const x = -90 + 180 * o.i / N; h += `<rect x="${(x - 2).toFixed(1)}" y="84" width="4" height="8" fill="${o.hit ? '#0cc003' : '#c9d6e6'}"/>`; }
  h += `<rect id="gcSel" y="81" width="10" height="14" fill="none" stroke="#ffd84a" stroke-width="1.2"/>`;
  svg.innerHTML = h;
  scaleEl.textContent = `±${GCAM.FOV}°`;
}
function gunCamTime() {
  const svg = document.getElementById('aimSvg'), tgtEl = svg.querySelector('#gcTgt'), aimEl = svg.querySelector('#gcAim'), ring = svg.querySelector('#gcRing'), xEl = svg.querySelector('#gcX'), tEl = svg.querySelector('#gcT'), selEl = svg.querySelector('#gcSel');
  if (!aimEl) return;
  const j = scrub ? clamp(scrub.i, 0, plan.ghost.length - 1) : aim.best.i, o = aim.pts.find((p) => p.i === j), u = 90 / GCAM.FOV;
  if (aimEl.dataset.j === String(j)) return; // frozen: nothing to redo until the moment changes
  aimEl.dataset.j = String(j);
  tEl.textContent = `${scrub ? '' : 'BEST '}${(j * S.SCRAMBLE.DT).toFixed(1)} s`;
  const place = (el, dx, dy) => { let X = dx * u, Y = -dy * u; const m = Math.max(Math.abs(X), Math.abs(Y)); if (m > 80) { X *= 80 / m; Y *= 80 / m; } el.setAttribute('transform', `translate(${X.toFixed(1)},${Y.toFixed(1)})`); el.style.opacity = m > 80 ? 0.5 : 1; };
  aimEl.style.display = o ? '' : 'none';
  if (o) { place(aimEl, -o.x, -o.y); ring.setAttribute('r', Math.max(2, o.r * u).toFixed(1)); }
  tgtEl.style.display = o && !o.tBehind ? '' : 'none';
  if (o && !o.tBehind) place(tgtEl, o.tx, o.ty);
  const pull = aim.fires.find((p) => p.i === j);
  xEl.setAttribute('stroke', pull ? (pull.hit ? '#0cc003' : '#ffffff') : '#c9d6e6');
  selEl.setAttribute('x', (-90 + 180 * j / S.FRAMES_PER_TURN - 5).toFixed(1));
}
// Scope (the first version, restored for the A/B): your nose's track over the turn around the lead point, in your
// ship's axes; trigger pulls as diamonds (green = hits); a blue ring follows the moving ghost.
const SCOPE = { MIN_DEG: 2, MAX_DEG: 25, TICK: 0.5 };
const scopeDeg = () => clamp(Math.max(1.5 * Math.hypot(aim.best.x, aim.best.y), 1.15 * smartDeg(aim.best, aim.cone)), SCOPE.MIN_DEG, SCOPE.MAX_DEG);
function drawScope(svg, scaleEl) {
  const b = aim.best, deg = scopeDeg(), u = 90 / deg;
  const P = (o) => `${(o.x * u).toFixed(1)},${(-o.y * u).toFixed(1)}`;
  let h = `<line x1="-100" y1="0" x2="100" y2="0" stroke="#1d2938"/><line x1="0" y1="-100" x2="0" y2="100" stroke="#1d2938"/><circle r="45" fill="none" stroke="#1d2938"/><circle r="90" fill="none" stroke="#1d2938"/>`;
  h += `<circle r="${(b.r * u).toFixed(1)}" fill="#FF394B22" stroke="#FF394B" stroke-width="1.5"/>`;
  h += `<circle r="${(smartDeg(b, aim.cone) * u).toFixed(1)}" fill="none" stroke="#FF394B" stroke-width="1" stroke-dasharray="4 3" opacity=".6"/>`; // SMART: fires inside this
  let seg = [], segHit = null;
  const flush = () => { if (seg.length > 1) h += `<polyline points="${seg.join(' ')}" fill="none" stroke="${segHit ? '#0cc003' : '#ffb23b'}" stroke-width="${segHit ? 3.5 : 2}"/>`; };
  for (const o of aim.pts) { const hit = o.hit; if (segHit !== null && hit !== segHit) { const last = seg[seg.length - 1]; flush(); seg = [last]; } segHit = hit; seg.push(P(o)); }
  flush();
  const tick = Math.round(SCOPE.TICK / S.SCRAMBLE.DT);
  for (const o of aim.pts) if (o.i % tick === 0) h += `<circle cx="${(o.x * u).toFixed(1)}" cy="${(-o.y * u).toFixed(1)}" r="2" fill="#ffb23b"/><text x="${(o.x * u + 4).toFixed(1)}" y="${(-o.y * u - 3).toFixed(1)}" font-size="9" fill="#ffb23b">${(o.i * S.SCRAMBLE.DT).toFixed(1)}</text>`;
  for (const o of aim.fires) { const x = o.x * u, y = -o.y * u, c = o.hit ? '#0cc003' : '#fff'; h += `<path d="M${x.toFixed(1)},${(y - 5).toFixed(1)} l5,5 -5,5 -5,-5 z" fill="${o === b ? c : 'none'}" stroke="${c}" stroke-width="1.5"/>`; }
  if (!aim.fires.length) h += `<circle cx="${(b.x * u).toFixed(1)}" cy="${(-b.y * u).toFixed(1)}" r="3.5" fill="#fff"/>`;
  h += `<g id="aimNow"><circle r="7.5" fill="none" stroke="#03070b" stroke-width="5"/><circle r="7.5" fill="none" stroke="#8fd0ff" stroke-width="2.5"/>`
    + `<circle r="2" fill="#8fd0ff"/><text id="aimNowT" x="11" y="-9" font-size="11" font-weight="700" fill="#8fd0ff" stroke="#03070b" stroke-width="3" paint-order="stroke"></text></g>`;
  svg.innerHTML = h;
  scaleEl.textContent = `±${deg.toFixed(deg < 10 ? 1 : 0)}°`;
}
function scopeTime(i) {
  const c = document.getElementById('aimNow'); if (!c) return;
  const o = aim.pts.find((p) => p.i === i), u = 90 / scopeDeg();
  c.style.display = o ? '' : 'none';
  if (o) { c.setAttribute('transform', `translate(${(o.x * u).toFixed(1)},${(-o.y * u).toFixed(1)})`); c.querySelector('#aimNowT').textContent = `${(i * S.SCRAMBLE.DT).toFixed(1)} s`; }
}
// every frame while planning
function aimTime(i) {
  if (!aim?.pts.length || !document.getElementById('aimSvg')) return;
  if (aimMode === 'gcam') gunCamTime(); else scopeTime(i);
}
function drawPlans() {
  const tgt = targetShip();
  const show = phase === 'planning' && !gameOver;
  for (const s of world.ships) {
    const vw = views[s.id], path = plans[s.id] ?? projs[s.id];
    if (!path || s.hp <= 0) { vw.rib.visible = vw.ghost.visible = false; continue; }
    vw.rib.visible = vw.ghost.visible = show;
    const isSel = s.id === sel, isTgt = tgt && s.id === tgt.id;
    const parts = cmds[s.id], sp = partSel[s.id] ?? 0;
    const fac = isSel && parts?.length > 1 ? (i) => (partAt(parts, Math.max(0, i - 1) * S.SCRAMBLE.DT) === sp ? 1 : 0.4) : null; // state i comes from step i
    if (s.team === 'a') setRibbon(vw.rib, path, isSel ? 6 : 4, PAL.you.proj, isSel ? PAL.you.projA : plans[s.id] ? 0.22 : 0.15, fac);
    else setRibbon(vw.rib, path, isTgt ? 5 : 3.5, PAL.foe.proj, isTgt ? 0.45 : 0.2);
    placeMesh(vw.ghost, path[path.length - 1]);
    vw.ghost.traverse((o) => { if (o.material) o.material.opacity = isSel || isTgt ? 0.45 : 0.18; });
  }
  youMoving.visible = coastLine.visible = stickGhost.visible = show && !!plan;
  foeCoastLine.visible = stickFoeGhost.visible = show && !!plan?.fg;
  drawDanger(show);
  stopInfo = show ? computeStop() : null; drawStop(show); drawAim();
  if (!plan) return;
  setLine(coastLine, [plan.g.pos, S.add(plan.g.pos, S.scl(plan.g.vel, S.SCRAMBLE.TURN_SIM_TIME))]);
  setStick(stickGhost, plan.g.pos);
  if (plan.fg) { setLine(foeCoastLine, [plan.fg.pos, S.add(plan.fg.pos, S.scl(plan.fg.vel, S.SCRAMBLE.TURN_SIM_TIME))]); setStick(stickFoeGhost, plan.fg.pos); }
}
function setPlanVisible(on) {
  if (!on) {
    for (const o of [youMoving, coastLine, foeCoastLine, stickGhost, stickFoeGhost]) o.visible = false;
    for (const vw of Object.values(views)) vw.rib.visible = vw.ghost.visible = false;
    setFiringAidVisible(false); drawDanger(false); drawStop(false); aim = null; drawAim();
  } else drawPlans();
}
function placeShips(ships) {
  for (const s of ships) {
    const vw = views[s.id]; placeMesh(vw.mesh, s); setStick(vw.stick, s.pos);
    vw.mesh.visible = vw.stick.visible = s.hp > 0;
  }
  // (the selected ship's nose and velocity lines were removed 2026-11-30: they only moved during playback, so they
  // stayed stuck on whichever ship was selected when the last turn finished; the user chose to drop them)
}
// Scramble AircraftHasInteractedWarning (stick + pedals unchanged and guns off), widened here to every
// control, because throttle, retro and RCS are real orders in this game.
const ORDER_KEYS = ['pitch', 'roll', 'yaw', 'main', 'retro', 'strafe', 'vert'];
const noNewOrders = (id) => { const p = cmds[id], c = p[0].cmd, l = lastCmds[id]; return p.length === 1 && ORDER_KEYS.every((k) => c[k] === l[k]) && !c.fire && !c.brake; };

// The AI commits FIRST, at the start of each planning phase (Scramble's AIShowTruth order). It only ever sees last
// turn's orders (lastCmds), never yours, so this gives the same orders as planning at Commit did. Its real orders
// then drive the enemy ghosts, so what you see is where they will actually go.
let aiPlan = null, lastFoeGap = null; // { turn, cmds, ms }
function planAI() {
  if (gameOver || !world || aiPlan?.turn === turn) return;
  const t0 = performance.now(), aiCmds = {};
  const aiShips = alive('b').concat(alive('a').filter((x) => !commandable(x)));
  for (const me of aiShips) {
    const foe = me.team === 'a' ? 'b' : 'a';
    const r = planShip(me, alive(foe), alive(me.team).filter((f) => f.id !== me.id), lastCmds, { targetId: aiTargets[me.id], exit: exits[me.id], rngKey: `${matchInfo.seed}:${turn}:${me.id}`, mem: (aiMem[me.id] ??= {}), zg: SCENARIOS[scenarioKey].pilots?.[me.id] });
    aiCmds[me.id] = r.cmd; aiTargets[me.id] = r.targetId;
  }
  aiPlan = { turn, cmds: aiCmds, ms: performance.now() - t0, n: aiShips.length };
}

function commitTurn() {
  if (phase !== 'planning' || gameOver) return;
  scrub = null; cutDrag = null; tbDrag = null;
  const turnCmds = {};
  for (const s of mine()) turnCmds[s.id] = orderFor(s.id);
  planAI();
  const t0 = performance.now();
  for (const [id, c] of Object.entries(aiPlan.cmds)) turnCmds[id] = Array.isArray(c) ? c.map((x) => ({ t: x.t, cmd: { ...x.cmd } })) : { ...c };
  const aiShips = Object.keys(aiPlan.cmds), aiMs = aiPlan.ms;
  const res = S.resolveTurn(world, turnCmds);
  recorder?.turn(turn, (t0 - planStart) / 1000, world.ships, turnCmds, { ...aiTargets, ...targets }, res.events);
  // check: every one of your ships must end exactly where its ghost said
  let gap = 0;
  // (ships killed mid-turn stop flying their orders, so only survivors are checked)
  for (const s of res.world.ships) if (plans[s.id] && s.hp > 0) gap = Math.max(gap, S.len(S.sub(s.pos, plans[s.id][plans[s.id].length - 1].pos)));
  // and every enemy must end where ITS ghost said (the ghost is drawn from the AI's committed orders)
  let foeGap = 0;
  for (const s of res.world.ships) if (projs[s.id] && s.hp > 0) foeGap = Math.max(foeGap, S.len(S.sub(s.pos, projs[s.id][projs[s.id].length - 1].pos)));
  lastFoeGap = foeGap;
  console.log(`[turn ${turn}] max ghost-vs-real gap ${gap.toFixed(6)} m, enemy ghost gap ${foeGap.toFixed(6)} m, AI planned ${aiShips.length} ships in ${aiMs.toFixed(0)} ms, hits`, res.events.map((e) => `${e.by}>${e.on}`).join(',') || '-');
  lastResult = { ...res, cmds: turnCmds, startWorld: world, gap };
  world = res.world;
  for (const [id, c] of Object.entries(turnCmds)) lastCmds[id] = { ...S.lastCmd(c) }; // a cut turn: its last part
  startReplay(lastResult);
}
function startReplay(r) {
  phase = 'replay'; replay = { r, t: 0, firedEvents: new Set() };
  setPlanVisible(false); startLive(r, !replayingOld); // replaying an old turn: this turn's predictions don't apply
  document.getElementById('cockpit').classList.add('locked');
}
function endReplay() {
  replay = null; stopLive(); couldLines.visible = false;
  const r = lastResult;
  if (!replayingOld) matchLog.push({ hist: r.hist, events: r.events, turn });
  for (const s of world.ships) setRibbon(views[s.id].hist, r.hist.map((h) => h.ships.find((x) => x.id === s.id)), 3, s.team === 'a' ? PAL.you.hist : PAL.foe.hist, s.hp > 0 ? 0.3 : 0.12);
  setBullets(world.bullets);
  // bombers that reached their exit leave the fight
  for (const sh of [...world.ships]) {
    if (sh.hp > 0 && exits[sh.id] && S.len(S.sub(sh.pos, exits[sh.id])) <= ESCAPE_RADIUS) {
      escaped.push(sh); world.ships = world.ships.filter((x) => x.id !== sh.id);
      for (const o of [views[sh.id].mesh, views[sh.id].ghost, views[sh.id].rib, views[sh.id].stick]) o.visible = false;
      console.log(`[turn ${turn}] ${sh.name} ESCAPED`);
    }
  }
  const res = evaluate(SCENARIOS[scenarioKey].objective, world.ships, escaped, matchInfo.ships, pendingWaves(matchInfo));
  if (!gameOver && res.done) {
    gameOver = res.title;
    recorder?.finish(res, turn);
    const bn = document.getElementById('banner');
    bn.innerHTML = `<span style="color:${res.win ? '#9fe39f' : '#ff8b8b'}">${res.title}</span>` +
      `<div class="bnsub">${res.status} · turn ${turn}</div>` +
      `<button id="btnWatch">Watch replay</button> <button id="btnRestart">Play again</button> <button id="btnMenu2">Menu</button> <button id="btnExport" title="Save this match as a small file you can share (for AI tuning)">Export match</button>`;
    bn.style.display = 'block';
    document.getElementById('btnRestart').onclick = newGame;
    document.getElementById('btnMenu2').onclick = () => showMenu(true);
    document.getElementById('btnWatch').onclick = startMatchReplay;
    document.getElementById('btnExport').onclick = exportMatch;
  }
  const advanced = !replayingOld;
  turn += advanced ? 1 : 0; replayingOld = false;
  if (advanced && !gameOver) arriveWaves();
  phase = 'planning'; planStart = performance.now();
  planAI();
  document.getElementById('cockpit').classList.remove('locked');
  placeShips(world.ships);
  if (!selShip() || selShip().hp <= 0) { const m = mine()[0]; if (m) sel = m.id; }
  // next turn starts from the last part's inputs, as one part (the cuts were for that turn)
  for (const s of mine()) if (cmds[s.id] && lastCmds[s.id]) { cmds[s.id] = [{ t: 0, cmd: { ...lastCmds[s.id] } }]; partSel[s.id] = 0; }
  for (const k in fireWins) delete fireWins[k]; undoReset();
  if (cmds[sel]) cmd = cmds[sel][0].cmd;
  syncControls(); recomputePlan(); setPlanVisible(!gameOver); buildRoster();
}
let replayingOld = false;
// reinforcements (spawn.js waves, 2026-11-30) arriving at the start of this turn: they join like everyone else, before
// the AI plans; yours start with the throttle at 0 like your other ships did on turn 1
function arriveWaves() {
  const list = arrivals(matchInfo, turn, world.ships); if (!list.length) return;
  for (const e of list) {
    const s = S.makeShip(e.pos, e.fwd, e.vel, e.up, { id: e.id, team: e.side, type: e.type, name: e.name, kicks: e.kicks });
    world.ships.push(s); makeView(s);
    lastCmds[s.id] = { ...S.neutralControls(), main: commandable(s) ? 0 : 0.3 };
    if (commandable(s)) cmds[s.id] = [{ t: 0, cmd: { ...lastCmds[s.id] } }];
  }
  const ours = list[0].side === 'a';
  console.log(`[turn ${turn}] reinforcements: ${list.map((e) => e.name).join(', ')} (${ours ? 'yours' : 'enemy'})`);
  replayNote(`Reinforcements: ${list.length} ${ours ? 'friendly' : 'enemy'} fighters jumped in (${list.map((e) => e.name).join(', ')})`, !ours);
}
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
  for (const id of ids) if (!views[id]) makeView(frames.find((f) => f.ships.some((x) => x.id === id)).ships.find((x) => x.id === id)); // reinforcements
  mr = { frames, events, turnStart, ids, follow: ids.includes(sel) ? sel : ids[0], t: 0, playing: true, lastI: -1 };
  phase = 'matchReplay';
  document.getElementById('banner').style.display = 'none';
  setPlanVisible(false); document.getElementById('cockpit').classList.add('mr'); // the replay bar takes the controls' place
  const bar = document.getElementById('mrbar'), slider = document.getElementById('mrSlider');
  slider.max = frames.length - 1; slider.value = 0; bar.style.display = 'flex'; fitView();
  for (const vw of Object.values(views)) setRibbon(vw.hist, [], 1, 0, 0);
}
function exitMatchReplay() {
  if (loadedReplay) { loadedReplay = null; mr = null; document.getElementById('mrbar').style.display = 'none'; document.getElementById('cockpit').classList.remove('mr'); newGame(); showMenu(); return; }
  mr = null; phase = 'planning';
  document.getElementById('mrbar').style.display = 'none'; document.getElementById('cockpit').classList.remove('mr'); fitView();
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
}
// ---- saved replays: load an exported match file and watch it in the full-match replay viewer ----
// The file holds the seed and every turn's orders; replay.js re-runs the match with the sim, no AI involved.
// If the game code changed since the file was made (meta.game hash), the re-run can drift: we measure the drift
// against the positions stored in the file and say so.
let loadedReplay = null;
async function loadReplayFile(file) {
  let rec;
  try { rec = JSON.parse(await file.text()); } catch { return replayNote(`Can't read ${file.name}: not a match file.`, true); }
  if (rec?.format !== 'turnfighter-match' || !rec.meta || !Array.isArray(rec.turns) || !SCENARIOS[rec.meta.scenario]) return replayNote(`${file.name} isn't a Turnfighter match export.`, true);
  if (!rec.turns.length) return replayNote(`${file.name} has no turns to show.`, true);
  const m = rec.meta;
  let res;
  try { res = replayRecord(rec, { keepHist: true }); }
  finally { if (BOMBER_PRESET) applyBomberPreset(); else resetBomberPreset(); } // replayRecord switched to the file's bombers
  // set the scene up as that match (ships, rocks), then hand the re-run turns to the replay viewer
  scenarioKey = m.scenario; Object.assign(match, { approach: m.approach, distance: m.distance, map: mapOf(m), seed: m.seed });
  document.getElementById('menu').style.display = 'none';
  newGame(); match.seed = null;
  recorder = null;                                     // nothing to export: this isn't a match you're playing
  matchLog = res.turns.map((t) => ({ hist: t.hist, events: t.events, turn: t.n }));
  loadedReplay = { name: file.name, maxErr: res.maxErr, sameCode: m.game === CODE };
  startMatchReplay();
  const drift = res.maxErr > 1;
  console.log(`[replay] ${file.name}: ${rec.turns.length} turns, ${m.scenario}, seed ${m.seed}, drift ${res.maxErr.toFixed(3)} m${m.game === CODE ? '' : ` (made with game ${m.game}, running ${CODE})`}`);
  replayNote(`Replay: ${file.name}` + (drift ? ` - made with an older game version, ships drift up to ${res.maxErr.toFixed(0)} m from what really happened` : ''), drift);
}
function replayNote(text, warn = false) {
  const el = document.getElementById('replayNote');
  el.textContent = text; el.style.color = warn ? '#ffb070' : '#c9d6e6'; el.style.display = 'block';
  clearTimeout(replayNote.t); replayNote.t = setTimeout(() => { el.style.display = 'none'; }, warn ? 9000 : 4000);
}
function pickReplayFile() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => { if (inp.files[0]) loadReplayFile(inp.files[0]); };
  inp.click();
}
// drop a match file anywhere on the page to watch it
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', (e) => { const f = e.dataTransfer?.files[0]; if (f) { e.preventDefault(); loadReplayFile(f); } });
function replayLast() {
  if (phase !== 'planning' || !lastResult) return;
  replayingOld = true; startReplay(lastResult);
}

// ---------------- roster (your ships + enemies) ----------------
const kickPipsHtml = (s) => (s.kc == null ? '' : `<span class="kpips" title="Burst thruster charges${s.kc < S.KICK.MAX ? `; next back in ${s.kr} turn${s.kr === 1 ? '' : 's'}` : ''}">${Array.from({ length: S.KICK.MAX }, (_, i) => `<span class="kpip ${i < s.kc ? '' : 'off'}"></span>`).join('')}</span>`);
function buildRoster() {
  const el = document.getElementById('roster'); if (!el || !world) return;
  // HP is a number now (flak and pellets will do partial damage): draw it as a bar
  const pips = (hp, col, s) => { const max = S.defOf(s).hp, f = Math.max(0, hp) / max; return `<span class="hpbar" title="${Math.max(0, hp).toFixed(1)} / ${max} HP"><i style="width:${(f * 100).toFixed(0)}%;background:${col}"></i></span>`; };
  let h = `<div class="rh">${SCENARIOS[scenarioKey].name.toUpperCase()}</div><div class="objline">${evaluate(SCENARIOS[scenarioKey].objective, world.ships, escaped, matchInfo.ships, pendingWaves(matchInfo)).status}</div>`;
  h += '<div class="rh" style="margin-top:4px">YOUR FIGHTERS <span>1-5 / Tab / click</span></div>';
  world.ships.filter(commandable).forEach((s, i) => {
    const dead = s.hp <= 0, t = dead ? null : targetShip(s.id);
    const warn = !dead && noNewOrders(s.id);
    h += `<div class="rr ${s.id === sel ? 'sel' : ''} ${dead ? 'dead' : ''}" data-id="${s.id}"><b>${i + 1}</b> ${s.name} <span class="hp">${pips(s.hp, '#3990FF', s)}</span>${dead ? '' : kickPipsHtml(s)}` +
      `<span class="tg">${dead ? 'destroyed' : '→ ' + (t ? t.name : '-')}</span>${cmds[s.id]?.some((x) => x.cmd.fire) && !dead ? '<span class="fire">GUNS</span>' : ''}${cmds[s.id]?.some((x) => x.cmd.brake) && !dead ? '<span class="fire" style="color:#9fe39f">BRAKE</span>' : ''}` +
      `${warn ? '<span class="warn" title="No new orders: every control unchanged from last turn and guns off">⚠ no new orders</span>' : ''}</div>`;
  });
  const myBombers = world.ships.filter((s) => s.team === 'a' && !commandable(s)), myOut = escaped.filter((s) => s.team === 'a');
  if (myBombers.length || myOut.length) {
    h += '<div class="rh" style="margin-top:6px">YOUR BOMBERS <span>fly themselves</span></div>';
    myOut.forEach((s) => { h += `<div class="rr dead">${s.name} <span class="tg">got out</span></div>`; });
    myBombers.forEach((s) => { h += `<div class="rr ${s.hp <= 0 ? 'dead' : ''}" style="cursor:default">${s.name} <span class="hp">${pips(s.hp, '#3990FF', s)}</span><span class="tg">${s.hp <= 0 ? 'destroyed' : 'heading for exit'}</span></div>`; });
  }
  h += '<div class="rh" style="margin-top:6px">ENEMIES <span>click / F to target</span></div>';
  escaped.filter((s) => s.team === 'b').forEach((s) => { h += `<div class="rr foe dead">${s.name} <span class="tg">escaped</span></div>`; });
  world.ships.filter((s) => s.team === 'b').forEach((s) => {
    h += `<div class="rr foe ${s.hp <= 0 ? 'dead' : ''} ${targetShip()?.id === s.id ? 'tgt' : ''}" data-id="${s.id}">${s.name} <span class="hp">${pips(s.hp, '#FF394B', s)}</span>${s.hp > 0 ? kickPipsHtml(s) : ''}${targetShip()?.id === s.id ? '<span class="tg">your target</span>' : ''}</div>`;
  });
  el.innerHTML = h;
  el.querySelectorAll('.rr').forEach((r) => r.onclick = () => {
    const s = shipById(r.dataset.id); if (!s || s.hp <= 0) return;
    if (commandable(s)) select(s.id); else if (s.team === 'b') setTarget(s.id);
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

// ---------------- cockpit controls ----------------
const listeners = [];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function onCmdChanged() { if (!undoing) undoTrack(); syncControls(); if (phase === 'planning') recomputePlan(); buildRosterSoon(); }
// Undo (user 2026-11-29: "tap it a couple of times to try and dial it in and then whoops now the yaw is at 100%").
// U or the UNDO button takes back your last burst of edits: edits less than UNDO.GAP s apart count as one (a double-tap,
// a drag, a held key, a few quick taps). Per ship; cuts included; cleared each turn. (Ctrl+Z can't be used: Ctrl is
// throttle down.)
const UNDO = { GAP: 0.4, MAX: 60 };
let undoStack = [], undoLast = {}, undoT = -1e9, undoId = null, undoing = false;
const snapOrders = (id) => ({ id, parts: cmds[id].map((p) => ({ t: p.t, cmd: { ...p.cmd } })), part: partSel[id] ?? 0,
  fire: { mode: modeOf(id), wins: (fireWins[id] ?? []).map((w) => [...w]) } }); // fire switch + FREE brackets undo too
const undoKey = (u) => JSON.stringify([u.parts, u.fire]);
function undoTrack() {
  if (phase !== 'planning' || !cmds?.[sel]) return;
  const now = performance.now() / 1000, cur = snapOrders(sel), prev = undoLast[sel];
  if (prev && (now - undoT > UNDO.GAP || undoId !== sel) && undoKey(prev) !== undoKey(cur)) {
    undoStack.push(prev); if (undoStack.length > UNDO.MAX) undoStack.shift();
  }
  if (!prev || undoKey(prev) !== undoKey(cur)) { undoLast[sel] = cur; undoT = now; undoId = sel; }
}
function undoReset() { undoStack = []; undoLast = {}; undoT = -1e9; undoId = null; for (const s of mine()) if (cmds[s.id]) undoLast[s.id] = snapOrders(s.id); }
function undo() {
  if (phase !== 'planning' || gameOver) return;
  const u = undoStack.pop(); if (!u) return;
  cmds[u.id] = u.parts.map((p) => ({ t: p.t, cmd: { ...p.cmd } })); partSel[u.id] = Math.min(u.part, cmds[u.id].length - 1);
  fireMode[u.id] = u.fire.mode; fireWins[u.id] = u.fire.wins.map((w) => [...w]);
  undoLast[u.id] = snapOrders(u.id); undoT = -1e9;
  if (sel !== u.id) select(u.id);
  cmd = cmds[sel][partSel[sel]].cmd;
  undoing = true; onCmdChanged(); undoing = false;
}
let rosterPending = false;
function buildRosterSoon() { if (rosterPending) return; rosterPending = true; requestAnimationFrame(() => { rosterPending = false; buildRoster(); }); }

function buildVThrottle(el, key, { min, max, centered }) {
  el.innerHTML = '<div class="slot"></div><div class="fill"></div><div class="ticks"></div><div class="act" style="position:absolute;left:50%;width:22px;height:2px;transform:translate(-50%,-50%);background:#ffd84a"></div><div class="handle"></div>';
  const ticks = el.querySelector('.ticks');
  for (let i = 0; i <= 4; i++) { for (const side of ['', 'r']) { const s = document.createElement('span'); s.className = side; s.style.top = `${i * 25}%`; ticks.appendChild(s); } }
  const handle = el.querySelector('.handle'), fill = el.querySelector('.fill'), act = el.querySelector('.act');
  fill.style.background = key === 'main' ? '#3990FF' : key === 'retro' ? '#ff9a5a' : '#9fd0ff';
  const H = () => el.clientHeight - 12;
  const toY = (x) => 6 + (1 - (x - min) / (max - min)) * H();
  const fromY = (y) => clamp(min + (1 - (y - 6) / H()) * (max - min), min, max);
  let drag = false;
  // the cockpit panel is CSS-scaled on narrow windows: convert screen px to the element's own px before mapping
  const yOf = (e) => { const r = el.getBoundingClientRect(); return (e.clientY - r.top) * el.clientHeight / r.height; };
  const set = (e) => {
    if (drag?.fine) { cmd[key] = clamp(Math.round((drag.v0 + (fromY(yOf(e)) - fromY(drag.y0)) * FINE.K) * 1000) / 1000, min, max); onCmdChanged(); return; } // FINE: relative, x0.2
    let x = fromY(yOf(e)); if (centered && Math.abs(x) < 0.05) x = 0; cmd[key] = Math.round(x * 100) / 100; onCmdChanged();
  };
  el.addEventListener('pointerdown', (e) => { drag = { fine: fineK() < 1, y0: yOf(e), v0: cmd[key] }; el.setPointerCapture(e.pointerId); if (!drag.fine) set(e); });
  el.addEventListener('pointermove', (e) => drag && set(e));
  el.addEventListener('pointerup', () => (drag = false));
  el.addEventListener('dblclick', () => { cmd[key] = centered ? 0 : min; onCmdChanged(); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); cmd[key] = clamp(Math.round((cmd[key] - Math.sign(e.deltaY) * 0.05 * fineK()) * 1000) / 1000, min, max); onCmdChanged(); }, { passive: false });
  listeners.push((actual) => {
    const y = toY(cmd[key]); handle.style.top = `${y}px`;
    const y0 = toY(centered ? 0 : min); fill.style.top = `${Math.min(y, y0)}px`; fill.style.height = `${Math.abs(y - y0)}px`;
    act.style.top = `${toY(actual[key])}px`;
  });
}
function buildHThrottle(el, key) {
  el.innerHTML = '<div class="slot"></div><div class="fill"></div><div class="act" style="position:absolute;top:50%;height:22px;width:2px;transform:translate(-50%,-50%);background:#ffd84a"></div><div class="handle"></div>';
  const handle = el.querySelector('.handle'), fill = el.querySelector('.fill'), act = el.querySelector('.act');
  const W = () => el.clientWidth - 12;
  const toX = (x) => 6 + (x + 1) / 2 * W();
  const fromX = (px) => clamp((px - 6) / W() * 2 - 1, -1, 1);
  let drag = false;
  const xOf = (e) => { const r = el.getBoundingClientRect(); return (e.clientX - r.left) * el.clientWidth / r.width; };
  const set = (e) => {
    if (drag?.fine) { cmd[key] = clamp(Math.round((drag.v0 + (fromX(xOf(e)) - fromX(drag.x0)) * FINE.K) * 1000) / 1000, -1, 1); onCmdChanged(); return; }
    let x = fromX(xOf(e)); if (Math.abs(x) < 0.05) x = 0; cmd[key] = Math.round(x * 100) / 100; onCmdChanged();
  };
  el.addEventListener('pointerdown', (e) => { drag = { fine: fineK() < 1, x0: xOf(e), v0: cmd[key] }; el.setPointerCapture(e.pointerId); if (!drag.fine) set(e); });
  el.addEventListener('pointermove', (e) => drag && set(e));
  el.addEventListener('pointerup', () => (drag = false));
  el.addEventListener('dblclick', () => { cmd[key] = 0; onCmdChanged(); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); cmd[key] = clamp(Math.round((cmd[key] - Math.sign(e.deltaY) * 0.05 * fineK()) * 1000) / 1000, -1, 1); onCmdChanged(); }, { passive: false });
  listeners.push((actual) => {
    const x = toX(cmd[key]); handle.style.left = `${x}px`;
    const x0 = toX(0); fill.style.left = `${Math.min(x, x0)}px`; fill.style.width = `${Math.abs(x - x0)}px`;
    act.style.left = `${toX(actual[key])}px`;
  });
}
// Stick = copy of Scramble's default "Cross of Control" (TwinAxisMap + ControlSurfacesMouseInput, level0):
//  - one plus-shaped track; a filled dot rides ONLY the horizontal arm, a ring rides ONLY the vertical arm
//  - thin black ticks show LAST turn's values (X/Y_Marker_Secondary)
//  - press on the cross and drag: RELATIVE input, delta / (half screen) * 5, or * 1 when the camera is on the ghost
//  - markers go yellow and 1.1x while hovered/dragged (ToggleHighlightedLook)
// Layout numbers are Scramble's (CrossOfControl scale 0.3, CrossGraphic 330x380 @1.5, marker travel 215 / 220).
// Input sensitivity. Scramble: drag gain 5 (1 in ghost view), keys 0.03/frame (1.8/s). Lowered 2026-11-27 at the user's request.
const CROSS = { SCALE: 0.27, X_TRAVEL: 215, Y_TRAVEL: 220, GAIN: 2, GAIN_GHOST: 0.4 };
const KEY_RATE = 0.6;   // stick / pedal units per second while a key is held (full deflection in ~1.7 s)
const KEY_TAP = 0.01;   // one tap
const YAW_KEY_FACTOR = 0.5; // yaw (pedals) is half as sensitive as the stick: Q/E, pedal drag and wheel (user 2026-11-28)
// FINE (user 2026-11-29: aiming needs tiny changes; Alt is the modifier): while Alt is held, or the FINE lamp is latched,
// every input moves FINE.K as much - key taps and holds, the wheel, stick / pedal drags, the throttle sliders.
const FINE = { K: 0.2, alt: false, latch: false };
const fineK = () => (FINE.alt || FINE.latch ? FINE.K : 1);
function setFine() { const b = document.getElementById('btnFine'); if (b) b.classList.toggle('lit', FINE.alt || FINE.latch); }

// One cross control. The stick uses roll (x) / pitch (y, drag DOWN = + = nose up, marker below centre);
// the RCS cross uses strafe (x) / vert (y, drag UP = + = move up, marker above centre). Same art and feel.
function buildCross(el, cfg = {}) {
  const { xKey = 'roll', yKey = 'pitch', yDown = true, scale = CROSS.SCALE,
    caps = ['PUSH · NOSE DOWN', 'PULL · NOSE UP', 'ROLL L', 'ROLL R'] } = cfg;
  const ys = yDown ? 1 : -1; // + value drawn below centre (stick) or above it (RCS)
  el.innerHTML = `
    <div class="xin" style="transform:translate(-50%,-50%) scale(${scale})">
      <img class="trk" src="ui/Ccross_background.png" style="width:${330 * 1.5}px;height:${380 * 1.5}px;left:${-330 * 1.5 / 2}px;top:${-380 * 1.5 / 2 - 1}px">
      <div class="sec x"></div><div class="sec y"></div>
      <div class="mk2 dot"></div><div class="mk2 ring"></div>
    </div>
    <div class="cap" style="top:3px;left:50%;transform:translateX(-50%)">${caps[0]}</div><div class="cap" style="bottom:3px;left:50%;transform:translateX(-50%)">${caps[1]}</div>
    <div class="cap" style="left:4px;top:50%;transform:translateY(-160%)">${caps[2]}</div><div class="cap" style="right:4px;top:50%;transform:translateY(-160%)">${caps[3]}</div>`;
  const dot = el.querySelector('.mk2.dot'), ring = el.querySelector('.mk2.ring');
  const secX = el.querySelector('.sec.x'), secY = el.querySelector('.sec.y');
  let drag = null;
  const hi = (on) => el.classList.toggle('hot', on);
  el.addEventListener('pointerenter', () => hi(true));
  el.addEventListener('pointerleave', () => { if (!drag) hi(false); });
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); hi(true); });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const gain = (cam.focus === 'ghost' ? CROSS.GAIN_GHOST : CROSS.GAIN) * fineK();
    const dx = (e.clientX - drag.x) / (innerWidth / 2) * gain;
    const dy = (e.clientY - drag.y) / (innerHeight / 2) * gain * ys;
    drag = { x: e.clientX, y: e.clientY };
    cmd[xKey] = clamp(cmd[xKey] + dx, -1, 1); cmd[yKey] = clamp(cmd[yKey] + dy, -1, 1);
    onCmdChanged();
  });
  el.addEventListener('pointerup', (e) => { drag = null; if (!el.matches(':hover')) hi(false); });
  el.addEventListener('dblclick', () => { cmd[xKey] = 0; cmd[yKey] = 0; onCmdChanged(); });
  listeners.push(() => {
    dot.style.left = `${cmd[xKey] * CROSS.X_TRAVEL}px`;
    ring.style.top = `${cmd[yKey] * CROSS.Y_TRAVEL * ys}px`;
    secX.style.left = `${(lastCmds?.[sel]?.[xKey] ?? 0) * CROSS.X_TRAVEL}px`;
    secY.style.top = `${(lastCmds?.[sel]?.[yKey] ?? 0) * CROSS.Y_TRAVEL * ys}px`;
  });
}
function buildPedals(el) {
  el.innerHTML = '<div class="yawbar"><i class="cmd"></i><i class="act" style="background:#ffffff80;width:4px;height:8px;top:-2px"></i></div>' +
    '<div class="pedal l"><div class="arm"></div><div class="plate"></div></div><div class="pedal r"><div class="arm"></div><div class="plate"></div></div>' +
    '<div class="cap" style="position:absolute;bottom:0;left:12px;font-size:9px;color:#5d6f85">LEFT</div><div class="cap" style="position:absolute;bottom:0;right:10px;font-size:9px;color:#5d6f85">RIGHT</div>';
  const [pl, pr] = el.querySelectorAll('.pedal');
  const platL = pl.querySelector('.plate'), platR = pr.querySelector('.plate');
  const cmdDot = el.querySelector('.yawbar .cmd'), actDot = el.querySelector('.yawbar .act');
  const TRAVEL = 32;
  for (const [pedal, sign] of [[pl, -1], [pr, 1]]) {
    let drag = false, y0 = 0, yaw0 = 0;
    pedal.addEventListener('pointerdown', (e) => { drag = true; pedal.setPointerCapture(e.pointerId); y0 = e.clientY; });
    pedal.addEventListener('pointermove', (e) => {
      if (!drag) return;
      // push a pedal DOWN to yaw that way. Continuous like the stick: no dead zone, no rounding (double-click zeroes)
      cmd.yaw = clamp(cmd.yaw + sign * (e.clientY - y0) / 140 * fineK(), -1, 1); y0 = e.clientY; onCmdChanged(); // half as sensitive (user 2026-11-28; was /70); incremental so FINE applies mid-drag
    });
    pedal.addEventListener('pointerup', () => (drag = false));
  }
  el.addEventListener('dblclick', () => { cmd.yaw = 0; onCmdChanged(); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); cmd.yaw = clamp(cmd.yaw + Math.sign(e.deltaY) * 0.05 * YAW_KEY_FACTOR * fineK(), -1, 1); onCmdChanged(); }, { passive: false });
  listeners.push((actual) => {
    const mid = 36;
    // transform (not `bottom`) so the plates move with sub-pixel precision instead of jumping a pixel per ~3%
    platL.style.bottom = `${mid}px`; platL.style.transform = `translateY(${-cmd.yaw * TRAVEL}px)`;   // yaw<0 -> left pedal pushed down
    platR.style.bottom = `${mid}px`; platR.style.transform = `translateY(${cmd.yaw * TRAVEL}px)`;
    cmdDot.style.left = `${(cmd.yaw + 1) / 2 * 100}%`; actDot.style.left = `${(actual.yaw + 1) / 2 * 100}%`;
  });
}
buildVThrottle(document.getElementById('thrMain'), 'main', { min: 0, max: 1 });
buildVThrottle(document.getElementById('thrRetro'), 'retro', { min: 0, max: 1 });
buildCross(document.getElementById('cross'));
// RCS: same cross, smaller; drag up = move up, sideways = strafe (replaces the two RCS sliders, user 2026-11-28)
// RCS: the two throttle bars (vertical + strafe). Testers found these easier than the cross / T handle (2026-11-28).
buildVThrottle(document.getElementById('thrVert'), 'vert', { min: -1, max: 1, centered: true });
buildHThrottle(document.getElementById('thrStrafe'), 'strafe');
buildPedals(document.getElementById('pedals'));

// ---- grip: the stick in 3D (leans with pitch AND roll) with the gun trigger on its front (user 2026-11-30) ----
// Its own small renderer; drawn only when something changes. Click anywhere on it (or G) = trigger.
// Pull back = nose up, so +pitch tilts the grip toward the pilot; +roll tilts it right. MAX_DEG is the full deflection lean.
const GRIP = { MAX_DEG: 22, PULSE_S: 0.09, EDGE: 0x8aa0b8, SAFE: 0x56677c, FIRE: 0xc8323d, HOT: 0xffffff };
const grip = (() => {
  const cv = document.getElementById('gripCv'); if (!cv) return null;
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(130, 150, false);
  const sc = new THREE.Scene(), cm = new THREE.PerspectiveCamera(32, 130 / 150, 0.1, 50);
  cm.position.set(-4.3, 2.6, 2.6); cm.lookAt(0, 0.85, 0); // pilot's left, a little behind and above: pitch and roll both read
  const wire = (geo, col, fill, edgeDeg = 25) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: fill ?? 0x16212e, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, edgeDeg), new THREE.LineBasicMaterial({ color: col })));
    return g;
  };
  // base plate with fore/aft/left/right ticks and the boot; it doesn't move
  const plate = wire(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 32), 0x2a3a4c, 0x0b1118); sc.add(plate);
  const tick = new THREE.LineBasicMaterial({ color: 0x3a4a5c }), tk = [];
  for (const [x, z] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) tk.push(x * 0.55, 0.04, z * 0.55, x * 0.85, 0.04, z * 0.85);
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tk, 3)); sc.add(new THREE.LineSegments(tg, tick));
  const fwdMark = wire(new THREE.ConeGeometry(0.07, 0.16, 3), 0x7d8ea3, 0x7d8ea3); fwdMark.rotation.x = -Math.PI / 2; fwdMark.position.set(0, 0.05, -0.97); sc.add(fwdMark);
  // where the grip top points, dropped onto the plate (reads like the stick cross)
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), new THREE.MeshBasicMaterial({ color: 0xffd84a })); shadow.rotation.x = -Math.PI / 2; sc.add(shadow);
  sc.add(wire(new THREE.CylinderGeometry(0.32, 0.42, 0.18, 16), 0x3a4a5c, 0x101924));
  // the moving stick: shaft + grip + head; pivot at the plate
  const piv = new THREE.Group(); sc.add(piv);
  const shaft = wire(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 10), 0x4a5d72); shaft.position.y = 0.3; piv.add(shaft);
  const prof = [[0, 0], [0.17, 0], [0.2, 0.12], [0.18, 0.35], [0.22, 0.6], [0.2, 0.8], [0.27, 0.95], [0.27, 1.08], [0.18, 1.18], [0, 1.2]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = wire(new THREE.LatheGeometry(prof, 16), GRIP.EDGE, undefined, 30); body.position.y = 0.5; body.rotation.x = -0.12; piv.add(body); // edges: only the profile's bends, not every facet
  // trigger: a curved finger lever on the front (-z) under the head; hinge at its top
  const trigPiv = new THREE.Group(); trigPiv.position.set(0, 1.36, -0.3); piv.add(trigPiv);
  const tshape = new THREE.Shape(); tshape.moveTo(0, 0); tshape.quadraticCurveTo(-0.2, -0.12, -0.17, -0.38); tshape.lineTo(-0.1, -0.36); tshape.quadraticCurveTo(-0.12, -0.14, 0.03, -0.05); tshape.lineTo(0, 0);
  const tgeo = new THREE.ExtrudeGeometry(tshape, { depth: 0.1, bevelEnabled: false }); tgeo.translate(0, 0, -0.05); tgeo.rotateY(-Math.PI / 2); // shape -x = forward (-z)
  const trig = wire(tgeo, GRIP.SAFE, GRIP.SAFE); trigPiv.add(trig);
  // guard: a hoop in front of the trigger, hinged at the top; flips up when the guns are on (looks only)
  const guardPiv = new THREE.Group(); guardPiv.position.set(0, 1.44, -0.3); piv.add(guardPiv);
  const gc = new THREE.CatmullRomCurve3([[0, 0, 0], [0, -0.06, -0.26], [0, -0.3, -0.32], [0, -0.5, -0.12], [0, -0.52, 0.04]].map((v) => new THREE.Vector3(...v)));
  const guard = wire(new THREE.TubeGeometry(gc, 16, 0.025, 5), 0x7d8ea3, 0x7d8ea3, 60); guardPiv.add(guard);
  const set = (g, col) => { g.children[0].material.color.setHex(col); g.children[1].material.color.setHex(col); };
  const st = { pitch: NaN, roll: NaN, fire: null, pulse: 0, hover: false, key: '' };
  return {
    draw(pitch, roll, fire, dt = 0) {
      if (st.pulse > 0) st.pulse = Math.max(0, st.pulse - dt);
      const key = `${pitch.toFixed(4)}|${roll.toFixed(4)}|${fire}|${st.pulse > 0}|${st.hover}`;
      if (key === st.key) return; st.key = key;
      const a = THREE.MathUtils.degToRad(GRIP.MAX_DEG);
      piv.rotation.set(pitch * a, 0, -roll * a, 'XZY'); // +pitch: top toward the pilot (+z); +roll: top to the right (+x)
      piv.updateMatrixWorld(true);
      const top = new THREE.Vector3(0, 1.7, 0).applyMatrix4(piv.matrixWorld); shadow.position.set(top.x, 0.045, top.z);
      const hot = st.pulse > 0;
      set(trig, hot ? GRIP.HOT : fire ? GRIP.FIRE : st.hover ? 0x8aa0b8 : GRIP.SAFE);
      trigPiv.rotation.x = fire ? (hot ? -0.38 : -0.22) : 0;           // squeezed back toward the grip
      guardPiv.rotation.x = fire ? 1.9 : 0;                            // flipped up and out of the way
      set(guard, fire ? 0xffd84a : 0x7d8ea3);
      r.render(sc, cm);
    },
    pulse() { st.pulse = GRIP.PULSE_S; st.key = ''; },
    hover(on) { st.hover = on; st.key = ''; },
  };
})();
function drawGrip(actual, dt) {
  if (!grip) return;
  const live = phase === 'replay' || phase === 'matchReplay';
  const c = live ? (actual ?? S.neutralControls()) : (cmd ?? S.neutralControls());
  grip.draw(c.pitch || 0, c.roll || 0, !!c.fire, dt);
  const v = document.getElementById('vTrig'), txt = c.fire ? 'FIRING' : 'SAFE';
  if (v.textContent !== txt) { v.textContent = txt; v.classList.toggle('fire', !!c.fire); }
}
// fire mode toggle switch: a small bat-handle toggle under the grip, lying sideways (user 2026-11-30: "much smaller ...
// below the stick horizontally"). Lever left = FREE (red label), right = SMART (green label).
function drawFireSwitch() {
  const svg = document.getElementById('fmSw'); if (!svg) return;
  const smart = !!sel && modeOf(sel) === 'smart', key = smart ? 's' : 'f';
  if (svg.dataset.k === key) return; svg.dataset.k = key;
  const cx = 56, cy = 11, tip = smart ? cx + 17 : cx - 17;
  let h = `<text x="2" y="15" font-size="10" letter-spacing="1" fill="${smart ? '#56677c' : '#ff6b77'}">FREE</text>`;
  h += `<text x="110" y="15" text-anchor="end" font-size="10" letter-spacing="1" fill="${smart ? '#0cc003' : '#56677c'}">SMART</text>`;
  h += `<rect x="${cx - 22}" y="3" width="44" height="16" rx="2" fill="#101924" stroke="#2a3a4c"/>`;
  h += `<polygon points="${cx},${cy - 7} ${cx + 6},${cy - 3.5} ${cx + 6},${cy + 3.5} ${cx},${cy + 7} ${cx - 6},${cy + 3.5} ${cx - 6},${cy - 3.5}" fill="#2a3442" stroke="#8aa0b8"/>`; // hex nut
  h += `<path d="M${cx},${cy - 1.5} L${tip},${cy - 2.5} L${tip},${cy + 2.5} L${cx},${cy + 1.5} Z" fill="#c9d6e6" stroke="#8aa0b8" stroke-width=".8"/>`; // bat lever
  h += `<circle cx="${tip}" cy="${cy}" r="3.2" fill="#e8eef6" stroke="#8aa0b8" stroke-width=".8"/>`;
  svg.innerHTML = h;
}
function toggleFireMode() {
  if (phase !== 'planning' || gameOver || !sel || !commandable(selShip())) return;
  fireMode[sel] = modeOf(sel) === 'smart' ? 'free' : 'smart'; onCmdChanged();
}
{ const fc = document.getElementById('fmCtl'); if (fc) fc.onclick = (e) => { e.stopPropagation(); toggleFireMode(); }; } // inside the grip panel: don't pull the trigger too
// FIRE strip under the turn bar: red = the guns may fire there (trigger on AND inside the window); dark red = inside
// the window but the trigger is off in that part; yellow brackets = your FREE brackets; green (SMART) = hit moments.
const fsTrack = document.getElementById('fsTrack');
let fsDrag = null;
function renderFireStrip() {
  const strip = document.getElementById('fireStrip'), p = phase === 'planning' && !gameOver ? cmds[sel] : null;
  strip.style.display = p ? '' : 'none'; if (!p) return;
  const smart = modeOf(sel) === 'smart', N = S.FRAMES_PER_TURN, fw = fireWindow(sel), order = orderOf(sel);
  strip.classList.toggle('smart', smart);
  const pct = (f) => `${(100 * f / N).toFixed(3)}%`;
  let h = '', run = null;
  const flush = (end) => { if (run) h += `<div class="fsOn${run.on ? (smart ? ' smart' : '') : ' held'}" style="left:${pct(run.a - 1)};width:${pct(end - run.a + 1)}"></div>`; run = null; };
  for (let f = 1; f <= N; f++) {
    const inW = !fw || S.inFireWindow(fw, f), st = inW ? (S.cmdAt(order, f).fire ? 1 : 0) : -1;
    if (run && run.st !== st) flush(f - 1);
    if (!run && st >= 0) run = { a: f, st, on: st === 1 };
  }
  flush(N);
  const wins = fsDrag ? [...(fireWins[sel] ?? []), fsDrag.w] : fireWins[sel] ?? [];
  if (!smart) for (const [a, b] of wins) h += `<div class="fsBr l" style="left:${pct(S.stepOf(a))}"></div><div class="fsBr r" style="left:${pct(S.stepOf(b))}"></div>`;
  h += `<div class="fsLbl">${smart ? 'FIRE · SMART' : wins.length ? 'FIRE · BRACKETS' : 'FIRE · WHOLE TURN'}</div>`;
  if (h !== fsTrack._h) { fsTrack.innerHTML = h; fsTrack._h = h; }
}
const fsTime = (e) => { const r = fsTrack.getBoundingClientRect(); return snapT(clamp((e.clientX - r.left) / r.width, 0, 1) * TURN_T, 0, TURN_T); };
const fsWinAt = (t) => (fireWins[sel] ?? []).findIndex(([a, b]) => t >= a - 0.05 && t <= b + 0.05);
// the bracket edge under the pointer: { k, side: 0 start | 1 end } (user 2026-11-30: the start couldn't be moved)
const FS_EDGE_PX = 7;
function fsEdgeAt(e) {
  const r = fsTrack.getBoundingClientRect(), x = e.clientX - r.left, px = (t) => r.width * t / TURN_T;
  let best = null;
  (fireWins[sel] ?? []).forEach(([a, b], k) => [a, b].forEach((t, side) => { const d = Math.abs(px(t) - x); if (d <= FS_EDGE_PX && (!best || d < best.d)) best = { k, side, d }; }));
  return best;
}
function fsMerge(w) { // sort and merge overlapping brackets
  const out = [];
  for (const r of [...w].sort((x, y) => x[0] - y[0])) { const l = out[out.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else out.push([...r]); }
  return out;
}
fsTrack.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); if (phase !== 'planning' || gameOver || modeOf(sel) === 'smart') return;
  const t = fsTime(e);
  if (e.button === 2) { const k = fsWinAt(t); if (k >= 0) { fireWins[sel].splice(k, 1); onCmdChanged(); } return; }
  const edge = e.button === 0 ? fsEdgeAt(e) : null;
  if (edge) { fsDrag = { edge, w: [...fireWins[sel][edge.k]] }; fireWins[sel].splice(edge.k, 1); fsTrack.setPointerCapture(e.pointerId); return; }
  if (e.button === 0) { fsDrag = { t0: t, w: [t, t] }; fsTrack.setPointerCapture(e.pointerId); }
});
fsTrack.addEventListener('pointermove', (e) => {
  if (!fsDrag) { fsTrack.style.cursor = modeOf(sel) !== 'smart' && fsEdgeAt(e) ? 'ew-resize' : ''; return; }
  const t = fsTime(e);
  if (fsDrag.edge) { const w = fsDrag.w; if (fsDrag.edge.side === 0) w[0] = Math.min(t, w[1] - CUT_SNAP); else w[1] = Math.max(t, w[0] + CUT_SNAP); w[0] = Math.max(0, +w[0].toFixed(1)); w[1] = Math.min(TURN_T, +w[1].toFixed(1)); }
  else fsDrag.w = [Math.min(fsDrag.t0, t), Math.max(fsDrag.t0, t)];
  scrub = { i: S.stepOf(t) };
});
fsTrack.addEventListener('pointerup', () => {
  if (!fsDrag) return; const [a, b] = fsDrag.w, edited = !!fsDrag.edge; fsDrag = null; scrub = null;
  if (!edited && b - a < 0.05) return; // a click, not a drag
  fireWins[sel] = fsMerge([...(fireWins[sel] ?? []), [a, b]]); onCmdChanged();
});
fsTrack.addEventListener('dblclick', () => { if (modeOf(sel) === 'smart' || !fireWins[sel]?.length) return; fireWins[sel] = []; onCmdChanged(); });
fsTrack.addEventListener('contextmenu', (e) => e.preventDefault());
function pullTrigger() { if (phase !== 'planning' || gameOver || !cmd) return; cmd.fire = !cmd.fire; onCmdChanged(); }
{ const gc = document.getElementById('gripCtl'); if (gc) { gc.onclick = pullTrigger; gc.onmouseenter = () => grip?.hover(true); gc.onmouseleave = () => grip?.hover(false); } }
const pct = (x) => `${Math.round(x * 100)}%`;
const sgn = (x) => (x > 0 ? '+' : '') + Math.round(x * 100);
let lastActual = null;
function syncControls(actual) {
  actual = actual || selShip()?.ctl || S.neutralControls();
  listeners.forEach((f) => f(actual));
  setReadout('vMain', numSpan('main'));
  setReadout('vRetro', numSpan('retro'));
  setReadout('vVert', numSpan('vert'));
  setReadout('vStrafe', numSpan('strafe'));
  setReadout('vStick', `pitch ${numSpan('pitch')}   roll ${numSpan('roll')}`);
  setReadout('vYaw', numSpan('yaw'));
  lastActual = actual; drawGrip(actual, 0); drawFireSwitch();
  const bb = document.getElementById('btnBrake'); bb.innerHTML = cmd.brake ? 'BRAKE<br>ON' : 'BRAKE'; bb.classList.toggle('brake', !!cmd.brake);
  drawKick();
  document.getElementById('cockpit').classList.toggle('braking', !!cmd.brake);
}
// ---- typed values: click a readout number, type a percentage (decimals OK), Enter / click away applies, Esc cancels ----
const NUM_RANGE = { main: [0, 100], retro: [0, 100], vert: [-100, 100], strafe: [-100, 100], pitch: [-100, 100], roll: [-100, 100], yaw: [-100, 100] };
const fmtPct = (v) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
function numSpan(key) {
  const v = cmd[key] * 100, unsigned = NUM_RANGE[key][0] === 0;
  return `<span class="num" data-k="${key}" title="Click to type an exact value">${unsigned ? fmtPct(v) + '%' : (v > 0 ? '+' : '') + fmtPct(v)}</span>`;
}
function setReadout(id, html) { const el = document.getElementById(id); if (!el.querySelector('input')) el.innerHTML = html; }
document.getElementById('cockpit').addEventListener('click', (e) => {
  const span = e.target.closest('.num'); if (!span || phase !== 'planning' || gameOver) return;
  const key = span.dataset.k, [lo, hi] = NUM_RANGE[key];
  const inp = document.createElement('input'); inp.className = 'numin'; inp.type = 'text'; inp.inputMode = 'decimal';
  inp.value = fmtPct(cmd[key] * 100); span.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const finish = (apply) => {
    if (done) return; done = true;
    const v = parseFloat(inp.value.replace('%', '').replace('+', ''));
    if (apply && isFinite(v)) { cmd[key] = Math.max(lo, Math.min(hi, v)) / 100; }
    inp.remove(); onCmdChanged(); syncControls();
  };
  inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') finish(true); else if (ev.key === 'Escape') finish(false); });
  inp.addEventListener('blur', () => finish(true));
});
// Burst thruster (sim.js KICK, 2026-12-01, every scenario): the switches set cmd.kick on the part you're editing; it
// fires when that part starts. Charges: one pip each; with none left the pad greys out and says when the next is back.
// six bat switches (the FREE / SMART switch's style), three above and three below RCS strafe; each cell is 50 px wide:
// label, then the switch (lever right = armed). Opposites share a column: FWD / AFT, UP / DN, L / R.
const KICK_ROWS = { kickTop: [['fwd', 'FWD'], ['up', 'UP'], ['left', 'L']], kickBot: [['back', 'AFT'], ['down', 'DN'], ['right', 'R']] };
function kickSwitch(x, d, label, on, dim) {
  const cx = x + 34, cy = 11, tip = on ? cx + 9 : cx - 9, lab = on ? '#ff9d2e' : dim ? '#34404e' : '#7d8ea3';
  return `<g data-d="${d}" opacity="${dim ? 0.45 : 1}"><rect x="${x}" y="0" width="50" height="22" fill="transparent"/>` +
    `<text x="${x + 18}" y="15" text-anchor="end" font-size="9" font-weight="700" letter-spacing="1" fill="${lab}">${label}</text>` +
    `<rect x="${cx - 13}" y="4" width="26" height="14" rx="2" fill="#101924" stroke="${on ? '#ff9d2e' : '#2a3a4c'}"/>` +
    `<polygon points="${cx},${cy - 5} ${cx + 4.5},${cy - 2.5} ${cx + 4.5},${cy + 2.5} ${cx},${cy + 5} ${cx - 4.5},${cy + 2.5} ${cx - 4.5},${cy - 2.5}" fill="#2a3442" stroke="#8aa0b8"/>` +
    `<path d="M${cx},${cy - 1.2} L${tip},${cy - 2} L${tip},${cy + 2} L${cx},${cy + 1.2} Z" fill="#c9d6e6" stroke="#8aa0b8" stroke-width=".7"/>` +
    `<circle cx="${tip}" cy="${cy}" r="2.6" fill="${on ? '#ffd08a' : '#e8eef6'}" stroke="#8aa0b8" stroke-width=".7"/></g>`;
}
function drawKick() {
  const on = !!matchInfo?.kicks; document.getElementById('cockpit').classList.toggle('kicks', on); if (!on || !cmd) return;
  const s = selShip(), kc = s?.kc ?? 0, dim = kc === 0;
  for (const [id, row] of Object.entries(KICK_ROWS)) {
    const svg = document.getElementById(id), key = `${cmd.kick ?? ''}|${dim}`;
    if (svg.dataset.k === key) continue; svg.dataset.k = key;
    const title = svg.querySelector('title')?.outerHTML ?? '';
    svg.innerHTML = title + row.map(([d, label], i) => kickSwitch(i * 50, d, label, cmd.kick === d, dim && cmd.kick !== d)).join('');
  }
  // charges this order would need vs what the ship has
  const used = (cmds[sel] ?? []).filter((x) => x.cmd.kick).length;
  document.getElementById('vKick').innerHTML = `KICK ${s ? kickPipsHtml(s) : ''}` + (kc === 0 ? ` next in ${s?.kr ?? '?'} turn${s?.kr === 1 ? '' : 's'}` : used > kc ? ` only ${kc}: the later kick won't fire` : '');
}
function setKick(d) { if (phase !== 'planning' || gameOver || !cmd || !matchInfo?.kicks) return; if (cmd.kick === d) delete cmd.kick; else if ((selShip()?.kc ?? 0) > 0) cmd.kick = d; else return; onCmdChanged(); }
for (const id of Object.keys(KICK_ROWS)) document.getElementById(id).addEventListener('click', (e) => { const g = e.target.closest('[data-d]'); if (g) setKick(g.dataset.d); });
// Brake autopilot (sim.js brakeCommand): turn nose or tail onto the direction of travel, then retro / main to a stop.
function toggleBrake() { if (phase !== 'planning' || gameOver || !cmd) return; cmd.brake = !cmd.brake; onCmdChanged(); }
document.getElementById('btnBrake').onclick = toggleBrake;
document.getElementById('btnZero').onclick = () => zeroControls();
document.getElementById('btnZeroThr').onclick = () => zeroThrottles();
document.getElementById('btnFine').onclick = () => { FINE.latch = !FINE.latch; setFine(); };
document.getElementById('btnUndo').onclick = () => undo();
document.getElementById('mfdAim').onclick = () => { aimMode = aimMode === 'gcam' ? 'scope' : 'gcam'; drawAim(); }; // switch aim views
document.getElementById('btnCommit').onclick = () => commitTurn();
function zeroControls() { Object.assign(cmd, { pitch: 0, roll: 0, yaw: 0 }); onCmdChanged(); }          // X: stick + pedals
function zeroThrottles() { Object.assign(cmd, { main: 0, retro: 0, strafe: 0, vert: 0 }); onCmdChanged(); } // Z: all four throttles

// ---------------- camera ----------------
const cam = { mode: 'free', focus: 'ship', padlock: false, orbit: { ship: { az: 0, el: 0.4, dist: 95 } }, /* ONE orbit: V only changes what it centres on (ship or ghost) */ pos: new THREE.Vector3(0, 30, 90), tgt: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), smoothQ: new THREE.Quaternion() };
let orbitDrag = null;
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  const k = phase === 'planning' ? cutMarkAt(e.clientX, e.clientY) : null; // a cut marker on your ribbon: drag it / right-click removes it
  if (k && e.button === 2) { removeCut(k); return; }
  if (k && e.button === 0) { cutDrag = { k }; renderer.domElement.setPointerCapture(e.pointerId); return; }
  orbitDrag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; renderer.domElement.setPointerCapture(e.pointerId);
});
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
}
// The orbit the camera is actually using right now. Drag and wheel always edit this one,
// so you can look around while a turn plays (before: in ghost view the drag edited an orbit the replay ignored).
function activeOrbit() {
  return cam.orbit.ship; // one camera for ship view, ghost view, lock-on and the running turn
}
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!orbitDrag) return;
  const o = activeOrbit();
  o.az -= (e.clientX - orbitDrag.x) * 0.006; o.el = clamp(o.el + (e.clientY - orbitDrag.y) * 0.006, -1.45, 1.45);
  orbitDrag = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (cutDrag) { cutDrag = null; return; }
  const click = orbitDrag && Math.hypot(e.clientX - orbitDrag.x0, e.clientY - orbitDrag.y0) < 5;
  orbitDrag = null;
  if (!click || phase !== 'planning' || e.button !== 0) return;
  const id = pickShip(e.clientX, e.clientY);
  // on your ribbon (and nearer to it than to any ship): cut / pick a part instead of selecting a ship
  if (scrub && plan) {
    const r = screenOf(plan.ghost[scrub.i].pos), dR = r ? Math.hypot(r[0] - e.clientX, r[1] - e.clientY) : Infinity;
    const so = id && screenOf(shipById(id).pos), dS = so ? Math.hypot(so[0] - e.clientX, so[1] - e.clientY) : Infinity;
    if (dR < dS) { clickTurnAt(scrub.i); return; }
  }
  const sh = id && shipById(id);
  if (!sh) return;
  if (sh.team === 'a') select(id); else setTarget(id);
});
renderer.domElement.addEventListener('pointerleave', () => { if (!cutDrag) scrub = null; });

// ---------------- turn cuts: scrub and cut on the ribbon and the turn bar (docs/CUTS-PLAN.md step 3) ----------------
// Hover the selected ship's ribbon (or the turn bar): every ghost, yours and the enemy's, shows where it is at that
// moment. Click inside the part the cockpit is editing: cut there, and the cockpit edits the new part. Click inside
// another part: the cockpit edits that part. Drag a cut marker to move it; right-click it (or Delete) to remove it.
let scrub = null, cutDrag = null; // scrub = { i } frame of the selected ship's ghost path; cutDrag = { k } cut being dragged
const screenOf = (p) => { const q = v(p).project(camera); return q.z > 1 ? null : [(q.x * 0.5 + 0.5) * innerWidth, (-q.y * 0.5 + 0.5) * innerHeight]; };
function ribbonFrameAt(x, y, radius = 14) {
  if (phase !== 'planning' || gameOver || !plan || !cmds[sel]) return null;
  let best = null, bd = radius;
  plan.ghost.forEach((st, i) => { const s = screenOf(st.pos); if (!s) return; const d = Math.hypot(s[0] - x, s[1] - y); if (d < bd) { bd = d; best = i; } });
  return best;
}
function cutMarkAt(x, y) {
  const p = cmds[sel]; if (!p || !plan) return null;
  for (let k = p.length - 1; k >= 1; k--) { const s = screenOf(plan.ghost[S.stepOf(p[k].t)].pos); if (s && Math.hypot(s[0] - x, s[1] - y) < 11) return k; }
  return null;
}
function clickTurnAt(i) { // i = ghost frame (time i * DT)
  const p = cmds[sel]; if (!p) return;
  const k = partAt(p, Math.max(0, i - 1) * S.SCRAMBLE.DT);
  if (k === partSel[sel]) cutAt(i * S.SCRAMBLE.DT); else selectPart(k);
}
renderer.domElement.addEventListener('pointermove', (e) => {
  if (cutDrag) {
    const i = ribbonFrameAt(e.clientX, e.clientY, 1e5);
    if (i != null) { moveCut(cutDrag.k, i * S.SCRAMBLE.DT); scrub = { i: S.stepOf(cmds[sel][cutDrag.k].t) }; }
    return;
  }
  if (orbitDrag && Math.hypot(e.clientX - orbitDrag.x0, e.clientY - orbitDrag.y0) >= 5) { scrub = null; return; }
  const i = ribbonFrameAt(e.clientX, e.clientY); scrub = i == null ? null : { i };
  renderer.domElement.style.cursor = cutMarkAt(e.clientX, e.clientY) ? 'ew-resize' : scrub ? 'crosshair' : '';
});
// cut markers on the ribbon (yellow = the start of the part you're editing) and the scrub time label
function drawCutMarks() {
  const p = phase === 'planning' && !gameOver && plan ? cmds[sel] : null;
  for (const id of Object.keys(markers)) if (id.startsWith('cut') && (!p || +id.slice(3) >= p.length)) hideMarker(id);
  if (p) for (let k = 1; k < p.length; k++) marker('cut' + k, 'you cutmk', `<span style="color:${partSel[sel] === k ? '#ffd84a' : '#cfe6ff'}">&#9670;</span>`, v(plan.ghost[S.stepOf(p[k].t)].pos));
  // the AI's cuts (flight controller), on your target's ribbon: where its orders change during the turn
  const tg = p && targetShip(), ao = tg && aiPlan?.turn === turn ? aiPlan.cmds[tg.id] : null, tp = tg && projs[tg.id];
  for (const id of Object.keys(markers)) if (id.startsWith('fcut') && (!Array.isArray(ao) || +id.slice(4) >= ao.length)) hideMarker(id);
  if (Array.isArray(ao) && tp) for (let k = 1; k < ao.length; k++) marker('fcut' + k, 'foe cutmk', '<span style="opacity:.7;font-size:9px">&#9670;</span>', v(tp[Math.min(S.stepOf(ao[k].t), tp.length - 1)].pos));
  if (p && scrub) marker('scrub', 'you scrubmk', `${(scrub.i * S.SCRAMBLE.DT).toFixed(1)} s`, v(plan.ghost[clamp(scrub.i, 0, plan.ghost.length - 1)].pos)); else hideMarker('scrub');
}
// the turn bar: 0 to 2.3 s above the cockpit, parts as blocks (bright = the one you're editing), cuts as handles
const tbTrack = document.getElementById('tbTrack');
function renderTurnBar() {
  const p = phase === 'planning' && !gameOver ? cmds[sel] : null;
  document.getElementById('turnbar').style.display = p ? '' : 'none'; if (!p) return;
  const sp = partSel[sel] ?? 0, pct = (t) => `${(100 * t / TURN_T).toFixed(3)}%`;
  let h = p.map((x, k) => `<div class="tbPart${k === sp ? ' on' : ''}" style="left:${pct(x.t)};width:${pct((p[k + 1]?.t ?? TURN_T) - x.t)}"></div>`).join('');
  h += p.slice(1).map((x, j) => `<div class="tbCut${j + 1 === sp ? ' on' : ''}" data-k="${j + 1}" style="left:${pct(x.t)}" title="cut at ${x.t.toFixed(1)} s: drag to move, right-click to remove"></div>`).join('');
  if (scrub) h += `<div class="tbScrub" style="left:${pct(scrub.i * S.SCRAMBLE.DT)}"></div>`;
  h += `<div class="tbLbl">${scrub ? (scrub.i * S.SCRAMBLE.DT).toFixed(1) + ' s &middot; ' : ''}part ${sp + 1} of ${p.length}</div>`;
  if (h !== tbTrack._h) { tbTrack.innerHTML = h; tbTrack._h = h; }
}
const tbFrame = (e) => { const r = tbTrack.getBoundingClientRect(); return Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * S.FRAMES_PER_TURN); };
let tbDrag = null;
tbTrack.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); if (phase !== 'planning' || gameOver) return;
  const k = +(e.target.dataset?.k ?? 0);
  if (k && e.button === 2) { removeCut(k); return; }
  if (k && e.button === 0) { tbDrag = { k }; tbTrack.setPointerCapture(e.pointerId); return; }
  if (e.button === 0) clickTurnAt(tbFrame(e));
});
tbTrack.addEventListener('pointermove', (e) => {
  if (tbDrag) moveCut(tbDrag.k, tbFrame(e) * S.SCRAMBLE.DT);
  scrub = { i: tbDrag ? S.stepOf(cmds[sel][tbDrag.k].t) : tbFrame(e) };
});
tbTrack.addEventListener('pointerup', () => { tbDrag = null; });
tbTrack.addEventListener('pointerleave', () => { if (!tbDrag) scrub = null; });
tbTrack.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); const o = activeOrbit(); o.dist = clamp(o.dist * Math.exp(e.deltaY * 0.0012), 22, 2500); }, { passive: false });

function updateCamera(dt, a, b) {
  // focus target
  const focusState = phase === 'planning' && cam.focus === 'ghost' && plan ? plan.g : a;
  const T = v(focusState.pos);
  const shipQ = qq(focusState.q);
  if (cam.smoothQ.lengthSq() === 0 || cam.snapQ) { cam.smoothQ.copy(shipQ); cam.snapQ = false; }
  cam.smoothQ.slerp(shipQ, 1 - Math.exp(-dt * 4));
  const basis = cam.mode === 'chase' ? cam.smoothQ : new THREE.Quaternion();
  let desiredPos, desiredTgt, desiredUp = new THREE.Vector3(0, 1, 0).applyQuaternion(basis);
  const o = activeOrbit();
  if (cam.padlock && b && b.hp > 0) {
    // lock-on = the normal orbit camera (same drag, zoom and world-up) centred on the TARGET ship: drag orbits
    // the target, the wheel zooms on it. Zero heading = the side facing your ship, so with no drag you see the
    // target from your direction. (Before: it orbited your ship while staring at the target 1.5 km away, so a
    // drag turned the view ~3 deg and slid your ship off screen.)
    const P = v(b.pos), toMe = T.clone().sub(P).normalize();
    const baseAz = Math.atan2(toMe.x, toMe.z), baseEl = Math.asin(clamp(toMe.y, -1, 1));
    const az = o.az + baseAz, el = clamp(o.el + baseEl, -1.45, 1.45);
    const off = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(o.dist);
    desiredPos = P.clone().add(off);
    desiredTgt = P;
  } else {
    const off = new THREE.Vector3(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el)).multiplyScalar(o.dist).applyQuaternion(basis);
    desiredPos = T.clone().add(off);
    // aim at the ship itself (was ship + a fixed world-direction look-ahead, which pushed the ship 15-47% of the way
    // to the screen edge once you orbited, and spawns now face any direction)
    desiredTgt = T.clone();
  }
  const k = 1 - Math.exp(-dt * 10);
  cam.pos.lerp(desiredPos, k); cam.tgt.lerp(desiredTgt, k); cam.up.lerp(desiredUp, k).normalize();
  camera.position.copy(cam.pos); camera.up.copy(cam.up); camera.lookAt(cam.tgt);
  // refresh the camera's matrices NOW: three.js only does it inside render(), so HUD markers projected after this
  // (drawHud) used last frame's camera and trailed their ships by one frame while it turned (user 2026-11-29)
  camera.updateMatrixWorld();
}

// ---------------- HUD markers ----------------
const hud = document.getElementById('hud');
const markers = {};
function marker(id, cls, html, worldPos, opts = {}) {
  let el = markers[id];
  if (!el) { el = document.createElement('div'); el.className = `mk ${cls}`; hud.appendChild(el); markers[id] = el; }
  const p = worldPos.clone().project(camera);
  const behind = p.z > 1;
  let x = (p.x * 0.5 + 0.5) * innerWidth, y = (-p.y * 0.5 + 0.5) * innerHeight;
  // the console covers the bottom of the screen: a contact behind it counts as off-screen (edge marker above it)
  const ck = document.getElementById('cockpit'), floor = ck && ck.offsetParent ? ck.getBoundingClientRect().top - 24 : innerHeight - 40;
  let onScreen = !behind && x > 0 && x < innerWidth && y > 0 && y < floor + 24;
  if (!onScreen && opts.clampEdge) {
    // push to the screen edge, pointing the right way
    let dx = x - innerWidth / 2, dy = y - innerHeight / 2;
    if (behind) { dx = -dx; dy = -dy; }
    const s = Math.min((innerWidth / 2 - 40) / Math.abs(dx || 1e-6), (innerHeight / 2 - 40) / Math.abs(dy || 1e-6));
    x = innerWidth / 2 + dx * s; y = innerHeight / 2 + dy * s;
    if (y > floor) y = floor; // keep edge markers above the console
    // several contacts off the same edge: stack them one line apart instead of on top of each other
    for (let k = 0; k < 12 && edgeTaken.some((r) => Math.abs(r.x - x) < 130 && Math.abs(r.y - y) < 24); k++) y += y > innerHeight / 2 ? -24 : 24;
    edgeTaken.push({ x, y });
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    setMk(el, `${opts.edgeHtml ?? ''}<span style="display:inline-block;transform:rotate(${Math.round(ang / 5) * 5}deg)">➤</span> ${opts.edgeHtml ? '' : opts.edgeLabel ?? ''}`, null);
    el.style.display = 'block';
  } else if (!onScreen) { el.style.display = 'none'; return; }
  else { setMk(el, html, opts.staff); el.style.display = 'block'; }
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
}
// Markers follow the 3D view every frame. Rebuilding their HTML (an SVG each) every frame made them trail and stutter
// behind the canvas while the camera moved (user 2026-11-29), so: content is written only when it changes, position
// is a transform (no layout or repaint), and the contact symbol's movement staff turns by CSS rotation.
function setMk(el, html, staff) {
  if (el._html !== html) { el.innerHTML = html; el._html = html; el._staff = el.querySelector('.staff'); }
  if (el._staff) {
    if (staff == null) el._staff.style.display = 'none';
    else { el._staff.style.display = ''; el._staff.style.transform = `rotate(${(staff * 180 / Math.PI).toFixed(1)}deg)`; }
  }
}
function hideMarker(id) { if (markers[id]) markers[id].style.display = 'none'; }

// Contact symbols (docs/STYLE.md section 6; user 2026-11-29). MIL-STD-2525 air tracks: the identity frame with its
// bottom open (friend = dome, hostile = tent), a role letter inside (F fighter, B bomber; ours, the standard has
// icons), a direction-of-movement staff (screen direction of the ship's velocity), and a label. Selected = thick frame
// + yellow (focus) corner brackets; target = thick frame in a box; ghost = dashed and faded. Drawn as a small inline
// SVG in the screen marker, lifted SYM.LIFT px so it sits above the ship instead of on it.
const SYM = { LIFT: 30, STAFF: 20 };
function contactSym(o) {
  const col = o.team === 'a' ? '#3990FF' : '#FF394B', big = o.role === 'B', w = big ? 20 : 14, sw = o.sel || o.tgt ? 3 : 2;
  const frame = o.team === 'a' ? `M${-w},8 L${-w},0 A${w},${big ? 16 : 14} 0 0 1 ${w},0 L${w},8` : `M${-w},8 L${-w},-2 L0,-16 L${w},-2 L${w},8`;
  let g = `<path d="${frame}" fill="none" stroke="${col}" stroke-width="${sw}"${o.ghost ? ' stroke-dasharray="4 3"' : ''}/>`;
  g += `<text y="5" text-anchor="middle" font-size="13" fill="${o.sel || o.tgt ? '#fff' : col}">${big ? 'B' : 'F'}</text>`;
  if (o.sel) g += `<path d="M-${w + 8},-24 l0,-6 6,0 M${w + 8},-24 l0,-6 -6,0 M-${w + 8},14 l0,6 6,0 M${w + 8},14 l0,6 -6,0" fill="none" stroke="#ffd84a" stroke-width="1.5"/>`;
  if (o.tgt) g += `<rect x="-${w + 8}" y="-24" width="${2 * w + 16}" height="40" fill="none" stroke="${col}" stroke-width="1.5"/>`;
  const svg = `<svg width="${o.inline ? 40 : 96}" height="${o.inline ? 32 : 64}" viewBox="${o.inline ? '-24 -20 48 38' : '-48 -36 96 64'}" style="display:block;overflow:visible">${g}</svg>`;
  const lab = `<span class="symlab" style="color:${o.sel || o.tgt ? '#fff' : col}">${o.label}</span>`;
  if (o.inline) return `<span style="display:inline-flex;align-items:center;gap:2px;vertical-align:middle;opacity:${o.dim ? 0.35 : 1}">${svg}${lab}</span>`;
  const staff = o.ghost ? '' : `<i class="staff" style="width:${w + SYM.STAFF}px;background:linear-gradient(90deg,transparent ${w}px,${col} ${w}px)"></i>`;
  return `<div class="sym" style="transform:translateY(-${SYM.LIFT}px);opacity:${o.ghost ? 0.55 : o.dim ? 0.35 : 1}">${lab}<div class="symf">${svg}${staff}</div></div>`;
}
// screen direction of a ship's velocity (radians, y down), or null if it's barely moving or off to the side of view
function screenDir(st) {
  if (S.len(st.vel) < 1) return null;
  const p = v(st.pos).project(camera), q = v(S.add(st.pos, S.scl(S.norm(st.vel), 60))).project(camera);
  if (p.z > 1 || q.z > 1) return null;
  const dx = (q.x - p.x) * innerWidth, dy = -(q.y - p.y) * innerHeight;
  return Math.hypot(dx, dy) < 2 ? null : Math.atan2(dy, dx);
}
let edgeTaken = []; // screen-edge markers placed this frame (marker() stacks them)
function drawHud(states, a, b) {
  edgeTaken = [];
  // ship markers left over from ships not in this frame (a previous match's ships, escaped bombers) are hidden
  const here = new Set(states.map((st) => 'ship_' + st.id));
  for (const id of Object.keys(markers)) if (id.startsWith('ship_') && !here.has(id)) hideMarker(id);
  for (const st of states) {
    const id = 'ship_' + st.id;
    if (st.hp <= 0 && phase !== 'replay') { hideMarker(id); continue; }
    const isSel = st.id === sel, isTgt = b && st.id === b.id;
    const range = a ? S.len(S.sub(st.pos, a.pos)) : 0;
    const o = { team: st.team, role: S.defOf(st).role === 'bomber' ? 'B' : 'F', sel: isSel && st.team === 'a', tgt: !!isTgt, dim: st.hp <= 0,
      label: st.team === 'a' ? `${st.name} ${S.len(st.vel).toFixed(0)}` : `${st.name} ${Math.round(range / 10) * 10}${isTgt ? ' TGT' : ''}` };
    marker(id, st.team === 'a' ? 'you' : 'foe', contactSym(o), v(st.pos), { clampEdge: st.team !== 'a' || isSel, edgeHtml: contactSym({ ...o, inline: true }), staff: screenDir(st) });
  }
  if (!a) { ['pro', 'retro', 'nose', 'ghostEnd', 'foeEnd'].forEach(hideMarker); return; }
  const sp = S.len(a.vel);
  if (sp > 0.5) {
    marker('pro', 'pro', '⊕', v(S.add(a.pos, S.scl(S.norm(a.vel), 2000))));
    marker('retro', 'retro', '⊗', v(S.add(a.pos, S.scl(S.norm(a.vel), -2000))));
  } else { hideMarker('pro'); hideMarker('retro'); }
  marker('nose', 'nose', '+', v(S.add(a.pos, S.scl(S.fwdOf(a.q), 2000))));
  if (phase === 'planning' && plan?.rockHit && !gameOver) marker('rockwarn', 'foe', `<span style="font-size:12px">⚠ ROCK −${plan.rockHit.damage.toFixed(1)} HP</span>`, v(plan.rockHit.pos), { clampEdge: true, edgeLabel: `⚠ ROCK IMPACT −${plan.rockHit.damage.toFixed(1)} HP` });
  else hideMarker('rockwarn');
  if (phase === 'planning' && plan && !gameOver) {
    // ghosts at the end of the turn: dashed, faded (predicted); the enemy's is its real committed path (main.js planAI)
    marker('ghostEnd', 'you', contactSym({ team: 'a', role: S.defOf(a).role === 'bomber' ? 'B' : 'F', ghost: true, label: `${a.name} +2.3` }), v(plan.g.pos));
    if (plan.fg && b) marker('foeEnd', 'foe', contactSym({ team: b.team, role: S.defOf(b).role === 'bomber' ? 'B' : 'F', ghost: true, label: `${b.name} +2.3` }), v(plan.fg.pos)); else hideMarker('foeEnd');
  } else { hideMarker('ghostEnd'); hideMarker('foeEnd'); }
}

function drawInfo(a, b) {
  const row = (k, val, cls = '') => `<div><span class="k">${k}</span><span class="${cls}">${val}</span></div>`;
  drawTopbar();
  if (!a) { document.getElementById('info').innerHTML = ''; return; }
  if (!b) { document.getElementById('info').innerHTML = `<div style="color:#fff;font-weight:700">${a.name}</div>` + row('Speed', `${S.len(a.vel).toFixed(1)} m/s`); return; }
  const rel = S.sub(b.pos, a.pos), range = S.len(rel), relV = S.sub(b.vel, a.vel);
  const closing = -S.dot(relV, S.norm(rel));
  const wpn = noseWeapon(selShip());
  const L = b.hp > 0 ? S.leadPoint(a, b, wpn.speed, S.reachTime(wpn)) : null;
  const aimNow = L ? Math.acos(clamp(S.dot(S.fwdOf(a.q), L.dir), -1, 1)) * 180 / Math.PI : null;
  let h = `<div style="color:#fff;font-weight:700;margin-bottom:2px">${a.name} <span style="color:#7d8ea3;font-weight:400">vs</span> <span style="color:#ff8b8b">${b.name}</span></div>`;
  h += row('Speed', `${S.len(a.vel).toFixed(1)} m/s`);
  h += row('Range', `${range.toFixed(0)} m`);
  h += row('Closing', `${closing.toFixed(1)} m/s`, closing > 0 ? '' : 'bad');
  h += row('Relative speed', `${S.len(relV).toFixed(1)} m/s`);
  h += row('Aim error now', aimNow === null ? 'out of gun range' : `${aimNow.toFixed(1)}°`, aimNow !== null && aimNow < 2.5 ? 'good' : '');
  if (phase === 'planning' && plan) {
    const w = plan.winStart !== null ? `${(plan.winStart * S.SCRAMBLE.DT).toFixed(1)}–${(plan.winEnd * S.SCRAMBLE.DT).toFixed(1)} s` : 'none';
    h += `<div style="margin-top:6px;color:#8fb3e6">This plan (vs ${b.name} as it will fly)</div>`;
    h += row('Guns window', w, plan.winStart !== null ? 'good' : '');
    h += row('Best aim error', plan.minErr >= 180 ? 'out of range all turn' : `${plan.minErr.toFixed(1)}°`, plan.minErr < 2.5 ? 'good' : '');
    h += row('End range', `${S.len(S.sub(plan.fg.pos, plan.g.pos)).toFixed(0)} m`);
    h += row('End speed', `${S.len(plan.g.vel).toFixed(1)} m/s`);
    if (plan.rockHit) h += row('ROCK IMPACT', `at ${(plan.rockHit.frame * S.SCRAMBLE.DT).toFixed(1)} s, −${plan.rockHit.damage.toFixed(1)} HP`, 'bad');
    if (lastResult) h += row('Last ghost error', `${lastResult.gap.toFixed(3)} m`);
  }
  const fromC = S.len(a.pos);
  if (fromC > S.SCRAMBLE.BOUNDS_RADIUS) h += row('BOUNDS', `${(fromC - S.SCRAMBLE.BOUNDS_RADIUS).toFixed(0)} m outside`, 'bad');
  document.getElementById('info').innerHTML = h;
}
function drawTopbar() {
  const total = (t) => matchInfo.ships.filter((e) => e.side === t).length;
  document.getElementById('hpYou').textContent = `${alive('a').length} / ${total('a')}`;
  document.getElementById('hpFoe').textContent = `${alive('b').length} / ${total('b')}`;
  document.getElementById('turnNo').textContent = turn;
  const ph = document.getElementById('phase');
  ph.textContent = phase === 'matchReplay' ? 'MATCH REPLAY' : phase === 'planning' ? 'PLANNING' : replayingOld ? 'REPLAY (last turn)' : 'TURN RUNNING';
  ph.style.color = phase === 'planning' ? '#9fe39f' : '#ffd84a';
  document.getElementById('btnCommit').disabled = phase !== 'planning' || !!gameOver;
  drawLamps();
}
// master caution lamps: off / amber / red, only while planning (they describe this plan)
function drawLamps() {
  const pl = phase === 'planning' && !gameOver && plan, pv = pl && preview?.turn === turn ? preview : null;
  const lamp = (id, lvl, blink = false) => { const el = document.getElementById(id); el.classList.toggle('red', lvl === 'red'); el.classList.toggle('amber', lvl === 'amber'); el.classList.toggle('blink', blink && lvl === 'red'); };
  const st = pl ? stopInfo : null;
  lamp('anSpd', st && st.turns > STOP.WARN ? 'red' : st && st.turns > STOP.CAUTION ? 'amber' : '', true);
  lamp('anFlak', pv?.bursts.some((b) => b.next == null && b.dmg > 0) ? 'red' : '');
  lamp('anNext', pv?.bursts.some((b) => b.next != null && b.dmg > 0) ? 'amber' : ''); // (the dodge hint was dropped 2026-11-30)
  lamp('anRock', pl && plan.rockHit ? 'red' : '');
}

// ---------------- keys ----------------
const held = new Set();
addEventListener('keyup', (e) => { held.delete(e.key.toLowerCase()); if (e.key === 'Alt') { e.preventDefault(); FINE.alt = false; setFine(); } });
addEventListener('blur', () => { held.clear(); FINE.alt = false; setFine(); });
function applyHeldKeys(dt) {
  if (!held.size || phase !== 'planning') return;
  const step = KEY_RATE * dt * fineK();
  if (held.has('w')) cmd.pitch -= step; if (held.has('s')) cmd.pitch += step; // W push = nose down, S pull = nose up
  if (held.has('a')) cmd.roll -= step; if (held.has('d')) cmd.roll += step;
  if (held.has('q')) cmd.yaw -= step * YAW_KEY_FACTOR; if (held.has('e')) cmd.yaw += step * YAW_KEY_FACTOR; // pedals: half the stick's key rate
  if (held.has('shift')) cmd.main += step; if (held.has('control')) cmd.main -= step; // main throttle
  cmd.main = clamp(cmd.main, 0, 1);
  cmd.pitch = clamp(cmd.pitch, -1, 1); cmd.roll = clamp(cmd.roll, -1, 1); cmd.yaw = clamp(cmd.yaw, -1, 1); onCmdChanged();
}
// Double-tap a control key (W S A D Q E, Shift / Ctrl) = that control all the way in that direction (user 2026-11-29)
const DOUBLE_TAP_MS = 200, lastTap = {}; // was 300; quick taps to dial in yaw kept hitting it (user 2026-11-29)
function doubleTap(k) {
  const now = performance.now(), hit = now - (lastTap[k] ?? -1e9) < DOUBLE_TAP_MS;
  lastTap[k] = hit ? -1e9 : now; // a third tap starts over
  return hit;
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return; // typing a value: no hotkeys
  if (menuOpen()) { if (e.key === 'Escape' && menuCanReturn) hideMenu(); return; } // menu up: no game hotkeys (Space used to commit behind it)
  if (e.key === 'Alt' || e.altKey) { e.preventDefault(); if (!FINE.alt) { FINE.alt = true; setFine(); } } // Alt = FINE (and keep Alt+D etc. from the browser)
  if (e.key === 'Alt') return;
  const k = e.key.toLowerCase();
  const nudge = (key, d, lo = -1, hi = 1) => { cmd[key] = clamp(Math.round((cmd[key] + d) * 1000) / 1000, lo, hi); onCmdChanged(); };
  if (phase === 'matchReplay') {
    if (k === ' ') { e.preventDefault(); document.getElementById('mrPlay').click(); }
    else if (k === 'tab' || k === ']') { e.preventDefault(); cycleFollow(e.shiftKey ? -1 : 1); }
    else if (k === '[') cycleFollow(-1);
    else if (k === 'escape') exitMatchReplay();
    return;
  }
  if (k === ' ' || k === 'enter') { e.preventDefault(); commitTurn(); }
  else if (k === 'tab') { e.preventDefault(); cycleSelection(e.shiftKey ? -1 : 1); }
  else if (['1', '2', '3', '4', '5'].includes(k)) { const m = world.ships.filter(commandable)[+k - 1]; if (m) select(m.id); }
  else if (k === 'f') boresightTarget();
  else if (k === 'g') pullTrigger();
  else if (k === 'm') toggleFireMode();
  else if (k === 'v') { cam.focus = cam.focus === 'ship' ? 'ghost' : 'ship'; cam.snapQ = true; }
  else if (k === 'c') { cam.mode = cam.mode === 'chase' ? 'free' : 'chase'; }
  else if (k === 't') { cam.padlock = !cam.padlock; if (cam.padlock) { cam.orbit.ship.az = 0; cam.orbit.ship.el = 0.2; } } // T: start over your shoulder, facing the target
  else if (k === 'x') zeroControls();
  else if (k === 'b') toggleBrake();
  else if (k === 'z' && phase === 'planning') zeroThrottles();
  else if (k === 'r') replayLast();
  else if (k === 'u') undo();
  else if ((k === 'delete' || k === 'backspace') && phase === 'planning') removeCut(partSel[sel]); // remove the cut that starts the part you're editing
  else if (k === 'h') document.getElementById('help').classList.toggle('hide');
  else if ('wasdqe'.includes(k) && k.length === 1) {
    if (!e.repeat && phase === 'planning') { // a tap always moves one step, even if released before the next frame
      const st = KEY_TAP * fineK(), d = { w: ['pitch', -st], s: ['pitch', st], a: ['roll', -st], d: ['roll', st], q: ['yaw', -st * YAW_KEY_FACTOR], e: ['yaw', st * YAW_KEY_FACTOR] }[k];
      cmd[d[0]] = doubleTap(k) ? Math.sign(d[1]) : clamp(cmd[d[0]] + d[1], -1, 1); onCmdChanged();
    }
    held.add(k);
  }
  else if (k === 'shift' || k === 'control') { // main throttle: continuous while held, like the stick keys
    if (!e.repeat && phase === 'planning') { if (doubleTap(k)) { cmd.main = k === 'shift' ? 1 : 0; onCmdChanged(); } else nudge('main', (k === 'shift' ? KEY_TAP : -KEY_TAP) * fineK(), 0, 1); }
    held.add(k);
  }
});

// ---------------- main loop ----------------
let last = performance.now(), clockT = 0;
function interpState(h0, h1, u) {
  return { id: h1.id, team: h1.team, name: h1.name, pos: S.add(h0.pos, S.scl(S.sub(h1.pos, h0.pos), u)), vel: S.add(h0.vel, S.scl(S.sub(h1.vel, h0.vel), u)), q: qq(h0.q).slerp(qq(h1.q), u).toArray(), ctl: h1.ctl, hp: h1.hp, ta: h1.ta, kk: h1.kk, kd: h1.kd };
}
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now; clockT += dt; // rAF time can precede `last` on the first frame
  let states = world.ships, mrA = null;
  if (phase === 'matchReplay' && mr) {
    const r = matchReplayFrame(dt); states = r.states; mrA = r.a;
  } else if (phase === 'replay' && replay) {
    const speed = parseFloat(document.getElementById('replaySpeed').value);
    replay.t += dt * speed;
    const fT = replay.t / S.SCRAMBLE.DT, hist = replay.r.hist;
    const i0 = Math.min(hist.length - 1, Math.floor(fT)), i1 = Math.min(hist.length - 1, i0 + 1), u = clamp(fT - i0, 0, 1);
    states = hist[i0].ships.map((h) => interpState(h, hist[i1].ships.find((x) => x.id === h.id) ?? h, u));
    setBullets(hist[i0].bullets);
    // trigger kicks once per round the selected ship fires (a new shot number in its bullet ids)
    for (const b of hist[i0].bullets) if (b.owner === sel && b.kind !== 'flak') { const shot = b.bid.split(':')[1]; if (!replay.shots) replay.shots = new Set(); if (!replay.shots.has(shot)) { replay.shots.add(shot); grip?.pulse(); if (window.__tf) __tf.gripPulses = (__tf.gripPulses || 0) + 1; } }
    for (const ev of replay.r.events) if (ev.frame <= i0 && !replay.firedEvents.has(ev)) { replay.firedEvents.add(ev); spawnFlash(ev.pos, ev); }
    liveTime(fT);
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
    // while you hover the ribbon or the turn bar (scrub) it stops there instead
    const n = plan.ghost.length, u = ((clockT / S.SCRAMBLE.TURN_SIM_TIME) % 1 + 1) % 1, i = scrub ? clamp(scrub.i, 0, n - 1) : clamp(Math.floor(u * (n - 1)), 0, n - 1);
    placeMesh(youMoving, plan.ghost[i]);
    plan.movingIndex = i; dangerTime(i * S.SCRAMBLE.DT); stopFace(); aimTime(i);
    // scrubbing: every ghost (yours and the enemy's) at that moment; otherwise at the end of the turn
    for (const s of world.ships) { const vw = views[s.id], path = plans[s.id] ?? projs[s.id]; if (path && vw?.ghost.visible) placeMesh(vw.ghost, path[scrub ? Math.min(scrub.i, path.length - 1) : path.length - 1]); }
  }
  states.forEach((st, k) => { if (!views[st.id]) return; setPlumes(views[st.id].mesh, st.hp > 0 ? st.ctl : S.neutralControls(), Math.sin(clockT * 50 + k), st.hp > 0 ? st : null); aimTurrets(views[st.id].mesh, st); });
  fx.update(dt);
  drawGrip(lastActual, dt);
  applyHeldKeys(dt);
  drawCutMarks(); renderTurnBar(); renderFireStrip();
  const a = mrA ?? states.find((x) => x.id === sel) ?? null;
  const tgt = targetShip(), b = tgt ? states.find((x) => x.id === tgt.id) : null;
  if (a) updateCamera(dt, a, b);
  updateFiringAid(plan?.movingIndex ?? 0, dt);
  updateDust();
  drawHud(states, a, b); drawInfo(a, b);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------------- scenario picker ----------------
function exportMatch() {
  if (!recorder || !recorder.rec.turns.length) return null;
  if (!gameOver) recorder.finish(evaluate(SCENARIOS[scenarioKey].objective, world.ships, escaped, matchInfo.ships, pendingWaves(matchInfo)), turn - 1);
  recorder.rec.meta.game = CODE;
  const r = downloadMatch(recorder.rec);
  console.log(`[export] ${r.name} ${(r.bytes / 1024).toFixed(1)} KB`);
  return r;
}
const menuOpen = () => document.getElementById('menu').style.display === 'flex';
let menuCanReturn = false;
function hideMenu() { document.getElementById('menu').style.display = 'none'; }
function showMenu(fromMatch = false) {
  const el = document.getElementById('menu');
  menuCanReturn = fromMatch === true; held.clear();
  const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${typeof v === 'string' ? v : k[0].toUpperCase() + k.slice(1) + ' (' + v + ' m apart)'}</option>`).join('');
  el.innerHTML = `<div class="mbox"><div class="mtitle">TURNFIGHTER</div><div class="msub">pick a mission</div>
    <div class="mcards">${Object.entries(SCENARIOS).map(([k, sc]) => `<button class="mcard ${k === scenarioKey ? 'on' : ''}" data-k="${k}"><b>${sc.name}</b><span>${sc.blurb}</span></button>`).join('')}</div>
    <div class="mopts"><label>Approach <select id="mApproach"><option value="random">Random</option>${opt(APPROACHES, match.approach)}</select></label>
    <label>Distance <select id="mDistance">${opt(DISTANCES, match.distance)}</select></label>
    <label>Map <select id="mMap">${Object.entries(MAPS).filter(([k, mp]) => !mp.hidden || k === mapOf(match)).map(([k, mp]) => `<option value="${k}" ${k === mapOf(match) ? 'selected' : ''} title="${mp.blurb}">${mp.name}</option>`).join('')}</select></label></div>
    ${menuCanReturn ? '<button class="go" id="mBack" title="Close the menu and carry on with your match (Esc)">BACK TO MATCH</button> ' : ''}<button class="go" id="mStart">START</button> <button id="mLoad" title="Watch a match file someone exported (or drop the file on the page)">Load replay</button>${recorder?.rec.turns.length ? ` <button id="mExport" title="Save the match in progress as a small file you can share (for AI tuning)">Export current match (${recorder.rec.turns.length} turns)</button>` : ''}</div>`;
  el.querySelectorAll('.mcard').forEach((b) => b.onclick = () => { scenarioKey = b.dataset.k; el.querySelectorAll('.mcard').forEach((x) => x.classList.toggle('on', x === b)); });
  el.querySelector('#mExport')?.addEventListener('click', exportMatch);
  el.querySelector('#mLoad').onclick = pickReplayFile;
  el.querySelector('#mBack')?.addEventListener('click', hideMenu);
  el.querySelector('#mStart').onclick = () => {
    match.approach = el.querySelector('#mApproach').value; match.distance = el.querySelector('#mDistance').value; match.map = el.querySelector('#mMap').value; match.seed = null;
    el.style.display = 'none'; newGame();
  };
  el.style.display = 'flex';
}
document.getElementById('btnMenu').onclick = () => showMenu(true);

newGame();
if (!URLP.get('scenario')) showMenu(); // straight into a match only from a deep link like ?scenario=intercept
cam.snapQ = true;
requestAnimationFrame(frame);
// debug handle for automated checks
window.__tf = { endReplay: () => endReplay(), drawLamps: () => drawLamps(), grip, drawGrip, pullTrigger, fireMode, fireWins, fireWindow, orderFor, hitFrames, toggleFireMode, get aimMode() { return aimMode; }, get danger() { return danger; }, dangerObjs: { couldLines, couldHeads, couldDots }, get preview() { return preview; }, get live() { return live; }, get stopInfo() { return stopInfo; }, get aim() { return aim; }, undo, get undoDepth() { return undoStack.length; }, FINE, fineK, liveLines, runPreview, dangerTime, cutAt: (t) => cutAt(t), removeCut: (k) => removeCut(k), moveCut: (k, t) => moveCut(k, t), selectPart: (k) => selectPart(k), get partSel() { return partSel; }, get scrub() { return scrub; }, get aiPlan() { return aiPlan; }, get lastFoeGap() { return lastFoeGap; }, get projs() { return projs; }, exportMatch, get recorder() { return recorder; }, get world() { return world; }, get plan() { return plan; }, get plans() { return plans; }, get phase() { return phase; }, get lastResult() { return lastResult; }, get sel() { return sel; }, get targets() { return targets; }, cmd: () => cmd, cmds: () => cmds, get matchInfo() { return matchInfo; }, get gameOver() { return gameOver; }, get mr() { return mr; }, fx, S, camera, get rockMeshes() { return rockMeshes; }, get rockShapes() { return rockShapes; }, startMatchReplay, exitMatchReplay, loadReplayFile, get loadedReplay() { return loadedReplay; }, get escaped() { return escaped; }, match, showMenu, setScenario: (k) => { scenarioKey = k; }, onCmdChanged, commitTurn, cam, newGame, aimRings, select, setTarget, boresightTarget, pickShip, targetShip };
