// 🍰 Ürünler: kahveler, sıcak içecekler, tatlılar. Alma noktaları (kafe, çardak standı, lunapark) aynı sistemi kullanır.
// Yeme ve içme hareketi kahvedeki kol koduyla (game.js armIK) yapılır; elde tutulan modeller burada.
// Her model tek parça (tek çizim çağrısı): parçalar renkleriyle birlikte tek geometride birleştirilir.
import * as THREE from 'three';

export const ITEMS = {
  tk: { name: 'Türk kahvesi', icon: '☕', drink: true },
  latte: { name: 'Latte', icon: '☕', drink: true },
  amer: { name: 'Americano', icon: '☕', drink: true },
  salep: { name: 'Salep', icon: '🥛', drink: true },
  cikolata: { name: 'Sıcak çikolata', icon: '🍫', drink: true },
  limonata: { name: 'Limonata', icon: '🍋', drink: true },
  baklava: { name: 'Baklava', icon: '🍯' },
  lokum: { name: 'Lokum', icon: '🍬' },
  kurabiye: { name: 'Zencefilli kurabiye', icon: '🍪' },
  pasta: { name: 'Yılbaşı pastası', icon: '🍰' },
  pamuk: { name: 'Pamuk şeker', icon: '🍭' },
  elma: { name: 'Elma şekeri', icon: '🍎' },
};
export const BITE_DUR = 2.0;                       // bir ısırık / yudum (game.js SIP_DUR ile aynı)
export const isFood = k => !!ITEMS[k] && !ITEMS[k].drink;

let D = null;                                       // game.js'ten: send, scene, CAFE
const SPOTS = [];
// Alma noktası ekle. Elin boşken r metre yakınında E = "Baklava al". Sunucuda server.js SHOP_ZONES[zone] doğrulanır.
// Birden fazla ürün verilirse x boyunca 0.5 m arayla dizilmiş sayılır.
export function registerFoodSpot({ x, z, y = 0, items, item, zone = 'cafe', r = 1.1 }) {
  const list = (items || [item]).filter(k => ITEMS[k]);
  const out = list.map((k, i) => ({ x: x + (i - (list.length - 1) / 2) * 0.5, z, y, k, zone, r }));
  SPOTS.push(...out);
  return out;
}

export function initFood(deps) {
  D = deps;
  cafeVitrine(deps.scene, deps.CAFE);
}

// game.js interaction(): elin boşsa en yakın ürün noktası
export function foodAction(me) {
  if (me.cup || me.pose || me.fly) return null;
  let best = null, bd = Infinity;
  for (const s of SPOTS) {
    if (Math.abs(me.pos.y - s.y) > 1.2) continue;
    const d = Math.hypot(me.pos.x - s.x, me.pos.z - s.z);
    if (d < s.r && d < bd) { bd = d; best = s; }
  }
  if (!best) return null;
  const it = ITEMS[best.k];
  return { btn: 'Al', text: `${it.icon} ${it.name} al`, act: () => D.send({ t: 'coffee', k: best.k, zone: best.zone }) };
}
// Elindeki ürün için yazı: "🍯 Baklava ye (3 ısırık)" / "☕ Latte iç (2 yudum)"
export function useLabel(k, left) {
  const it = ITEMS[k] || { name: 'Kahve', icon: '☕', drink: true };
  return it.drink ? { btn: 'İç', text: `${it.icon} ${it.name} iç (${left} yudum)` } : { btn: 'Ye', text: `${it.icon} ${it.name} ye (${left} ısırık)` };
}
export function doneText(k) {
  const it = ITEMS[k];
  if (!it || ['tk', 'latte', 'amer'].includes(k)) return '☕ Kahven bitti. Kafeden yenisini alabilirsin.';
  return it.drink ? `${it.icon} ${it.name} bitti.` : `${it.icon} ${it.name} bitti, afiyet olsun!`;
}
// Isırık: yiyecek ağza gelince biraz küçülür
export function bite(av) {
  const m = av?.cupMesh;
  if (!m?.userData.food) return;
  setTimeout(() => { if (m.parent) m.scale.multiplyScalar(0.8); }, BITE_DUR * 450);
}

