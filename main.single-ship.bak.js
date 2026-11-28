import * as THREE from 'three';
import * as S from './sim.js';
import { planEnemy } from './ai.js';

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
// asteroids (scenery only — no collision in this PoC)
const rocks = [];
{
  const mat = new THREE.MeshStandardMaterial({ color: 0x6b645c, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 38; i++) {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const pa = geo.attributes.position;
    for (let k = 0; k < pa.count; k++) { const f = 0.75 + srnd() * 0.5; pa.setXYZ(k, pa.getX(k) * f, pa.getY(k) * f * 0.8, pa.getZ(k) * f); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    let p;
    do { p = new THREE.Vector3((srnd() * 2 - 1) * 1400, (srnd() * 2 - 1) * 500, (srnd() * 2 - 1) * 1400); } while (p.length() > 1450 || p.distanceTo(new THREE.Vector3(0, 0, 0)) < 300 || p.distanceTo(new THREE.Vector3(600, 150, -900)) < 250);
    m.position.copy(p); const s = 8 + srnd() * srnd() * 70; m.scale.set(s, s, s);
    m.rotation.set(srnd() * 6, srnd() * 6, srnd() * 6); scene.add(m); rocks.push(m);
  }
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
function plumeMat(color) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }); }
function makeShipMesh(bodyColor, opts = {}) {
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
  g.userData.plumes = pl;
  const light = new THREE.PointLight(0x7fb6ff, 0, 40); light.position.z = 9; g.add(light); g.userData.engineLight = light;
  return g;
}
function setPlumes(mesh, ctl, flicker) {
  const pl = mesh.userData.plumes; if (!pl) return;
  const f = 0.85 + 0.15 * flicker;
  const sc = (m, x) => { m.visible = x > 0.02; m.scale.set(0.4 + 0.6 * x, x * f, 0.4 + 0.6 * x); };
  sc(pl.main, ctl.main); pl.retro.forEach((m) => sc(m, ctl.retro));
  pl.sx.forEach((m) => sc(m, Math.max(0, ctl.strafe))); pl.sxn.forEach((m) => sc(m, Math.max(0, -ctl.strafe)));
  pl.vy.forEach((m) => sc(m, Math.max(0, ctl.vert))); pl.vyn.forEach((m) => sc(m, Math.max(0, -ctl.vert)));
  mesh.userData.engineLight.intensity = ctl.main * 60 * f;
}
const placeMesh = (mesh, st) => { mesh.position.set(st.pos[0], st.pos[1], st.pos[2]); mesh.quaternion.set(st.q[0], st.q[1], st.q[2], st.q[3]); };

const youMesh = makeShipMesh(PAL.you.body); scene.add(youMesh);
const foeMesh = makeShipMesh(PAL.foe.body); scene.add(foeMesh);
const youGhost = makeShipMesh(0, { ghost: true, ghostColor: PAL.you.ghost, ghostAlpha: 0.45 }); scene.add(youGhost);
const youMoving = makeShipMesh(0, { ghost: true, ghostColor: 0x5a9ad8, ghostAlpha: 0.22 }); scene.add(youMoving);
const foeGhost = makeShipMesh(0, { ghost: true, ghostColor: PAL.foe.ghost, ghostAlpha: 0.35 }); scene.add(foeGhost);

