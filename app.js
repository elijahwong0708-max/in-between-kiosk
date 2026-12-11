// The kiosk: one screen, all three at once, nothing opens or zooms; every touch works where it is:
//   left, big: the viewer in 3D. By itself it turns, comes apart and goes back together.
//     Touch it: drag to turn, tap a part for its name, "Take apart" / "Put together".
//   right, top: the cardboard Mall turning, its five stations as numbers. Tap a number ->
//   right, bottom: that station's photos (tap the circle for the next one). By itself it goes station after station.
// The model: 10 s without a touch and it turns by itself again; everything else: 45 s.
import { TEXT } from './content.js';
import { createViewer } from './viewer.js';
import { createMall } from './mall.js';
import { createPhotos } from './photos.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const IDLE_AFTER = 45000, VIEWER_IDLE_AFTER = 10000, FPS = 30;
let lastTouch = performance.now(), lastViewerTouch = 0, live = false;

$('title').textContent = TEXT.title;
$('hint').textContent = TEXT.hint;
$('tagMall').textContent = TEXT.tagMall;
$('tagPhotos').textContent = TEXT.tagPhotos;

const viewer = await createViewer({ canvas: $('cv'), label: $('partlabel'), chip: $('explode') });
viewer.enter(true);
$('loading').classList.add('done');
const scenes = { viewer };
loop();

// a touch on the viewer hands it over before the drag starts (capture runs before the 3D controls see the touch)
window.addEventListener('pointerdown', (e) => {
  lastTouch = performance.now(); wake();
  if ($('viewer').contains(e.target)) {
    lastViewerTouch = lastTouch;
    if (!live) { live = true; app.dataset.viewer = 'live'; viewer.setIdle(false); }
  }
}, { capture: true });
// a long drag or pinch counts as touching too
for (const ev of ['pointermove', 'pointerup']) $('viewer').addEventListener(ev, (e) => { if (ev === 'pointerup' || e.buttons || e.pointerType === 'touch') lastViewerTouch = performance.now(); });
// the model: 10 s after the last touch it turns and comes apart by itself again (Ziyi 12/11: 45 s felt like it had stopped)
function viewerRest() { if (live) { live = false; app.dataset.viewer = 'idle'; viewer.setIdle(true); } }
// 45 s without any touch: all three play by themselves again (the photos wait longer: someone may be reading them)
function rest() { viewerRest(); scenes.photos && scenes.photos.setLive(false); }
setInterval(() => {
  const now = performance.now();
  if (now - lastViewerTouch > VIEWER_IDLE_AFTER) viewerRest();
  if (now - lastTouch > IDLE_AFTER) rest();
}, 500);

const [mall, photos] = await Promise.all([
  createMall({ video: $('mallvid'), spotsEl: $('spots'), onPick: (i) => { photos.goStation(i); mall.setNow(i); } }),
  createPhotos({ canvas: $('pc'), lens: $('lens'), nums: $('nums'), line: $('stline'), year: $('year'), src: $('src'), dots: $('dots'),
    onStation: (i) => scenes.mall && scenes.mall.setNow(i) }),
]);
scenes.mall = mall; scenes.photos = photos;
mall.setNow(photos.station);
window.__kiosk = { scenes, rest };   // (for testing on the Mac)

// one clock for everything, at most 30 frames a second (a cooler iPad)
function loop() {
  let last = performance.now();
  const tick = (t) => {
    requestAnimationFrame(tick);
    const dt = (t - last) / 1000;
    if (dt < 1 / (FPS + 2)) return;
    last = t;
    const d = Math.min(dt, 0.1);
    for (const k in scenes) scenes[k].update(d);
  };
  requestAnimationFrame(tick);
}

// keep the screen on (also set Auto-Lock to Never on the iPad)
let lock = null;
async function wake() {
  try { if ('wakeLock' in navigator && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) {}
}
document.addEventListener('visibilitychange', wake); wake();
// no zoom, no long-press menus
for (const ev of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

// offline: the service worker keeps every file on the iPad after the first visit
const status = $('status');
const devHost = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && !/[?&]sw=1/.test(location.search);   // (no offline copy while editing on the Mac)
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !devHost) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'status') {
        status.textContent = e.data.have >= e.data.total ? `Ready offline · ${e.data.total} files` : `Saving for offline · ${e.data.have} / ${e.data.total}`;
        status.classList.add('on'); setTimeout(() => status.classList.remove('on'), 8000);
        if (e.data.have < e.data.total) setTimeout(() => reg.active && reg.active.postMessage('status'), 4000);
      }
    });
    reg.active && reg.active.postMessage('status');
  }).catch(() => {});
}
