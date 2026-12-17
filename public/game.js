import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// ------------------------------------------------------------------
// Karakter tanımları. 3. karakter: public/models/karakter3.glb dosyasını koy.
// (Running / Walking + 1 özel animasyon içeren Meshy rigli GLB önerilir.)
// ------------------------------------------------------------------
const CHARS = {
  1: { name: 'Enes', icon: '🧑', file: '/models/karakter1.glb', special: 'Uçan Tekme', desc: 'Hızlı ve atak. Özel hareketi: Uçan Tekme' },
  2: { name: 'Serenay', icon: '👩🏾', file: '/models/karakter2.glb', special: 'Dans', desc: 'Neşeli dansçı. Özel hareketi: Shake It Off dansı. T ile Ahri\'ye dönüşür 🦊' },
  3: { name: 'Berkay', icon: '🧔', file: '/models/karakter3.glb', special: 'Çekiç Darbesi', specialClip: 'hammer', desc: 'Güçlü ve havalı. Özel hareketi: Çekiç Darbesi' },
  // Ahri lobide seçilmez: Serenay T tuşuyla Ahri'ye dönüşür
  4: { name: 'Ahri', icon: '🦊', file: '/models/karakter4.glb', special: 'Kuyruk Savurma', specialSpin: true },
};
const FORM_OF = { 2: 4 }; // hangi karakter neye dönüşebilir
const TREE = new THREE.Vector3(-7.5, 0, -4.5);
const WALK = 2.6, RUN = 5.0, RADIUS = 0.35, JUMP_V = 5.2, GRAVITY = 15;

// ---------------------------- Sahne -------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (TOUCH) document.body.classList.add('touch');
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1530);
scene.fog = new THREE.Fog(0x0b1530, 25, 60);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 200);
function fitView() { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 78 : 60; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); }
fitView(); addEventListener('resize', fitView);

scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x3a2a1a, 0.9));
const moon = new THREE.DirectionalLight(0xb8cfff, 1.0);
moon.position.set(-12, 20, 10); moon.castShadow = true;
moon.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 60 });
scene.add(moon);
const warm = new THREE.AmbientLight(0xffd9a8, 0.35); scene.add(warm);

// Çarpışma kutuları (x1, z1, x2, z2) ve kamera engelleri
const colliders = [];
const camBlockers = [];
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });

function box(w, h, d, color, x, y, z, { collide = true, shadow = true, m } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m || mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  scene.add(mesh);
  if (collide) colliders.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
  return mesh;
}

// --- Zemin: dışarıda kar, içeride parke / karo
const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat(0xe8f0ff, { roughness: 1 }));
snowGround.rotation.x = -Math.PI / 2; snowGround.position.y = -0.02; snowGround.receiveShadow = true; scene.add(snowGround);

function floorTex(c1, c2, tile) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  if (tile) { g.fillStyle = c1; g.fillRect(0, 0, 128, 128); g.fillStyle = c2; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); }
  else { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(0, i * 16, 128, 16); g.fillStyle = '#0002'; g.fillRect((i * 37) % 128, i * 16, 2, 16); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function floor(x1, z1, x2, z2, tex, rep) {
  const t = tex.clone(); t.needsUpdate = true; t.repeat.set((x2 - x1) / rep, (z2 - z1) / rep);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  f.rotation.x = -Math.PI / 2; f.position.set((x1 + x2) / 2, 0.01, (z1 + z2) / 2); f.receiveShadow = true; scene.add(f);
}
const wood = floorTex('#8a5a33', '#7a4c2a'), tiles = floorTex('#e9e3d5', '#b8c4cf', true), carpet = floorTex('#6b8fb5', '#6488ad');
floor(-10, -7, 2, 7, wood, 2);
floor(2, -7, 10, 0, tiles, 1.2);
floor(2, 0, 10, 7, carpet, 3);

// --- Duvarlar (pencereli dış duvarlar, kapılı iç duvarlar)
const H = 2.8, T = 0.2;
const wallMat = mat(0xf3e6cf), wallMat2 = mat(0xd9e8f5), kitchenWall = mat(0xfff4d6);
function wallX(x1, x2, z, m, windows = []) { // x ekseni boyunca duvar
  let segs = [[x1, x2]];
  for (const [a, b] of windows) segs = segs.flatMap(([s, e]) => (b <= s || a >= e) ? [[s, e]] : [[s, a], [b, e]].filter(([p, q]) => q - p > 0.01));
  for (const [s, e] of segs) camBlockers.push(box(e - s, H, T, 0, (s + e) / 2, H / 2, z, { m }));
  for (const [a, b] of windows) { // pencere: alt + üst parça + cam
    box(b - a, 0.9, T, 0, (a + b) / 2, 0.45, z, { m });
    box(b - a, 0.5, T, 0, (a + b) / 2, H - 0.25, z, { m, collide: false });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 1.4), new THREE.MeshStandardMaterial({ color: 0x9fc6ff, transparent: true, opacity: 0.18, emissive: 0x1a2a55 }));
    glass.position.set((a + b) / 2, 1.6, z); scene.add(glass);
  }
}
function wallZ(z1, z2, x, m, gaps = []) { // z ekseni boyunca duvar (gap = kapı / pencere)
  let segs = [[z1, z2]];
  for (const [a, b, kind] of gaps) segs = segs.flatMap(([s, e]) => (b <= s || a >= e) ? [[s, e]] : [[s, a], [b, e]].filter(([p, q]) => q - p > 0.01));
  for (const [s, e] of segs) camBlockers.push(box(T, H, e - s, 0, x, H / 2, (s + e) / 2, { m }));
  for (const [a, b, kind] of gaps) {
    if (kind === 'win') {
      box(T, 0.9, b - a, 0, x, 0.45, (a + b) / 2, { m });
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 1.4), new THREE.MeshStandardMaterial({ color: 0x9fc6ff, transparent: true, opacity: 0.18, emissive: 0x1a2a55 }));
      glass.rotation.y = Math.PI / 2; glass.position.set(x, 1.6, (a + b) / 2); scene.add(glass);
    }
    box(T, 0.6, b - a, 0, x, H - 0.3, (a + b) / 2, { m, collide: false }); // kapı/pencere üstü
  }
}
wallX(-10, 10, -7, wallMat, [[-1, 1], [6, 8]]);           // kuzey
wallX(-10, 10, 7, wallMat, [[-7, -5], [-1, 1], [5, 7]]);   // güney
wallZ(-7, 7, -10, wallMat, [[-2, 2, 'win']]);             // batı
wallZ(-7, 7, 10, wallMat, [[-4, -2, 'win'], [2.5, 4.5, 'win']]); // doğu
wallZ(-7, 7, 2, wallMat2, [[-4.6, -3, 'door'], [2.4, 4, 'door']]); // salon | mutfak+yatak odası
// mutfak | yatak odası (z=0), kapı x 5..6.6
for (const [s, e] of [[2, 5], [6.6, 10]]) camBlockers.push(box(e - s, H, T, 0, (s + e) / 2, H / 2, 0, { m: kitchenWall }));
box(1.6, 0.6, T, 0, 5.8, H - 0.3, 0, { m: kitchenWall, collide: false });