// ---------------- ribbons, lines, sticks ----------------
// Ribbon is oriented by the ship's right vector, so it shows roll as well as path.
function makeRibbon() {
  const geo = new THREE.BufferGeometry();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  mesh.frustumCulled = false; scene.add(mesh); return mesh;
}
function setRibbon(mesh, states, halfW, color, alpha) {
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
    col.set([tmp.r, tmp.g, tmp.b, alpha * fade], i * 8); col.set([tmp.r, tmp.g, tmp.b, alpha * fade], i * 8 + 4);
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

const ribYou = makeRibbon(), ribFoe = makeRibbon(), ribHistYou = makeRibbon(), ribHistFoe = makeRibbon();
const coastLine = makeLine(PAL.you.proj, 0.5, true);
const foeCoastLine = makeLine(PAL.foe.proj, 0.35, true);
const velLine = makeLine(0x9fe39f, 0.7);
const noseLine = makeLine(0xffffff, 0.35);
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
  const g = plan.ghost[i], e = plan.foeProj[i], end = plan.g;
  setLine(gunLine, [g.pos, S.add(g.pos, S.scl(S.fwdOf(g.q), FA.LINE_LEN))]);
  setLine(finalGunLine, [end.pos, S.add(end.pos, S.scl(S.fwdOf(end.q), FA.LINE_LEN))]);
  const L = world.b.hp > 0 ? S.leadPoint(g, e) : null;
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
const stickYou = makeStick(PAL.you.stickHi, 0.5), stickFoe = makeStick(PAL.foe.stickHi, 0.5);
const stickGhost = makeStick(PAL.you.stickHi, 0.25), stickFoeGhost = makeStick(PAL.foe.stickHi, 0.2);

// bullets + hit flashes
function makeBulletPoints(color) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3)); geo.setDrawRange(0, 0);
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 3, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  p.frustumCulled = false; scene.add(p); return p;
}
const bulletsYou = makeBulletPoints(0xbfe0ff), bulletsFoe = makeBulletPoints(0xffb0a0);
function setBullets(list) {
  for (const [pts, owner] of [[bulletsYou, 'a'], [bulletsFoe, 'b']]) {
    const arr = pts.geometry.attributes.position.array; let n = 0;
    for (const b of list) if (b.owner === owner && n < 600) { arr.set(b.pos, n * 3); n++; }
    pts.geometry.setDrawRange(0, n); pts.geometry.attributes.position.needsUpdate = true;
  }
}
const flashes = [];
function spawnFlash(p) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(v(p)); scene.add(m); flashes.push({ m, t: 0 });
}

// ---------------- game state ----------------
let world, cmd, lastCmdA, lastCmdB, turn, phase, lastResult, replay, plan, gameOver;
function newGame() {
  world = {
    a: S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, -40]),
    b: S.makeShip([600, 150, -900], [-0.8, 0, 0.6], [-18, 0, 14]),
    bullets: [],
  };
  cmd = S.neutralControls(); cmd.main = 0.3;
  lastCmdA = { ...cmd }; lastCmdB = { ...S.neutralControls(), main: 0.3 };
  turn = 1; phase = 'planning'; lastResult = null; replay = null; gameOver = null;
  document.getElementById('banner').style.display = 'none';
  setRibbon(ribHistYou, [world.a, world.a], 0.01, 0, 0); setRibbon(ribHistFoe, [world.b, world.b], 0.01, 0, 0);
  syncControls(); recomputePlan(); placeShips(world.a, world.b);
}

// recompute the ghost: the SAME sim the turn will run
function recomputePlan() {
  const ghost = S.predict(world.a, cmd);
  const foeProj = S.predict(world.b, lastCmdB); // "if it holds its last controls"
  const g = ghost[ghost.length - 1], fg = foeProj[foeProj.length - 1];
  // guns window over the planned turn
  let winStart = null, winEnd = null, minErr = 180;
  for (let i = 0; i < ghost.length; i += 1) {
    const L = S.leadPoint(ghost[i], foeProj[i]);
    if (!L) continue;
    const err = Math.acos(Math.max(-1, Math.min(1, S.dot(S.fwdOf(ghost[i].q), L.dir)))) * 180 / Math.PI;
    minErr = Math.min(minErr, err);
    if (err < 2.5) { if (winStart === null) winStart = i; winEnd = i; }
  }
  plan = { ghost, foeProj, g, fg, winStart, winEnd, minErr };
  setRibbon(ribYou, ghost, 6, PAL.you.proj, PAL.you.projA);
  setRibbon(ribFoe, foeProj, 5, PAL.foe.proj, 0.45);
  placeMesh(youGhost, g); placeMesh(foeGhost, fg);
  setLine(coastLine, [g.pos, S.add(g.pos, S.scl(g.vel, S.SCRAMBLE.TURN_SIM_TIME))]);
  setLine(foeCoastLine, [fg.pos, S.add(fg.pos, S.scl(fg.vel, S.SCRAMBLE.TURN_SIM_TIME))]);
  setStick(stickGhost, g.pos); setStick(stickFoeGhost, fg.pos);
}
function setPlanVisible(on) {
  for (const o of [ribYou, ribFoe, youGhost, youMoving, foeGhost, coastLine, foeCoastLine, stickGhost, stickFoeGhost]) o.visible = on;
  if (!on) setFiringAidVisible(false);
}
function placeShips(a, b) {
  placeMesh(youMesh, a); placeMesh(foeMesh, b);
  youMesh.visible = true; foeMesh.visible = true;
  setStick(stickYou, a.pos); setStick(stickFoe, b.pos);
  setLine(velLine, [a.pos, S.add(a.pos, S.scl(a.vel, 1.0))]);
  setLine(noseLine, [a.pos, S.add(a.pos, S.scl(S.fwdOf(a.q), 300))]);
}

