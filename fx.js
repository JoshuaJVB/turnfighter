// Visual effects, after Nebulous: Fleet Command's look (textures exported from NFC: its PD tracer "ray", the
// flak "Slug Tracer" capsule, and the "Flak Burst" explosion + fire flipbooks, 8x8 frames each).
// Pure presentation: nothing here touches the simulation.
import * as THREE from 'three';
import { WEAPONS } from './data/weapons.js';

const loader = new THREE.TextureLoader();
const tex = (f) => { const t = loader.load(`fx/${f}`); t.colorSpace = THREE.SRGBColorSpace; return t; };
const TEX = { ray: tex('ray.png'), capsule: tex('capsule.png'), explosion: tex('explosion_8x8.png'), fire: tex('fire_8x8.png'), smoke: tex('smoke.png') };
const add = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, map: null, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

// Tracer colours: yours cool white-blue, theirs warm; flak shells NFC slug-tracer orange.
const COLORS = { a: 0x9fd4ff, b: 0xffb27a, flak: 0xff7a1a };
const LEN = { gun: 16, pellets: 7, flak: 9 };      // streak length in metres
const WID = { gun: 1.1, pellets: 0.8, flak: 2.6 }; // streak width in metres
const MAX = 900;

// Gun-round styles (flak is unaffected): 'dot' = the original 3 px points (default), 'streak' = NFC ray streaks,
// 'head' = a small bright slug with a short faint tail. Pick with fx.setGunStyle() or ?guns=dot|streak|head.
export const GUN_STYLES = ['dot', 'streak', 'head'];
export function createFx(scene, camera) {
  let gunStyle = 'dot'; // user 2026-11-28: streak and head were near invisible on fighters; dots for now
  // style 'dot': screen-space points, as before the effects pass
  const mkPts = (color) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3)); g.setDrawRange(0, 0);
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 3, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); p.frustumCulled = false; scene.add(p); return p; };
  const dots = { a: mkPts(0xbfe0ff), b: mkPts(0xffb0a0) };
  // ---- streak tracers: one instanced camera-facing quad per round, stretched along its velocity ----
  const quad = new THREE.PlaneGeometry(1, 1); // local X = along the round's flight, Y = across
  const mk = (map, color) => {
    const m = add(color); m.map = map;
    const im = new THREE.InstancedMesh(quad, m, MAX); im.frustumCulled = false; im.count = 0; scene.add(im); return im;
  };
  const tracers = { a: mk(TEX.ray, COLORS.a), b: mk(TEX.ray, COLORS.b), flak: mk(TEX.capsule, COLORS.flak), ha: mk(TEX.capsule, 0xe6f4ff), hb: mk(TEX.capsule, 0xffd2a8) };
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), toCam = new THREE.Vector3();
  function quadAt(key, n, b, L, W) {
    X.set(b.vel?.[0] ?? 0, b.vel?.[1] ?? 0, b.vel?.[2] ?? -1).normalize();
    P.set(b.pos[0], b.pos[1], b.pos[2]).addScaledVector(X, -L / 2);
    toCam.copy(camera.position).sub(P).normalize();
    Y.crossVectors(X, toCam); if (Y.lengthSq() < 1e-6) Y.set(0, 1, 0); Y.normalize();
    Z.crossVectors(X, Y);
    M.makeBasis(X.multiplyScalar(L), Y.multiplyScalar(W), Z); M.setPosition(P);
    tracers[key].setMatrixAt(n[key]++, M);
  }
  function setBullets(list) {
    const n = { a: 0, b: 0, flak: 0, ha: 0, hb: 0 }, nd = { a: 0, b: 0 };
    for (const b of list) {
      const team = b.team === 'a' ? 'a' : 'b';
      if (b.kind !== 'flak' && gunStyle === 'dot') { if (nd[team] < MAX) dots[team].geometry.attributes.position.array.set(b.pos, 3 * nd[team]++); continue; }
      if (b.kind !== 'flak' && gunStyle === 'head') {
        if (n[team] >= MAX) continue;
        const pel = b.weapon === 'shotgun';
        quadAt(team, n, b, pel ? 4 : 9, pel ? 0.35 : 0.45);          // faint thin tail
        quadAt('h' + team, n, { pos: b.pos, vel: b.vel }, pel ? 1.6 : 2.4, pel ? 0.8 : 1.0); // bright slug at the head
        continue;
      }
      const key = b.kind === 'flak' ? 'flak' : team;
      const im = tracers[key]; if (n[key] >= MAX) continue;
      const kind = b.kind === 'flak' ? 'flak' : b.weapon === 'shotgun' ? 'pellets' : 'gun';
      const L = LEN[kind], W = WID[kind];
      X.set(b.vel?.[0] ?? 0, b.vel?.[1] ?? 0, b.vel?.[2] ?? -1).normalize();
      P.set(b.pos[0], b.pos[1], b.pos[2]).addScaledVector(X, -L / 2); // the streak trails behind the round
      toCam.copy(camera.position).sub(P).normalize();
      Y.crossVectors(X, toCam); if (Y.lengthSq() < 1e-6) Y.set(0, 1, 0); Y.normalize();
      Z.crossVectors(X, Y);
      M.makeBasis(X.multiplyScalar(L), Y.multiplyScalar(W), Z); M.setPosition(P);
      im.setMatrixAt(n[key]++, M);
    }
    for (const k of Object.keys(tracers)) { tracers[k].count = n[k]; tracers[k].instanceMatrix.needsUpdate = true; }
    for (const k of ['a', 'b']) { dots[k].geometry.setDrawRange(0, nd[k]); dots[k].geometry.attributes.position.needsUpdate = true; }
    // the faint tail in 'head' style: dim the a / b streak material; full strength in 'streak' style
    tracers.a.material.opacity = tracers.b.material.opacity = gunStyle === 'head' ? 0.35 : 1;
  }

  // ---- one-off effects: flak bursts and hit sparks ----
  const live = [];
  function flipbook(map, size, life, color, startScale, endScale, opacity = 1, blending = THREE.AdditiveBlending) {
    const t = map.clone(); t.needsUpdate = true; t.repeat.set(1 / 8, 1 / 8);
    const mat = new THREE.SpriteMaterial({ map: t, color, transparent: true, opacity, blending, depthWrite: false });
    const sp = new THREE.Sprite(mat); sp.scale.setScalar(size * startScale); scene.add(sp);
    return { sp, t, life, age: 0, size, startScale, endScale, opacity };
  }
  function sparks(pos, count, speed, life, color, len) {
    const geo = new THREE.BufferGeometry(); const arr = new Float32Array(count * 6); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false; scene.add(lines);
    const parts = [];
    for (let i = 0; i < count; i++) {
      const d = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      parts.push({ p: new THREE.Vector3(...pos), v: d.multiplyScalar(speed * (0.4 + Math.random() * 0.8)) });
    }
    return { lines, parts, life, age: 0, len, sparks: true };
  }
  function burst(pos) { // NFC "Flak Burst": fire flash, explosion + smoke flipbook, trailing sparks
    // Sized from the flak's real damage radii (user 2026-11-30: bursts drawn for the old 60 m blast made 30-70 m near
    // misses look like hits): the fire flash grows to the full-damage core, the smoke cloud to the blast radius, and
    // the sparks stop about at the blast radius (drag 1.8/s for 1.3 s: travel ~0.5 x speed; fastest spark 1.2 x speed).
    const p = new THREE.Vector3(...pos), R = WEAPONS.flak.blast, C = WEAPONS.flak.core || 0.4 * R;
    const fire = flipbook(TEX.fire, 2 * C / 1.3, 0.55, 0xffc27a, 0.6, 1.3); fire.sp.position.copy(p); live.push(fire);
    const boom = flipbook(TEX.explosion, 2 * R / 1.6, 1.6, 0xc9b8a8, 0.5, 1.6, 0.85, THREE.NormalBlending); boom.sp.position.copy(p); live.push(boom);
    live.push(sparks(pos, 46, R / 0.6, 1.3, 0xffb055, 0.06));
  }
  function hit(pos) { // rounds striking a hull: a small hot flash and a spray of sparks
    const fire = flipbook(TEX.fire, 9, 0.3, 0xffe2b0, 0.6, 1.2); fire.sp.position.set(...pos); live.push(fire);
    live.push(sparks(pos, 14, 70, 0.6, 0xfff0c0, 0.05));
  }
  function spawn(ev) {
    if (!ev) return;
    if (ev.type === 'burst') burst(ev.pos);
    else if (ev.type === 'hit') hit(ev.pos);
    else if (ev.type === 'rock') { hit(ev.pos); live.push(sparks(ev.pos, 30, 60, 1.0, 0xd8c8b0, 0.08)); } // ship strikes rock
    else if (ev.type === 'rockhit') live.push(sparks(ev.pos, 5, 40, 0.35, 0xffe0b0, 0.04));             // round chips rock
  }
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i]; e.age += dt; const u = Math.min(1, e.age / e.life);
      if (e.sparks) {
        const arr = e.lines.geometry.attributes.position.array;
        e.parts.forEach((q, k) => {
          q.v.multiplyScalar(Math.exp(-dt * 1.8)); q.p.addScaledVector(q.v, dt);
          arr.set([q.p.x, q.p.y, q.p.z, q.p.x - q.v.x * e.len, q.p.y - q.v.y * e.len, q.p.z - q.v.z * e.len], k * 6);
        });
        e.lines.geometry.attributes.position.needsUpdate = true; e.lines.material.opacity = 1 - u;
        if (u >= 1) { scene.remove(e.lines); e.lines.geometry.dispose(); e.lines.material.dispose(); live.splice(i, 1); }
        continue;
      }
      const f = Math.min(63, Math.floor(u * 64));                   // 8x8 flipbook frame
      e.t.offset.set((f % 8) / 8, 1 - (Math.floor(f / 8) + 1) / 8);
      e.sp.scale.setScalar(e.size * (e.startScale + (e.endScale - e.startScale) * u));
      e.sp.material.opacity = e.opacity * (u < 0.8 ? 1 : (1 - u) / 0.2);
      if (u >= 1) { scene.remove(e.sp); e.sp.material.dispose(); e.t.dispose(); live.splice(i, 1); }
    }
  }
  return { setBullets, spawn, update, get liveCount() { return live.length; }, setGunStyle: (st) => { if (GUN_STYLES.includes(st)) gunStyle = st; }, get gunStyle() { return gunStyle; } };
}
