import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BADALONA_MODEL_SPECS, type LandmarkModelSpec } from './world/builders/BadalonaLandmarksBuilder';

const canvas = document.getElementById('viewer-canvas') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#162032');

const camera = new THREE.PerspectiveCamera(48, 1, 0.2, 1200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495;

// Lighting
const hemi = new THREE.HemisphereLight('#cfe8ff', '#57534e', 0.9);
scene.add(hemi);

const sun = new THREE.DirectionalLight('#fff8eb', 2.1);
sun.position.set(60, 90, 70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sd = 85;
sun.shadow.camera.left = -sd;
sun.shadow.camera.right = sd;
sun.shadow.camera.top = sd;
sun.shadow.camera.bottom = -sd;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 300;
scene.add(sun);

const rimLight = new THREE.DirectionalLight('#60a5fa', 0.45);
rimLight.position.set(-50, 40, -60);
scene.add(rimLight);

// Ground plane + scale grid (each square = 5m)
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(160, 48),
  new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.92 })
);
ground.rotation.x = -Math.PI * 0.5;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(160, 32, '#38bdf8', '#334155');
grid.position.y = 0.02;
scene.add(grid);

let currentRoot: THREE.Group | null = null;
let currentSpec: LandmarkModelSpec = BADALONA_MODEL_SPECS[0];
let wireframeOn = false;
let autoSpin = true;
let refIndex = 0;

const listEl = document.getElementById('model-list')!;
const infoName = document.getElementById('info-name')!;
const infoLoc = document.getElementById('info-loc')!;
const infoDesc = document.getElementById('info-desc')!;
const statSize = document.getElementById('stat-size')!;
const statTris = document.getElementById('stat-tris')!;
const statMeshes = document.getElementById('stat-meshes')!;

const refPanel = document.getElementById('ref-panel')!;
const refCounter = document.getElementById('ref-counter')!;
const refImg = document.getElementById('ref-img') as HTMLImageElement;
const refFallback = document.getElementById('ref-fallback')!;
const refCaption = document.getElementById('ref-caption')!;
const refSrc = document.getElementById('ref-src') as HTMLAnchorElement;
const refPrev = document.getElementById('ref-prev') as HTMLButtonElement;
const refNext = document.getElementById('ref-next') as HTMLButtonElement;
const refZoom = document.getElementById('ref-zoom')!;
const refToggle = document.getElementById('ref-toggle')!;
const refImgWrap = document.getElementById('ref-img-wrap')!;

function renderReferencePhoto() {
  const refs = currentSpec.referenceImages;
  if (!refs || refs.length === 0) {
    refPanel.style.display = 'none';
    return;
  }
  refPanel.style.display = '';
  refIndex = ((refIndex % refs.length) + refs.length) % refs.length;
  const item = refs[refIndex];
  refCounter.textContent = refs.length > 1 ? `(${refIndex + 1}/${refs.length})` : '';
  refPrev.disabled = refs.length <= 1;
  refNext.disabled = refs.length <= 1;
  refCaption.textContent = item.label;
  refSrc.href = item.sourceUrl || item.url;
  refFallback.style.display = 'none';
  refImg.style.display = 'block';
  refImg.src = item.url;
}

refImg.addEventListener('error', () => {
  refImg.style.display = 'none';
  refFallback.style.display = 'block';
});
refPrev.addEventListener('click', () => {
  refIndex--;
  renderReferencePhoto();
});
refNext.addEventListener('click', () => {
  refIndex++;
  renderReferencePhoto();
});
const toggleExpandRef = () => refPanel.classList.toggle('expanded');
refZoom.addEventListener('click', toggleExpandRef);
refImgWrap.addEventListener('click', toggleExpandRef);
refToggle.addEventListener('click', () => {
  const collapsed = refPanel.classList.toggle('collapsed');
  refToggle.textContent = collapsed ? '+' : '−';
});

function applyWireframe(obj: THREE.Object3D, enabled: boolean) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if ('wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  });
}

function focusCamera(spec: LandmarkModelSpec, heightCenter: number) {
  const d = spec.cameraDist;
  camera.position.set(d * 0.72, spec.cameraHeight, d * 0.85);
  controls.target.set(0, heightCenter, 0);
  controls.update();
}

function loadModel(spec: LandmarkModelSpec) {
  currentSpec = spec;
  if (currentRoot) {
    scene.remove(currentRoot);
    currentRoot = null;
  }

  const root = spec.build();
  currentRoot = root;
  scene.add(root);
  applyWireframe(root, wireframeOn);

  // Measure stats
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  let tris = 0;
  let meshes = 0;
  root.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      meshes++;
      const g = c.geometry;
      tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
    }
  });

  infoName.textContent = spec.name;
  infoLoc.textContent = `${spec.city} · ${spec.location}`;
  infoDesc.textContent = spec.description;
  statSize.textContent = `📐 ${size.x.toFixed(1)} × ${size.z.toFixed(1)} × ${size.y.toFixed(1)} m`;
  statTris.textContent = `🔺 ${Math.round(tris).toLocaleString()} tris`;
  statMeshes.textContent = `🧱 ${meshes} piezas`;

  refIndex = 0;
  renderReferencePhoto();

  focusCamera(spec, Math.max(1.5, size.y * 0.42));

  document.querySelectorAll('.model-card').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-id') === spec.id);
  });
  window.history.replaceState(null, '', `#${spec.id}`);
}

