// Mode AR "ruangan": saat kamera nyala, kamu berdiri di tengah ruangan 3D seukuran asli
// (dapur, atau dapur + garasi) lengkap dengan benda-bendanya. Dipakai halaman /ruangan/ dan /dapur-garasi/.
//  - iPhone / HP tanpa WebXR: video kamera + sensor orientasi (seperti gyro.js).
//  - Android (WebXR): ketuk lantai sekali, ruangan muncul mengelilingimu dan bisa dijelajahi sambil berjalan.
// Tiap benda adalah objek terpisah: sentuh satu lalu geser, benda itu pindah di atas meja/lantai,
// benda lain tetap di tempatnya.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export async function xrSupported() {
  try { return !!navigator.xr && await navigator.xr.isSessionSupported('immersive-ar'); }
  catch { return false; }
}
export function gyroSupported() {
  return 'DeviceOrientationEvent' in window && !!navigator.mediaDevices?.getUserMedia
    && matchMedia('(pointer: coarse)').matches;
}

// label nama yang selalu menghadap kamera
function labelSprite(text, color) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(255,255,255,0.94)';
  x.beginPath(); x.roundRect(4, 4, 504, 120, 60); x.fill();
  x.fillStyle = color;
  x.beginPath(); x.arc(64, 64, 22, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#1b1d22';
  x.font = 'bold 54px system-ui, -apple-system, Segoe UI, Arial';
  x.textBaseline = 'middle';
  x.fillText(text, 104, 68, 380);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(0.5, 0.125, 1);
  s.renderOrder = 20;
  return s;
}
function blobShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.position.y = 0.003;
  return m;
}

async function buildWorld({ scene: cfg, base, ui }) {
  const scene = new THREE.Scene();
  const world = new THREE.Group();     // seluruh ruangan; di WebXR dipindah ke lantai di bawah HP
  scene.add(world);
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8478', 1.4));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.3);
  sun.position.set(1.5, 4, 2);
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#fff8ee', 0.9);   // cahaya dari arah sebaliknya, supaya dinding belakang tidak gelap
  fill.position.set(-1.5, 3, -3);
  scene.add(fill);

  ui.status(`Memuat ${cfg.title.toLowerCase()}…`);
  const loader = new GLTFLoader();
  const [shell, ...models] = await Promise.all([
    loader.loadAsync(base + cfg.shell),
    ...cfg.items.map((it) => loader.loadAsync(base + it.model)),
  ]);
  world.add(shell.scene);

  const objs = cfg.items.map((it, i) => {
    const g = new THREE.Group();
    g.name = it.id;
    const model = models[i].scene;
    g.add(model);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(0.22, Math.max(size.x, size.z) / 2 * 1.05);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(r, r, size.y + 0.1, 16),
      new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = (size.y + 0.1) / 2;
    hit.userData.owner = g;
    g.add(hit);
    const sh = blobShadow();
    sh.scale.set(size.x * 1.25 + 0.1, 1, size.z * 1.25 + 0.1);
    g.add(sh);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.92, r, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: it.color, transparent: true, opacity: 0.95, depthTest: false }));
    ring.position.y = 0.01;
    ring.renderOrder = 10;
    ring.visible = false;
    g.add(ring);
    const label = labelSprite(it.name, it.color);
    label.position.y = size.y + 0.16;
    g.add(label);
    g.userData = { item: it, hit, ring, r };
    world.add(g);
    return g;
  });
  const placeItems = () => {
    for (const o of objs) {
      const { pos, rot } = o.userData.item;
      o.position.set(...pos);
      o.rotation.set(0, rot, 0);
    }
  };
  placeItems();
  return { scene, world, objs, placeItems };
}