// --- Salon: yılbaşı ağacı
const treeGroup = new THREE.Group(); treeGroup.position.copy(TREE); scene.add(treeGroup);
const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.5), mat(0x5b3a1e)); trunk.position.y = 0.25; treeGroup.add(trunk);
const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.32, 0.4, 16), mat(0xb5172a)); pot.position.y = 0.2; treeGroup.add(pot);
const green = mat(0x1d6b3a, { roughness: 0.9 });
[[1.25, 1.2, 0.9], [1.0, 1.1, 1.6], [0.75, 1.0, 2.25], [0.45, 0.8, 2.8]].forEach(([r, h, y]) => {
  const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), green); c.position.y = y; c.castShadow = true; treeGroup.add(c);
});
const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffb000, emissiveIntensity: 2 }));
star.position.y = 3.35; treeGroup.add(star);
const treeLights = [];
const LCOL = [0xff3b3b, 0xffd23f, 0x3bb8ff, 0x7dff6b, 0xff5ee1];
for (let i = 0; i < 60; i++) {
  const y = 0.6 + Math.random() * 2.5, r = 1.25 * (1 - (y - 0.4) / 3.0) + 0.02, a = Math.random() * Math.PI * 2;
  const c = LCOL[i % LCOL.length];
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2 }));
  s.position.set(Math.cos(a) * r, y, Math.sin(a) * r); treeGroup.add(s); treeLights.push(s);
}
for (let i = 0; i < 14; i++) { // süs topları
  const y = 0.7 + Math.random() * 2.2, r = 1.2 * (1 - (y - 0.4) / 3.0), a = Math.random() * Math.PI * 2;
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshStandardMaterial({ color: LCOL[i % 5], metalness: 0.7, roughness: 0.2 }));
  b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); treeGroup.add(b);
}
const treeLight = new THREE.PointLight(0xffc87a, 6, 9, 1.6); treeLight.position.set(0, 2, 0.8); treeGroup.add(treeLight);
colliders.push([TREE.x - 0.7, TREE.z - 0.7, TREE.x + 0.7, TREE.z + 0.7]);
// Ağaç altında teslim alanı halkası
const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.45, 48), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
ring.rotation.x = -Math.PI / 2; ring.position.set(TREE.x, 0.03, TREE.z); scene.add(ring);
const treePile = new THREE.Group(); treePile.position.copy(TREE); scene.add(treePile);

// --- Ev eşyaları: Modular House Collection (CC0) modelleri
const propCache = {};
function loadProp(name) {
  if (!propCache[name]) propCache[name] = new MTLLoader().setPath('/assets/house/').loadAsync(name + '.mtl')
    .then(m => { m.preload(); return new OBJLoader().setMaterials(m).setPath('/assets/house/').loadAsync(name + '.obj'); })
    .then(o => {
      o.traverse(c => {
        if (!c.isMesh) return;
        c.castShadow = c.receiveShadow = true;
        const conv = m => new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.85, side: THREE.DoubleSide });
        c.material = Array.isArray(c.material) ? c.material.map(conv) : conv(c.material);
      });
      return o;
    });
  return propCache[name];
}
// (x, z) = eşyanın merkezi. minX/maxX/minZ/maxZ verilirse eşya o duvara yaslanır.
async function prop(name, x, z, { r = 0, s = 1, sx = 1, y = 0, collide = true, pad = 0.05, minX, maxX, minZ, maxZ } = {}) {
  const o = (await loadProp(name)).clone();
  o.rotation.y = r; o.scale.set(s * sx, s, s); o.position.set(0, y, 0);
  o.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(o);
  o.position.x = x - (b.min.x + b.max.x) / 2; o.position.z = z - (b.min.z + b.max.z) / 2;
  o.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(o);
  if (minX !== undefined) o.position.x += minX - b.min.x;
  if (maxX !== undefined) o.position.x += maxX - b.max.x;
  if (minZ !== undefined) o.position.z += minZ - b.min.z;
  if (maxZ !== undefined) o.position.z += maxZ - b.max.z;
  o.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(o);
  scene.add(o);
  if (collide) colliders.push([b.min.x + pad, b.min.z + pad, b.max.x - pad, b.max.z - pad]);
  o.userData.box = b;
  return o;
}
const N = -6.9, S = 6.9, W = -9.9, E = 9.9; // dış duvarların iç yüzleri
const PI = Math.PI;

// Şömine (salon, kuzey duvar)
const flames = [];
const fireLight = new THREE.PointLight(0xff7a2a, 5, 8, 1.5); scene.add(fireLight);
prop('Prop_Fireplace', -3, -6, { minZ: N }).then(o => {
  const b = o.userData.box, fz = b.min.z + (b.max.z - b.min.z) * 0.55;
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffa21a : 0xff5a1a, transparent: true, opacity: 0.9 }));
    f.position.set(-3.3 + i * 0.15, 0.25, fz); scene.add(f); flames.push(f);
  }
  fireLight.position.set(-3, 0.8, b.max.z + 0.4);
  // Çoraplar şöminenin önünde
  [-3.5, -3, -2.5].forEach((x, i) => {
    box(0.22, 0.36, 0.06, [0xd62828, 0xffffff, 0x2a9d8f][i], x, 0.95, b.max.z + 0.04, { collide: false });
    box(0.24, 0.09, 0.08, 0xffffff, x, 1.12, b.max.z + 0.04, { collide: false });
  });
});