function commitTurn() {
  if (phase !== 'planning' || gameOver) return;
  const cmdA = { ...cmd };
  const cmdB = planEnemy(world.b, world.a, lastCmdA);
  const res = S.resolveTurn(world, cmdA, cmdB);
  // check: replayed end state must equal the ghost we showed
  const gap = S.len(S.sub(res.world.a.pos, plan.g.pos));
  console.log(`[turn ${turn}] ghost-vs-real gap ${gap.toFixed(6)} m, enemy cmd`, JSON.stringify(cmdB), 'hits', res.events.length);
  lastResult = { ...res, cmdA, cmdB, startWorld: world, gap };
  world = res.world; lastCmdA = cmdA; lastCmdB = cmdB;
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
  setRibbon(ribHistYou, r.hist.map((h) => h.a), 3, PAL.you.hist, 0.35);
  setRibbon(ribHistFoe, r.hist.map((h) => h.b), 3, PAL.foe.hist, 0.35);
  setBullets(world.bullets);
  if (!gameOver) {
    if (world.a.hp <= 0 || world.b.hp <= 0) {
      gameOver = world.a.hp <= 0 ? (world.b.hp <= 0 ? 'BOTH DESTROYED' : 'YOU WERE DESTROYED') : 'ENEMY DESTROYED';
      const bn = document.getElementById('banner');
      bn.innerHTML = `<span style="color:${world.a.hp > 0 ? '#9fe39f' : '#ff8b8b'}">${gameOver}</span><br><button id="btnRestart">Restart</button>`;
      bn.style.display = 'block';
      document.getElementById('btnRestart').onclick = newGame;
    }
  }
  turn += replayingOld ? 0 : 1; replayingOld = false;
  phase = 'planning';
  document.getElementById('cockpit').classList.remove('locked');
  placeShips(world.a, world.b);
  recomputePlan(); setPlanVisible(!gameOver);
}
let replayingOld = false;
function replayLast() {
  if (phase !== 'planning' || !lastResult) return;
  replayingOld = true; startReplay(lastResult);
}

// ---------------- cockpit controls ----------------
const listeners = [];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function onCmdChanged() { syncControls(); if (phase === 'planning') recomputePlan(); }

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
  const set = (e) => { const r = el.getBoundingClientRect(); let x = fromY(e.clientY - r.top); if (centered && Math.abs(x) < 0.05) x = 0; cmd[key] = Math.round(x * 100) / 100; onCmdChanged(); };
  el.addEventListener('pointerdown', (e) => { drag = true; el.setPointerCapture(e.pointerId); set(e); });
  el.addEventListener('pointermove', (e) => drag && set(e));
  el.addEventListener('pointerup', () => (drag = false));
  el.addEventListener('dblclick', () => { cmd[key] = centered ? 0 : min; onCmdChanged(); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); cmd[key] = clamp(Math.round((cmd[key] - Math.sign(e.deltaY) * 0.05) * 100) / 100, min, max); onCmdChanged(); }, { passive: false });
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
  const set = (e) => { const r = el.getBoundingClientRect(); let x = fromX(e.clientX - r.left); if (Math.abs(x) < 0.05) x = 0; cmd[key] = Math.round(x * 100) / 100; onCmdChanged(); };
  el.addEventListener('pointerdown', (e) => { drag = true; el.setPointerCapture(e.pointerId); set(e); });
  el.addEventListener('pointermove', (e) => drag && set(e));
  el.addEventListener('pointerup', () => (drag = false));
  el.addEventListener('dblclick', () => { cmd[key] = 0; onCmdChanged(); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); cmd[key] = clamp(Math.round((cmd[key] - Math.sign(e.deltaY) * 0.05) * 100) / 100, -1, 1); onCmdChanged(); }, { passive: false });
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