// ---------------------------------------------------------------- modeller
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
function merge(parts) { // [{ g, c, p:[x,y,z], r:[rx,ry,rz], s:[sx,sy,sz] }] -> tek geometri, köşe renkli
  const pos = [], nor = [], col = [];
  for (const { g, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } of parts) {
    const geo = (g.index ? g.toNonIndexed() : g.clone());
    geo.applyMatrix4(_m.compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)), new THREE.Vector3(...s)));
    _c.set(c);
    const a = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < a.count; i++) { pos.push(a.getX(i), a.getY(i), a.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(_c.r, _c.g, _c.b); }
    geo.dispose(); g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const cyl = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const ring = (r, t) => new THREE.TorusGeometry(r, t, 6, 12);
const mug = (c, top) => [ // kulplu kupa, içi dolu
  { g: cyl(0.042, 0.036, 0.095), c, p: [0, 0.0475, 0] },
  { g: cyl(0.038, 0.038, 0.004), c: top, p: [0, 0.092, 0] },
  { g: ring(0.022, 0.006), c, p: [0.046, 0.05, 0] },
];
const PARTS = {
  salep: () => [...mug(0xf7f3ea, 0xf1e4c8), { g: cyl(0.018, 0.018, 0.003), c: 0x8a5a2b, p: [0, 0.095, 0] }],       // tarçınlı
  cikolata: () => [...mug(0xb3242f, 0x5a3015), { g: box(0.016, 0.016, 0.016), c: 0xffffff, p: [0.012, 0.097, 0.006], r: [0.3, 0.5, 0] },
    { g: box(0.014, 0.014, 0.014), c: 0xfff5f8, p: [-0.012, 0.097, -0.008], r: [0.2, 1, 0.2] }],                     // marshmallow
  limonata: () => [{ g: cyl(0.036, 0.03, 0.12), c: 0xffe774, p: [0, 0.06, 0] }, { g: cyl(0.037, 0.037, 0.004), c: 0xfff6b5, p: [0, 0.119, 0] },
    { g: cyl(0.028, 0.028, 0.006), c: 0xf6d31f, p: [0.03, 0.12, 0], r: [Math.PI / 2, 0, 0.3] },
    { g: cyl(0.004, 0.004, 0.13), c: 0xe23b3b, p: [-0.012, 0.13, 0], r: [0, 0, 0.25] }],
  baklava: () => [0, 1].map(i => ({ g: box(0.06, 0.024, 0.06), c: 0xd9a441, p: [i * 0.03 - 0.015, 0.012 + i * 0.024, 0], r: [0, Math.PI / 4, 0] }))
    .concat([{ g: box(0.032, 0.006, 0.032), c: 0x79b545, p: [0.015, 0.05, 0], r: [0, Math.PI / 4, 0] }]),             // fıstıklı iki dilim
  lokum: () => [[0xf48fb1, 0, 0.014], [0xfdf6f9, 0.004, 0.042], [0xa5d6a7, -0.003, 0.07]]
    .map(([c, x, y], i) => ({ g: box(0.03, 0.028, 0.03), c, p: [x, y, 0], r: [0, i * 0.5, 0] })),
  kurabiye: () => { const c = 0xa0612b, w = 0xffffff, d = 0.012; return [ // zencefilli kurabiye adam (dik tutulur)
    { g: cyl(0.022, 0.022, d), c, p: [0, 0.1, 0], r: [Math.PI / 2, 0, 0] },
    { g: box(0.042, 0.05, d), c, p: [0, 0.06, 0] }, { g: box(0.09, 0.016, d), c, p: [0, 0.074, 0] },
    { g: box(0.016, 0.045, d), c, p: [-0.012, 0.02, 0], r: [0, 0, 0.25] }, { g: box(0.016, 0.045, d), c, p: [0.012, 0.02, 0], r: [0, 0, -0.25] },
    ...[[-0.008, 0.104], [0.008, 0.104], [0, 0.066], [0, 0.05]].map(([x, y]) => ({ g: ball(0.004, 0), c: w, p: [x, y, d / 2] })),
    { g: box(0.018, 0.003, 0.002), c: w, p: [0, 0.093, d / 2] }]; },
  pasta: () => [ // üçgen dilim: pandispanya, krema, çilek
    { g: cyl(0.06, 0.06, 0.035, 3), c: 0xf3d8a6, p: [0, 0.0175, 0], r: [0, 0.5, 0] },
    { g: cyl(0.061, 0.061, 0.008, 3), c: 0xffffff, p: [0, 0.039, 0], r: [0, 0.5, 0] },
    { g: cyl(0.06, 0.06, 0.02, 3), c: 0xf3d8a6, p: [0, 0.053, 0], r: [0, 0.5, 0] },
    { g: cyl(0.062, 0.062, 0.01, 3), c: 0xfff8f0, p: [0, 0.068, 0], r: [0, 0.5, 0] },
    { g: ball(0.014), c: 0xd81b2c, p: [0.008, 0.082, 0] }, { g: box(0.012, 0.003, 0.006), c: 0x2e7d32, p: [0.008, 0.096, 0] }],
  pamuk: () => [{ g: cyl(0.005, 0.005, 0.16, 6), c: 0xf2e7cf, p: [0, -0.03, 0] }, { g: ball(0.065, 1), c: 0xf8a5c8, p: [0, 0.09, 0], s: [1, 1.2, 1] }, // çubuğun ortasından tutulur
    { g: ball(0.045, 1), c: 0xfbc4dc, p: [0.03, 0.125, 0.02] }],
  elma: () => [{ g: cyl(0.005, 0.005, 0.12, 6), c: 0xe8d7b0, p: [0, -0.02, 0] }, { g: ball(0.042, 2), c: 0xc8102e, p: [0, 0.07, 0], s: [1, 0.9, 1] },
    { g: cyl(0.03, 0.036, 0.01), c: 0xa50d25, p: [0, 0.032, 0] }],
};
const GEO = {};
let foodMat = null;
// Elde tutulan / tezgâhta duran model (taban y=0). Kahveler (tk, latte, amer) game.js makeCup'ta.
export function makeFood(k) {
  if (!PARTS[k]) return null;
  foodMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const m = new THREE.Mesh(GEO[k] ||= merge(PARTS[k]()), foodMat);
  m.userData.food = isFood(k);
  return m;
}

// ---------------------------------------------------------------- kafe: tatlı vitrini
// Doğu duvarında cam vitrin: 4 tatlı ve 2 sıcak içecek. Gövde ve içindekiler tek mesh, cam ayrı (2 çizim çağrısı).
function cafeVitrine(scene, C) {
  if (!scene || !C) return;
  // ince vitrin (0.5 m derin, duvara yaslı): önündeki şerit masanın köşesine takılmaz, kuzeyde masanın yanına kadar uzar
  const W = 0.5, x = C.x2 - 0.08 - W / 2, z0 = C.z1 + 0.5, z1 = C.z1 + 3.0, L = z1 - z0, cz = (z0 + z1) / 2;
  const keys = ['salep', 'cikolata', 'baklava', 'lokum', 'kurabiye', 'pasta'];
  const parts = [
    { g: box(W - 0.04, 0.95, L), c: 0x6b4226, p: [0, 0.475, 0] },     // ahşap gövde
    { g: box(W, 0.04, L + 0.04), c: 0xf2efe9, p: [0, 0.97, 0] },        // mermer üst
    { g: box(0.02, 0.04, L), c: 0xd4a017, p: [-W / 2 + 0.015, 0.88, 0] }, // ön pirinç şerit
  ];
  keys.forEach((k, i) => {
    const pz = -L / 2 + (i + 0.5) * L / keys.length;
    parts.push({ g: cyl(0.1, 0.1, 0.012, 18), c: 0xffffff, p: [0, 0.996, pz] }); // tabak
    for (const pp of PARTS[k]()) {
      const s = 1.4, [px, py, pzz] = pp.p || [0, 0, 0];
      parts.push({ ...pp, p: [px * s, 1.002 + py * s, pz + pzz * s], s: (pp.s || [1, 1, 1]).map(v => v * s), r: [(pp.r || [0, 0, 0])[0], (pp.r || [0, 0, 0])[1] + Math.PI / 2, (pp.r || [0, 0, 0])[2]] });
    }
    // alma noktaları vitrinin değil, önündeki yürünebilen şeridin (duvar → masanın yanı) eşit parçaları: her ürüne ~0.45 m
    registerFoodSpot({ x: x - W / 2 - 0.42, z: C.z1 + 0.6 + i * 0.45, item: k, zone: 'cafe', r: 0.75 });
  });
  const body = new THREE.Mesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
  body.position.set(x, 0, cz); scene.add(body);
  const glass = new THREE.Mesh(box(W - 0.08, 0.42, L - 0.04), new THREE.MeshStandardMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }));
  glass.position.set(x, 1.2, cz); scene.add(glass);
  D.colliders?.push([x - W / 2, z0, x + W / 2, z1, 9]); // üstüne çıkılmaz
  body.receiveShadow = true;
}