// Salon
for (const x of [-4, -3, -2]) prop('Prop_Living_Room_Modular_Couch_Center', x, 3.2, { r: PI });
prop('Prop_Living_Room_Modular_Couch_End', -4.6, 3.2, { r: PI });
prop('Prop_Living_Room_Modular_Couch_End', -1.4, 3.2, { r: PI, sx: -1 });
prop('Prop_Living_Room_Coffee_Table', -3, 1.4);
prop('Prop_Misc_Rug_Circle', -3, 1.8, { s: 4.2, y: 0.015, collide: false });
prop('Prop_Living_Room_Side_Table', -5.3, 3.2);
prop('Prop_Misc_Lamp', -5.3, 3.2, { y: 0.7, collide: false });
const lampL1 = new THREE.PointLight(0xffd59a, 2, 5); lampL1.position.set(-5.3, 1.6, 3.2); scene.add(lampL1);
prop('Prop_Living_Room_TV_Stand', -3, 6.4, { r: PI, maxZ: S });
prop('Prop_Living_Room_TV', -3, 6.5, { r: PI, y: 0.7, collide: false, maxZ: S - 0.25 });
prop('Prop_Curtains_Double', W, 0, { r: PI / 2, minX: W, collide: false });
prop('Prop_Curtains_Double', -6, S, { r: PI, maxZ: S, collide: false });
prop('Prop_Curtains_Double', 0, S, { r: PI, maxZ: S, collide: false });
prop('Prop_Misc_Picture_Square_Large', W, 4.5, { r: PI / 2, y: 1.0, minX: W, collide: false });
prop('Prop_Misc_Picture_Landscape', -6, N, { y: 1.2, minZ: N, collide: false });

// Mutfak (kuzey duvar boyunca tezgâh, pencere x 6..8 arası)
prop('Prop_Kitchen_Oven', 2.6, -6.5, { minZ: N });
for (const x of [3.5, 4.5, 5.5, 6.5, 8.5]) prop('Structure_Kitchen_Cabinet_Base_Full', x, -6.5, { minZ: N });
prop('Structure_Kitchen_Cabinet_Base_Sink', 7.5, -6.5, { minZ: N });
for (const x of [3.5, 4.5, 5.5]) prop('Structure_Kitchen_Cabinet_Wall_Full', x, -6.5, { minZ: N, collide: false });
prop('Prop_Kitchen_Refrigerator', 9.45, -6.5, { minZ: N });
prop('Prop_Kitchen_Microwave', 4.5, -6.5, { y: 1.15, minZ: N, collide: false });
prop('Prop_Dining_Room_Table_Square', 6, -3);
prop('Prop_Dining_Room_Chair', 4.6, -3, { r: PI / 2 });
prop('Prop_Dining_Room_Chair', 7.4, -3, { r: -PI / 2 });
prop('Prop_Kitchen_Trashcan', 9.6, -0.6);
prop('Prop_Curtains_Double', E, -3, { r: -PI / 2, maxX: E, collide: false });
// Masada kurabiye ve süt
const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 20), mat(0xffffff)); plate.position.set(6, 0.97, -3); scene.add(plate);
for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), mat(0xc58b4a)); c.position.set(6 + Math.cos(i) * 0.12, 1.0, -3 + Math.sin(i) * 0.12); scene.add(c); }

// Yatak odası
prop('Prop_Bedroom_Bed_Queen', 8.5, 5.5, { r: PI, maxZ: S });
prop('Prop_Living_Room_Side_Table', 6.9, 6.4, { maxZ: S });
prop('Prop_Misc_Lamp', 6.9, 6.4, { y: 0.7, maxZ: S - 0.15, collide: false });
const lampL = new THREE.PointLight(0xffd59a, 2, 5); lampL.position.set(6.9, 1.6, 6.2); scene.add(lampL);
prop('Prop_Bedroom_Dresser_Double', 2.6, 5.4, { r: PI / 2, minX: 2.1 });
prop('Prop_Bedroom_Dresser_Mirror', 2.6, 5.4, { r: PI / 2, y: 0.95, minX: 2.1, collide: false });
prop('Prop_Misc_Rug_Rectangle', 5.5, 3, { s: 1.6, y: 0.015, collide: false });
prop('Prop_Curtains_Double', 6, S, { r: PI, maxZ: S, collide: false });
prop('Prop_Curtains_Double', E, 3.5, { r: -PI / 2, maxX: E, collide: false });

// --- Duvarlarda yılbaşı ışıkları (girlanda)
const garland = [];
function lightString(x1, z1, x2, z2, n) {
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = LCOL[i % 5];
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2 }));
    s.position.set(x1 + (x2 - x1) * t, 2.55 - Math.sin(t * Math.PI * (n / 4)) ** 2 * 0.15, z1 + (z2 - z1) * t);
    scene.add(s); garland.push(s);
  }
}
lightString(-9.85, -6.85, 1.85, -6.85, 60); lightString(-9.85, 6.85, 1.85, 6.85, 60);
lightString(-9.85, -6.85, -9.85, 6.85, 70); lightString(2.15, -6.85, 9.85, -6.85, 40);
lightString(2.15, 6.85, 9.85, 6.85, 40);
// Ökseotu / çelenk (kuzey duvar)
const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.12, 10, 24), mat(0x1d6b3a)); wreath.position.set(-7.5, 1.9, 6.85); scene.add(wreath);
const bow = box(0.25, 0.18, 0.05, 0xd62828, -7.5, 1.5, 6.8, { collide: false });

// --- Dışarısı: kardan adam, çam ağaçları, ev çevresi
const gltfLoader = new GLTFLoader();
const natureCache = {};
async function nature(name, x, z, h, r = 0) { // h: hedef yükseklik (m)
  if (!natureCache[name]) natureCache[name] = gltfLoader.loadAsync('/assets/nature/' + name + '.gltf').then(g => {
    g.scene.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    const b = new THREE.Box3().setFromObject(g.scene); g.scene.userData.h = b.max.y - b.min.y; return g.scene;
  });
  const base = await natureCache[name], o = base.clone();
  o.scale.setScalar(h / base.userData.h); o.position.set(x, 0, z); o.rotation.y = r; scene.add(o);
  return o;
}
for (let i = 0; i < 30; i++) {
  const a = Math.random() * PI * 2, d = 15 + Math.random() * 20;
  nature('Pine_' + (1 + (i % 5)), Math.cos(a) * d, Math.sin(a) * d, 6 + Math.random() * 5, Math.random() * 6);
}
for (let i = 0; i < 14; i++) {
  const a = Math.random() * PI * 2, d = 12.5 + Math.random() * 6;
  nature(i % 3 ? 'Rock_Medium_' + (1 + (i % 2)) : 'Bush_Common', Math.cos(a) * d, Math.sin(a) * d * 0.8, 0.6 + Math.random() * 0.8, Math.random() * 6);
}

function snowmanMesh() {
  const g = new THREE.Group(); const w = mat(0xffffff, { roughness: 0.6 });
  [[0.5, 0.5], [0.36, 1.25], [0.26, 1.8]].forEach(([r, y]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), w); s.position.y = y; s.castShadow = true; g.add(s); });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.25, 8), mat(0xff7f11)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.8, 0.3); g.add(nose);
  [-0.09, 0.09].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03), mat(0x111111)); e.position.set(x, 1.88, 0.23); g.add(e); });
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 16), mat(0x111111)); hat.position.y = 2.12; g.add(hat);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 16), mat(0x111111)); brim.position.y = 1.98; g.add(brim);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 8, 20), mat(0xd62828)); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.58; g.add(scarf);
  return g;
}
const outsideSnowman = snowmanMesh(); outsideSnowman.position.set(-13, 0, 3); outsideSnowman.rotation.y = Math.PI / 2; scene.add(outsideSnowman);

