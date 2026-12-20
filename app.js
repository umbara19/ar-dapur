// AR Dapur — 6 benda dapur 3D. "Semua benda" menaruh keenamnya sekaligus di lantai,
// masing-masing di tempatnya sendiri (disebar di satu ruangan, berjarak ±2 m), tanpa QR.
// Android (WebXR): mode khusus di ar.js, tiap benda bisa digeser sendiri-sendiri.
// iPhone: mode kamera + sensor gerak di gyro.js (tiap benda juga bisa digeser sendiri).
// Satu benda: AR Quick Look (.usdz) · benda tunggal: Scene Viewer / WebXR (.glb)
import { xrSupported, startXR } from './ar.js?v=20261219f';
import { gyroSupported, startGyro } from './gyro.js?v=20261219f';

const viewer = document.getElementById('viewer');
const picker = document.getElementById('picker');
const details = document.querySelector('.details');
const $ = (id) => document.getElementById(id);

const ALL = {
  id: 'semua', name: '6 Benda Dapur', color: '#ffb86b',
  model: 'models/semua.glb', usdz: 'models/semua.usdz',
  desc: 'Rice cooker, blender, teko, panci, wajan, serta talenan & pisau, ditaruh sekaligus di lantai. Masing-masing punya tempat dan papan nama sendiri, tersebar di sudut-sudut ruangan dengan jarak sekitar 2 meter.',
};

const MOVE_NOTE = ' Sentuh satu benda lalu geser: hanya benda itu yang pindah, yang lain tetap di tempatnya.';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let items = [];
let current = null;
let spots = {};
let canXR = false;
let canGyro = false;

async function init() {
  const data = await (await fetch('models/products.json')).json();
  items = [ALL, ...data.items];
  spots = data.spots;
  // Mode kamera + sensor gerak untuk semua HP (iPhone & Android): tidak perlu install apa pun.
  // WebXR (butuh Google Play Services for AR) hanya kalau link diberi ?mode=xr
  canXR = new URLSearchParams(location.search).get('mode') === 'xr' && await xrSupported();
  canGyro = !canXR && gyroSupported();

  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pick';
    b.setAttribute('role', 'listitem');
    b.dataset.id = it.id;
    b.style.setProperty('--c', it.color);
    b.innerHTML = `
      <span class="pick-thumb"><img src="img/thumb-${it.id}.png" alt="" decoding="async" onerror="this.remove()"></span>
      <span class="pick-brand">${it === ALL ? 'Sekaligus' : 'Satu benda'}</span>
      <span class="pick-name">${it === ALL ? 'Semua benda (6)' : it.name}</span>`;
    b.addEventListener('click', () => select(it.id));
    picker.appendChild(b);
  }

  const fromUrl = new URLSearchParams(location.search).get('b');
  select(items.some((it) => it.id === fromUrl) ? fromUrl : ALL.id, { instant: true });
}

function select(id, { instant = false } = {}) {
  if (id === current) return;
  current = id;
  const it = items.find((x) => x.id === id);

  for (const b of picker.children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  const active = picker.querySelector(`[data-id="${id}"]`);
  if (active && picker.scrollWidth > picker.clientWidth) {
    picker.scrollTo({ left: active.offsetLeft - 16, behavior: reduceMotion || instant ? 'auto' : 'smooth' });
  }

  const root = document.documentElement.style;
  root.setProperty('--accent', it.color);
  root.setProperty('--glow', `color-mix(in srgb, ${it.color} 24%, transparent)`);

  const apply = () => {
    viewer.src = it.model;
    viewer.iosSrc = it.usdz;
    viewer.alt = `Model 3D ${it.name}`;
    $('eyebrow').textContent = it === ALL ? 'Semua benda sekaligus' : 'Benda dapur';
    $('name').textContent = it.name;
    $('desc').textContent = it.desc + (it === ALL && (canXR || canGyro) ? MOVE_NOTE : '');
    const useXR = it === ALL && (canXR || canGyro);   // mode AR sendiri: benda bisa digeser satu-satu
    viewer.toggleAttribute('ar', !useXR);
    $('xrBtn').hidden = !useXR;
    $('arLabel').textContent = it === ALL ? 'Taruh semua di ruanganmu' : 'Taruh di ruanganmu';
    document.title = `${it.name} · AR Dapur`;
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
  const canAR = viewer.canActivateAR;
  $('openOnPhone').hidden = canAR || canXR || canGyro;
  $('stageHint').textContent = canAR ? 'Geser untuk memutar · cubit untuk zoom' : 'Seret untuk memutar · scroll untuk zoom';
});

viewer.addEventListener('progress', (e) => {
  const bar = viewer.querySelector('.progress');
  bar.style.setProperty('--p', `${Math.round(e.detail.totalProgress * 100)}%`);
  bar.classList.toggle('done', e.detail.totalProgress >= 1);
});

viewer.addEventListener('ar-status', (e) => {
  if (e.detail.status === 'failed') $('stageHint').textContent = 'AR tidak tersedia di perangkat ini';
});

// ---------- Mode AR "pindah satu-satu" ----------
$('xrBtn').addEventListener('click', async () => {
  const overlay = $('xrOverlay');
  const chips = $('xrChips');
  const objs = items.filter((it) => it !== ALL);
  chips.replaceChildren(...objs.map((it) => {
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
  $('xrExit').onclick = () => ui.onExit?.();
  $('xrReset').onclick = () => { $('xrBottom').hidden = true; ui.onReset?.(); };
  $('xrBottom').hidden = true;
  overlay.hidden = false;
  try {
    if (canXR) await startXR({ items: objs, spots, overlay, ui });
    else await startGyro({ items: objs, overlay, ui });
  } catch (err) {
    console.error(err);
    $('stageHint').textContent = 'Mode AR gagal dibuka';
    alert('Mode AR gagal dibuka: ' + (err?.message || err) + '\n\nPastikan izin kamera dan sensor gerak (Motion & Orientation) diizinkan, lalu coba lagi.');
  }
  overlay.hidden = true;
});

init().catch((err) => {
  console.error(err);
  $('name').textContent = 'Gagal memuat data benda';
});
