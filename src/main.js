import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const container =
  document.getElementById('canvas-container') || document.body;
const loadingEl = document.getElementById('loading');
const titleEl = document.getElementById('part-title');
const descEl = document.getElementById('part-desc');
const featuresEl = document.getElementById('part-features');

const SPECS = {
  full: {
    title: 'Sports Car — Overview',
    desc: 'Aerodynamic chassis, balanced weight distribution, and interactive subsystem inspection.',
    features: [
      'Carbon-reinforced monocoque structure',
      'Active airflow management',
      'Click any button or mesh to inspect',
    ],
    camPos: [4.8, 2.1, 5.4],
    target: [0, 0.5, 0],
    keywords: [],
  },
  exterior: {
    title: 'Exterior & Aerodynamics',
    desc: 'Sculpted bodywork designed to reduce drag and maximize downforce at high speeds.',
    features: [
      'Low-drag front splitter & air curtains',
      'Rear diffuser & active spoiler profile',
      'Metallic clearcoat finish',
    ],
    camPos: [5.5, 1.8, -4.2],
    target: [0, 0.6, 0],
    keywords: ['body', 'hood', 'bonnet', 'bumper', 'wing', 'spoiler', 'roof', 'fender', 'mirror', 'glass', 'window', 'light'],
  },
  interior: {
    title: 'Interior & Cockpit',
    desc: 'Driver-focused cabin with ergonomic seating, telemetry cluster, and acoustic insulation.',
    features: [
      'Bucket seats with lateral bolstering',
      'Digital instrument cluster & steering controls',
      'Low cowl line for track visibility',
    ],
    camPos: [1.4, 1.7, 1.2],
    target: [0, 0.85, 0.1],
    keywords: ['interior', 'seat', 'cabin', 'cockpit', 'dash', 'steering', 'console'],
  },
  engine: {
    title: 'Engine System',
    desc: 'High-output powertrain bay focusing on thermal management, intake flow, and torque delivery.',
    features: [
      'Twin-scroll / forced-induction readiness',
      'Dry-sump lubrication concept',
      'Heat-shielded exhaust routing',
    ],
    camPos: [0, 2.6, -4.4],
    target: [0, 0.75, -0.9],
    keywords: ['engine', 'motor', 'exhaust', 'manifold', 'radiator', 'bay', 'hood'],
  },
  braking: {
    title: 'Braking System',
    desc: 'High-thermal-capacity discs and multi-piston calipers engineered for repeated track stops.',
    features: [
      'Cross-drilled / ventilated rotor geometry',
      'Multi-piston caliper clamping force',
      'Brake cooling duct alignment',
    ],
    camPos: [3.2, 0.8, 2.4],
    target: [1.1, 0.45, 1.1],
    keywords: ['brake', 'caliper', 'disc', 'rotor'],
  },
  wheels: {
    title: 'Wheels & Tires',
    desc: 'Lightweight forged rims paired with wide performance compounds for lateral grip.',
    features: [
      'Staggered front/rear width setup',
      'Reduced unsprung rotational mass',
      'Cornering traction optimization',
    ],
    camPos: [3.8, 1.0, 3.2],
    target: [0.9, 0.45, 0.6],
    keywords: ['wheel', 'tire', 'tyre', 'rim'],
  },
  explode: {
    title: 'Exploded View',
    desc: 'Separates detected sub-assemblies outward (or previews a radial inspection offset if meshes are merged).',
    features: [
      'Visualizes part clearances',
      'Helps spot missing sub-meshes in GLB',
      'Press Reset to return to normal',
    ],
    camPos: [6.2, 3.0, 6.2],
    target: [0, 0.6, 0],
    keywords: [],
  },
};

const width = container.clientWidth || window.innerWidth;
const height = container.clientHeight || window.innerHeight;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070b14);
scene.fog = new THREE.FogExp2(0x070b14, 0.045);

const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
camera.position.set(...SPECS.full.camPos);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(width, height);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

container.innerHTML = '';
container.appendChild(renderer.domElement);

// Realistic reflections without external HDR download
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;

// Lighting
const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9);
scene.add(hemi);

const dirLight = new THREE.DirectionalLight(0xffffff, 2.4);
dirLight.position.set(6, 10, 7);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
scene.add(dirLight);

const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.1);
rimLight.position.set(-7, 4, -6);
scene.add(rimLight);

// Ground grid
const grid = new THREE.GridHelper(24, 36, 0x3b82f6, 0x172554);
grid.position.y = -0.01;
scene.add(grid);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 2.4;
controls.maxDistance = 14;

// Car wrapper & highlight marker
const carRoot = new THREE.Group();
scene.add(carRoot);

const highlightBeacon = new THREE.Mesh(
  new THREE.RingGeometry(0.35, 0.48, 32),
  new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
);
highlightBeacon.rotation.x = -Math.PI / 2;
highlightBeacon.visible = false;
scene.add(highlightBeacon);

const allMeshes = [];
const originalPositions = new Map();
const originalEmissive = new Map();
let isExploded = false;
let carCenter = new THREE.Vector3(0, 0.5, 0);

// Smooth camera tween state
let camGoalPos = null;
let camGoalTarget = null;

function setCameraGoal(pos, target) {
  camGoalPos = new THREE.Vector3(...pos);
  camGoalTarget = new THREE.Vector3(...target);
}

function renderPanel(spec, extraNote = '') {
  titleEl.textContent = spec.title;
  descEl.textContent = extraNote ? `${spec.desc} (${extraNote})` : spec.desc;
  featuresEl.innerHTML = spec.features.map((f) => `<li>${f}</li>`).join('');
}