// --- Kar yağışı (ev dışında)
const SNOW_N = TOUCH ? 1200 : 2500;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW_N * 3);
function snowSpot(i) {
  let x, z;
  do { x = (Math.random() - 0.5) * 60; z = (Math.random() - 0.5) * 60; } while (x > -10.5 && x < 10.5 && z > -7.5 && z < 7.5);
  snowPos[i * 3] = x; snowPos[i * 3 + 2] = z;
}
for (let i = 0; i < SNOW_N; i++) { snowSpot(i); snowPos[i * 3 + 1] = Math.random() * 15; }
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9 }));
scene.add(snow);

// ---------------------------- Hediye kutuları ----------------------------
function giftMesh(color, gold) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.45), new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: gold ? 0.8 : 0.1, emissive: gold ? 0x553300 : 0 }));
  b.position.y = 0.2; b.castShadow = true; g.add(b);
  const rib = mat(gold ? 0xd62828 : 0xffd166, { roughness: 0.3 });
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.41, 0.08), rib); r1.position.y = 0.2; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.41, 0.47), rib); r2.position.y = 0.2; g.add(r2);
  const k = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.03, 6, 12), rib); k.position.y = 0.44; g.add(k);
  return g;
}
const giftMeshes = new Map(); // id -> mesh
function syncGifts(list) {
  const seen = new Set();
  for (const g of list) {
    seen.add(g.id);
    if (!giftMeshes.has(g.id)) { const m = giftMesh(g.color, g.gold); m.position.set(g.p[0], 0, g.p[2]); m.userData = g; scene.add(m); giftMeshes.set(g.id, m); }
  }
  for (const [id, m] of giftMeshes) if (!seen.has(id)) { scene.remove(m); giftMeshes.delete(id); }
}
function addToPile(color) {
  if (treePile.children.length > 30) treePile.remove(treePile.children[0]);
  const m = giftMesh(color); const a = Math.random() * Math.PI * 2, d = 1 + Math.random() * 0.9;
  m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); m.rotation.y = Math.random() * 3; m.scale.setScalar(0.7 + Math.random() * 0.4);
  treePile.add(m);
}
for (let i = 0; i < 6; i++) addToPile(LCOL[i % 5]);

// ---------------------------- Karakterler ----------------------------
const loader = new GLTFLoader();
const gltfCache = {};
async function loadChar(c) {
  const file = c === 3 && !lastSnap?.hasChar3 ? CHARS[1].file : CHARS[c].file;
  if (!gltfCache[file]) gltfCache[file] = loader.loadAsync(file).catch(() => null);
  return gltfCache[file];
}

const _tq1 = new THREE.Quaternion(), _tq2 = new THREE.Quaternion(), _tq3 = new THREE.Quaternion(), _tq4 = new THREE.Quaternion();
const _tv1 = new THREE.Vector3(), _tv2 = new THREE.Vector3(), _tv3 = new THREE.Vector3();
class Avatar {
  constructor(char, name, isMe) {
    this.char = char; this.isMe = isMe; this.root = new THREE.Group(); scene.add(this.root);
    this.mixer = null; this.actions = {}; this.cur = null; this.fallback = null;
    this.animName = 'idle'; this.specialT = 0; this.stunT = 0;
    this.label = makeLabel(name, isMe); this.label.position.y = 2.15; this.root.add(this.label);
    this.carry = null; this.carryColor = null;
    this.ready = this.load();
  }
  async load() {
    const gltf = await loadChar(this.char);
    if (!gltf) return;
    const model = SkeletonUtils.clone(gltf.scene);
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    this.root.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    const clips = gltf.animations;
    const find = k => clips.find(a => a.name.toLowerCase().includes(k));
    const walk = find('walk'), run = find('run');
    const sk = CHARS[this.char].specialClip;
    const special = (sk && find(sk)) || clips.find(a => a !== walk && a !== run);
    if (walk) this.actions.walk = this.mixer.clipAction(walk);
    if (run) this.actions.run = this.mixer.clipAction(run);
    if (special) { const a = this.mixer.clipAction(special); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; this.actions.special = a; this.specialDur = special.duration; }
    if (walk) { const idle = this.mixer.clipAction(walk.clone()); idle.timeScale = 0; this.actions.idle = idle; }
    if (CHARS[this.char].specialSpin) this.specialDur = 1.0;
    // Kuyruk kemikleri (Tail_01, Tail_02...) varsa kodla sallanır
    const tail = [];
    model.traverse(o => { if (o.isBone && /^Tail_\d+$/.test(o.name)) tail.push(o); });
    if (tail.length) {
      tail.sort((a, b) => a.name.localeCompare(b.name));
      this.model = model; this.tail = tail.map(b => ({ b, rest: b.quaternion.clone() }));
      this.tailPhase = 0; this.tailTurn = 0; this.prevYaw = null;
    }
    this.play(this.animName, true);
  }
  updateTail(dt) {
    const spin = this.specialT > 0 && CHARS[this.char].specialSpin;
    const mode = spin ? 3 : this.animName === 'run' ? 2 : this.animName === 'walk' ? 1 : 0;
    const freq = [1.6, 4.2, 6.5, 11][mode], amp = [0.07, 0.12, 0.17, 0.32][mode];
    this.tailPhase += dt * freq;
    // dönerken kuyruk geriden gelsin
    const yaw = this.root.rotation.y;
    if (this.prevYaw === null) this.prevYaw = yaw;
    const dy = Math.atan2(Math.sin(yaw - this.prevYaw), Math.cos(yaw - this.prevYaw)); this.prevYaw = yaw;
    const turn = THREE.MathUtils.clamp(dy / Math.max(dt, 1e-3), -5, 5);
    this.tailTurn += (turn - this.tailTurn) * Math.min(1, dt * 5);
    // Kuyruk Savurma: gövde bir tur döner
    if (this.model) this.model.rotation.y = spin ? (1 - Math.max(0, this.specialT) / this.specialDur) * Math.PI * 2 : 0;
    this.model.getWorldQuaternion(_tq1);
    const side = _tv1.set(0, 0, 1).applyQuaternion(_tq1), up = _tv2.set(1, 0, 0).applyQuaternion(_tq1);
    this.tail.forEach(({ b, rest }, i) => {
      const k = 0.55 + i * 0.13;
      const a = (Math.sin(this.tailPhase - i * 0.55) * amp - this.tailTurn * 0.035) * k;
      const lift = (mode >= 2 ? Math.sin(this.tailPhase * 2 - i * 0.5) * amp * 0.35 : Math.sin(this.tailPhase * 0.7 + i) * 0.02) * k;
      b.parent.getWorldQuaternion(_tq2).invert();
      _tq3.setFromAxisAngle(_tv3.copy(side).applyQuaternion(_tq2), a);
      _tq4.setFromAxisAngle(_tv3.copy(up).applyQuaternion(_tq2), lift);
      b.quaternion.copy(_tq3).multiply(_tq4).multiply(rest);
    });
  }
  play(name, force) {
    if (!force && name === this.animName) return;
    this.animName = name;
    const a = this.actions[name] || this.actions.idle; if (!a) return;
    if (a === this.cur && !force) return;
    a.reset(); if (name === 'idle') a.time = 0;
    a.setEffectiveWeight(1).fadeIn(0.2).play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.2);
    this.cur = a;
  }
  setCarry(color, gold) {
    if (color === this.carryColor) return;
    this.carryColor = color; this.carryGold = gold;
    if (this.carry) { this.root.remove(this.carry); this.carry = null; }
    if (color != null) { this.carry = giftMesh(color, gold); this.carry.position.y = 1.95; this.carry.scale.setScalar(0.9); this.root.add(this.carry); }
  }
  say(text) {
    if (this.bubble) { this.root.remove(this.bubble); this.bubble.material.map.dispose(); }
    this.bubble = makeBubble(text); this.bubble.position.y = 2.6; this.root.add(this.bubble);
    clearTimeout(this.bubbleT);
    this.bubbleT = setTimeout(() => { if (this.bubble) { this.root.remove(this.bubble); this.bubble = null; } }, 5000);
  }
  update(dt, t) {
    if (this.mixer) this.mixer.update(dt);
    if (this.tail) this.updateTail(dt);
    if (this.carry) { this.carry.rotation.y += dt * 1.5; this.carry.position.y = 1.95 + Math.sin(t * 4) * 0.04 + (this.stunT > 0 ? 0.3 : 0); }
    this.label.visible = !this.isMe;
  }
  dispose() { scene.remove(this.root); clearTimeout(this.bubbleT); }
}