const normSearch = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const modelCards: { spec: LandmarkModelSpec; btn: HTMLButtonElement; haystack: string }[] = [];
for (const spec of BADALONA_MODEL_SPECS) {
  const btn = document.createElement('button');
  btn.className = 'model-card';
  btn.setAttribute('data-id', spec.id);
  btn.innerHTML = `<div class="mc-title">${spec.name}</div><div class="mc-sub">${spec.city} · ${spec.location}</div>`;
  btn.addEventListener('click', () => loadModel(spec));
  listEl.appendChild(btn);
  modelCards.push({
    spec,
    btn,
    haystack: normSearch(`${spec.name} ${spec.city} ${spec.location} ${spec.description}`),
  });
}

const emptyEl = document.createElement('div');
emptyEl.className = 'model-empty';
emptyEl.textContent = 'Sin resultados';
emptyEl.style.display = 'none';
listEl.appendChild(emptyEl);

const searchEl = document.getElementById('model-search') as HTMLInputElement | null;
if (searchEl) {
  const applyFilter = () => {
    const q = normSearch(searchEl.value.trim());
    let visible = 0;
    for (const item of modelCards) {
      const match = !q || item.haystack.includes(q);
      item.btn.style.display = match ? '' : 'none';
      if (match) visible++;
    }
    emptyEl.style.display = visible === 0 ? '' : 'none';
  };
  searchEl.addEventListener('input', applyFilter);
  searchEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const q = normSearch(searchEl.value.trim());
      const first = modelCards.find((item) => !q || item.haystack.includes(q));
      if (first) loadModel(first.spec);
    } else if (e.key === 'Escape') {
      searchEl.value = '';
      applyFilter();
      searchEl.blur();
    }
  });
}

// Lighting presets
const btnDay = document.getElementById('btn-day')!;
const btnSunset = document.getElementById('btn-sunset')!;
const btnNight = document.getElementById('btn-night')!;
const setMood = (mood: 'day' | 'sunset' | 'night') => {
  btnDay.classList.toggle('on', mood === 'day');
  btnSunset.classList.toggle('on', mood === 'sunset');
  btnNight.classList.toggle('on', mood === 'night');
  if (mood === 'day') {
    scene.background = new THREE.Color('#3b82c4');
    sun.color.set('#fff8eb');
    sun.intensity = 2.15;
    sun.position.set(60, 90, 70);
    hemi.color.set('#cfe8ff');
    hemi.groundColor.set('#64748b');
    hemi.intensity = 0.9;
  } else if (mood === 'sunset') {
    scene.background = new THREE.Color('#4c2a3a');
    sun.color.set('#ff9e5e');
    sun.intensity = 1.9;
    sun.position.set(-80, 22, 55);
    hemi.color.set('#ffb4a2');
    hemi.groundColor.set('#3b2f2f');
    hemi.intensity = 0.65;
  } else {
    scene.background = new THREE.Color('#090f1d');
    sun.color.set('#7aa2f7');
    sun.intensity = 0.45;
    sun.position.set(40, 70, -40);
    hemi.color.set('#334155');
    hemi.groundColor.set('#0f172a');
    hemi.intensity = 0.45;
  }
};
btnDay.addEventListener('click', () => setMood('day'));
btnSunset.addEventListener('click', () => setMood('sunset'));
btnNight.addEventListener('click', () => setMood('night'));

const btnWire = document.getElementById('btn-wire')!;
btnWire.addEventListener('click', () => {
  wireframeOn = !wireframeOn;
  btnWire.classList.toggle('on', wireframeOn);
  if (currentRoot) applyWireframe(currentRoot, wireframeOn);
});

const btnSpin = document.getElementById('btn-spin')!;
btnSpin.addEventListener('click', () => {
  autoSpin = !autoSpin;
  btnSpin.classList.toggle('on', autoSpin);
});

document.getElementById('btn-reset')!.addEventListener('click', () => {
  if (!currentRoot) return;
  const size = new THREE.Vector3();
  new THREE.Box3().setFromObject(currentRoot).getSize(size);
  focusCamera(currentSpec, Math.max(1.5, size.y * 0.42));
});

function resize() {
  const parent = canvas.parentElement!;
  const w = parent.clientWidth;
  const h = parent.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// Load initial model from URL hash or first spec
setMood('day');
const hashId = window.location.hash.replace('#', '');
const initial = BADALONA_MODEL_SPECS.find((s) => s.id === hashId) || BADALONA_MODEL_SPECS[0];
loadModel(initial);

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (autoSpin && currentRoot) {
    currentRoot.rotation.y += dt * 0.25;
  }
  controls.update();
  renderer.render(scene, camera);
}
animate();