function buildCross(el) {
  el.innerHTML = `
    <div class="xin" style="transform:translate(-50%,-50%) scale(${CROSS.SCALE})">
      <img class="trk" src="ui/Ccross_background.png" style="width:${330 * 1.5}px;height:${380 * 1.5}px;left:${-330 * 1.5 / 2}px;top:${-380 * 1.5 / 2 - 1}px">
      <div class="sec x"></div><div class="sec y"></div>
      <div class="mk2 dot"></div><div class="mk2 ring"></div>
    </div>
    <div class="cap" style="top:3px;left:50%;transform:translateX(-50%)">PUSH · NOSE DOWN</div><div class="cap" style="bottom:3px;left:50%;transform:translateX(-50%)">PULL · NOSE UP</div>
    <div class="cap" style="left:4px;top:50%;transform:translateY(-160%)">ROLL L</div><div class="cap" style="right:4px;top:50%;transform:translateY(-160%)">ROLL R</div>`;
  const dot = el.querySelector('.mk2.dot'), ring = el.querySelector('.mk2.ring');
  const secX = el.querySelector('.sec.x'), secY = el.querySelector('.sec.y');
  let drag = null;
  const hi = (on) => el.classList.toggle('hot', on);
  el.addEventListener('pointerenter', () => hi(true));
  el.addEventListener('pointerleave', () => { if (!drag) hi(false); });
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); hi(true); });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const gain = cam.focus === 'ghost' ? CROSS.GAIN_GHOST : CROSS.GAIN;
    const dx = (e.clientX - drag.x) / (innerWidth / 2) * gain;
    const dy = (e.clientY - drag.y) / (innerHeight / 2) * gain; // drag DOWN (pull) = nose up
    drag = { x: e.clientX, y: e.clientY };
    cmd.roll = clamp(cmd.roll + dx, -1, 1); cmd.pitch = clamp(cmd.pitch + dy, -1, 1);
    onCmdChanged();
  });
  el.addEventListener('pointerup', (e) => { drag = null; if (!el.matches(':hover')) hi(false); });
  el.addEventListener('dblclick', () => { cmd.roll = 0; cmd.pitch = 0; onCmdChanged(); });
  listeners.push(() => {
    dot.style.left = `${cmd.roll * CROSS.X_TRAVEL}px`;
    ring.style.top = `${cmd.pitch * CROSS.Y_TRAVEL}px`;        // marker below centre = nose up (Scramble: CLIMB at the bottom)
    secX.style.left = `${(lastCmdA?.roll ?? 0) * CROSS.X_TRAVEL}px`;
    secY.style.top = `${(lastCmdA?.pitch ?? 0) * CROSS.Y_TRAVEL}px`;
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
    pedal.addEventListener('pointerdown', (e) => { drag = true; pedal.setPointerCapture(e.pointerId); y0 = e.clientY; yaw0 = cmd.yaw; });
    pedal.addEventListener('pointermove', (e) => {
      if (!drag) return;
      let y = clamp(yaw0 + sign * (e.clientY - y0) / 70, -1, 1); // push a pedal DOWN to yaw that way
      if (Math.abs(y) < 0.05) y = 0; cmd.yaw = Math.round(y * 100) / 100; onCmdChanged();
    });
    pedal.addEventListener('pointerup', () => (drag = false));
  }
  el.addEventListener('dblclick', () => { cmd.yaw = 0; onCmdChanged(); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); cmd.yaw = clamp(Math.round((cmd.yaw + Math.sign(e.deltaY) * 0.05) * 100) / 100, -1, 1); onCmdChanged(); }, { passive: false });
  listeners.push((actual) => {
    const mid = 36;
    platL.style.bottom = `${mid + cmd.yaw * TRAVEL}px`;   // yaw<0 -> left pedal pushed down
    platR.style.bottom = `${mid - cmd.yaw * TRAVEL}px`;
    cmdDot.style.left = `${(cmd.yaw + 1) / 2 * 100}%`; actDot.style.left = `${(actual.yaw + 1) / 2 * 100}%`;
  });
}
buildVThrottle(document.getElementById('thrMain'), 'main', { min: 0, max: 1 });
buildVThrottle(document.getElementById('thrRetro'), 'retro', { min: 0, max: 1 });
buildVThrottle(document.getElementById('thrVert'), 'vert', { min: -1, max: 1, centered: true });
buildHThrottle(document.getElementById('thrStrafe'), 'strafe');
buildCross(document.getElementById('cross'));
buildPedals(document.getElementById('pedals'));
const pct = (x) => `${Math.round(x * 100)}%`;
const sgn = (x) => (x > 0 ? '+' : '') + Math.round(x * 100);
function syncControls(actual) {
  actual = actual || world.a.ctl;
  listeners.forEach((f) => f(actual));
  document.getElementById('vMain').textContent = pct(cmd.main);
  document.getElementById('vRetro').textContent = pct(cmd.retro);
  document.getElementById('vVert').textContent = sgn(cmd.vert);
  document.getElementById('vStrafe').textContent = sgn(cmd.strafe);
  document.getElementById('vStick').textContent = `pitch ${sgn(cmd.pitch)}   roll ${sgn(cmd.roll)}`;
  document.getElementById('vYaw').textContent = sgn(cmd.yaw);
  const bg = document.getElementById('btnGuns'); bg.textContent = cmd.fire ? 'GUNS: FIRE' : 'GUNS: HOLD'; bg.classList.toggle('on', cmd.fire);
}
document.getElementById('btnGuns').onclick = () => { cmd.fire = !cmd.fire; onCmdChanged(); };
document.getElementById('btnZero').onclick = () => zeroControls();
document.getElementById('btnCommit').onclick = () => commitTurn();
function zeroControls() { Object.assign(cmd, { pitch: 0, roll: 0, yaw: 0, strafe: 0, vert: 0 }); onCmdChanged(); }

