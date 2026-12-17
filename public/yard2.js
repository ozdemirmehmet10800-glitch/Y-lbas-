// 🏡 Genişleyen bahçe: evin çatısı, ağaç ev (balkonunda klozet), karlı çardak (ateş, oturma yerleri, kafe standı),
// otobüs durağı + lunapark otobüsü, yol ve uzakta ışıltılı köy evleri. Hepsi kodla çizilir (dosya yok, lisans derdi yok).
// Hız: her yapı renkleri köşe rengine yazılmış tek parçadır (birkaç çizim çağrısı); ampuller InstancedMesh;
// gerçek ışık yok (hale ve parıltı). Ampuller kalite ayarına bağlı (DECOR_EXTRA, quality.js).
// Çarpışma: colliders [x1, z1, x2, z2, üst]; oturulan eşyalar solidProps'a da girer (game.js refineColliders ölçer).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DECOR_EXTRA, OUTDOOR } from './props.js';
import { registerFoodSpot, makeFood } from './food.js'; // 🍰 B1: ürün alma noktaları ve tezgâhtaki modeller

const PI = Math.PI;
export const YARD = { x: 30, z: 15 }; // çit (game.js YARD_X / YARD_Z ile aynı)

// Uzun Adam'ın giremeyeceği güvenli bölgeler [x1, z1, x2, z2] (sunucu tarafını B3 uygular)
export const ZONES = {
  pergola: [-25.6, -3.1, -18.4, 3.1],   // çardağın altı
  treeHouse: [20.6, -9.6, 25.4, -0.8],  // ağaç ev + merdiveni
};
// Etkileşim noktaları (B1: ürün alma, klozete oturma; B4: otobüse binme)
export const SPOTS = {
  pergolaStand: [['salep', -1.2], ['cikolata', -0.4], ['baklava', 0.4], ['kurabiye', 1.2]].map(([item, z]) => ({ item, x: -25.0, y: 1.02, z, ry: PI / 2 })), // tezgâhın üstü, müşteriye (+x) dönük
  standFront: { x: -24.0, z: 0 },          // müşterinin durduğu yer
  pergolaFire: { x: -22, z: 0 },
  toilet: { x: 24.5, y: 2.8, z: -6.3, ry: 0, name: 'Toilet_TreeHouse' }, // oturan güneye (+z) bakar
  treeHouseStairs: { x: 21.6, z: -0.8 },   // merdivenin alt ucu
  busStop: { x: 26, z: 14.0, r: 1.5 },     // binme noktası (çitin içinde, kemerli kapının önü)
  bus: { x: 26, y: 0, z: 18.9, ry: 0 },    // park etmiş otobüs (yolda, doğuya bakar)
};

// Çit dışındaki çam ormanı yeni bahçeye, yola ve köye girmesin (game.js orman döngüsü çağırır)
export function forestSpot(x, z) {
  const yard = Math.abs(x) < YARD.x + 2.5 && Math.abs(z) < YARD.z + 2.5;
  const south = z > YARD.z && z < 43 && Math.abs(x) < 56; // yol ve köy
  if (!yard && !south) return [x, z];
  return [x, -(YARD.z + 3 + Math.abs(x * 7.13 + z * 3.71) % 13)]; // kuzeye, çitin dışına
}