// Dönüşüm: oyuncunun avatarını başka bir karakter modeliyle değiştirir (yeni model yüklenince)
function swapAvatar(h, char, isMe) {
  if (h.pending == null ? h.avatar.char === char : h.pending === char) return;
  if (h.avatar.char === char) { h.pending = null; return; }
  h.pending = char;
  const nu = new Avatar(char, CHARS[char].name, isMe);
  nu.root.visible = false;
  nu.ready.then(() => {
    if (h.pending !== char) { nu.dispose(); return; }
    const old = h.avatar;
    nu.root.position.copy(old.root.position); nu.root.rotation.copy(old.root.rotation);
    nu.setCarry(old.carryColor, old.carryGold); nu.stunT = old.stunT;
    nu.play(old.animName === 'special' ? 'idle' : old.animName, true);
    nu.root.visible = true; old.dispose(); h.avatar = nu; h.pending = null;
    poof(nu.root.position);
  });
}
const poofs = [];
function poof(pos) {
  const n = 46, arr = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    arr.set([pos.x, pos.y + 1, pos.z], i * 3);
    const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u);
    vel.push(new THREE.Vector3(Math.cos(a) * s, u, Math.sin(a) * s).multiplyScalar(1.4 + Math.random() * 1.6));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfe3ff, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts); poofs.push({ pts, vel, t: 0 });
}
function updatePoofs(dt) {
  for (let i = poofs.length - 1; i >= 0; i--) {
    const p = poofs[i]; p.t += dt;
    const a = p.pts.geometry.attributes.position;
    p.vel.forEach((v, j) => { a.array[j * 3] += v.x * dt; a.array[j * 3 + 1] += v.y * dt; a.array[j * 3 + 2] += v.z * dt; v.multiplyScalar(1 - Math.min(1, dt * 2.5)); });
    a.needsUpdate = true; p.pts.material.opacity = Math.max(0, 1 - p.t / 0.9);
    if (p.t > 0.9) { scene.remove(p.pts); p.pts.geometry.dispose(); p.pts.material.dispose(); poofs.splice(i, 1); }
  }
}

// ---------------------------- Canavar (Uzun Adam) ----------------------------
const monster = { root: new THREE.Group(), target: new THREE.Vector3(-12.5, 0, -9.5), r: 0, anim: 'idle', mixer: null, actions: {}, cur: null, seen: false };
monster.root.visible = false; scene.add(monster.root);
loader.loadAsync('/models/canavar.glb').then(g => {
  const m = g.scene;
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  monster.root.add(m);
  monster.mixer = new THREE.AnimationMixer(m);
  for (const [k, n] of [['idle', 'Idle_Loop'], ['walk', 'Walk_Loop']]) {
    const c = g.animations.find(a => a.name === n); if (c) monster.actions[k] = monster.mixer.clipAction(c);
  }
  monsterPlay(monster.anim, true);
}).catch(() => {});
function monsterPlay(name, force) {
  if (!force && name === monster.anim) return;
  monster.anim = name;
  const a = monster.actions[name]; if (!a) return;
  a.reset().fadeIn(0.3).play(); if (name === 'walk') a.timeScale = 0.8;
  if (monster.cur && monster.cur !== a) monster.cur.fadeOut(0.3);
  monster.cur = a;
}
function updateMonster(dt) {
  if (!monster.seen) return;
  monster.root.visible = true;
  monster.root.position.lerp(monster.target, Math.min(1, dt * 6));
  let dr = monster.r - monster.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
  monster.root.rotation.y += dr * Math.min(1, dt * 5);
  monster.mixer?.update(dt);
}

function makeBubble(text) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = 512; g.font = '28px Segoe UI, sans-serif';
  const words = text.split(' '), lines = []; let line = '';
  for (const w of words) { const tr = line ? line + ' ' + w : w; if (g.measureText(tr).width > 460 && line) { lines.push(line); line = w; } else line = tr; }
  lines.push(line); lines.splice(4);
  cv.height = 40 + lines.length * 36;
  g.font = '28px Segoe UI, sans-serif';
  g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.roundRect(4, 4, 504, cv.height - 8, 22); g.fill();
  g.fillStyle = '#1a1a2e'; g.textAlign = 'center'; g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 256, 22 + i * 36));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, toneMapped: false }));
  sp.scale.set(1.5, 1.5 * cv.height / 512, 1); sp.renderOrder = 11; sp.center.set(0.5, 0); return sp;
}
function makeLabel(text, isMe) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = isMe ? 'rgba(255,209,102,.9)' : 'rgba(0,0,0,.6)'; g.beginPath(); g.roundRect(8, 8, 240, 48, 20); g.fill();
  g.fillStyle = isMe ? '#222' : '#fff'; g.font = 'bold 28px Segoe UI'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, toneMapped: false }));
  sp.scale.set(1.2, 0.3, 1); sp.renderOrder = 10; return sp;
}