// ---------------- camera ----------------
const cam = { mode: 'free', focus: 'ship', padlock: false, orbit: { ship: { az: 0, el: 0.4, dist: 95 }, ghost: { az: 0.95, el: 0.55, dist: 120 } }, pos: new THREE.Vector3(0, 30, 90), tgt: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), smoothQ: new THREE.Quaternion() };
let orbitDrag = null;
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => { orbitDrag = { x: e.clientX, y: e.clientY }; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!orbitDrag) return;
  const o = cam.orbit[cam.focus];
  o.az -= (e.clientX - orbitDrag.x) * 0.006; o.el = clamp(o.el + (e.clientY - orbitDrag.y) * 0.006, -1.45, 1.45);
  orbitDrag = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener('pointerup', () => (orbitDrag = null));
renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); const o = cam.orbit[cam.focus]; o.dist = clamp(o.dist * Math.exp(e.deltaY * 0.0012), 22, 2500); }, { passive: false });

function updateCamera(dt, a, b) {
  // focus target
  const focusState = phase === 'planning' && cam.focus === 'ghost' && plan ? plan.g : a;
  const T = v(focusState.pos);
  const shipQ = qq(focusState.q);
  if (cam.smoothQ.lengthSq() === 0 || cam.snapQ) { cam.smoothQ.copy(shipQ); cam.snapQ = false; }
  cam.smoothQ.slerp(shipQ, 1 - Math.exp(-dt * 4));
  const basis = cam.mode === 'chase' ? cam.smoothQ : new THREE.Quaternion();
  let desiredPos, desiredTgt, desiredUp = new THREE.Vector3(0, 1, 0).applyQuaternion(basis);
  const o = cam.orbit[phase === 'planning' ? cam.focus : 'ship'];
  if (cam.padlock && b.hp > 0) {
    // over-the-shoulder lock: you in the lower part of the frame, enemy ahead
    const toFoe = v(b.pos).sub(T).normalize();
    desiredPos = T.clone().sub(toFoe.clone().multiplyScalar(o.dist)).add(desiredUp.clone().multiplyScalar(o.dist * 0.25));
    desiredTgt = T.clone().add(toFoe.multiplyScalar(o.dist * 0.5));
  } else {
    const off = new THREE.Vector3(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el)).multiplyScalar(o.dist).applyQuaternion(basis);
    desiredPos = T.clone().add(off);
    desiredTgt = T.clone().add(new THREE.Vector3(0, 0, -o.dist * 0.25).applyQuaternion(basis));
  }
  const k = 1 - Math.exp(-dt * 10);
  cam.pos.lerp(desiredPos, k); cam.tgt.lerp(desiredTgt, k); cam.up.lerp(desiredUp, k).normalize();
  camera.position.copy(cam.pos); camera.up.copy(cam.up); camera.lookAt(cam.tgt);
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
  let onScreen = !behind && x > 0 && x < innerWidth && y > 0 && y < innerHeight;
  if (!onScreen && opts.clampEdge) {
    // push to the screen edge, pointing the right way
    let dx = x - innerWidth / 2, dy = y - innerHeight / 2;
    if (behind) { dx = -dx; dy = -dy; }
    const s = Math.min((innerWidth / 2 - 40) / Math.abs(dx || 1e-6), (innerHeight / 2 - 40) / Math.abs(dy || 1e-6));
    x = innerWidth / 2 + dx * s; y = innerHeight / 2 + dy * s;
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    el.innerHTML = `<span style="display:inline-block;transform:rotate(${ang}deg)">➤</span> ${opts.edgeLabel ?? ''}`;
    el.style.display = 'block';
  } else if (!onScreen) { el.style.display = 'none'; return; }
  else { el.innerHTML = html; el.style.display = 'block'; }
  el.style.left = `${x}px`; el.style.top = `${y}px`;
}
function hideMarker(id) { if (markers[id]) markers[id].style.display = 'none'; }

