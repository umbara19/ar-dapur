// Mode AR kamera + sensor gerak (untuk iPhone / HP tanpa WebXR).
// Video kamera belakang jadi latar, scene 3D diputar mengikuti sensor orientasi HP,
// jadi benda tetap "diam" di arahnya masing-masing saat HP diputar ke kiri/kanan/atas/bawah.
// Keenam benda adalah objek terpisah di sekelilingmu: sentuh satu lalu geser, yang lain tetap.
// Batasan: lantai diasumsikan ±1,4 m di bawah HP (HP dipegang setinggi dada), dan karena
// hanya memakai sensor orientasi, posisi benda tidak berubah saat kamu berjalan.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const EYE = 1.4;              // tinggi HP dari lantai (meter)
const HIT_RADIUS = 0.42;
// arah (derajat, 0 = depan, + = kanan) dan jarak (meter) tiap benda di sekeliling penonton
const AROUND = {
  'wajan': [0, 2.2],
  'teko': [55, 2.4],
  'talenan': [115, 2.1],
  'blender': [180, 2.6],
  'rice-cooker': [-115, 2.4],
  'panci': [-55, 2.0],
};

export function gyroSupported() {
  return 'DeviceOrientationEvent' in window && !!navigator.mediaDevices?.getUserMedia
    && matchMedia('(pointer: coarse)').matches;
}

export async function startGyro({ items, overlay, ui }) {
  // izin sensor harus diminta langsung dari ketukan tombol (aturan iOS)
  // kalau izin ditolak (atau dulu pernah ditolak, Safari mengingatnya), kamera tetap jalan:
  // pandangan diputar dengan menggeser layar
  let permission = 'granted';
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { permission = await DeviceOrientationEvent.requestPermission(); }
    catch { permission = 'denied'; }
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

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight('#ffffff', '#666670', 1.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.4);
  sun.position.set(1, 3, 2);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 50);
  camera.position.set(0, EYE, 0);

  ui.status('Memuat 6 benda…');
  const loader = new GLTFLoader();
  const objs = await Promise.all(items.map(async (it) => {
    const gltf = await loader.loadAsync(it.model);
    const g = new THREE.Group();
    g.name = it.id;
    g.add(gltf.scene);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(HIT_RADIUS, HIT_RADIUS, 0.7, 16),
      new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.35;
    hit.userData.owner = g;
    g.add(hit);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.4, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: it.color, transparent: true, opacity: 0.95, depthTest: false }));
    ring.position.y = 0.015;
    ring.renderOrder = 10;
    ring.visible = false;
    g.add(ring);
    g.userData = { item: it, hit, ring };
    scene.add(g);
    return g;
  }));
  const hitMeshes = objs.map((o) => o.userData.hit);
  ui.objects = objs;

  const faceUser = (o) => { o.rotation.y = Math.atan2(-o.position.x, -o.position.z); };
  function placeAll() {
    for (const o of objs) {
      const [deg, d] = AROUND[o.userData.item.id] ?? [0, 2.2];
      const a = THREE.MathUtils.degToRad(deg);
      o.position.set(Math.sin(a) * d, 0, -Math.cos(a) * d);
      faceUser(o);
    }
  }
  placeAll();

  // ---------- orientasi HP → kamera (algoritma DeviceOrientationControls three.js) ----------
  const zee = new THREE.Vector3(0, 0, 1);
  const euler = new THREE.Euler();
  const q0 = new THREE.Quaternion();
  const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const target = new THREE.Quaternion();
  const headingFix = new THREE.Quaternion();
  let zeroNext = true;
  let gotSensor = false;
  let warned = false;
  let yaw = 0, pitch = -0.35;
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
    if (warned) { warned = false; showSensorBtn(false); choose(selected); }
    const D = THREE.MathUtils.degToRad;
    euler.set(D(e.beta), D(e.alpha), -D(e.gamma), 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -screenAngle()));
    if (zeroNext) {
      // arah HP saat mulai = "depan" tata letak
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      headingFix.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(-f.x, -f.z));
      zeroNext = false;
      camera.quaternion.copy(headingFix).multiply(q);
    }
    target.copy(headingFix).multiply(q);
  }
  window.addEventListener('deviceorientation', onOrient);

  // ---------- sentuh & geser satu benda ----------
  let selected = null;
  let dragging = null;
  const ray = new THREE.Raycaster();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = (e) => new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);

  function choose(obj) {
    selected = obj;
    for (const o of objs) o.userData.ring.visible = o === obj;
    ui.selected(obj ? obj.userData.item.id : null);
    ui.status(obj ? `${obj.userData.item.name} dipilih · geser jarimu untuk memindahkannya`
      : 'Putar HP untuk melihat sekeliling. Sentuh satu benda lalu geser untuk memindahkannya');
  }
  function moveTo(obj, e) {
    ray.setFromCamera(ndc(e), camera);
    const p = ray.ray.intersectPlane(floor, new THREE.Vector3());
    if (!p) return;
    const d = Math.hypot(p.x, p.z);
    if (d < 0.8) p.multiplyScalar(0.8 / d);           // jangan terlalu dekat ke kaki
    if (d > 6) p.multiplyScalar(6 / d);               // jangan terlalu jauh
    obj.position.set(p.x, 0, p.z);
    faceUser(obj);                                    // papan nama tetap menghadap kamu
  }
  const el = renderer.domElement;
  const onDown = (e) => {
    ray.setFromCamera(ndc(e), camera);
    const hit = ray.intersectObjects(hitMeshes, false)[0];
    if (hit) choose(hit.object.userData.owner);
    dragging = hit ? selected : null;                 // geser hanya kalau menyentuh benda
    looking = !hit && !gotSensor ? { x: e.clientX, y: e.clientY, yaw, pitch } : null;   // tanpa sensor: geser = lihat sekeliling
    if (dragging || looking) el.setPointerCapture?.(e.pointerId);
  };
  let looking = null;
  const onMove = (e) => {
    if (looking) {
      const k = 1.1 * camera.fov * Math.PI / 180 / window.innerHeight;
      yaw = looking.yaw + (e.clientX - looking.x) * k;
      pitch = THREE.MathUtils.clamp(looking.pitch + (e.clientY - looking.y) * k, -1.3, 1.3);
      setLook();
      return;
    }
    if (dragging) moveTo(dragging, e);
  };
  const onUp = () => { dragging = null; looking = null; };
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

  let running = true;
  ui.onChoose = (id) => choose(objs.find((o) => o.userData.item.id === id) || null);
  ui.onReset = () => {
    placeAll(); zeroNext = true; yaw = 0; pitch = -0.35;
    if (!gotSensor) setLook();
    choose(null); ui.placed();
    if (warned) ui.status(SWIPE_HINT);
  };
  ui.placed();
  choose(null);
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

  return new Promise((resolve) => {
    ui.onExit = () => {
      running = false;
      showSensorBtn(false);
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('resize', onResize);
      stream.getTracks().forEach((t) => t.stop());
      renderer.dispose();
      pmrem.dispose();
      renderer.domElement.remove();
      video.remove();
      document.documentElement.classList.remove('cam-mode');
      resolve();
    };
    const loop = () => {
      if (!running) return;
      camera.quaternion.slerp(target, 0.35);          // haluskan getaran sensor
      renderer.render(scene, camera);
      requestAnimationFrame(loop);
    };
    loop();
  });
}
