// The viewer, in 3D: turns once, comes apart, goes back together. Touch: turn it, pinch, tap a part for its name.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PARTS, TEXT } from './content.js';

const MM = 0.001;
// GLB frame: y up, z toward the street (the eyes are at -z), metres. Offsets (mm) = the 12/1 exploded animation.
const OFFSET = {
  B8_eyepiece: [0, 0, -280], STD_eyecup_DIYEAH: [0, 0, -280], B1_face_plate: [0, 0, -230], B0_back_shell: [0, 0, -182],
  B3_lever: [0, 0, -148], B9_knob_ball: [0, 0, -148], STD_spring: [0, 0, -148], B4_spool: [0, 0, -112], STD_lens: [0, 0, -52],
  B11_lens_ring: [0, 0, -30], B7_front_shell: [0, 0, 0], B5_photo_bed: [0, 0, 53], B6_photo_cover: [0, 0, 78], films: [0, 0, 27],
  STD_screw: [110, 0, 0], STD_washer: [62, 0, 0], STD_nut: [-62, 0, 0], B15_tilt_base: [0, -54, 0], STD_gold_adapter: [0, -90, 0],
  STD_stand_ring: [0, -106, 0], tube: [0, -106, 0],
};
const GROUP = [
  ['B8_', 'eyepiece'], ['STD_eyecup', 'eyepiece'], ['B1_', 'face'], ['B0_', 'back'], ['B3_', 'lever'], ['B9_', 'lever'],
  ['STD_spring', 'lever'], ['B4_', 'lenswheel'], ['STD_lens', 'lens'], ['B11_', 'ring'], ['B7_', 'front'], ['B5_', 'photobed'],
  ['B6_', 'cover'], ['films', 'films'], ['B15_', 'tilt'], ['STD_screw', 'tilt'], ['STD_washer', 'tilt'], ['STD_nut', 'tilt'],
  ['STD_gold', 'brass'], ['STD_stand', 'stand'], ['tube', 'stand'],
];
const groupOf = (n) => (GROUP.find(([p]) => n.startsWith(p)) || [0, null])[1];
// film windows on the photo wheel (mm, in the wheel's plane); pairs = one photo: 4 & 6, 2 & 5, 1 & 3 (station 3's photos)
const FILMS = { 1: [-32, -13.25], 2: [13.25, -32], 3: [32, -13.25], 4: [32, 13.25], 5: [13.25, 32], 6: [-32, 13.25] };
const FILM_PHOTO = { 4: 's3_1', 6: 's3_1', 2: 's3_2', 5: 's3_2', 1: 's3_3', 3: 's3_3' };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, u) => a + (b - a) * u;