function drawHud(a, b) {
  const range = S.len(S.sub(b.pos, a.pos));
  marker('foe', 'foe', `◇<br><span style="font-size:11px">${range.toFixed(0)} m</span>`, v(b.pos), { clampEdge: true, edgeLabel: `ENEMY ${range.toFixed(0)} m` });
  const sp = S.len(a.vel);
  if (sp > 0.5) {
    marker('pro', 'pro', '⊕', v(S.add(a.pos, S.scl(S.norm(a.vel), 2000))));
    marker('retro', 'retro', '⊗', v(S.add(a.pos, S.scl(S.norm(a.vel), -2000))));
  } else { hideMarker('pro'); hideMarker('retro'); }
  marker('nose', 'nose', '+', v(S.add(a.pos, S.scl(S.fwdOf(a.q), 2000))));
  const L = b.hp > 0 ? S.leadPoint(a, b) : null;
  if (phase === 'planning' && plan && !gameOver) {
    marker('ghostEnd', 'you', '<span style="font-size:10px">YOU +2.3s</span>', v(plan.g.pos).add(new THREE.Vector3(0, 9, 0)));
    marker('foeEnd', 'foe', '<span style="font-size:10px">enemy +2.3s?</span>', v(plan.fg.pos).add(new THREE.Vector3(0, -12, 0)));
  } else { hideMarker('ghostEnd'); hideMarker('foeEnd'); }
}