// ---------------------------- Ağ ----------------------------
const $ = id => document.getElementById(id);
const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
let myId = null, joined = false, myChar = 0, selChar = 0, lastSnap = null;
const remotes = new Map(); // id -> {avatar, target, r}
let me = null; // { avatar, pos, r }
const send = m => ws.readyState === 1 && ws.send(JSON.stringify(m));

ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.t === 'hello') myId = m.id;
  else if (m.t === 'error') { $('err').textContent = m.msg; $('joinBtn').disabled = false; }
  else if (m.t === 'joined') startLocal(m.char, m.p);
  else if (m.t === 'snap') onSnap(m);
  else if (m.t === 'fx') onFx(m);
  else if (m.t === 'chat') onChat(m);
};
ws.onclose = () => { $('status').textContent = 'Sunucu bağlantısı koptu. Sayfayı yenile.'; $('err').textContent = 'Sunucuya bağlanılamadı.'; };

// Lobi kartları
let cardsKey = '';
function renderCards() {
  const key = selChar + '|' + lastSnap?.hasChar3 + '|' + (lastSnap?.players || []).map(p => p.id + ':' + p.char + ':' + p.name).join(',');
  if (key === cardsKey) return; cardsKey = key;
  const taken = new Set((lastSnap?.players || []).filter(p => p.id !== myId).map(p => p.char));
  $('cards').innerHTML = [1, 2, 3].map(c => {
    const ch = CHARS[c];
    const t = taken.has(c), owner = (lastSnap?.players || []).find(p => p.char === c && p.id !== myId);
    const desc = ch.desc;
    return `<div class="card ${selChar === c ? 'sel' : ''} ${t ? 'taken' : ''}" data-c="${c}">
      <div class="ico">${ch.icon}</div><b>${ch.name}</b>
      <small>${desc}</small>${t ? `<small style="color:#ffd166;margin-top:6px">${owner.name} seçti</small>` : ''}</div>`;
  }).join('');
  for (const el of document.querySelectorAll('.card')) el.onclick = () => { const c = +el.dataset.c; if (!taken.has(c)) { selChar = c; renderCards(); } };
}
renderCards();
$('joinBtn').onclick = () => {
  if (!selChar) return ($('err').textContent = 'Bir karakter seç!');
  $('err').textContent = ''; $('joinBtn').disabled = true;
  ensureAudio();
  if (TOUCH) try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {}); } catch {}
  send({ t: 'join', char: selChar });
};

function startLocal(char, p) {
  joined = true; myChar = char;
  me = { avatar: new Avatar(char, CHARS[char].name, true), pos: new THREE.Vector3(...p), r: Math.PI, vel: new THREE.Vector3(), vy: 0 };
  me.avatar.root.position.copy(me.pos);
  $('lobby').classList.add('hidden'); $('hud').classList.remove('hidden');
  setTimeout(() => loadChar(4), 2500); // Ahri modelini önceden yükle (dönüşüm anında olsun)
  if (FORM_OF[char]) { document.body.classList.add('canform'); setTimeout(() => feed(`🦊 T tuşuyla ${CHARS[FORM_OF[char]].name}'ye dönüşebilirsin!`), 1500); }
  lockPointer();
}

function onSnap(s) {
  lastSnap = s;
  if (!joined) { renderCards(); return; }
  syncGifts(s.gifts);
  if (s.monster) {
    monster.target.set(...s.monster.p); monster.r = s.monster.r; monsterPlay(s.monster.anim);
    if (!monster.seen) { monster.root.position.copy(monster.target); monster.root.rotation.y = monster.r; monster.seen = true; }
  }
  const ids = new Set();
  for (const p of s.players) {
    const look = p.form || p.char;
    if (p.id === myId) { me.score = p.score; me.carrying = p.carry != null; me.avatar.setCarry(p.carry, p.carryGold); swapAvatar(me, look, true); continue; }
    ids.add(p.id);
    let r = remotes.get(p.id);
    if (!r) { r = { avatar: new Avatar(look, CHARS[look].name, false), target: new THREE.Vector3(...p.p), r: p.r }; r.avatar.root.position.copy(r.target); remotes.set(p.id, r); }
    swapAvatar(r, look, false);
    r.target.set(...p.p); r.r = p.r;
    if (r.avatar.specialT <= 0 && r.avatar.stunT <= 0) r.avatar.play(p.anim);
    r.avatar.setCarry(p.carry, p.carryGold);
  }
  for (const [id, r] of remotes) if (!ids.has(id)) { r.avatar.dispose(); remotes.delete(id); }
  // HUD
  $('timer').textContent = '🎄 Yılbaşı Hediye Avı';
  $('scores').innerHTML = '<div style="opacity:.7"><span>Oyuncu</span><span>🎁</span></div>' + [...s.players].sort((a, b) => b.score - a.score)
    .map(p => `<div class="${p.id === myId ? 'me' : ''}"><span>${CHARS[p.form || p.char].icon} ${esc(p.form ? CHARS[p.form].name : p.name)}</span><span>${p.score}</span></div>`).join('');
  $('status').innerHTML = me.carrying ? '🎁 Hediyeyi <b>yılbaşı ağacının</b> altına götür! (salonun köşesi)' : 'Evde dolaşıp bir hediye bul ve üstüne yürü!';
}
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function feed(text) { const d = document.createElement('div'); d.textContent = text; $('feed').appendChild(d); setTimeout(() => d.remove(), 4000); }
function big(text) { const b = $('big'); b.textContent = text; b.style.opacity = 1; clearTimeout(big.t); big.t = setTimeout(() => b.style.opacity = 0, 1300); }