// titik di permukaan (meja/kabinet/lantai) yang ditunjuk sinar, dalam koordinat ruangan
function surfacePoint(cfg, rayLocal, radius) {
  const { origin: o, direction: d } = rayLocal;
  const [x0, x1, z0, z1] = cfg.bounds;
  const tops = [...cfg.surfaces, { x0, x1, z0, z1, y: 0 }];
  let best = null;
  for (const s of tops) {
    if (Math.abs(d.y) < 1e-4) continue;
    const t = (s.y - o.y) / d.y;
    if (t <= 0 || (best && t >= best.t)) continue;
    const px = o.x + d.x * t, pz = o.z + d.z * t;
    if (px < s.x0 || px > s.x1 || pz < s.z0 || pz > s.z1) continue;
    best = { t, p: new THREE.Vector3(px, s.y, pz), s };
  }
  if (!best) return null;
  const m = Math.min(radius, 0.3);
  const s = best.s;
  // jangan sampai menembus dinding / keluar dari tepi meja
  best.p.x = THREE.MathUtils.clamp(best.p.x, Math.max(s.x0, x0 + m), Math.min(s.x1, x1 - m));
  best.p.z = THREE.MathUtils.clamp(best.p.z, Math.max(s.z0, z0 + m), Math.min(s.z1, z1 - m));
  return best.p;
}

function makePicker({ cfg, world, objs, ui }) {
  let selected = null;
  const hitMeshes = objs.map((o) => o.userData.hit);
  const inv = new THREE.Matrix4();
  const choose = (obj, idleText) => {
    selected = obj;
    for (const o of objs) o.userData.ring.visible = o === obj;
    ui.selected(obj ? obj.userData.item.id : null);
    ui.status(obj ? `${obj.userData.item.name} dipilih · geser jarimu untuk memindahkannya` : idleText);
  };
  const pick = (ray) => ray.intersectObjects(hitMeshes, false)[0]?.object.userData.owner ?? null;
  const dragTo = (obj, ray) => {
    inv.copy(world.matrixWorld).invert();
    const local = ray.ray.clone().applyMatrix4(inv);
    local.direction.normalize();
    const p = surfacePoint(cfg, local, obj.userData.r);
    if (p) obj.position.copy(p);
  };
  return { choose, pick, dragTo, get selected() { return selected; } };
}