function drawInfo(a, b) {
  const rel = S.sub(b.pos, a.pos), range = S.len(rel), relV = S.sub(b.vel, a.vel);
  const closing = -S.dot(relV, S.norm(rel));
  const L = b.hp > 0 ? S.leadPoint(a, b) : null;
  const aimNow = L ? Math.acos(clamp(S.dot(S.fwdOf(a.q), L.dir), -1, 1)) * 180 / Math.PI : null;
  const row = (k, val, cls = '') => `<div><span class="k">${k}</span><span class="${cls}">${val}</span></div>`;
  let h = '';
  h += row('Speed', `${S.len(a.vel).toFixed(1)} m/s`);
  h += row('Range', `${range.toFixed(0)} m`);
  h += row('Closing', `${closing.toFixed(1)} m/s`, closing > 0 ? '' : 'bad');
  h += row('Relative speed', `${S.len(relV).toFixed(1)} m/s`);
  h += row('Aim error now', aimNow === null ? 'out of gun range' : `${aimNow.toFixed(1)}°`, aimNow !== null && aimNow < 2.5 ? 'good' : '');
  if (phase === 'planning' && plan) {
    const w = plan.winStart !== null ? `${(plan.winStart * S.SCRAMBLE.DT).toFixed(1)}–${(plan.winEnd * S.SCRAMBLE.DT).toFixed(1)} s` : 'none';
    h += '<div style="margin-top:6px;color:#8fb3e6">This plan (vs enemy holding course)</div>';
    h += row('Guns window', w, plan.winStart !== null ? 'good' : '');
    h += row('Best aim error', `${plan.minErr.toFixed(1)}°`, plan.minErr < 2.5 ? 'good' : '');
    h += row('End range', `${S.len(S.sub(plan.fg.pos, plan.g.pos)).toFixed(0)} m`);
    h += row('End speed', `${S.len(plan.g.vel).toFixed(1)} m/s`);
    if (lastResult) h += row('Last ghost error', `${lastResult.gap.toFixed(3)} m`);
  }
  const fromC = S.len(a.pos);
  if (fromC > S.SCRAMBLE.BOUNDS_RADIUS) h += row('BOUNDS', `${(fromC - S.SCRAMBLE.BOUNDS_RADIUS).toFixed(0)} m outside`, 'bad');
  document.getElementById('info').innerHTML = h;
  const pips = (hp, col) => Array.from({ length: S.SHIP.HP }, (_, i) => `<i style="background:${i < hp ? col : '#2a3646'}"></i>`).join('');
  document.getElementById('hpYou').innerHTML = pips(a.hp, '#3990FF');
  document.getElementById('hpFoe').innerHTML = pips(b.hp, '#FF394B');
  document.getElementById('turnNo').textContent = turn;
  const ph = document.getElementById('phase');
  ph.textContent = phase === 'planning' ? 'PLANNING' : replayingOld ? 'REPLAY (last turn)' : 'TURN RUNNING';
  ph.style.color = phase === 'planning' ? '#9fe39f' : '#ffd84a';
  document.getElementById('btnCommit').disabled = phase !== 'planning' || !!gameOver;
}

// ---------------- keys ----------------
const held = new Set();
addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
addEventListener('blur', () => held.clear());
function applyHeldKeys(dt) {
  if (!held.size || phase !== 'planning') return;
  const step = KEY_RATE * dt;
  if (held.has('w')) cmd.pitch -= step; if (held.has('s')) cmd.pitch += step; // W push = nose down, S pull = nose up
  if (held.has('a')) cmd.roll -= step; if (held.has('d')) cmd.roll += step;
  if (held.has('q')) cmd.yaw -= step; if (held.has('e')) cmd.yaw += step; // pedals, same continuous input
  cmd.pitch = clamp(cmd.pitch, -1, 1); cmd.roll = clamp(cmd.roll, -1, 1); cmd.yaw = clamp(cmd.yaw, -1, 1); onCmdChanged();
}
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  const nudge = (key, d, lo = -1, hi = 1) => { cmd[key] = clamp(Math.round((cmd[key] + d) * 100) / 100, lo, hi); onCmdChanged(); };
  if (k === ' ' || k === 'enter') { e.preventDefault(); commitTurn(); }
  else if (k === 'g') { cmd.fire = !cmd.fire; onCmdChanged(); }
  else if (k === 'v') { cam.focus = cam.focus === 'ship' ? 'ghost' : 'ship'; cam.snapQ = true; }
  else if (k === 'c') { cam.mode = cam.mode === 'chase' ? 'free' : 'chase'; }
  else if (k === 't') { cam.padlock = !cam.padlock; }
  else if (k === 'x') zeroControls();
  else if (k === 'r') replayLast();
  else if (k === 'h') document.getElementById('help').classList.toggle('hide');
  else if ('wasdqe'.includes(k) && k.length === 1) {
    if (!e.repeat && phase === 'planning') { // a tap always moves one step, even if released before the next frame
      const st = KEY_TAP, d = { w: ['pitch', -st], s: ['pitch', st], a: ['roll', -st], d: ['roll', st], q: ['yaw', -st], e: ['yaw', st] }[k];
      cmd[d[0]] = clamp(cmd[d[0]] + d[1], -1, 1); onCmdChanged();
    }
    held.add(k);
  }
  else if (k === 'shift') nudge('main', 0.1, 0, 1); else if (k === 'control') nudge('main', -0.1, 0, 1);
});