// ===================================================================== yapı taşları
const SOLID = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const LCOL = [0xff3b3b, 0xffd23f, 0x3bb8ff, 0x7dff6b, 0xff5ee1];
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 10), CONE = new THREE.ConeGeometry(1, 1, 12);
const SPH = new THREE.SphereGeometry(1, 10, 7), ICO = new THREE.IcosahedronGeometry(1, 0), DISC = new THREE.CylinderGeometry(1, 1, 1, 20);
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function mtx(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  _q.setFromEuler(_e.set(rx, ry, rz)); if (Array.isArray(s)) _s.set(...s); else _s.setScalar(s);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s);
}
// Parçaları biriktirir; renk köşe rengine yazılır, böylece yüzlerce parça tek çizim olur
class Kit {
  constructor() { this.g = { s: [], l: [], d: [] }; this.M = new THREE.Matrix4(); this.deco = false; } // deco açıkken katı parçalar süs ('d') sayılır
  at(x, y, z, ry, fn) { const prev = this.M; this.M = prev.clone().multiply(mtx(x, y, z, 0, ry)); fn(); this.M = prev; return this; }
  add(kind, geo, color, x, y, z, rx, ry, rz, s) {
    if (kind === 's' && this.deco) kind = 'd';
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(this.M.clone().multiply(mtx(x, y, z, rx, ry, rz, s)));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    _c.setHex(color); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.clearGroups();
    this.g[kind].push(g); return this;
  }
  // kutu (genişlik, yükseklik, derinlik), merkezden
  box(c, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, kind = 's') { return this.add(kind, BOX, c, x, y, z, rx, ry, rz, [w, h, d]); }
  cyl(c, r, h, x, y, z, rx = 0, ry = 0, rz = 0, kind = 's') { return this.add(kind, CYL, c, x, y, z, rx, ry, rz, [r, h, r]); }
  cone(c, r, h, x, y, z, rx = 0, ry = 0, rz = 0, kind = 's') { return this.add(kind, CONE, c, x, y, z, rx, ry, rz, [r, h, r]); }
  ball(c, r, x, y, z, kind = 's', s = null) { return this.add(kind, SPH, c, x, y, z, 0, 0, 0, s || r); }
  mesh(kind = 's', material = kind === 'l' ? GLOW : SOLID) {
    const list = this.g[kind]; if (!list.length) return null;
    const m = new THREE.Mesh(mergeGeometries(list), material); list.forEach(g => g.dispose()); this.g[kind] = [];
    if (kind === 's') { m.castShadow = true; m.receiveShadow = true; }
    if (kind === 'd') { m.receiveShadow = true; DECOR_EXTRA.push({ o: m, lvl: 1 }); } // süsler: Düşük kalitede gizli
    return m;
  }
}
// iki yana eğimli çatı: mahya x ekseninde (z = cz), saçaklar z = cz ± run'da eaveY yüksekliğinde
function gableRoof(k, { x1, x2, cz = 0, run, eaveY, rise, th = 0.18, roof, snow, snowTh = 0.12, snowFrom = 0, shingle = null }) {
  const L = Math.hypot(run, rise), a = Math.atan2(rise, run), W = x2 - x1, cx = (x1 + x2) / 2;
  for (const s of [1, -1]) {
    const nY = Math.cos(a), nZ = s * Math.sin(a), at = (f, off) => [cz + s * run * (1 - f) + nZ * off, eaveY + rise * f + nY * off];
    { const [z, y] = at(0.5, th / 2); k.box(roof, W, th, L, cx, y, z, s * a); }
    if (shingle != null) for (let f = 0.04; f < snowFrom; f += 0.055) { const [z, y] = at(f, th + 0.012); k.box(shingle, W, 0.025, 0.09, cx, y, z, s * a); } // kiremit sıraları
    if (snow != null) { const fc = (snowFrom + 1) / 2, [z, y] = at(fc, th + snowTh / 2 + 0.01); k.box(snow, W - 0.12, snowTh, L * (1 - snowFrom) - 0.15, cx, y, z, s * a); }
  }
  if (snow != null) k.box(snow, W - 0.1, 0.16, 0.34, cx, eaveY + rise + th + 0.05, cz); // mahyada kar
}
// ampul dizisi noktaları (sarkarak)
function line(pts, x1, y1, z1, x2, y2, z2, step = 0.45, sag = 0.06) {
  const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1, z2 - z1) / step));
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - Math.sin((t * n % 4) / 4 * PI) * sag, z1 + (z2 - z1) * t]); }
}
const BULB = new THREE.IcosahedronGeometry(0.06, 0), BULB_FAR = new THREE.OctahedronGeometry(0.075, 0); // az üçgen (küre 48, bu 20 / 8)
const bulbSets = [];
function bulbs(pts, { lvl = 1, far = false, register = true } = {}) {
  const im = new THREE.InstancedMesh(far ? BULB_FAR : BULB, new THREE.MeshBasicMaterial({ toneMapped: false }), pts.length);
  const mx = new THREE.Matrix4(), base = pts.map((_, i) => new THREE.Color(LCOL[i % LCOL.length]));
  pts.forEach((p, i) => { im.setMatrixAt(i, mx.makeTranslation(...p)); im.setColorAt(i, base[i]); });
  im.computeBoundingSphere();
  if (register) { bulbSets.push({ im, base }); DECOR_EXTRA.push({ o: im, lvl }); }
  return im;
}
// yumuşak parıltı (gerçek ışık yerine)
let _radial = null;
const radial = () => _radial ||= (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
})();
const additive = (color, opacity) => ({ map: radial(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity });

// ---- tabelalar: hepsi tek dokuda (tek çizim)
const SIGNS = [
  ['☕ Sıcak Kahve  ·  🍪 Tatlılar', '#7a1c1c', '#ffe9c2'],
  ['🌲 Ağaç Ev', '#3b2416', '#ffe3b3'],
  ['🚌 Lunapark Otobüsü', '#1d3557', '#ffffff'],
  ['🎡 LUNAPARK 🎢', '#5a189a', '#ffe66d'],
  ['LUNAPARK', '#111111', '#ffb703'],
  ['🎄 Yılbaşı Ekspresi', '#c81d25', '#fff3d6'],
  ['🔥 Çardak', '#2d4a2b', '#f4f8ff'],
];
let _atlas = null;
function atlasMat() {
  if (_atlas) return _atlas;
  const W = 1024, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H * 8; const g = cv.getContext('2d');
  SIGNS.forEach(([text, bg, fg], i) => {
    const y = i * H; g.fillStyle = bg; g.fillRect(0, y, W, H);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, y + 8, W - 16, H - 16);
    g.fillStyle = fg; g.font = 'bold 66px "Segoe UI", "Segoe UI Emoji", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, W / 2, y + H / 2 + 3, W - 40);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_atlas = new THREE.MeshBasicMaterial({ map: t }));
}
// tabela levhası: i. satır, w×h boyutunda; iki yüzlü değil (önü +z)
function signGeo(i, w, h, x, y, z, ry = 0) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, v0 = 1 - (i + 1) / 8, v1 = 1 - i / 8;
  for (let j = 0; j < uv.count; j++) uv.setY(j, v0 + uv.getY(j) * (v1 - v0));
  g.applyMatrix4(mtx(x, y, z, 0, ry)); return g;
}

// ===================================================================== oturma yerleri (yerel: önü +z)
function benchParts(k, wood = 0x8a5a33, legC = 0x2a2a2a, w = 1.6) {
  for (const sx of [-w / 2 + 0.1, w / 2 - 0.1]) {
    k.box(legC, 0.06, 0.45, 0.06, sx, 0.225, 0.17); k.box(legC, 0.06, 0.92, 0.06, sx, 0.46, -0.2, -0.12);
    k.box(legC, 0.06, 0.05, 0.46, sx, 0.43, -0.01); k.box(legC, 0.06, 0.05, 0.36, sx, 0.66, 0.02);
  }
  for (let i = 0; i < 4; i++) k.box(wood, w, 0.045, 0.09, 0, 0.47, -0.15 + i * 0.105);
  for (let i = 0; i < 3; i++) k.box(wood, w, 0.09, 0.035, 0, 0.63 + i * 0.12, -0.21 - i * 0.015, -0.12);
}
function chairParts(k, c) { // tahta bahçe koltuğu
  for (const sx of [-0.3, 0.3]) {
    k.box(c, 0.07, 0.42, 0.07, sx, 0.21, 0.22); k.box(c, 0.07, 0.6, 0.07, sx, 0.3, -0.2);
    k.box(c, 0.1, 0.04, 0.62, sx * 1.12, 0.62, 0.0);                                       // kolçak
    k.box(c, 0.06, 0.2, 0.06, sx * 1.12, 0.52, 0.25);
  }
  for (let i = 0; i < 5; i++) k.box(c, 0.62, 0.04, 0.09, 0, 0.43, -0.2 + i * 0.105);         // oturak
  for (let i = -2; i <= 2; i++) k.box(c, 0.1, 0.62, 0.035, i * 0.13, 0.78, -0.3, -0.25);   // arkalık
  k.box(c, 0.66, 0.06, 0.05, 0, 1.06, -0.37, -0.25);
}
function toiletParts(k) { // klozet: önü +z, rezervuar arkada (en yüksek taraf: oturma yönünü anim.js buradan bulur)
  const W = 0xf7f7f4, chrome = 0xc0c6cc;
  k.add('s', new THREE.CylinderGeometry(0.15, 0.19, 0.36, 14), W, 0, 0.18, 0.02);            // ayak
  k.add('s', new THREE.CylinderGeometry(0.21, 0.17, 0.08, 16), W, 0, 0.38, 0.06, 0, 0, 0, [1, 1, 1.3]); // hazne
  k.add('s', new THREE.TorusGeometry(0.17, 0.035, 6, 18), W, 0, 0.43, 0.06, PI / 2, 0, 0, [1, 1.3, 1]); // oturak halkası
  k.box(W, 0.36, 0.03, 0.42, 0, 0.62, -0.19, -1.35);                                           // açık kapak
  k.box(W, 0.42, 0.42, 0.18, 0, 0.66, -0.27); k.box(W, 0.46, 0.05, 0.22, 0, 0.895, -0.27);     // rezervuar
  k.cyl(chrome, 0.03, 0.02, 0, 0.93, -0.27);                                                   // sifon düğmesi
  k.box(0xcfd8dc, 0.03, 0.03, 0.12, 0.19, 0.84, -0.17);                                        // kol
}

// ===================================================================== 🚌 otobüs (B4 lunaparkta da kullanır)
// Yerel: önü +x, boyu x ekseninde ~9 m, genişliği 2.5 m, tabanı y 0. Kapılar sol yanda (-z).
export function makeBus() {
  const k = new Kit(), RED = 0xc81d25, CREAM = 0xf6ead0, BLACK = 0x1b1b1b, GREY = 0x9aa3ab, SNOW = 0xf4f8ff, GREEN = 0x1d6b3a;
  const L = 9, Wd = 2.5;
  k.box(RED, L, 1.05, Wd, 0, 1.08, 0); k.box(CREAM, L, 1.25, Wd - 0.02, 0, 2.23, 0);          // gövde: alt kırmızı, üst krem
  k.box(RED, L + 0.02, 0.12, Wd + 0.02, 0, 1.6, 0);                                            // ayırıcı şerit
  k.box(CREAM, L - 0.1, 0.14, Wd - 0.1, 0, 2.92, 0); k.box(SNOW, L - 0.4, 0.14, Wd - 0.3, 0, 3.05, 0); // tavan + kar
  for (const x of [-2.9, 2.9]) for (const z of [-1.2, 1.2]) {                                   // tekerlekler
    k.cyl(BLACK, 0.46, 0.3, x, 0.46, z, PI / 2); k.cyl(GREY, 0.22, 0.32, x, 0.46, z, PI / 2);
    k.box(BLACK, 1.2, 0.08, 0.18, x, 0.98, z > 0 ? 1.27 : -1.27);                              // çamurluk
  }
  k.box(BLACK, 0.18, 0.3, Wd + 0.06, L / 2 + 0.05, 0.62, 0); k.box(BLACK, 0.18, 0.3, Wd + 0.06, -L / 2 - 0.05, 0.62, 0); // tamponlar
  k.box(0x333333, 0.06, 0.38, 1.1, L / 2 + 0.01, 1.05, 0);                                      // ızgara
  // pencereler (içi sıcak ışık), ön cam, arka cam, kapı
  for (const z of [-Wd / 2 - 0.005, Wd / 2 + 0.005])
    for (let x = -3.9; x < 2.9; x += 1.05) k.box(0xffd58a, 0.9, 0.72, 0.02, x + 0.45, 2.2, z, 0, 0, 0, 'l');
  k.box(0xbfe3ff, 0.02, 0.9, Wd - 0.3, L / 2 + 0.005, 2.15, 0, 0, 0, 0, 'l');
  k.box(0xffd58a, 0.02, 0.6, Wd - 0.5, -L / 2 - 0.005, 2.25, 0, 0, 0, 0, 'l');
  k.box(0x2b3a44, 0.95, 2.1, 0.02, 3.65, 1.62, -Wd / 2 - 0.005); k.box(0xffe2a8, 0.8, 1.9, 0.01, 3.65, 1.62, -Wd / 2 - 0.021, 0, 0, 0, 'l'); // kapı (ışıklı cam)
  for (const z of [-0.95, 0.95]) {
    k.box(0xfff6d8, 0.04, 0.22, 0.32, L / 2 + 0.06, 0.95, z, 0, 0, 0, 'l');                    // farlar
    k.box(0xff2a2a, 0.04, 0.3, 0.2, -L / 2 - 0.06, 1.0, z, 0, 0, 0, 'l');                      // stop lambaları
  }
  // çelenk (ön ızgarada), tavan kenarında yeşil sarma ve fiyonklar
  k.add('s', new THREE.TorusGeometry(0.32, 0.09, 6, 16), GREEN, L / 2 + 0.12, 1.45, 0, 0, PI / 2);
  k.box(RED, 0.04, 0.16, 0.22, L / 2 + 0.2, 1.2, 0);
  for (const z of [-Wd / 2, Wd / 2]) {
    k.box(GREEN, L - 0.2, 0.12, 0.12, 0, 2.9, z);
    for (let x = -4; x <= 4; x += 2) k.box(RED, 0.18, 0.16, 0.06, x, 2.82, z * 1.03);
  }
  const g = new THREE.Group(); g.name = 'Bus';
  g.add(k.mesh('s'), k.mesh('l'));
  const sg = mergeGeometries([signGeo(4, 1.9, 0.3, L / 2 + 0.02, 2.75, 0, PI / 2),                 // ön tabela: LUNAPARK
    signGeo(5, 3.6, 0.45, -0.3, 1.32, Wd / 2 + 0.02), signGeo(5, 3.6, 0.45, -0.3, 1.32, -Wd / 2 - 0.02, PI)]);
  g.add(new THREE.Mesh(sg, atlasMat()));
  const pts = []; for (const z of [-Wd / 2 - 0.03, Wd / 2 + 0.03]) line(pts, -L / 2 + 0.1, 3.0, z, L / 2 - 0.1, 3.0, z, 0.45, 0.05);
  g.add(bulbs(pts, { register: false }));
  return g;
}

// ===================================================================== kurulum
export function addYard2({ scene, camera, colliders, solidProps, propLoads, WALL_TOP, getMe, inHouseP }) {
  const n0 = scene.children.length, c0 = colliders.length;
  const block = (x1, z1, x2, z2, top = WALL_TOP) => colliders.push([x1, z1, x2, z2, top]);
  const post = (x, z, r = 0.12) => block(x - r, z - r, x + r, z + r);
  const root = new THREE.Group(); root.name = 'Yard2Root'; scene.add(root); OUTDOOR.push(root); // bahçe dışındayken gizlenir (quality.js)
  const add = (...o) => { for (const m of o) if (m) root.add(m); };
  function seat(name, fill, x, z, ry, y = 0) { // oturma yeri: sahnenin doğrudan çocuğu, adı + userData.box (anim.js bulur)
    const k = new Kit(); fill(k); const o = new THREE.Group(); o.add(k.mesh('s'));
    o.name = name; o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o), col = [b.min.x + 0.03, b.min.z + 0.03, b.max.x - 0.03, b.max.z - 0.03, b.max.y];
    o.userData.box = b; colliders.push(col); solidProps.push({ o, box: b, col }); return o;
  }
  const signs = [], yardPts = [], kits = {}; // alan başına ayrı kit (Pergola, TreeHouse, Stop, Road): ekranda olmayan alan çizilmez
  const WOOD = 0x8a5a33, DARK = 0x5b3a1e, LOG = 0x6e4526, SNOW = 0xf4f8ff, GREEN = 0x1f6b3a, GREEN2 = 0x2e8b4a, RED = 0xc81d25, GOLD = 0xe8b84a, STONE = 0x7b7f86;

  // ------------------------------------------------------------- 🏠 ÇATI (ev içindeyken gizlenir)
  const roof = new THREE.Group(); roof.name = 'HouseRoof';
  {
    const k = new Kit(), X = 10.8, Z = 7.8, EAVE = 2.6, RISE = 3.4, WALLC = 0xefe3cf, SHINGLE = 0x7a2a22, TRIM = 0x4a2c18, BRICK = 0x8b3a2b;
    gableRoof(k, { x1: -X, x2: X, run: Z, eaveY: EAVE, rise: RISE, th: 0.22, roof: SHINGLE, snow: SNOW, snowTh: 0.14, snowFrom: 0.42, shingle: 0x5e1f19 });
    // çatı pencereleri (içi ışıklı), önde iki arkada bir
    const yAt = z => EAVE + RISE * (Z - Math.abs(z)) / Z;
    const dormer = (x, side) => k.at(x, 0, 0, side > 0 ? 0 : PI, () => {
      const zf = 4.5, zb = 2.4, y0 = yAt(zf) - 0.25, y1 = yAt(zb) + 0.35;
      k.box(WALLC, 1.7, y1 - y0, zf - zb, 0, (y0 + y1) / 2, (zf + zb) / 2);
      k.box(0xffd58a, 0.85, 0.7, 0.02, 0, y0 + 0.88, zf + 0.012, 0, 0, 0, 'l');
      k.box(TRIM, 0.95, 0.07, 0.05, 0, y0 + 0.88, zf + 0.03); k.box(TRIM, 0.07, 0.8, 0.05, 0, y0 + 0.88, zf + 0.03);
      k.box(TRIM, 1.05, 0.08, 0.08, 0, y0 + 0.5, zf + 0.05);
      k.add('s', new THREE.TorusGeometry(0.14, 0.045, 5, 12), GREEN, 0, y1 - 0.12, zf + 0.04);
      k.at(0, 0, (zf + zb) / 2 + 0.1, PI / 2, () => gableRoof(k, { x1: -(zf - zb) / 2 - 0.25, x2: (zf - zb) / 2 + 0.25, run: 1.05, eaveY: y1, rise: 0.6, th: 0.1, roof: SHINGLE, snow: SNOW, snowTh: 0.1 }));
      const tri = new THREE.Shape(); tri.moveTo(-0.85, 0); tri.lineTo(0.85, 0); tri.lineTo(0, 0.6); tri.closePath();
      k.add('s', new THREE.ExtrudeGeometry(tri, { depth: 0.05, bevelEnabled: false }), WALLC, 0, y1, zf - 0.05);
    });
    dormer(-5.5, 1); dormer(5.5, 1); dormer(3, -1);
    // alınlıklar (doğu ve batı uçları) + süs
    const tri = new THREE.Shape(); tri.moveTo(-7.2, 2.8); tri.lineTo(7.2, 2.8); tri.lineTo(0, 5.9); tri.closePath();
    const triG = new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false });
    for (const s of [-1, 1]) {
      k.add('s', triG, WALLC, s * 10.2 - (s > 0 ? 0.2 : 0), 0, 0, 0, PI / 2);
      k.box(TRIM, 0.08, 0.12, 14.6, s * 10.33, 2.86, 0);
      k.box(TRIM, 0.08, 2.6, 0.12, s * 10.33, 4.1, 0);
      k.add('l', new THREE.CircleGeometry(0.42, 20), 0xffd58a, s * 10.34, 4.55, 0, 0, s * PI / 2);   // yuvarlak pencere
      k.add('s', new THREE.TorusGeometry(0.45, 0.05, 6, 20), TRIM, s * 10.35, 4.55, 0, 0, s * PI / 2);
    }
    // baca (şöminenin üstü) + kar
    k.box(BRICK, 0.9, 3.3, 0.9, -3, 4.75, -6.0); k.box(0x3a3a3a, 1.05, 0.14, 1.05, -3, 6.45, -6.0); k.box(SNOW, 0.95, 0.12, 0.95, -3, 6.57, -6.0);
    // saçak buzları, sarma kemerler ve fiyonklar: süs (Düşük kalitede gizli)
    k.deco = true;
    for (const z of [-Z - 0.02, Z + 0.02]) for (let x = -X + 0.2; x < X; x += 0.42) {
      const h = 0.12 + ((x * 13.7) % 1 + 1) % 1 * 0.26; k.cone(0xdff3ff, 0.035, h, x, EAVE - 0.04 - h / 2, z, PI);
    }
    // ön ve arka saçakta yeşil sarma kemerler, kırmızı fiyonklar
    const arcG = new THREE.TorusGeometry(0.6, 0.07, 5, 10, PI);
    for (const z of [-Z - 0.06, Z + 0.06]) for (let x = -X + 0.6; x <= X - 0.5; x += 1.2) {
      k.add('s', arcG, GREEN, x, EAVE + 0.05, z, 0, 0, PI, [1, 0.45, 1]);
      k.box(RED, 0.2, 0.14, 0.06, x + 0.6, EAVE + 0.02, z);
    }
    k.deco = false;
    // mahyada parlayan yıldız
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.28 : 0.62, a = i / 10 * PI * 2; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
    const starG = new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: false });
    k.add('l', starG, 0xffd84d, 0, 6.95, -0.06);
    for (const m of [k.mesh('s'), k.mesh('l'), k.mesh('d')]) if (m) roof.add(m);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial(additive(0xffd27a, 0.7))); halo.scale.set(3, 3, 1); halo.position.set(0, 7.0, 0); roof.add(halo);
    const pts = [];
    for (const z of [-Z - 0.05, Z + 0.05]) line(pts, -X, EAVE - 0.05, z, X, EAVE - 0.05, z, 0.4, 0.08);
    line(pts, -X, EAVE + RISE + 0.45, 0, X, EAVE + RISE + 0.45, 0, 0.45, 0);
    { const f = 0.42, a2 = Math.atan2(RISE, Z), off = 0.22 + 0.16; for (const s of [1, -1]) line(pts, -X + 0.2, EAVE + RISE * f + Math.cos(a2) * off, s * (Z * (1 - f) + Math.sin(a2) * off), X - 0.2, EAVE + RISE * f + Math.cos(a2) * off, s * (Z * (1 - f) + Math.sin(a2) * off), 0.45, 0.1); } // kar sınırında
    for (const x of [-X - 0.02, X + 0.02]) for (const s of [-1, 1]) line(pts, x, EAVE + 0.05, s * Z, x, EAVE + RISE + 0.2, 0, 0.4, 0);
    roof.add(bulbs(pts));
    roof.traverse(o => { o.castShadow = false; });
    add(roof);
  }

  // ------------------------------------------------------------- 🔥 ÇARDAK (batı, merkez -22, 0)
  {
    const k = new Kit(); kits.Pergola = k; const CX = -22, X1 = -25.3, X2 = -18.7, Z1 = -2.8, Z2 = 2.8;
    k.box(0x9a6b42, 7.0, 0.04, 6.0, CX, 0.0, 0);                                                // döşeme (üstü 0.02)
    for (let x = X1 + 0.35; x < X2; x += 0.7) k.box(0x7f5634, 0.03, 0.045, 5.9, x, 0.002, 0);    // tahta aralıkları
    for (const x of [X1, X2]) for (const z of [Z1, Z2]) {
      k.box(DARK, 0.2, 2.75, 0.2, x, 1.375, z); post(x, z);
      k.deco = true; for (let i = 0; i < 7; i++) { const a = i * 1.9, y = 0.3 + i * 0.34; k.add('s', ICO, i % 2 ? GREEN : GREEN2, x + Math.cos(a) * 0.13, y, z + Math.sin(a) * 0.13, a, a, 0, 0.13); } // sarmaşık
      k.ball(RED, 0.05, x + 0.15, 1.2, z + 0.1); k.deco = false;
    }
    for (const z of [Z1, Z2]) k.box(DARK, 6.9, 0.2, 0.2, CX, 2.8, z);                            // kirişler
    for (const x of [X1, X2]) k.box(DARK, 0.2, 0.2, 5.9, x, 2.8, 0);
    for (let x = X1; x <= X2 + 0.01; x += 0.66) k.box(WOOD, 0.1, 0.12, 6.6, x, 2.96, 0);           // mertekler
    gableRoof(k, { x1: -25.8, x2: -18.2, run: 3.4, eaveY: 3.0, rise: 0.9, th: 0.12, roof: DARK, snow: SNOW, snowTh: 0.2 });
    // saçakta çam dalı saçağı (yeşillik) ve kardan kenar
    k.deco = true;
    for (const z of [-3.45, 3.45]) for (let x = -25.7; x <= -18.3; x += 0.32)
      k.cone((x * 10 | 0) % 2 ? GREEN : GREEN2, 0.16, 0.42, x, 2.9, z, z > 0 ? -1.2 : 1.2);
    // kirişlerden sarkan çam sarmaları
    const arcG = new THREE.TorusGeometry(0.55, 0.08, 5, 10, PI);
    for (const z of [Z1, Z2]) for (let x = X1 + 0.55; x < X2; x += 1.1) { k.add('s', arcG, GREEN, x, 2.72, z, 0, 0, PI, [1, 0.5, 1]); k.ball(RED, 0.07, x + 0.55, 2.68, z); }
    for (const x of [X1, X2]) for (let z = Z1 + 0.55; z < Z2; z += 1.1) k.add('s', arcG, GREEN, x, 2.72, z, 0, PI / 2, PI, [1, 0.5, 1]);
    k.deco = false;
    // köşelerde fener
    for (const x of [X1 + 0.3, X2 - 0.3]) for (const z of [Z1 + 0.3, Z2 - 0.3]) {
      k.box(0x222222, 0.02, 0.3, 0.02, x, 2.55, z); k.box(0x222222, 0.2, 0.04, 0.2, x, 2.38, z); k.box(0xffcf7a, 0.15, 0.22, 0.15, x, 2.25, z, 0, 0, 0, 'l');
    }
    // ateş çukuru: taş halka ve odunlar
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; k.add('s', ICO, i % 3 ? STONE : 0x666a70, CX + Math.cos(a) * 0.58, 0.1, Math.sin(a) * 0.58, a, a * 2, 0, [0.17, 0.13, 0.17]); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; k.cyl(LOG, 0.06, 0.8, CX + Math.cos(a) * 0.15, 0.25, Math.sin(a) * 0.15, 0.5 * Math.sin(a), 0, -0.5 * Math.cos(a)); }
    k.add('l', DISC, 0xff5a1a, CX, 0.05, 0, 0, 0, 0, [0.42, 0.02, 0.42]);                           // kor
    block(CX - 0.72, -0.72, CX + 0.72, 0.72);
    // kafe standı: tezgâh, arka raf, tente
    const SX = -25.0;
    k.box(0x6b3a1e, 0.8, 0.96, 4.0, SX, 0.48, 0);                                                 // gövde
    for (let z = -1.9; z <= 1.9; z += 0.38) k.box((Math.round(z / 0.38) & 1) ? 0xffffff : RED, 0.02, 0.8, 0.38, SX + 0.41, 0.5, z); // şeker kamışı çizgili ön yüz
    k.box(0x3b2314, 0.92, 0.06, 4.12, SX, 0.99, 0);                                              // tezgâh üstü (1.02)
    k.box(0x5b3a1e, 0.22, 2.2, 3.8, -25.42, 1.1, 0);                                             // arka raf
    for (const y of [1.3, 1.75]) {
      k.box(0x3b2314, 0.3, 0.04, 3.8, -25.32, y, 0);
      for (let z = -1.6; z <= 1.6; z += 0.4) {
        const c = [0xffffff, 0xd9a066, 0xc81d25, 0x7b4a2a][Math.round(z * 2.5 + y * 7) & 3];
        k.add('s', new THREE.CylinderGeometry(0.06, 0.05, 0.13, 10), c, -25.3, y + 0.085, z);
      }
    }
    k.cyl(0xb0b7bf, 0.16, 0.45, SX, 1.25, -1.75); k.cyl(0x333333, 0.17, 0.05, SX, 1.5, -1.75);   // kahve semaveri
    k.add('s', new THREE.CylinderGeometry(0.14, 0.12, 0.3, 14), 0xd8ecff, SX, 1.17, 1.75); k.ball(0xc58b4a, 0.05, SX, 1.12, 1.75, 's', [0.09, 0.03, 0.09]); // kurabiye kavanozu
    for (let z = -1.9; z < 2.0; z += 0.42) k.box((Math.round(z / 0.42) & 1) ? 0xffffff : RED, 1.2, 0.03, 0.42, -24.95, 2.32, z + 0.21, 0, 0, -0.2); // tente
    k.box(RED, 0.03, 0.16, 4.2, -24.36, 2.12, 0);
    block(-25.55, -2.06, -24.58, 2.06);
    signs.push(signGeo(0, 2.6, 0.32, -24.33, 2.47, 0, PI / 2));                                   // tabela (doğuya, eve bakar)
    signs.push(signGeo(6, 1.6, 0.36, -18.55, 3.3, 0, PI / 2));                                   // çardak tabelası (doğu alın)
    k.add('s', new THREE.ExtrudeGeometry((() => { const t = new THREE.Shape(); t.moveTo(-3.4, 0); t.lineTo(3.4, 0); t.lineTo(0, 0.9); t.closePath(); return t; })(), { depth: 0.06, bevelEnabled: false }), DARK, -18.66, 3.0, 0, 0, PI / 2); // doğu alınlığı
    // ampuller: saçaklar ve kirişler
    for (const z of [-3.42, 3.42]) line(yardPts, -25.75, 2.95, z, -18.25, 2.95, z, 0.4, 0.07);
    for (const z of [Z1, Z2]) line(yardPts, X1, 2.66, z, X2, 2.66, z, 0.45, 0.12);
    // ateş: titreyen alevler + hale + yerde ışık havuzu (gerçek ışık yok)
    const fk = new Kit();
    fk.cone(0xff5a00, 0.3, 0.85, 0, 0.42, 0, 0, 0, 0, 'l'); fk.cone(0xffa31a, 0.2, 0.65, 0.05, 0.36, 0.04, 0, 0, 0, 'l');
    fk.cone(0xffe066, 0.11, 0.42, -0.03, 0.25, -0.02, 0, 0, 0, 'l');
    for (let i = 0; i < 4; i++) { const a = i * 1.6; fk.cone(0xff7a00, 0.1, 0.4, Math.cos(a) * 0.18, 0.22, Math.sin(a) * 0.18, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3, 'l'); }
    const flame = fk.mesh('l', new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.position.set(CX, 0.08, 0); flame.name = 'PergolaFire';
    const fHalo = new THREE.Sprite(new THREE.SpriteMaterial(additive(0xff9a3c, 0.85))); fHalo.scale.set(2.6, 2.6, 1); fHalo.position.set(CX, 0.75, 0);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(additive(0xff8a30, 0.5)));
    pool.rotation.x = -PI / 2; pool.scale.set(7, 7, 1); pool.position.set(CX, 0.035, 0);
    add(flame, fHalo, pool);
    addYard2.fire = { flame, fHalo, pool };
    // oturma yerleri (adlarında Bench / Chair: anim.js kendiliğinden bulur)
    // banklar ikişer kısa parça: her parçada bir kişi oturur (çardakta 4 bank + 2 koltuk = 6 kişi)
    for (const [n, dx] of [['1', -0.46], ['2', 0.46]]) {
      seat('Bench_Pergola_N' + n, k2 => benchParts(k2, WOOD, 0x2a2a2a, 0.88), CX + dx, -2.2, 0);
      seat('Bench_Pergola_S' + n, k2 => benchParts(k2, WOOD, 0x2a2a2a, 0.88), CX - dx, 2.2, PI);
    }
    // tezgâhta ürünler (B1'in modelleri, tek çizim) ve alma noktaları (yerde, tezgâhın önünden E ile)
    const fg = [];
    for (const sp of SPOTS.pergolaStand) {
      k.add('s', DISC, 0xffffff, sp.x, 1.026, sp.z, 0, 0, 0, [0.15, 0.012, 0.15]);              // tabak
      const fm = makeFood(sp.item); if (fm) fg.push((fm.geometry.index ? fm.geometry.toNonIndexed() : fm.geometry.clone()).applyMatrix4(mtx(sp.x, 1.034, sp.z, 0, sp.ry, 0, 1.4)));
      registerFoodSpot({ x: -24.4, z: sp.z, y: 0, item: sp.item, zone: 'gazebo', r: 1.2 }); // alma noktası tezgâhın ön kenarı: arkadan alınmaz
    }
    const fgeo = fg.length && mergeGeometries(fg);
    if (fgeo) { const fm = makeFood(SPOTS.pergolaStand[0].item); const food = new THREE.Mesh(fgeo, fm.material); food.name = 'GazeboFood'; food.castShadow = true; add(food); }
    seat('Chair_Pergola_1', k2 => chairParts(k2, 0xa3262a), -19.45, -1.3, -PI / 2);
    seat('Chair_Pergola_2', k2 => chairParts(k2, 0x2f6b3a), -19.45, 1.3, -PI / 2);
  }

  // ------------------------------------------------------------- 🌲 AĞAÇ EV (doğu-kuzey)
  {
    const k = new Kit(); kits.TreeHouse = k; const PX1 = 20.8, PX2 = 25.2, PZ1 = -9.4, PZ2 = -5.0, FY = 2.8;
    // alt kat: kütük çit (platformun altı kapalı)
    const logG = new THREE.CylinderGeometry(0.12, 0.12, 2.7, 7);
    const ring = (x1, z1, x2, z2) => { const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / 0.24); for (let i = 0; i <= n; i++) k.add('s', logG, i % 2 ? LOG : 0x7a5030, x1 + (x2 - x1) * i / n, 1.35, z1 + (z2 - z1) * i / n); };
    ring(PX1 + 0.1, PZ1 + 0.1, PX2 - 0.1, PZ1 + 0.1); ring(PX2 - 0.1, PZ1 + 0.1, PX2 - 0.1, PZ2 - 0.1);
    ring(PX2 - 0.1, PZ2 - 0.1, PX1 + 0.1, PZ2 - 0.1); ring(PX1 + 0.1, PZ2 - 0.1, PX1 + 0.1, PZ1 + 0.1);
    k.box(0x3b2314, 0.8, 1.6, 0.06, 23.8, 0.8, PZ2 + 0.04); k.ball(GOLD, 0.04, 24.1, 0.85, PZ2 + 0.09);           // kilitli küçük kapı
    k.box(0x222222, 0.14, 0.2, 0.14, 23.8, 1.85, PZ2 + 0.12); k.box(0xffcf7a, 0.1, 0.14, 0.1, 23.8, 1.85, PZ2 + 0.12, 0, 0, 0, 'l');
    // platform
    k.box(0x9a6b42, PX2 - PX1 + 0.2, 0.2, PZ2 - PZ1 + 0.2, (PX1 + PX2) / 2, FY - 0.1, (PZ1 + PZ2) / 2);
    for (let x = PX1 + 0.25; x < PX2; x += 0.5) k.box(0x7f5634, 0.03, 0.01, PZ2 - PZ1, x, FY + 0.003, (PZ1 + PZ2) / 2);
    block(PX1, PZ1, PX2, PZ2, FY);
    // korkuluklar (merdiven ağzı açık: güney kenarda x 20.8..22.3)
    const rail = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 0.55)), ry = Math.atan2(x2 - x1, z2 - z1);
      for (let i = 0; i <= n; i++) k.box(DARK, 0.08, 1.0, 0.08, x1 + (x2 - x1) * i / n, FY + 0.5, z1 + (z2 - z1) * i / n);
      k.box(WOOD, 0.1, 0.08, len + 0.08, (x1 + x2) / 2, FY + 1.0, (z1 + z2) / 2, 0, ry); k.box(WOOD, 0.05, 0.05, len, (x1 + x2) / 2, FY + 0.55, (z1 + z2) / 2, 0, ry);
      k.box(SNOW, 0.1, 0.04, len, (x1 + x2) / 2, FY + 1.06, (z1 + z2) / 2, 0, ry);
      line(yardPts, x1, FY + 1.1, z1, x2, FY + 1.1, z2, 0.42, 0.05);
      const r = 0.05, [a1, a2] = [Math.min(x1, x2) - r, Math.max(x1, x2) + r], [b1, b2] = [Math.min(z1, z2) - r, Math.max(z1, z2) + r];
      block(a1, b1, a2, b2);
    };
    rail(PX1 + 0.04, PZ1 + 0.04, PX1 + 0.04, PZ2 - 0.04); rail(PX2 - 0.04, PZ1 + 0.04, PX2 - 0.04, PZ2 - 0.04);
    rail(PX1 + 0.04, PZ1 + 0.04, PX2 - 0.04, PZ1 + 0.04); rail(22.36, PZ2 - 0.04, PX2 - 0.04, PZ2 - 0.04);
    // balkon korkuluğunda çam sarması
    const arcG = new THREE.TorusGeometry(0.5, 0.07, 5, 10, PI);
    k.deco = true; for (let x = 22.5; x < 25.0; x += 1.0) { k.add('s', arcG, GREEN, x, FY + 0.98, PZ2 + 0.02, 0, 0, PI, [1, 0.45, 1]); k.box(RED, 0.18, 0.13, 0.05, x + 0.5, FY + 0.95, PZ2 + 0.05); } k.deco = false;
    // merdiven: güneyden kuzeye 15 basamak (her biri 0.187 m: yürüyerek çıkılır)
    const SX1 = 20.92, SX2 = 22.3, N = 15, T = 4.0 / N, Z0 = -1.0; // 1.4 m geniş
    for (let i = 0; i < N; i++) {
      const top = (i + 1) * FY / N, za = Z0 - (i + 1) * T, zb = Z0 - i * T;
      k.box(i % 2 ? 0x8a5a33 : 0x7a4e2c, SX2 - SX1, top, T, (SX1 + SX2) / 2, top / 2, (za + zb) / 2);
      k.box(SNOW, SX2 - SX1 - 0.1, 0.02, T * 0.5, (SX1 + SX2) / 2, top + 0.01, za + T * 0.3);
      colliders.push([SX1, za, SX2, zb, top]);
    }
    for (const x of [SX1 - 0.04, SX2 + 0.04]) {                                                   // merdiven tırabzanı
      const len = Math.hypot(4.0, FY), a = Math.atan2(FY, 4.0);
      k.box(WOOD, 0.07, 0.07, len, x, FY / 2 + 0.95, Z0 - 2.0, a);
      for (let i = 0; i <= 4; i++) k.box(DARK, 0.06, 0.95, 0.06, x, (i / 4) * FY + 0.47, Z0 - i, 0);
      line(yardPts, x, 1.0, Z0, x, FY + 1.0, Z0 - 4.0, 0.42, 0.04);
      block(x - 0.04, Z0 - 4.0, x + 0.04, Z0);
    }
    // kulübe (içine girilmez)
    const CX1 = 21.2, CX2 = 24.8, CZ1 = PZ1, CZ2 = -7.2, CH = 2.2;
    for (let y = FY + 0.11; y < FY + CH; y += 0.22) k.box((y * 10 | 0) % 2 ? 0x8b5a2b : 0x7d4f25, CX2 - CX1, 0.22, CZ2 - CZ1, (CX1 + CX2) / 2, y, (CZ1 + CZ2) / 2); // yatay kütükler
    gableRoof(k, { x1: CX1 - 0.35, x2: CX2 + 0.35, cz: (CZ1 + CZ2) / 2, run: (CZ2 - CZ1) / 2 + 0.35, eaveY: FY + CH - 0.05, rise: 0.9, th: 0.12, roof: 0x2f4f3a, snow: SNOW });
    const triG = new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-1.1, 0); s.lineTo(1.1, 0); s.lineTo(0, 0.85); s.closePath(); return s; })(), { depth: CX2 - CX1, bevelEnabled: false });
    k.add('s', triG, 0x7d4f25, CX1, FY + CH, (CZ1 + CZ2) / 2, 0, PI / 2);
    k.box(0x3b2314, 0.85, 1.75, 0.05, 23.0, FY + 0.875, CZ2 + 0.03);                              // kapı
    k.add('s', new THREE.TorusGeometry(0.2, 0.06, 6, 14), GREEN, 23.0, FY + 1.35, CZ2 + 0.08); k.box(RED, 0.12, 0.1, 0.04, 23.0, FY + 1.15, CZ2 + 0.1);
    for (const x of [21.9, 24.1]) { k.box(0xffd58a, 0.6, 0.6, 0.02, x, FY + 1.3, CZ2 + 0.02, 0, 0, 0, 'l'); k.box(DARK, 0.66, 0.06, 0.05, x, FY + 1.3, CZ2 + 0.04); k.box(DARK, 0.06, 0.66, 0.05, x, FY + 1.3, CZ2 + 0.04); }
    signs.push(signGeo(1, 1.3, 0.26, 23.0, FY + 1.92, CZ2 + 0.05));
    block(CX1, CZ1, CX2, CZ2);
    line(yardPts, CX1 - 0.35, FY + CH - 0.12, CZ2 + 0.38, CX2 + 0.35, FY + CH - 0.12, CZ2 + 0.38, 0.4, 0.07);
    // büyük süslü ağaç (kulübenin arkasında)
    const TX = 23.0, TZ = -10.5;
    k.add('s', new THREE.CylinderGeometry(0.4, 0.6, 7, 10), 0x5a3a20, TX, 3.5, TZ); block(TX - 0.6, TZ - 0.6, TX + 0.6, TZ + 0.6);
    k.add('s', new THREE.CylinderGeometry(0.1, 0.18, 2.2, 6), 0x5a3a20, TX - 1.0, 4.6, TZ + 0.3, 0, 0, 0.9);
    k.add('s', new THREE.CylinderGeometry(0.1, 0.18, 2.0, 6), 0x5a3a20, TX + 1.0, 5.0, TZ - 0.2, 0, 0, -0.9);
    const LAY = [[6.6, 2.7, 2.6], [8.0, 2.2, 2.4], [9.3, 1.6, 2.2], [10.4, 1.0, 1.8]];
    for (const [y, r, h] of LAY) { k.cone(0x1d5e34, r, h, TX, y + h / 2, TZ); k.cone(SNOW, r * 0.42, h * 0.38, TX, y + h * 0.81, TZ); }
    const tpts = [];
    for (let i = 0; i < 90; i++) { // ağaçta sarmal ampuller ve süs topları
      const t = i / 90, yy = 6.7 + t * 5.2, a = t * PI * 2 * 5.5;
      const layer = LAY.find(([ly, lr, lh]) => yy >= ly && yy <= ly + lh) || LAY[0];
      const rr = Math.max(0.2, layer[1] * (1 - (yy - layer[0]) / layer[2]) + 0.06);
      tpts.push([TX + Math.cos(a) * rr, yy, TZ + Math.sin(a) * rr]);
      if (i % 3 === 0) k.deco = true, k.ball([RED, GOLD, 0x3a86ff, 0xc0c0c0][i % 4], 0.12, TX + Math.cos(a + 1.5) * rr * 0.96, yy - 0.15, TZ + Math.sin(a + 1.5) * rr * 0.96);
    }
    k.deco = false; yardPts.push(...tpts);
    const tStar = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.22 : 0.5, a = i / 10 * PI * 2; tStar[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
    k.add('l', new THREE.ExtrudeGeometry(tStar, { depth: 0.1, bevelEnabled: false }), 0xffd84d, TX, 12.15, TZ - 0.05);
    const tHalo = new THREE.Sprite(new THREE.SpriteMaterial(additive(0xffd27a, 0.6))); tHalo.scale.set(2.4, 2.4, 1); tHalo.position.set(TX, 12.2, TZ); add(tHalo);
    // balkonda klozet (adında Toilet: B1 oturma yeri yapar)
    const T0 = SPOTS.toilet;
    const toilet = seat(T0.name, toiletParts, T0.x, T0.z, T0.ry, FY);
    toilet.userData.spot = T0;
    const PX = T0.x + 0.42, PZ = T0.z - 0.1; // tuvalet kâğıdı standı (klozetten ayrı: oturma noktası klozetin ortasında kalsın)
    k.cyl(0xc0c6cc, 0.015, 0.7, PX, FY + 0.35, PZ); k.cyl(0xc0c6cc, 0.12, 0.02, PX, FY + 0.01, PZ);
    k.add('s', new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12), 0xffffff, PX, FY + 0.62, PZ, 0, 0, PI / 2); block(PX - 0.1, PZ - 0.1, PX + 0.1, PZ + 0.1);
  }

  // ------------------------------------------------------------- 🚏 OTOBÜS DURAĞI, kemerli kapı, yol
  {
    const k = new Kit(), road = new Kit(); kits.Stop = k; kits.Road = road; const IRON = 0x24323c, GLASS = 0x8fb8d8;
    // durak saçağı
    for (const x of [20.05, 23.45]) for (const z of [13.3, 14.3]) k.box(IRON, 0.08, 2.4, 0.08, x, 1.2, z);
    k.box(GLASS, 3.4, 1.8, 0.04, 21.75, 1.25, 14.32); k.box(IRON, 3.45, 0.08, 0.08, 21.75, 0.35, 14.32);
    for (const x of [20.05, 23.45]) k.box(GLASS, 0.04, 1.6, 0.95, x, 1.35, 13.8);
    k.box(0xffe9b0, 0.03, 1.2, 0.7, 23.48, 1.35, 13.8, 0, 0, 0, 'l');                           // ışıklı afiş
    k.box(IRON, 3.7, 0.1, 1.5, 21.75, 2.45, 13.75, -0.06); k.box(SNOW, 3.6, 0.12, 1.4, 21.75, 2.55, 13.78, -0.06);
    block(19.98, 14.26, 23.52, 14.4); block(19.98, 13.3, 20.12, 14.4); block(23.38, 13.3, 23.52, 14.4);
    line(yardPts, 19.95, 2.38, 13.0, 23.55, 2.36, 13.0, 0.4, 0.06);
    signs.push(signGeo(2, 2.2, 0.3, 21.75, 2.25, 13.04, PI));                                     // tabela (bahçeye bakar)
    seat('Bench_BusStop', k2 => benchParts(k2, 0x6d8a9c, IRON), 21.75, 13.95, PI);
    // durak direği
    k.box(IRON, 0.08, 2.6, 0.08, 24.3, 1.3, 13.7); post(24.3, 13.7, 0.08);
    k.add('s', new THREE.CylinderGeometry(0.32, 0.32, 0.05, 20), 0x2a9d8f, 24.3, 2.55, 13.7, PI / 2);
    k.add('l', new THREE.CircleGeometry(0.26, 20), 0xffffff, 24.3, 2.55, 13.67, 0, PI);
    k.box(0xffd23f, 0.12, 0.18, 0.02, 24.3, 2.55, 13.66, 0, 0, 0, 'l');
    // kemerli kapı (çitte, x 25..27)
    for (const x of [24.85, 27.15]) { k.box(0x6b4a2b, 0.24, 3.0, 0.24, x, 1.5, 15); k.ball(SNOW, 0.16, x, 3.08, 15, 's', [0.16, 0.08, 0.16]); post(x, 15, 0.14); }
    k.add('s', new THREE.TorusGeometry(1.15, 0.1, 6, 20, PI), 0x6b4a2b, 26, 3.0, 15);
    k.add('s', new THREE.TorusGeometry(1.15, 0.05, 6, 20, PI), SNOW, 26, 3.08, 15);
    const apts = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI; apts.push([26 + Math.cos(a) * 1.15, 3.0 + Math.sin(a) * 1.15 + 0.12, 14.92]); }
    yardPts.push(...apts);
    signs.push(signGeo(3, 2.0, 0.34, 26, 2.68, 14.86, PI));
    // yol (çitin dışında), orta çizgi ve kar kenarları
    // (yol ayrı parça: çok uzun olduğu için alanlarla birleşirse her yerden görünür sayılırdı)
    road.box(0x2e3238, 120, 0.02, 4.0, 0, 0.005, 19);
    for (let x = -58; x < 58; x += 3) road.box(0xe8c547, 1.4, 0.01, 0.14, x, 0.018, 19);
    for (const z of [16.85, 21.15]) road.box(SNOW, 120, 0.12, 0.35, 0, 0.06, z);
  }

  // ------------------------------------------------------------- park etmiş otobüs
  const bus = makeBus(); const B = SPOTS.bus;
  bus.position.set(B.x, B.y, B.z); bus.rotation.y = B.ry; add(bus);
  bus.children[3] && (bulbSets.push({ im: bus.children[3], base: Array.from({ length: bus.children[3].count }, (_, i) => new THREE.Color(LCOL[i % LCOL.length])) }), DECOR_EXTRA.push({ o: bus.children[3], lvl: 1 }));
  block(B.x - 4.6, B.z - 1.3, B.x + 4.6, B.z + 1.3);

  // ------------------------------------------------------------- 🏘️ KÖY (yolun güneyinde, yalnızca manzara)
  {
    const k = new Kit(), vpts = [];
    const WALLS = [0xf1e3c8, 0xcfe3f2, 0xf3c9c9, 0xcfe8d2, 0xf6e7a8, 0xe9d3f0], ROOFS = [0x7a2a22, 0x2f4f6a, 0x3f6b3a, 0x6a3a6a];
    const HOUSES = [ // x, z, en, derinlik, duvar yüksekliği
      [-46, 27, 6, 5, 3.2], [-33, 26.5, 7, 5.5, 3.6], [-20, 27.5, 5.5, 5, 3.0], [-7, 27, 6.5, 5, 3.4], [7, 26.5, 6, 5.5, 3.2],
      [36, 27, 6, 5, 3.4], [48, 27.5, 5.5, 5, 3.0],
      [-40, 36, 6.5, 5.5, 3.6], [-27, 35.5, 6, 5, 3.2], [-14, 36.5, 5.5, 5, 3.0], [0.5, 35.5, 8, 5, 3.8], [16, 36, 6, 5, 3.2], // ortadaki ev bodrumun taş kutusunu gizler
      [29, 35.5, 7, 5.5, 3.6], [43, 36.5, 6, 5, 3.0],
    ];
    HOUSES.forEach(([x, z, w, d, h], i) => {
      const wc = WALLS[i % WALLS.length], rc = ROOFS[i % ROOFS.length], fz = z - d / 2; // ön yüz kuzeye (yola, bahçeye) bakar
      k.box(wc, w, h, d, x, h / 2, z);
      gableRoof(k, { x1: x - w / 2 - 0.35, x2: x + w / 2 + 0.35, cz: z, run: d / 2 + 0.4, eaveY: h - 0.1, rise: 1.6 + (i % 3) * 0.3, th: 0.16, roof: rc, snow: SNOW, snowTh: 0.16 });
      for (const s of [-1, 1]) { // alınlık
        const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(d / 2, 0); tri.lineTo(0, 1.5 + (i % 3) * 0.3); tri.closePath();
        k.add('s', new THREE.ExtrudeGeometry(tri, { depth: 0.1, bevelEnabled: false }), wc, x + s * w / 2 - (s > 0 ? 0.1 : 0), h - 0.1, z, 0, PI / 2);
      }
      k.box(0x8b3a2b, 0.6, 1.6, 0.6, x + w / 4, h + 1.3, z + 0.6); k.box(SNOW, 0.66, 0.1, 0.66, x + w / 4, h + 2.15, z + 0.6); // baca
      k.box(0x4a2c18, 0.9, 1.9, 0.06, x, 0.95, fz - 0.02);                                             // kapı
      k.add('s', new THREE.TorusGeometry(0.2, 0.06, 5, 12), GREEN, x, 1.55, fz - 0.07);
      for (const wx of [-w / 3, w / 3]) {                                                              // pencereler (sıcak ışık)
        k.box(0xffcf6e, 0.9, 0.9, 0.04, x + wx, h * 0.55, fz - 0.03, 0, 0, 0, 'l');
        k.box(0xffffff, 0.98, 0.06, 0.06, x + wx, h * 0.55, fz - 0.05); k.box(0xffffff, 0.06, 0.98, 0.06, x + wx, h * 0.55, fz - 0.05);
        k.box(0xffcf6e, 0.7, 0.7, 0.04, x + wx, h * 0.55, z + d / 2 + 0.03, 0, 0, 0, 'l');
      }
      k.box(0xffd58a, 0.5, 0.5, 0.04, x, h + 0.55, fz - 0.42, 0, 0, 0, 'l');                         // çatı penceresi
      line(vpts, x - w / 2 - 0.3, h - 0.18, fz - 0.42, x + w / 2 + 0.3, h - 0.18, fz - 0.42, 0.45, 0.08); // saçak ampulleri
      if (i % 2 === 0) { // önünde süslü küçük çam
        const tx = x - w / 2 - 1.2, tz = fz + 0.5;
        k.cyl(0x5a3a20, 0.1, 0.5, tx, 0.25, tz);
        for (const [y, r, hh] of [[0.4, 0.8, 1.2], [1.1, 0.6, 1.0], [1.7, 0.4, 0.8]]) k.cone(0x1d5e34, r, hh, tx, y + hh / 2, tz);
        k.add('l', ICO, 0xffd84d, tx, 2.6, tz, 0, 0, 0, 0.12);
        for (let j = 0; j < 14; j++) { const t = j / 14, a = t * PI * 7; vpts.push([tx + Math.cos(a) * (0.75 - t * 0.55), 0.55 + t * 1.9, tz + Math.sin(a) * (0.75 - t * 0.55)]); }
      }
    });
    for (let x = -50; x <= 50; x += 12.5) { // yol kenarında lambalar
      k.cyl(0x1f2a30, 0.06, 3.2, x, 1.6, 21.7); k.box(0x1f2a30, 0.3, 0.3, 0.3, x, 3.25, 21.7);
      k.box(0xffe2a0, 0.22, 0.28, 0.22, x, 3.05, 21.7, 0, 0, 0, 'l');
    }
    const vs = k.mesh('s'); vs.castShadow = false; const vl = k.mesh('l');
    vs.name = 'Village'; add(vs, vl); DECOR_EXTRA.push({ o: vs, lvl: 1 }, { o: vl, lvl: 1 }); // köy yalnızca manzara: Düşük kalitede gizli
    add(bulbs(vpts, { far: true }));
  }

  // ------------------------------------------------------------- birleşik parçaları sahneye koy
  for (const [n, k] of Object.entries(kits)) { const s = k.mesh('s'), l = k.mesh('l'), d = k.mesh('d'); if (s) s.name = 'Yard2_' + n; if (d) d.name = 'Yard2_' + n + '_Deco'; add(s, l, d); }
  add(new THREE.Mesh(mergeGeometries(signs), atlasMat()));
  add(bulbs(yardPts));

  // ------------------------------------------------------------- her kare: çatıyı gizle, ateşi titret, ampulleri yak/söndür
  const dim = new THREE.Color(), inHouse = p => p.x > -10.4 && p.x < 10.4 && p.z > -7.4 && p.z < 7.4;
  let last = 0, step = 0;
  (function loop(t) {
    requestAnimationFrame(loop);
    let me = null; try { me = getMe?.(); } catch { /* game.js henüz hazır değil */ }
    const camIn = inHouse(camera.position) && camera.position.y < 6.3;
    roof.visible = !(camIn || (me && (inHouseP ? inHouseP(me.pos) : inHouse(me.pos))));
    const s = t / 1000, { flame, fHalo, pool } = addYard2.fire;
    flame.scale.set(1 + Math.sin(s * 7.3) * 0.06, 1 + Math.sin(s * 9.1) * 0.12 + Math.sin(s * 23) * 0.06, 1 + Math.cos(s * 6.7) * 0.06);
    flame.rotation.y = s * 0.8;
    const f = 0.85 + Math.sin(s * 11) * 0.08 + Math.sin(s * 27) * 0.05;
    fHalo.material.opacity = 0.75 * f; pool.material.opacity = 0.45 * f;
    if (t - last > 450) {
      last = t; step++;
      for (const { im, base } of bulbSets) {
        if (!im.visible) continue;
        for (let i = 0; i < base.length; i++) im.setColorAt(i, (i + step) % 3 === 0 ? dim.copy(base[i]).multiplyScalar(0.18) : base[i]);
        im.instanceColor.needsUpdate = true;
      }
    }
  })(0);
  addYard2.objects = scene.children.slice(n0); addYard2.colliders = colliders.slice(c0); // ölçüm ve test için
  return { roof, bus };
}