// ---------------- deteksi langkah (tanpa aplikasi) ----------------
// HP tidak bisa tahu posisinya sendiri lewat browser, jadi gerakan jalan diperkirakan dari sensor:
//  - setiap hentakan langkah (puncak percepatan) = maju 55 cm
//  - arah langkah (maju / mundur / kiri / kanan) dibaca dari dorongan awal saat mulai berjalan,
//    lalu dipakai terus selama kamu terus melangkah (berhenti > 1,2 detik = arah dibaca ulang)
//  - langkah pertama baru dihitung kalau disusul langkah kedua, supaya HP yang sekadar digoyang tidak dianggap jalan
function makeWalker({ cfg, camera, onStep }) {
  const [x0, x1, z0, z1] = cfg.bounds;
  const STEP = 0.55;
  const goal = new THREE.Vector3(camera.position.x, camera.position.y, camera.position.z);
  const vel = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let g = 9.81, sig = 0, armed = true, lastT = 0, lastStep = -1e9, walkDir = null, pending = null, upAvg = 0;
  const dirVec = (kind) => {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    f.y = 0;
    if (f.lengthSq() < 1e-4) return null;
    f.normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    return kind === 'maju' ? f : kind === 'mundur' ? f.negate() : kind === 'ke kanan' ? r : r.negate();
  };
  const move = (kind, n) => {
    const d = dirVec(kind);
    if (!d) return;
    goal.addScaledVector(d, STEP * n);
    goal.x = THREE.MathUtils.clamp(goal.x, x0 + 0.35, x1 - 0.35);
    goal.z = THREE.MathUtils.clamp(goal.z, z0 + 0.35, z1 - 0.35);
    onStep?.(kind);
  };
  const readDir = () => {
    const f = dirVec('maju');
    if (!f || vel.length() < 0.08) return 'maju';
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const a = vel.dot(f), b = vel.dot(r);
    if (Math.abs(b) > Math.abs(a) * 1.2) return b > 0 ? 'ke kanan' : 'ke kiri';
    return a < 0 ? 'mundur' : 'maju';
  };
  const onStepPeak = (t) => {
    if (t - lastStep > 1200) {          // mulai berjalan lagi: baca arah, tunggu langkah kedua
      pending = { t, dir: readDir() };
      lastStep = t;
      return;
    }
    if (pending) {                      // langkah kedua: hitung keduanya
      walkDir = pending.dir;
      pending = null;
      move(walkDir, 2);
    } else if (walkDir) move(walkDir, 1);
    lastStep = t;
  };
  const onMotion = (e) => {
    const ag = e.accelerationIncludingGravity;
    if (!ag || ag.x == null) return;
    const t = performance.now();
    const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0.016;
    lastT = t;
    const m = Math.hypot(ag.x, ag.y, ag.z);
    g += (m - g) * 0.02;               // rata-rata pelan = gravitasi
    sig += ((m - g) - sig) * 0.4;      // sinyal hentakan langkah
    const a = e.acceleration;
    if (a && a.x != null) {
      // iPhone dan Android memakai tanda (+/-) yang berlawanan. Gravitasi seharusnya terbaca "ke atas"
      // di dunia; kalau terbaca ke bawah, semua tanda dibalik.
      tmp.set(ag.x - a.x, ag.y - a.y, ag.z - a.z).applyQuaternion(camera.quaternion);
      upAvg += (Math.sign(tmp.y) - upAvg) * (upAvg === 0 ? 1 : 0.1);
      const sgn = upAvg < 0 ? -1 : 1;
      // percepatan tanpa gravitasi → arah dunia (sumbu HP = sumbu kamera)
      tmp.set(a.x * sgn, a.y * sgn, a.z * sgn).applyQuaternion(camera.quaternion);
      tmp.y = 0;
      vel.multiplyScalar(Math.exp(-dt / 0.5)).addScaledVector(tmp, dt);
    }
    if (armed && sig > 1.2 && t - lastStep > 280) { armed = false; onStepPeak(t); }
    else if (!armed && sig < 0.35) armed = true;
    if (pending && t - pending.t > 1200) pending = null;   // cuma sekali goyang: bukan jalan
  };
  return {
    onMotion,
    goal,
    update(cam) {
      cam.position.x += (goal.x - cam.position.x) * 0.12;
      cam.position.z += (goal.z - cam.position.z) * 0.12;
    },
    reset() { goal.set(0, cfg.eye ?? 1.4, 0); camera.position.copy(goal); walkDir = null; pending = null; vel.set(0, 0, 0); },
  };
}