// ---------------- main loop ----------------
let last = performance.now(), clockT = 0;
function interpState(h0, h1, u) {
  return { pos: S.add(h0.pos, S.scl(S.sub(h1.pos, h0.pos), u)), vel: S.add(h0.vel, S.scl(S.sub(h1.vel, h0.vel), u)), q: qq(h0.q).slerp(qq(h1.q), u).toArray(), ctl: h1.ctl, hp: h1.hp };
}
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now; clockT += dt; // rAF time can precede `last` on the first frame
  let a = world.a, b = world.b;
  if (phase === 'replay' && replay) {
    const speed = parseFloat(document.getElementById('replaySpeed').value);
    replay.t += dt * speed;
    const fT = replay.t / S.SCRAMBLE.DT, hist = replay.r.hist;
    const i0 = Math.min(hist.length - 1, Math.floor(fT)), i1 = Math.min(hist.length - 1, i0 + 1), u = clamp(fT - i0, 0, 1);
    a = interpState(hist[i0].a, hist[i1].a, u); b = interpState(hist[i0].b, hist[i1].b, u);
    setBullets(hist[i0].bullets);
    for (const ev of replay.r.events) if (ev.frame <= i0 && !replay.firedEvents.has(ev)) { replay.firedEvents.add(ev); spawnFlash(ev.pos); }
    placeShips(a, b);
    // growing trail
    setRibbon(ribHistYou, hist.slice(0, i0 + 1).map((h) => h.a).concat([a]), 3, PAL.you.hist, 0.35);
    setRibbon(ribHistFoe, hist.slice(0, i0 + 1).map((h) => h.b).concat([b]), 3, PAL.foe.hist, 0.35);
    syncControls(a.ctl);
    if (i0 >= hist.length - 1) endReplay();
  } else if (plan) {
    // moving ghost loops along the planned path (Scramble EnableMovingGhost)
    const n = plan.ghost.length, u = ((clockT / S.SCRAMBLE.TURN_SIM_TIME) % 1 + 1) % 1, i = clamp(Math.floor(u * (n - 1)), 0, n - 1);
    placeMesh(youMoving, plan.ghost[i]);
    plan.movingIndex = i;
  }
  youMesh.visible = a.hp > 0 || (phase === 'replay'); foeMesh.visible = b.hp > 0 || (phase === 'replay');
  setPlumes(youMesh, a.hp > 0 ? a.ctl : S.neutralControls(), Math.sin(clockT * 50));
  setPlumes(foeMesh, b.hp > 0 ? b.ctl : S.neutralControls(), Math.sin(clockT * 47 + 1));
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i]; f.t += dt; const s = 4 + f.t * 40; f.m.scale.set(s, s, s); f.m.material.opacity = Math.max(0, 1 - f.t / 0.5);
    if (f.t > 0.5) { scene.remove(f.m); flashes.splice(i, 1); }
  }
  applyHeldKeys(dt);
  updateCamera(dt, a, b);
  updateFiringAid(plan?.movingIndex ?? 0, dt);
  updateDust();
  drawHud(a, b); drawInfo(a, b);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

newGame();
cam.snapQ = true;
requestAnimationFrame(frame);
// debug handle for automated checks
window.__tf = { get world() { return world; }, get plan() { return plan; }, get phase() { return phase; }, get lastResult() { return lastResult; }, cmd: () => cmd, onCmdChanged, commitTurn, cam, newGame, aimRings };
