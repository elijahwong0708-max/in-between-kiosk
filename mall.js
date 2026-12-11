// The cardboard Mall from the video, turning (a pre-rendered loop), with the five stations as dots that follow it.
// The station whose photos are showing pulses; tap a number to show that station's photos.
import { STATIONS } from './content.js';

export async function createMall({ video, spotsEl, onPick }) {
  const data = await (await fetch('assets/mall/mall_turn.json')).json();   // {fps, frames, w, h, pts: [frame][station] = [x, y, seen]}
  // the film is loaded whole and played from memory: loops and offline work the same on the iPad
  const ready = fetch('assets/mall/mall_turn.mp4').then((r) => r.blob()).then((b) => { video.src = URL.createObjectURL(b); });

  const st = { now: -1 };
  const spots = STATIONS.map((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'spot off';
    b.setAttribute('aria-label', `${i + 1}. ${s.line}`);
    b.innerHTML = `<i>${i + 1}</i>`;
    b.addEventListener('click', () => onPick(i));
    spotsEl.appendChild(b); return b;
  });

  function place() {
    const W = video.clientWidth, H = video.clientHeight; if (!W) return;
    const s = Math.max(W / data.w, H / data.h), dw = data.w * s, dh = data.h * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
    const f = Math.floor((video.currentTime || 0) * data.fps) % data.frames;
    const row = data.pts[f] || data.pts[0];
    const m = 14, mt = 46;                      // (hide a number at the card's edge or under its label)
    row.forEach(([x, y, seen], i) => {
      const X = ox + x * dw, Y = oy + y * dh;
      spots[i].style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px)`;
      spots[i].classList.toggle('off', X < m || X > W - m || Y < mt || Y > H - m);
      spots[i].classList.toggle('hid', !seen);
    });
  }
  ready.then(() => video.play().catch(() => {}));

  return {
    setNow(i) { if (i === st.now) return; st.now = i; spots.forEach((b, k) => b.classList.toggle('now', k === i)); },
    update() { place(); if (video.paused && video.src) video.play().catch(() => {}); },
  };
}