// ---------------- iPhone: kamera + sensor orientasi ----------------
export async function startRoomGyro({ scene: cfg, base, ui }) {
  // iPhone: izin sensor gerak harus diminta langsung dari ketukan tombol. Kalau ditolak (atau dulu
  // pernah ditolak, Safari mengingatnya), kamera tetap jalan: ruangan diputar dengan menggeser layar.
  let permission = 'granted';
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { permission = await DeviceOrientationEvent.requestPermission(); }
    catch { permission = 'denied'; }
  }
  // sensor percepatan untuk mendeteksi langkah (iPhone memintanya di popup yang sama)
  if (cfg.walk && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    try { await DeviceMotionEvent.requestPermission(); } catch { /* tetap jalan tanpa langkah */ }
  }
  ui.status('Membuka kamera…');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
  });
  const video = document.createElement('video');
  video.className = 'cam-video';
  video.playsInline = true; video.muted = true; video.autoplay = true;
  video.setAttribute('playsinline', '');
  video.srcObject = stream;
  document.body.appendChild(video);
  await video.play().catch(() => {});

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'xr-canvas';
  renderer.domElement.style.touchAction = 'none';
  document.body.appendChild(renderer.domElement);
  document.documentElement.classList.add('cam-mode');

  let built;
  try { built = await buildWorld({ scene: cfg, base, ui }); }
  catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    video.remove(); renderer.domElement.remove();
    document.documentElement.classList.remove('cam-mode');
    throw e;
  }
  const { scene, world, objs, placeItems } = built;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 60);
  camera.position.set(0, cfg.eye ?? 1.4, 0);
  ui.objects = objs;
  ui.camera = camera;   // untuk pengecekan saat tes
  const idle = cfg.hint;
  const picker = makePicker({ cfg, world, objs, ui });

  // orientasi HP → kamera (algoritma DeviceOrientationControls three.js)
  const zee = new THREE.Vector3(0, 0, 1);
  const euler = new THREE.Euler();
  const q0 = new THREE.Quaternion();
  const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const target = new THREE.Quaternion();
  const headingFix = new THREE.Quaternion();
  let zeroNext = true;
  let gotSensor = false;
  let warned = false;
  // mode geser layar (tanpa sensor): yaw/pitch dari jari
  let yaw = 0, pitch = -0.12;
  const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const setLook = () => { lookEuler.set(pitch, yaw, 0); target.setFromEuler(lookEuler); };
  setLook();
  camera.quaternion.copy(target);
  const SWIPE_HINT = permission === 'granted'
    ? 'Sensor gerak tidak terbaca. Geser layar dengan jari untuk melihat sekeliling, sentuh benda lalu geser untuk memindahkannya.'
    : 'Izin sensor gerak ditolak, jadi pakai mode geser: geser layar untuk melihat sekeliling, sentuh benda lalu geser untuk memindahkannya. (Supaya bisa ikut gerakan HP: tutup Safari sepenuhnya, buka lagi, lalu ketuk “Izinkan”.)';
  const screenAngle = () => THREE.MathUtils.degToRad(screen.orientation?.angle ?? window.orientation ?? 0);
  function onOrient(e) {
    if (e.alpha == null) return;
    gotSensor = true;
    if (warned) { warned = false; showSensorBtn(false); picker.choose(picker.selected, idle); }   // sensor baru aktif: hapus peringatan
    const D = THREE.MathUtils.degToRad;
    euler.set(D(e.beta), D(e.alpha), -D(e.gamma), 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -screenAngle()));
    if (zeroNext) {      // arah HP saat mulai = depan ruangan (dapur)
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      headingFix.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(-f.x, -f.z));
      zeroNext = false;
      camera.quaternion.copy(headingFix).multiply(q);
    }
    target.copy(headingFix).multiply(q);
  }
  window.addEventListener('deviceorientation', onOrient);

  // jalan sungguhan: tiap langkah kaki yang terbaca sensor, kamera ikut maju/mundur/ke samping di ruangan
  const idleText = () => cfg.hint;
  let stepTimer = 0;
  const walker = cfg.walk ? makeWalker({ cfg, camera, onStep: (dir) => {
    ui.status(`Kamu berjalan ${dir}`);
    clearTimeout(stepTimer);
    stepTimer = setTimeout(() => { if (!warned) picker.choose(picker.selected, idleText()); }, 1400);
  } }) : null;
  if (walker) window.addEventListener('devicemotion', walker.onMotion);
  ui.walker = walker;   // untuk pengecekan saat tes

  const ray = new THREE.Raycaster();
  const ndc = (e) => new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  let dragging = null;
  let looking = null;
  const el = renderer.domElement;
  // cubit dua jari = zoom (ubah sudut pandang kamera)
  const touches = new Map();
  let pinch = null;
  const pinchDist = () => { const [p, q] = [...touches.values()]; return Math.hypot(p.x - q.x, p.y - q.y); };
  const onDownZoom = (e) => {
    if (!cfg.walk) return false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { dragging = null; looking = null; pinch = { d: pinchDist(), fov: camera.fov }; return true; }
    return touches.size > 2;
  };
  const onMoveZoom = (e) => {
    if (!touches.has(e.pointerId)) return false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pinch || touches.size < 2) return false;
    camera.fov = THREE.MathUtils.clamp(pinch.fov * pinch.d / Math.max(20, pinchDist()), 22, 80);
    camera.updateProjectionMatrix();
    return true;
  };
  const onUpZoom = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
  const onDown = (e) => {
    if (onDownZoom(e)) return;
    ray.setFromCamera(ndc(e), camera);
    const obj = picker.pick(ray);
    if (obj) picker.choose(obj, idle);
    dragging = obj;
    looking = !obj && !gotSensor ? { x: e.clientX, y: e.clientY, yaw, pitch } : null;
    if (obj || looking) el.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (onMoveZoom(e)) return;
    if (pinch) return;
    if (looking) {
      const k = 1.1 * camera.fov * Math.PI / 180 / window.innerHeight;   // ±1 layar = ±1 sudut pandang
      yaw = looking.yaw + (e.clientX - looking.x) * k;
      pitch = THREE.MathUtils.clamp(looking.pitch + (e.clientY - looking.y) * k, -1.3, 1.3);
      setLook();
      return;
    }
    if (!dragging) return;
    ray.setFromCamera(ndc(e), camera);
    picker.dragTo(dragging, ray);
  };
  const onUp = (e) => { onUpZoom(e); dragging = null; looking = null; };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  ui.onChoose = (id) => picker.choose(objs.find((o) => o.userData.item.id === id) || null, idle);
  ui.onReset = () => {
    placeItems(); zeroNext = true; yaw = 0; pitch = -0.12;
    walker?.reset(); camera.fov = 65; camera.updateProjectionMatrix();
    if (!gotSensor) setLook();
    picker.choose(null, idle); ui.placed();
    if (warned) ui.status(SWIPE_HINT);
  };
  ui.placed();
  picker.choose(null, idle);
  const warn = () => { if (!gotSensor) { warned = true; ui.status(SWIPE_HINT); showSensorBtn(true); } };
  // tombol "Aktifkan gerak HP": minta izin sensor lagi dari ketukan baru
  const askSensor = async () => {
    let r = 'granted';
    try { if (typeof DeviceOrientationEvent.requestPermission === 'function') r = await DeviceOrientationEvent.requestPermission(); }
    catch { r = 'denied'; }
    if (r !== 'granted') { ui.status('Safari masih menolak sensor gerak untuk situs ini. Buka Pengaturan → Safari → Lanjutan → Data Situs Web, cari “github.io” lalu hapus. Setelah itu tutup Safari, buka link lagi, dan ketuk “Izinkan” saat ditanya Gerakan & Orientasi.'); return; }
    ui.status('Izin diberikan. Gerakkan HP-mu…');
    setTimeout(() => { if (!gotSensor) ui.status('Safari masih menolak sensor gerak untuk situs ini. Buka Pengaturan → Safari → Lanjutan → Data Situs Web, cari “github.io” lalu hapus. Setelah itu tutup Safari, buka link lagi, dan ketuk “Izinkan” saat ditanya Gerakan & Orientasi.'); }, 2500);
  };
  const showSensorBtn = (show) => ui.sensor?.(show, askSensor);
  if (permission !== 'granted') warn();
  else setTimeout(warn, 2500);

  let running = true;
  return new Promise((resolve) => {
    ui.onExit = () => {
      running = false;
      showSensorBtn(false);
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('resize', onResize);
      if (walker) window.removeEventListener('devicemotion', walker.onMotion);
      clearTimeout(stepTimer);
      stream.getTracks().forEach((t) => t.stop());
      renderer.dispose();
      pmrem.dispose();
      el.remove();
      video.remove();
      document.documentElement.classList.remove('cam-mode');
      resolve();
    };
    const loop = () => {
      if (!running) return;
      camera.quaternion.slerp(target, 0.35);
      if (walker) walker.update(camera);
      renderer.render(scene, camera);
      requestAnimationFrame(loop);
    };
    loop();
  });
}