export async function createViewer({ canvas, label, chip, onIdleDone, onProgress }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.95;
  const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(-0.6, 1.0, -0.8); scene.add(key);
  const rim = new THREE.DirectionalLight(0xfff1dc, 1.3); rim.position.set(0.9, 0.4, 0.9); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 20);

  // materials (all black Onyx, like the real one; the bought parts as they are)
  const M = {
    onyx: () => new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.6, metalness: 0.0 }),
    glass: () => new THREE.MeshStandardMaterial({ color: 0xe6f1f4, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.42, envMapIntensity: 2.2, depthWrite: false }),
    steel: () => new THREE.MeshStandardMaterial({ color: 0xb8b8bc, roughness: 0.32, metalness: 1.0 }),
    brass: () => new THREE.MeshStandardMaterial({ color: 0xd0a24c, roughness: 0.3, metalness: 1.0 }),
    stand: () => new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.45, metalness: 0.5 }),
  };
  const matFor = (n) => n.startsWith('STD_lens') ? M.glass() : /^STD_(screw|washer|nut|spring)/.test(n) ? M.steel()
    : n.startsWith('STD_gold') ? M.brass() : n.startsWith('STD_stand') ? M.stand() : M.onyx();

  const turn = new THREE.Group(); scene.add(turn);       // turns round the vertical axis
  const model = new THREE.Group(); turn.add(model);      // moved so that its middle sits on the axis
  const parts = [];                                      // {obj, off: Vector3 (m), rank, group}
  const gltf = await new GLTFLoader().loadAsync('assets/viewer.glb', (e) => onProgress && e.total && onProgress(e.loaded / e.total));
  const meshes = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const n = o.name;
    if (n.startsWith('STD_stand_tube')) continue;          // replaced below by a short tube that fades out
    let g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    g.deleteAttribute('normal');
    if (n.startsWith('B1_')) g.computeVertexNormals();          // the face plate is one soft surface (decimated: smooth it)
    else g = toCreasedNormals(g, Math.PI / 5);
    const m = new THREE.Mesh(g, matFor(n)); m.name = n;
    if (n.startsWith('STD_lens')) m.renderOrder = 2;
    model.add(m); parts.push({ obj: m, name: n });
  }
  // the stand: a short piece of the post, fading out downward
  {
    const L = 0.12, g = new THREE.CylinderGeometry(7.5 * MM, 7.5 * MM, L, 40, 12, true);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) { const u = (pos.getY(i) + L / 2) / L; col.set([1, 1, 1, Math.pow(u, 1.6)], i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    const mt = M.stand(); mt.vertexColors = true; mt.transparent = true; mt.depthWrite = false;
    const m = new THREE.Mesh(g, mt); m.name = 'tube'; m.position.set(0, -102 * MM - L / 2, 17.5 * MM);
    model.add(m); parts.push({ obj: m, name: 'tube' });
  }
  // the old photos on the photo wheel
  const tl = new THREE.TextureLoader();
  const tex = {};
  for (const [k, [fx, fy]] of Object.entries(FILMS)) {
    const id = FILM_PHOTO[k];
    if (!tex[id]) {
      const t = tl.load(`assets/photos/${id}.jpg`); t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1;   // reads right from the eye side (-z), like the real film
      tex[id] = t;
    }
    const m = new THREE.Mesh(new THREE.CircleGeometry(9.3 * MM, 64), new THREE.MeshBasicMaterial({ map: tex[id], side: THREE.DoubleSide, toneMapped: false }));
    m.name = 'films'; m.position.set(fx * MM, fy * MM, 49.3 * MM);
    model.add(m); parts.push({ obj: m, name: 'films' });
  }
  // explode offsets, in order (the outside parts go first)
  for (const p of parts) {
    const key = Object.keys(OFFSET).find((k) => p.name.startsWith(k));
    const off = key ? OFFSET[key] : [0, 0, 0];
    p.home = p.obj.position.clone();
    p.off = new THREE.Vector3(...off).multiplyScalar(MM);
    p.group = groupOf(p.name);
    p.obj.userData.group = p.group;
  }
  const mags = [...new Set(parts.map((p) => Math.round(p.off.length() * 1000)))].sort((a, b) => b - a);
  for (const p of parts) p.rank = mags.indexOf(Math.round(p.off.length() * 1000)) / Math.max(1, mags.length - 1);

  // framing: the middle and size of the closed and the open viewer (without the post)
  function boxAt(e) {
    const b = new THREE.Box3();
    for (const p of parts) {
      if (p.name === 'tube' || p.name.startsWith('STD_stand')) continue;
      p.obj.position.copy(p.home).addScaledVector(p.off, e); p.obj.updateMatrixWorld(true);
      b.expandByObject(p.obj);
    }
    return b;
  }
  const B0 = boxAt(0), B1 = boxAt(1); boxAt(0);
  const C0 = B0.getCenter(new THREE.Vector3()), C1 = B1.getCenter(new THREE.Vector3());
  const S0 = B0.getSize(new THREE.Vector3()), S1 = B1.getSize(new THREE.Vector3());
  const EL = THREE.MathUtils.degToRad(13);
  function fitDistance(S) {
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2, hf = Math.atan(Math.tan(vf) * camera.aspect);
    const rxz = Math.hypot(S.x, S.z) / 2;
    const dv = (S.y / 2 * 1.55) / Math.tan(vf) + rxz * 0.6, dh = (rxz * 1.3) / Math.tan(hf) + rxz * 0.6;
    return Math.max(dv, dh);
  }

  let explode = 0;
  let ex = { from: 0, to: 0, t0: 0, dur: 1.6 };                 // the open / close move when someone uses the button
  const exAt = (now) => lerp(ex.from, ex.to, clamp((now - ex.t0) / ex.dur));
  function setExplode(e) {
    explode = e;
    for (const p of parts) {
      const u = ease((e - p.rank * 0.35) / 0.65);
      p.obj.position.copy(p.home).addScaledVector(p.off, u);
    }
    const c = new THREE.Vector3().lerpVectors(C0, C1, ease(e));
    model.position.set(-c.x, -c.y, -c.z);
  }
  setExplode(0);

  // touch
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.7; controls.zoomSpeed = 0.8;
  controls.minPolarAngle = THREE.MathUtils.degToRad(25); controls.maxPolarAngle = THREE.MathUtils.degToRad(120);
  controls.enabled = false;
  let dragging = false, lastUser = -1e9;
  controls.addEventListener('start', () => { dragging = true; });
  controls.addEventListener('end', () => { dragging = false; lastUser = performance.now(); });

  // tap a part -> its name
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null, lit = null, labelTimer = 0;
  function highlight(group) {
    for (const p of parts) {
      const m = p.obj.material; if (!m.emissive) continue;
      m.emissive.setHex(group && p.group === group ? 0xc98a3a : 0x000000);
      m.emissiveIntensity = group && p.group === group ? 0.45 : 0;
    }
    lit = group;
  }
  function showLabel(group, x, y) {
    const [name, note] = PARTS[group] || [group, ''];
    label.querySelector('b').textContent = name; label.querySelector('span').textContent = note;
    label.style.left = `${x}px`; label.style.top = `${y}px`; label.classList.add('on');
    clearTimeout(labelTimer); labelTimer = setTimeout(() => { label.classList.remove('on'); highlight(null); }, 4500);
  }
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !st.interactive) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (moved > 10 || dt > 450) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(model.children, false).find((h) => h.object.userData.group);
    if (!hit) { label.classList.remove('on'); highlight(null); return; }
    highlight(hit.object.userData.group); showLabel(hit.object.userData.group, e.clientX - r.left, e.clientY - r.top);
  });

  chip.textContent = TEXT.open;
  chip.addEventListener('click', () => {
    const now = performance.now() / 1000, to = ex.to > 0.5 ? 0 : 1;
    ex = { from: explode, to, t0: now, dur: 1.6 };
    chip.textContent = to ? TEXT.close : TEXT.open;
    label.classList.remove('on'); highlight(null);
    camGoal = { d: lerp(fitDistance(S0), fitDistance(S1), to), t0: now, from: camera.position.length() };
    // coming apart: turn it to a three-quarter side view, so the parts spread across the screen, not toward the eye
    // (the eyepieces are on the model's -z; seen from the camera, they should face 68 deg to one side)
    if (to) {
      const a = Math.atan2(camera.position.x, camera.position.z), th = turn.rotation.y;
      const near = (t) => th + Math.atan2(Math.sin(t - th), Math.cos(t - th));   // same angle, nearest to now
      const c1 = near(a + Math.PI + SIDE), c2 = near(a + Math.PI - SIDE);
      turnGoal = { from: th, to: Math.abs(c1 - th) < Math.abs(c2 - th) ? c1 : c2, t0: now, dur: 1.6 };
    }
    lastUser = performance.now();
  });
  let camGoal = null, turnGoal = null;
  const SIDE = THREE.MathUtils.degToRad(68);

  // camera home: in front of the eyes, a little to the side and above
  const HOME_DIR = new THREE.Vector3(0.0, Math.sin(EL), -Math.cos(EL)).normalize();

  const st = { interactive: false, idleT: 0, active: false, theta0: 0, camBack: null };
  const IDLE = { turn: 36, open: [5.0, 8.6], close: [23.0, 26.4] };

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.setViewOffset(w, h, 0, h * 0.05, w, h);              // picture a little above the middle
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  turn.rotation.y = THREE.MathUtils.degToRad(-38);

  return {
    enter(idle) { st.active = true; resize(); this.setIdle(idle); },
    leave() { st.active = false; label.classList.remove('on'); highlight(null); },
    setIdle(idle) {
      const now = performance.now() / 1000;
      st.interactive = !idle; controls.enabled = !idle;
      label.classList.remove('on'); highlight(null);
      if (idle) {
        // pick up the loop where the model is: left apart -> it keeps turning apart and closes later in the loop
        st.idleT = explode > 0.5 ? IDLE.open[1] : 0;
        st.theta0 = turn.rotation.y - (2 * Math.PI * st.idleT) / IDLE.turn;     // and it turns on from where it was left
        camGoal = null; turnGoal = null;
        st.camBack = { from: camera.position.clone(), t0: now, ex0: explode };
      } else {
        // taken over half-way through opening or closing: finish to the nearer end
        const to = explode > 0.5 ? 1 : 0;
        ex = { from: explode, to, t0: now, dur: 0.4 + 1.2 * Math.abs(to - explode) };
        chip.textContent = to ? TEXT.close : TEXT.open;
        camGoal = { d: lerp(fitDistance(S0), fitDistance(S1), to), t0: now, from: camera.position.length() };
        controls.target.set(0, 0, 0); lastUser = performance.now();
      }
    },
    update(dt) {
      if (!st.active) return;
      const now = performance.now() / 1000;
      if (!st.interactive) {
        const t = (st.idleT += dt);
        turn.rotation.y = st.theta0 + (2 * Math.PI * t) / IDLE.turn;
        let e = t < IDLE.close[0] ? ease((t - IDLE.open[0]) / (IDLE.open[1] - IDLE.open[0]))
          : 1 - ease((t - IDLE.close[0]) / (IDLE.close[1] - IDLE.close[0]));
        if (st.camBack) e = lerp(st.camBack.ex0, e, ease((now - st.camBack.t0) / 1.6));
        setExplode(e);
        const word = e > 0.5 ? TEXT.close : TEXT.open; if (chip.textContent !== word) chip.textContent = word;
        const want = HOME_DIR.clone().multiplyScalar(lerp(fitDistance(S0), fitDistance(S1), ease(explode)));
        if (st.camBack) {
          const u = ease((now - st.camBack.t0) / 1.6);
          camera.position.lerpVectors(st.camBack.from, want, u); if (u >= 1) st.camBack = null;
        } else camera.position.copy(want);
        camera.lookAt(0, 0, 0);
        if (t >= IDLE.turn) { st.idleT = 0; st.theta0 = turn.rotation.y; onIdleDone && onIdleDone(); }
      } else {
        setExplode(exAt(now));
        if (camGoal) {
          const u = ease((now - camGoal.t0) / 1.6);
          camera.position.setLength(lerp(camGoal.from, camGoal.d, u)); if (u >= 1) camGoal = null;
        }
        if (turnGoal) {
          const u = ease((now - turnGoal.t0) / turnGoal.dur);
          turn.rotation.y = lerp(turnGoal.from, turnGoal.to, u); if (u >= 1 || dragging) turnGoal = null;
        }   // (no slow turn here: 10 s after the last touch the page hands the model back to its own loop)
        controls.minDistance = fitDistance(S0) * 0.45; controls.maxDistance = fitDistance(S1) * 1.25;
        controls.update();
      }
      renderer.render(scene, camera);
    },
    resize,
    seek(t) { st.idleT = t; st.camBack = null; },     // (testing)
  };
}