function onFx(m) {
  if (!joined) return;
  if (m.kind === 'msg') feed(m.text);
  else if (m.kind === 'pickup') beep(880, 0.08, 'triangle');
  else if (m.kind === 'stare') {
    if (me && Math.hypot(me.pos.x - m.p[0], me.pos.z - m.p[2]) < 8) {
      feed('Pencereden biri bakıyor... 👀');
      beep(70, 1.6, 'sawtooth', 0, 0.06); beep(73, 1.6, 'sawtooth', 0.1, 0.05);
    }
  }
  else if (m.kind === 'deliver') { feed(m.text); addToPile(LCOL[Math.floor(Math.random() * 5)]); if (m.id === myId) { big(`+${m.value}`); jingle(); } }
  else if (m.kind === 'special') {
    const av = m.id === myId ? me.avatar : remotes.get(m.id)?.avatar;
    if (av) { av.specialT = Math.min(av.specialDur || 1.2, 2.5); av.play('special', true); }
    beep(220, 0.2, 'sawtooth');
  } else if (m.kind === 'transform') {
    feed(m.form ? `${m.name} ${CHARS[m.form].name}'ye dönüştü! 🦊` : `${CHARS[FORM_OF[m.char]].name} tekrar ${m.name} oldu.`);
    beep(660, 0.12, 'triangle'); beep(990, 0.18, 'triangle', 0.1); beep(1320, 0.25, 'sine', 0.2, 0.1);
  } else if (m.kind === 'stun') {
    const av = m.id === myId ? me.avatar : remotes.get(m.id)?.avatar;
    if (av) av.stunT = 1.2;
    if (m.id === myId) { big('Sersemledin! 💫'); beep(140, 0.3, 'square'); }
  }
}

// ---------------------------- Sohbet ----------------------------
function chatLine(name, char, text) {
  const d = document.createElement('div');
  const b = document.createElement('b'); b.textContent = (CHARS[char]?.icon || '') + ' ' + name + ': ';
  d.appendChild(b); d.appendChild(document.createTextNode(text));
  const log = $('chatLog'); log.appendChild(d);
  while (log.children.length > 30) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  $('chat').classList.add('recent'); clearTimeout(chatLine.t);
  chatLine.t = setTimeout(() => $('chat').classList.remove('recent'), 8000);
}
function onChat(m) {
  if (!joined) return;
  chatLine(m.name, m.char, m.text);
  const av = m.id === myId ? me?.avatar : remotes.get(m.id)?.avatar;
  av?.say(m.text);
  if (m.id !== myId) beep(990, 0.06, 'sine');
}
function openChat() {
  $('chat').classList.add('open');
  if (document.pointerLockElement) document.exitPointerLock();
  for (const k in keys) keys[k] = false;
  $('chatInput').focus();
}
function closeChat() { $('chat').classList.remove('open'); $('chatInput').blur(); }
function sendChat() {
  const text = $('chatInput').value.trim();
  if (text) send({ t: 'chat', text });
  $('chatInput').value = ''; closeChat();
}
$('chatBtn').addEventListener('click', () => $('chat').classList.contains('open') ? closeChat() : openChat());
$('chatSend').addEventListener('click', sendChat);

// ---------------------------- Ses ----------------------------
let actx = null;
function ensureAudio() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); }
function beep(f, d, type = 'sine', at = 0, vol = 0.15) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + at;
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
  o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + d);
}
function jingle() { // Jingle Bells (halk ezgisi) ilk cümlesi
  const E = 659, G = 784, C = 523, D = 587;
  [[E, .2], [E, .2], [E, .4], [E, .2], [E, .2], [E, .4], [E, .2], [G, .2], [C, .3], [D, .1], [E, .5]]
    .reduce((t, [f, d]) => (beep(f, d * 0.95, 'triangle', t, 0.1), t + d * 0.8), 0);
}

// ---------------------------- Kontroller ----------------------------
const keys = {};
addEventListener('keydown', e => {
  if (document.activeElement === $('chatInput')) {
    if (e.key === 'Enter') { e.preventDefault(); sendChat(); }
    else if (e.key === 'Escape') closeChat();
    return;
  }
  if (e.key === 'Enter' && joined) { e.preventDefault(); openChat(); return; }
  keys[e.code] = true;
  if (e.code === 'KeyF') special();
  if (e.code === 'KeyT') transform();
  if (e.code === 'Space') { e.preventDefault(); jump(); }
});
addEventListener('keyup', e => keys[e.code] = false);
let yaw = 0, pitch = 0.45, dragging = false;
renderer.domElement.addEventListener('click', () => { if (joined) { ensureAudio(); lockPointer(); } });
renderer.domElement.addEventListener('mousedown', () => dragging = true);
addEventListener('mouseup', () => dragging = false);
addEventListener('mousemove', e => {
  if (document.pointerLockElement === renderer.domElement || dragging) {
    yaw -= e.movementX * 0.0035; pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.003, 0.05, 1.25);
  }
});

function collide(p) {
  for (const [x1, z1, x2, z2] of colliders) {
    const cx = THREE.MathUtils.clamp(p.x, x1, x2), cz = THREE.MathUtils.clamp(p.z, z1, z2);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < RADIUS * RADIUS) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2), push = RADIUS - d; p.x += dx / d * push; p.z += dz / d * push; }
      else { // merkez kutunun içinde: en yakın kenara it
        const opts = [[p.x - x1 + RADIUS, -1, 0], [x2 - p.x + RADIUS, 1, 0], [p.z - z1 + RADIUS, 0, -1], [z2 - p.z + RADIUS, 0, 1]].sort((a, b) => a[0] - b[0]);
        p.x += opts[0][1] * opts[0][0]; p.z += opts[0][2] * opts[0][0];
      }
    }
  }
  p.x = THREE.MathUtils.clamp(p.x, -9.8 + RADIUS, 9.8 - RADIUS); p.z = THREE.MathUtils.clamp(p.z, -6.8 + RADIUS, 6.8 - RADIUS);
}

// ---------------------------- Telefon kontrolleri ----------------------------
const joy = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
let runOn = false, look = { id: null, x: 0, y: 0 };
const joyBase = $('joy'), joyKnob = $('joyKnob');
function special() { if (joined && me.avatar.specialT <= 0 && me.avatar.stunT <= 0) send({ t: 'special' }); }
$('btnSpecial').addEventListener('touchstart', e => { e.preventDefault(); ensureAudio(); special(); }, { passive: false });
function transform() { if (joined && FORM_OF[myChar] && me.avatar.specialT <= 0) send({ t: 'transform' }); }
$('btnForm').addEventListener('touchstart', e => { e.preventDefault(); ensureAudio(); transform(); }, { passive: false });
function jump() { if (joined && me.pos.y <= 0.001 && me.avatar.stunT <= 0 && me.avatar.specialT <= 0) { me.vy = JUMP_V; beep(520, 0.08, 'sine'); } }
$('btnJump').addEventListener('touchstart', e => { e.preventDefault(); ensureAudio(); jump(); }, { passive: false });
$('btnRun').addEventListener('touchstart', e => { e.preventDefault(); runOn = !runOn; $('btnRun').classList.toggle('on', runOn); }, { passive: false });
const R = 55; // joystick yarıçapı (px)
addEventListener('touchstart', e => {
  if (!joined) return;
  for (const t of e.changedTouches) {
    if (t.target.closest('button, input, #chat')) continue;
    if (t.clientX < innerWidth * 0.45 && joy.id === null) {
      joy.id = t.identifier; joy.cx = t.clientX; joy.cy = t.clientY; joy.x = joy.y = 0;
      joyBase.style.left = (t.clientX - R) + 'px'; joyBase.style.top = (t.clientY - R) + 'px'; joyBase.classList.add('active');
      joyKnob.style.transform = 'translate(0px,0px)';
    } else if (look.id === null) { look.id = t.identifier; look.x = t.clientX; look.y = t.clientY; }
  }
}, { passive: true });
addEventListener('touchmove', e => {
  if (!joined) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) {
      let dx = t.clientX - joy.cx, dy = t.clientY - joy.cy; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      joy.x = dx / R; joy.y = dy / R;
      joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    } else if (t.identifier === look.id) {
      yaw -= (t.clientX - look.x) * 0.006; pitch = THREE.MathUtils.clamp(pitch + (t.clientY - look.y) * 0.005, 0.05, 1.25);
      look.x = t.clientX; look.y = t.clientY;
    }
  }
}, { passive: false });
function touchEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; joyBase.classList.remove('active'); joyBase.style.left = joyBase.style.top = ''; joyKnob.style.transform = ''; }
    if (t.identifier === look.id) look.id = null;
  }
}
addEventListener('touchend', touchEnd); addEventListener('touchcancel', touchEnd);

