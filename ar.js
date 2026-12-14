// Mode AR "pindah satu-satu" (WebXR, Android Chrome).
// Keenam benda dimuat sebagai objek terpisah. Ketuk lantai untuk menaruh semuanya sekaligus
// (tersebar ±2 m seperti di models/semua.glb). Setelah itu, sentuh salah satu benda lalu
// geser jarimu: hanya benda itu yang pindah, benda lain tetap di tempatnya.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const VIEW = [0, 3];          // titik berdiri penonton pada tata letak (sama dengan tools/build.html)
const HIT_RADIUS = 0.42;      // area sentuh tiap benda (meter)

export async function xrSupported() {
  try { return !!navigator.xr && await navigator.xr.isSessionSupported('immersive-ar'); }
  catch { return false; }
}

export async function startXR({ items, spots, overlay, ui }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  renderer.domElement.className = 'xr-canvas';
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight('#ffffff', '#666670', 1.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.4);
  sun.position.set(1, 3, 2);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 40);

  // penanda lantai (lingkaran di tengah layar)
  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.1, 0.13, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);

  // muat 6 benda sebagai objek terpisah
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
    g.visible = false;
    scene.add(g);
    return g;
  }));
  const hitMeshes = objs.map((o) => o.userData.hit);
  ui.objects = objs;   // untuk pengecekan posisi saat tes

  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay'],
    domOverlay: { root: overlay },
  });
  await renderer.xr.setSession(session);
  const refSpace = renderer.xr.getReferenceSpace();
  const viewerSpace = await session.requestReferenceSpace('viewer');
  const centerHit = await session.requestHitTestSource({ space: viewerSpace });
  let touchHit = null;
  try { touchHit = await session.requestHitTestSourceForTransientInput({ profile: 'generic-touchscreen' }); } catch { /* opsional */ }

  // sentuhan di tombol overlay jangan dianggap sentuhan AR
  const stopXR = (e) => e.preventDefault();
  overlay.querySelectorAll('[data-ui]').forEach((el) => el.addEventListener('beforexrselect', stopXR));

  let placed = false;
  let selected = null;
  let dragging = null;
  let lastFrame = null;

  function choose(obj) {
    selected = obj;
    for (const o of objs) o.userData.ring.visible = o === obj;
    ui.selected(obj ? obj.userData.item.id : null);
    if (obj) ui.status(`${obj.userData.item.name} dipilih · geser jari di lantai untuk memindah`);
  }

  function placeAll(pos) {
    // tata letak menghadap ke kamera: sumbu +z tata letak mengarah ke posisi HP
    const cam = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const yaw = Math.atan2(cam.x - pos.x, cam.z - pos.z);
    for (const o of objs) {
      const [x, z] = spots[o.userData.item.id];
      const off = new THREE.Vector3(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      o.position.copy(pos).add(off);
      o.rotation.set(0, yaw + Math.atan2(VIEW[0] - x, VIEW[1] - z), 0);
      o.visible = true;
    }
    placed = true;
    reticle.visible = false;
    ui.placed();
    ui.status('Sentuh salah satu benda, lalu geser jarimu untuk memindahkannya');
  }

  function rayFrom(inputSource, frame) {
    const pose = frame?.getPose(inputSource.targetRaySpace, refSpace);
    if (!pose) return null;
    const m = new THREE.Matrix4().fromArray(pose.transform.matrix);
    const origin = new THREE.Vector3().setFromMatrixPosition(m);
    const dir = new THREE.Vector3(0, 0, -1).transformDirection(m);
    return new THREE.Raycaster(origin, dir, 0, 40);
  }

  session.addEventListener('selectstart', (e) => {
    if (!placed) {
      if (reticle.visible) placeAll(new THREE.Vector3().setFromMatrixPosition(reticle.matrix));
      return;
    }
    const ray = rayFrom(e.inputSource, e.frame || lastFrame);
    const hit = ray?.intersectObjects(hitMeshes, false)[0];
    if (hit) choose(hit.object.userData.owner);
    dragging = selected;   // sentuh lantai saat ada benda terpilih → benda itu pindah ke jari
  });
  session.addEventListener('selectend', () => { dragging = null; });

  ui.onChoose = (id) => choose(objs.find((o) => o.userData.item.id === id) || null);
  ui.onReset = () => { placed = false; choose(null); for (const o of objs) o.visible = false; ui.status('Arahkan kamera ke lantai, lalu ketuk layar untuk menaruh semua benda'); };
  ui.onExit = () => session.end();

  ui.status('Arahkan kamera ke lantai, lalu ketuk layar untuk menaruh semua benda');

  renderer.setAnimationLoop((t, frame) => {
    if (!frame) return;
    lastFrame = frame;
    if (!placed) {
      const r = frame.getHitTestResults(centerHit)[0];
      const pose = r?.getPose(refSpace);
      reticle.visible = !!pose;
      if (pose) reticle.matrix.fromArray(pose.transform.matrix);
    } else if (dragging && touchHit) {
      for (const tr of frame.getHitTestResultsForTransientInput(touchHit)) {
        const pose = tr.results[0]?.getPose(refSpace);
        if (pose) {
          const p = pose.transform.position;
          dragging.position.set(p.x, p.y, p.z);   // hanya benda yang dipilih yang bergerak
        }
      }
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