// ---------------- Android: WebXR ----------------
export async function startRoomXR({ scene: cfg, base, overlay, ui }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  renderer.domElement.className = 'xr-canvas';
  document.body.appendChild(renderer.domElement);

  const { scene, world, objs, placeItems } = await buildWorld({ scene: cfg, base, ui });
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 60);
  world.visible = false;
  ui.objects = objs;
  const idle = cfg.hint;
  const picker = makePicker({ cfg, world, objs, ui });

  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);

  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: overlay },
  });
  await renderer.xr.setSession(session);
  const refSpace = renderer.xr.getReferenceSpace();
  const viewerSpace = await session.requestReferenceSpace('viewer');
  const centerHit = await session.requestHitTestSource({ space: viewerSpace });
  const stopXR = (e) => e.preventDefault();
  overlay.querySelectorAll('[data-ui]').forEach((el) => el.addEventListener('beforexrselect', stopXR));

  let placed = false;
  let drag = null;       // { obj, source }
  let lastFrame = null;
  const findText = 'Arahkan kamera ke lantai, lalu ketuk layar: ruangan akan muncul di sekelilingmu';

  // ruangan diletakkan dengan titik berdiri tepat di bawah HP, "depan" = arah HP menghadap
  function placeWorld(floorY) {
    const cam = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    world.position.set(cam.x, floorY, cam.z);
    world.rotation.set(0, Math.atan2(-f.x, -f.z), 0);
    world.updateMatrixWorld(true);
    world.visible = true;
    placed = true;
    reticle.visible = false;
    ui.placed();
    picker.choose(null, idle);
  }
  function rayFrom(source, frame) {
    const pose = frame?.getPose(source.targetRaySpace, refSpace);
    if (!pose) return null;
    const m = new THREE.Matrix4().fromArray(pose.transform.matrix);
    return new THREE.Raycaster(new THREE.Vector3().setFromMatrixPosition(m),
      new THREE.Vector3(0, 0, -1).transformDirection(m), 0, 60);
  }
  session.addEventListener('selectstart', (e) => {
    if (!placed) {
      if (reticle.visible) placeWorld(new THREE.Vector3().setFromMatrixPosition(reticle.matrix).y);
      return;
    }
    const ray = rayFrom(e.inputSource, e.frame || lastFrame);
    const obj = ray && picker.pick(ray);
    if (obj) picker.choose(obj, idle);
    drag = obj ? { obj, source: e.inputSource } : null;
  });
  session.addEventListener('selectend', () => { drag = null; });

  ui.onChoose = (id) => picker.choose(objs.find((o) => o.userData.item.id === id) || null, idle);
  ui.onReset = () => { placeItems(); placed = false; world.visible = false; picker.choose(null, idle); ui.status(findText); };
  ui.onExit = () => session.end();
  ui.status(findText);

  renderer.setAnimationLoop((t, frame) => {
    if (!frame) return;
    lastFrame = frame;
    if (!placed) {
      const pose = frame.getHitTestResults(centerHit)[0]?.getPose(refSpace);
      reticle.visible = !!pose;
      if (pose) reticle.matrix.fromArray(pose.transform.matrix);
    } else if (drag) {
      const ray = rayFrom(drag.source, frame);
      if (ray) picker.dragTo(drag.obj, ray);
    }
    renderer.render(scene, camera);
  });

  return new Promise((resolve) => {
    session.addEventListener('end', () => {
      renderer.setAnimationLoop(null);
      overlay.querySelectorAll('[data-ui]').forEach((el) => el.removeEventListener('beforexrselect', stopXR));
      renderer.dispose();
      pmrem.dispose();
      renderer.domElement.remove();
      resolve();
    });
  });
}