function clearHighlights() {
  for (const mesh of allMeshes) {
    const prev = originalEmissive.get(mesh);
    if (prev && mesh.material && 'emissive' in mesh.material) {
      mesh.material.emissive.copy(prev);
    }
  }
}

function setExploded(enable) {
  isExploded = enable;
  if (allMeshes.length <= 1) return; // Single merged mesh cannot be sub-exploded
  for (const mesh of allMeshes) {
    const basePos = originalPositions.get(mesh);
    if (!basePos) continue;
    if (!enable) {
      mesh.position.copy(basePos);
    } else {
      const dir = basePos.clone().sub(carCenter);
      if (dir.lengthSq() < 0.0001) dir.set(0, 0.4, 0);
      mesh.position.copy(basePos).add(dir.normalize().multiplyScalar(0.35));
    }
  }
}

function applyMode(mode) {
  const spec = SPECS[mode] || SPECS.full;
  document.querySelectorAll('#toolbar button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  if (mode === 'reset' || mode === 'full') {
    setExploded(false);
    setXray(mode==='engine'|| mode=== 'interior');
    setXray(false);
    clearHighlights();
    highlightBeacon.visible = false;
    renderPanel(SPECS.full);
    setCameraGoal(SPECS.full.camPos, SPECS.full.target);
    return;
  }

  if (mode === 'explode') {
    setExploded(!isExploded);
    setXray(!xrayEnabled);
    const note = allMeshes.length <= 1 ? 'GLB has 1 merged mesh — radial camera view active' : '';
    renderPanel(spec, note);
    setCameraGoal(spec.camPos, spec.target);
    return;
  }

  setExploded(false);
  clearHighlights();

  const matched = allMeshes.filter((m) => {
    const n = (m.name || '').toLowerCase();
    return spec.keywords.some((k) => n.includes(k));
  });

  if (matched.length > 0) {
    for (const m of matched) {
      if (m.material && 'emissive' in m.material) {
        m.material.emissive.setHex(0x38bdf8);
      }
    }
    const box = new THREE.Box3();
    matched.forEach((m) => box.expandByObject(m));
    const c = box.getCenter(new THREE.Vector3());
    highlightBeacon.position.set(c.x, 0.03, c.z);
    highlightBeacon.visible = true;
    renderPanel(spec, `${matched.length} matching part(s) highlighted`);
    setCameraGoal(spec.camPos, [c.x, c.y, c.z]);
  } else {
    highlightBeacon.position.set(spec.target[0], 0.03, spec.target[2]);
    highlightBeacon.visible = true;
    renderPanel(spec, 'No named sub-mesh in GLB — showing zone focus');
    setCameraGoal(spec.camPos, spec.target);
  }
}

// Toolbar events
document.getElementById('toolbar').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-mode]');
  if (!btn) return;
  applyMode(btn.dataset.mode);
});

// Click-to-inspect raycaster
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(allMeshes, true);
  if (hits.length > 0) {
    const hitName = (hits[0].object.name || '').toLowerCase();
    if (hitName.includes('wheel') || hitName.includes('tire')) applyMode('wheels');
    else if (hitName.includes('brake')) applyMode('braking');
    else if (hitName.includes('engine')) applyMode('engine');
    else if (hitName.includes('seat') || hitName.includes('interior')) applyMode('interior');
    else applyMode('exterior');
  }
});

// Load GLB
const loader = new GLTFLoader();
loader.load(
  '/car.glb',
  (gltf) => {
    const model = gltf.scene;

    // Auto-scale & center on ground
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 4.2 / maxDim;
    model.scale.setScalar(scale);

    box.setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;

    carRoot.add(model);

    const names = [];
    model.traverse((obj) => {
      if (obj.name) names.push(obj.name);
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        // Clone material so highlight doesn't mutate shared assets unexpectedly
        if (obj.material) {
          obj.material = obj.material.clone();
          if ('emissive' in obj.material) {
            originalEmissive.set(obj, obj.material.emissive.clone());
          }
        }
        originalPositions.set(obj, obj.position.clone());
        allMeshes.push(obj);
      }
    });

    const finalBox = new THREE.Box3().setFromObject(carRoot);
    carCenter = finalBox.getCenter(new THREE.Vector3());
    console.log('Loaded car.glb meshes:', allMeshes.length, 'Names:', names.slice(0, 40));

    renderPanel(SPECS.full);
    loadingEl.classList.add('hidden');
  },
  undefined,
  (err) => {
    console.error('GLB load failed:', err);
    loadingEl.textContent = 'Could not load /car.glb. Check public/car.glb';
  }
);

// Resize
window.addEventListener('resize', () => {
  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});

// Render loop
function animate() {
  requestAnimationFrame(animate);

  if (camGoalPos && camGoalTarget) {
    camera.position.lerp(camGoalPos, 0.06);
    controls.target.lerp(camGoalTarget, 0.06);
    if (camera.position.distanceTo(camGoalPos) < 0.03) {
      camGoalPos = null;
      camGoalTarget = null;
    }
  }

  controls.update();
  renderer.render(scene, camera);
}
animate();

let xrayEnabled = false;

function setXray(enable) {
  xrayEnabled = enable;
  for (const mesh of allMeshes) {
    const mat = mesh.material;
    if (!mat) continue;
    mat.wireframe = enable;
    mat.transparent = enable;
    mat.opacity = enable ? 0.45 : 1;
    mat.needsUpdate = true;
  }
}