// ---------------------------- Döngü ----------------------------
const clock = new THREE.Clock();
const ray = new THREE.Raycaster();
let sendT = 0, pickT = 0;
camera.position.set(-2, 10, 14); camera.lookAt(-2, 0, 0);

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  // Dekor animasyonları
  treeLights.forEach((l, i) => l.material.emissiveIntensity = 1 + Math.sin(t * 3 + i * 1.7) * 1.2);
  garland.forEach((l, i) => l.material.emissiveIntensity = ((Math.floor(t * 2) + i) % 3 === 0) ? 0.3 : 2.2);
  star.rotation.y = t; star.material.emissiveIntensity = 1.5 + Math.sin(t * 4) * 0.7;
  flames.forEach((f, i) => { f.scale.y = 0.8 + Math.sin(t * 13 + i * 2) * 0.25 + Math.random() * 0.1; });
  fireLight.intensity = 4.5 + Math.sin(t * 17) * 0.6 + Math.random() * 0.8;
  for (const [, m] of giftMeshes) { m.rotation.y += dt; m.position.y = 0.05 + Math.abs(Math.sin(t * 3 + m.userData.id)) * 0.12; }
  for (let i = 0; i < SNOW_N; i++) {
    snowPos[i * 3 + 1] -= dt * (0.8 + (i % 7) * 0.12); snowPos[i * 3] += Math.sin(t + i) * dt * 0.2;
    if (snowPos[i * 3 + 1] < 0) { snowSpot(i); snowPos[i * 3 + 1] = 15; }
  }
  snowGeo.attributes.position.needsUpdate = true;
  ring.material.opacity = me?.carrying ? 0.5 + Math.sin(t * 6) * 0.35 : 0.25;

  if (joined && me) {
    const av = me.avatar;
    av.specialT -= dt; av.stunT -= dt;
    const playing = true;
    let mx = 0, mz = 0;
    if (av.stunT <= 0 && av.specialT <= 0 && playing) {
      if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1;
      if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
      if (joy.id !== null && Math.hypot(joy.x, joy.y) > 0.15) { mx = joy.x; mz = joy.y; }
    }
    const running = keys.ShiftLeft || keys.ShiftRight || runOn;
    let anim = 'idle';
    if (mx || mz) {
      const len = Math.hypot(mx, mz); mx /= len; mz /= len;
      // kameraya göre yön
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const wx = mx * cos + mz * sin, wz = -mx * sin + mz * cos;
      const sp = running ? RUN : WALK;
      me.pos.x += wx * sp * dt; me.pos.z += wz * sp * dt;
      const targetR = Math.atan2(wx, wz);
      let dr = targetR - me.r; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); me.r += dr * Math.min(1, dt * 12);
      anim = running ? 'run' : 'walk';
    }
    collide(me.pos);
    // Zıplama / yerçekimi
    me.vy -= GRAVITY * dt; me.pos.y += me.vy * dt;
    if (me.pos.y <= 0) { me.pos.y = 0; me.vy = 0; }
    if (av.specialT > 0) anim = 'special';
    if (av.stunT > 0) { anim = 'idle'; av.root.rotation.z = Math.sin(t * 20) * 0.08; } else av.root.rotation.z = 0;
    if (anim !== 'special') av.play(anim);
    av.root.position.copy(me.pos); av.root.rotation.y = me.r;
    av.update(dt, t);

    // Hediye toplama & teslim
    pickT -= dt;
    if (pickT <= 0) {
      if (!me.carrying) {
        for (const [id, m] of giftMeshes) if (Math.hypot(m.position.x - me.pos.x, m.position.z - me.pos.z) < 0.9) { send({ t: 'pickup', id }); pickT = 0.3; break; }
      } else if (Math.hypot(me.pos.x - TREE.x, me.pos.z - TREE.z) < 2.45) { send({ t: 'deliver' }); pickT = 0.3; }
    }
    sendT -= dt;
    if (sendT <= 0) { sendT = 0.066; send({ t: 'state', p: [+me.pos.x.toFixed(3), +me.pos.y.toFixed(3), +me.pos.z.toFixed(3)], r: +me.r.toFixed(3), anim }); }

    // Kamera (duvarlara girmesin)
    if (!window.dbgFreeCam) {
    const head = me.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
    const dist = 5.5;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    ray.set(head, dir); ray.far = dist;
    const hit = ray.intersectObjects(camBlockers, false)[0];
    const d = hit ? Math.max(0.6, hit.distance - 0.25) : dist;
    camera.position.copy(head).addScaledVector(dir, d);
    camera.lookAt(head);
    }
  } else if (!window.dbgFreeCam) {
    camera.position.set(Math.sin(t * 0.1) * 18 - 2, 11, Math.cos(t * 0.1) * 18);
    camera.lookAt(-2, 0, 0);
  }
  for (const [, r] of remotes) {
    const av = r.avatar;
    av.specialT -= dt; av.stunT -= dt;
    av.root.position.lerp(r.target, Math.min(1, dt * 12));
    let dr = r.r - av.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); av.root.rotation.y += dr * Math.min(1, dt * 12);
    av.root.rotation.z = av.stunT > 0 ? Math.sin(t * 20) * 0.08 : 0;
    av.update(dt, t);
  }
  updateMonster(dt);
  updatePoofs(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();
function lockPointer() { if (TOUCH) return; try { renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
if (location.search.includes('debug')) window.dbg = { scene, camera, colliders, get me() { return me; } };
