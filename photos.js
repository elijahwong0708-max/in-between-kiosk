// The five stations' photos in a round window like the viewer's: three old photos (with a little 3D depth, made from
// the film's own left/right pair), then today, blurred: today is for looking at on the Mall itself.
// By itself: station after station. After a tap (a Mall number or the circle): it stays on that station.
import * as THREE from 'three';
import { STATIONS, TEXT } from './content.js';

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tA, dA, tB, dB;
uniform float mixv, ampA, ampB, time;
vec2 sway(float ph) { return vec2(sin(time * 0.43 + ph), 0.5 * sin(time * 0.31 + ph * 1.7)); }
vec4 look(sampler2D t, sampler2D d, float amp, float ph) {
  vec2 c = (vUv - 0.5) * 0.94 + 0.5;                  // a little zoom: the moved picture never shows its edge
  vec2 dir = sway(ph) * amp;
  float h = texture2D(d, c).r;      vec2 o = dir * (h - 0.45);
  h = texture2D(d, c + o).r;        o = dir * (h - 0.45);
  h = texture2D(d, c + o).r;        o = dir * (h - 0.45);
  return texture2D(t, c + o);
}
// (both sway the same way: 12/11, with B a step ahead of A, every photo jumped when its fade ended and it moved into A)
void main() { gl_FragColor = mix(look(tA, dA, ampA, 0.0), look(tB, dB, ampB, 0.0), mixv); }`;
const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const AMP = 0.024;            // how far the near things move against the far ones (part of the picture's width)
const HOLD = 4.4, XF = 1.1;   // idle: seconds per photo, cross-fade

export async function createPhotos({ canvas, lens, nums, line, year, src, dots, onStation }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // pixels straight through
  const flat = new THREE.DataTexture(new Uint8Array([115, 115, 115, 255]), 1, 1); flat.needsUpdate = true;
  const U = { tA: { value: flat }, dA: { value: flat }, tB: { value: flat }, dB: { value: flat }, mixv: { value: 0 }, ampA: { value: 0 }, ampB: { value: 0 }, time: { value: 0 } };
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false })));

  const tl = new THREE.TextureLoader();
  const load = (url) => tl.loadAsync(url).then((t) => { t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; });
  // per station: the three old photos, then today
  const SETS = await Promise.all(STATIONS.map(async (s, si) => {
    const olds = await Promise.all(s.photos.map(async (p) => ({
      tex: await load(`assets/photos/${p.key}.jpg`),
      depth: p.still ? flat : await load(`assets/photos/${p.key}_d.png`),
      amp: p.still ? 0 : AMP, year: p.year, src: p.src,
    })));
    olds.push({ tex: await load(`assets/today/today_s${si + 1}.jpg`), depth: flat, amp: 0, year: TEXT.today, src: TEXT.todayNote, today: true });
    return olds;
  }));
  for (const set of SETS) for (const it of set) { renderer.initTexture(it.tex); renderer.initTexture(it.depth); }

  // the five station numbers, like the Mall's: the one showing is lit (and can be tapped here too)
  const num = STATIONS.map((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<i>${i + 1}</i>`;
    b.setAttribute('aria-label', `${i + 1}. ${s.line}`);
    b.addEventListener('click', () => { st.live = true; if (i === st.s) next(1); else show(i, 0); });
    nums.appendChild(b); return b;
  });
  // the four dots: which photo of the station
  const dot = [0, 1, 2, 3].map(() => dots.appendChild(document.createElement('i')));

  const st = { live: false, s: -1, p: 0, t: 0, fade: null, clock: 0, auto: 0 };

  function swapText(el, text) {
    if (el.textContent === text) return;
    el.classList.add('swap'); setTimeout(() => { el.textContent = text; el.classList.remove('swap'); }, 260);
  }
  function show(s, p, instant = false) {
    const item = SETS[s][p];
    const stationChanged = s !== st.s || instant;
    st.s = s; st.p = p; st.t = 0; st.auto = 0;
    dot.forEach((d, i) => d.classList.toggle('on', i === p));
    num.forEach((b, i) => b.classList.toggle('on', i === s));
    if (stationChanged) { swapText(line, STATIONS[s].line); onStation && onStation(s); }
    swapText(year, item.year); swapText(src, item.src);
    setTimeout(() => src.classList.toggle('note', !!item.today), 260);
    if (instant) { U.tA.value = item.tex; U.dA.value = item.depth; U.ampA.value = item.amp; U.mixv.value = 0; st.fade = null; return; }
    if (st.fade && U.mixv.value > 0.5) promote();     // (tapped again mid-fade: keep the one that is mostly showing)
    U.tB.value = item.tex; U.dB.value = item.depth; U.ampB.value = item.amp; U.mixv.value = 0;
    st.fade = { t0: st.clock };
  }
  function promote() { U.tA.value = U.tB.value; U.dA.value = U.dB.value; U.ampA.value = U.ampB.value; U.mixv.value = 0; st.fade = null; }
  const next = (k = 1) => { const n = SETS[st.s].length; show(st.s, (st.p + k + n) % n); };

  // tap the circle: next photo; swipe: next / back
  let down = null;
  lens.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  lens.addEventListener('pointerup', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x; down = null;
    st.live = true; next(dx < -40 ? 1 : dx > 40 ? -1 : 1);
  });

  function resize() {
    const r = lens.getBoundingClientRect(); if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
  }
  new ResizeObserver(resize).observe(lens);
  show(0, 0, true);

  return {
    // tapped on the Mall: that station (tapped again: its next photo); it then stays on that station
    goStation(i) { st.live = true; if (i === st.s) next(1); else show(i, 0); },
    // nobody around: back to station after station
    setLive(v) { if (st.live === v) return; st.live = v; st.t = 0; st.auto = 0; },
    update(dt) {
      st.clock += dt; U.time.value = st.clock;
      if (st.fade) {
        const u = Math.min(1, (st.clock - st.fade.t0) / XF);
        U.mixv.value = u * u * (3 - 2 * u);
        if (u >= 1) promote();
      }
      st.t += dt; st.auto += dt;
      if (!st.live) {
        if (st.t >= HOLD + (st.p === 3 ? 0.8 : 0)) {
          if (st.p < 3) show(st.s, st.p + 1); else show((st.s + 1) % STATIONS.length, 0);
        }
      } else if (st.auto >= 7) next(1);                     // when nobody taps, it keeps going slowly
      renderer.render(scene, cam);
    },
    get station() { return st.s; },
  };
}
