// Halaman ruangan (/ruangan/ dan /dapur-garasi/): pratinjau 3D + tombol kamera AR.
// Data ruangan dibaca dari models/scene-<id>.json (dibuat oleh tools/build-rooms.html).
import { xrSupported, gyroSupported, startRoomXR, startRoomGyro } from './room.js?v=20261221a';

const BASE = '../';
const body = document.body;
const viewer = document.getElementById('viewer');
const picker = document.getElementById('picker');
const details = document.querySelector('.details');
const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let cfg = null;
let entries = [];
let current = null;
let canXR = false;
let canGyro = false;

async function init() {
  const V = 'v=20261219f';   // nomor versi: HP tidak memakai model lama dari cache
  cfg = await (await fetch(`${BASE}models/scene-${body.dataset.scene}.json?${V}`)).json();
  cfg.shell += `?${V}`;
  cfg.preview += `?${V}`;
  for (const it of cfg.items) it.model += `?${V}`;
  cfg.hint = body.dataset.hint;
  cfg.walk = body.dataset.walk === '1';   // jalan sungguhan + cubit zoom (sekarang hanya ruang dapur)
  // Mode kamera + sensor gerak untuk semua HP (iPhone & Android): tidak perlu install apa pun.
  // WebXR (butuh Google Play Services for AR) hanya kalau link diberi ?mode=xr
  canXR = new URLSearchParams(location.search).get('mode') === 'xr' && await xrSupported();
  canGyro = !canXR && gyroSupported();

  const whole = {
    id: 'ruangan', name: cfg.title, color: body.dataset.color, model: cfg.preview,
    thumb: `img/room/thumb-${cfg.id}.png`, desc: body.dataset.desc, whole: true,
  };
  entries = [whole, ...cfg.items];
  for (const it of entries) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pick';
    b.setAttribute('role', 'listitem');
    b.dataset.id = it.id;
    b.style.setProperty('--c', it.color);
    b.innerHTML = `
      <span class="pick-thumb"><img src="${BASE}${it.thumb}" alt="" decoding="async" onerror="this.remove()"></span>
      <span class="pick-brand">${it.whole ? 'Seluruh ruangan' : it.room}</span>
      <span class="pick-name">${it.name}</span>`;
    b.addEventListener('click', () => select(it.id));
    picker.appendChild(b);
  }
  const canCam = canXR || canGyro;
  $('xrBtn').hidden = !canCam;
  $('openOnPhone').hidden = canCam;
  const fromUrl = new URLSearchParams(location.search).get('b');
  select(entries.some((it) => it.id === fromUrl) ? fromUrl : whole.id, { instant: true });
}

function select(id, { instant = false } = {}) {
  if (id === current) return;
  current = id;
  const it = entries.find((x) => x.id === id);
  for (const b of picker.children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  const active = picker.querySelector(`[data-id="${id}"]`);
  if (active && picker.scrollWidth > picker.clientWidth) {
    picker.scrollTo({ left: active.offsetLeft - 16, behavior: reduceMotion || instant ? 'auto' : 'smooth' });
  }
  const root = document.documentElement.style;
  root.setProperty('--accent', it.color);
  root.setProperty('--glow', `color-mix(in srgb, ${it.color} 24%, transparent)`);

  const apply = () => {
    viewer.src = BASE + it.model;
    viewer.alt = `Model 3D ${it.name}`;
    viewer.cameraOrbit = it.whole ? '0deg 52deg auto' : '25deg 65deg auto';
    $('eyebrow').textContent = it.whole ? 'Seluruh ruangan' : `Benda di ${it.room.toLowerCase()}`;
    $('name').textContent = it.name;
    $('desc').textContent = it.desc;
    document.title = `${it.name} · ${cfg.title} AR`;
    details.classList.remove('is-switching');
  };
  const url = new URL(location.href);
  url.searchParams.set('b', id);
  history.replaceState(null, '', url);
  if (instant || reduceMotion) { apply(); return; }
  viewer.classList.add('is-switching');
  details.classList.add('is-switching');
  setTimeout(apply, 220);
}

viewer.addEventListener('load', () => {
  viewer.classList.remove('is-switching');
  viewer.querySelector('.progress').classList.add('done');
});
viewer.addEventListener('progress', (e) => {
  const bar = viewer.querySelector('.progress');
  bar.style.setProperty('--p', `${Math.round(e.detail.totalProgress * 100)}%`);
  bar.classList.toggle('done', e.detail.totalProgress >= 1);
});

$('xrBtn').addEventListener('click', async () => {
  const overlay = $('xrOverlay');
  const chips = $('xrChips');
  chips.replaceChildren(...cfg.items.map((it) => {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'xr-chip';
    c.dataset.id = it.id;
    c.style.setProperty('--c', it.color);
    c.textContent = it.name;
    c.setAttribute('aria-pressed', 'false');
    c.addEventListener('click', () => ui.onChoose?.(it.id));
    return c;
  }));
  const ui = {
    status: (t) => { $('xrStatus').textContent = t; },
    selected: (id) => { for (const c of chips.children) c.setAttribute('aria-pressed', String(c.dataset.id === id)); },
    placed: () => { $('xrBottom').hidden = false; },
    sensor: (show, onTap) => {
      let b = $('xrSensor');
      if (!b) {
        b = document.createElement('button');
        b.type = 'button'; b.className = 'xr-btn'; b.id = 'xrSensor'; b.dataset.ui = '';
        b.textContent = 'Aktifkan gerak HP';
        $('xrExit').before(b);
      }
      b.hidden = !show;
      b.onclick = onTap;
    },
  };
  window.roomUI = ui;    // untuk pengecekan saat tes
  $('xrExit').onclick = () => ui.onExit?.();
  $('xrReset').onclick = () => { $('xrBottom').hidden = true; ui.onReset?.(); };
  $('xrBottom').hidden = true;
  overlay.hidden = false;
  try {
    if (canXR) await startRoomXR({ scene: cfg, base: BASE, overlay, ui });
    else await startRoomGyro({ scene: cfg, base: BASE, overlay, ui });
  } catch (err) {
    console.error(err);
    alert('Kamera AR gagal dibuka: ' + (err?.message || err) + '\n\nPastikan izin kamera dan sensor gerak (Motion & Orientation) diizinkan, lalu coba lagi.');
  }
  overlay.hidden = true;
});

init().catch((err) => {
  console.error(err);
  $('name').textContent = 'Gagal memuat data ruangan';
});
