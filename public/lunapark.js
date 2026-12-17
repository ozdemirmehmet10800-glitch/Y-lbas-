// 🎡 Lunapark — bahçedeki durakta otobüse binince gelinen, haritanın doğusunda uzak bir bölge (x 100..140, z -20..20).
// Dönme dolap (kabinlere binmek için anim.js'in oturma API'si bağlanır), tatlı ve içecek standı, atlıkarınca, ışıklı kemer.
// Performans: her şey birkaç parçada (birleştirilmiş geometri + InstancedMesh, ~10 çizim çağrısı); nokta ışık YOK
// (ampuller kendinden parlak). Kamera lunaparkta değilken grup hiç çizilmez ve hiçbir şey güncellenmez.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sfx, duck, setYardFire } from './sound.js';
import { SPOTS, makeBus } from './yard2.js';   // 🚌 bahçedeki durak, çardak ateşi ve otobüs modeli (B2)
import { attachSeat } from './anim.js';       // 🎡 hareketli oturak (B1)
import { registerFoodSpot } from './food.js';  // 🍰 ürün alma noktası (B1); sunucuda SHOP_ZONES.luna

// Bölgenin TEK tanımı: edge'in doğusu lunapark (server.js LUNA_EDGE aynı), x1..z2 yürünebilen alan
export const LUNA = { edge: 60, x1: 100, x2: 140, z1: -20, z2: 20 };
export const inLunaP = p => p.x > LUNA.edge;
export const LUNA_ARRIVE = [103.6, 0, 0];                          // otobüsten inilen yer (doğuya, kemere bakar)
const ARRIVE_R = Math.PI / 2;
const BUS = { x: 101.2, z: 7.5 };                                    // lunaparktaki otobüs (kapısı doğuda)
// Bahçedeki durak: B2'nin modeli gelince setYardStop ile değişir
let yardStop = { x: 26, z: 14, r: Math.PI, out: [26, 0, 11.8], near: 1.5 };
export function setYardStop(x, z, r = Math.PI, out) { yardStop = { x, z, r, out: out || [x + Math.sin(r) * 2.2, 0, z + Math.cos(r) * 2.2], near: 1.5 }; } // out: inince durulan yer (duraktan 2.2 m ileride)
export const YARD_STOP = () => yardStop;

// Dönme dolap
const WHEEL = { x: 132, y: 9.1, z: 0, R: 7, N: 12, speed: (Math.PI * 2) / 48 }; // bir tur 48 sn
// Stantlar: tezgâhın önünde 3 ürün noktası (food.js ITEMS anahtarları), oyuncu yoldan gelip tezgâha bakar
export const LUNA_FOOD = [
  { id: 'sweet', x: 114, z: -5.6, r: Math.PI, items: ['kurabiye', 'elma', 'pamuk'] },
  { id: 'drink', x: 114, z: 5.6, r: 0, items: ['cikolata', 'salep', 'limonata'] },
];
export const lunaSeats = [];        // dönme dolap kabinlerinin oturma noktaları (Object3D, dünyada; her karede güncellenir)

let root = null, wheel = null, cabins = null, horses = null, carousel = null, bulbA, bulbB, bulbW;
let H = null, busy = false, t = 0, shown = false, rider = null, clockOff = null;
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(1, 1, 1), tmpP = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const PAL = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xc77dff, 0xff9f1c, 0xfff3c4];

// ---------------------------------------------------------------- geometri yardımcıları
// Parçalar tek bir köşe renkli geometride birleşir (bütün sabit yapı: 1 çizim çağrısı)
function colored(geo, color, m) {
  if (m) geo.applyMatrix4(m);
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (geo.index) geo = geo.toNonIndexed();
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(k)) geo.deleteAttribute(k);
  return geo;
}
const M = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), tmpS);
const boxAt = (list, w, h, d, color, x, y, z, ry = 0, rx = 0, rz = 0) => list.push(colored(new THREE.BoxGeometry(w, h, d), color, M(x, y, z, ry, rx, rz)));
const cylAt = (list, r1, r2, h, color, x, y, z, seg = 10) => list.push(colored(new THREE.CylinderGeometry(r1, r2, h, seg), color, M(x, y, z)));
function beam(list, a, b, th, color) { // iki nokta arasında kiriş
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.BoxGeometry(th, len, th);
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), tmpS);
  list.push(colored(g, color, m));
}
function merged(list, mat) { const g = mergeGeometries(list); list.length = 0; const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = false; return m; }

// Ampuller: InstancedMesh (her biri kendi renginde, kendinden parlak, siste bile görünür)
const bulbGeo = new THREE.SphereGeometry(0.085, 6, 4);
function bulbs(points, scale = 1) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const im = new THREE.InstancedMesh(bulbGeo, mat, Math.max(1, points.length));
  points.forEach((p, i) => {
    tmpS.setScalar(p.s || scale); tmpM.compose(p.v || p, tmpQ.identity(), tmpS); im.setMatrixAt(i, tmpM);
    im.setColorAt(i, new THREE.Color(p.c ?? PAL[i % PAL.length]));
  });
  tmpS.set(1, 1, 1); im.count = points.length; im.frustumCulled = false;
  return im;
}

// Tabelalar: tek bir tuval dokusu (4 satır), birleştirilmiş düzlemler → 1 çizim çağrısı
function signAtlas(rows) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  rows.forEach(([text, bg, fg], i) => {
    const y = i * 128;
    g.fillStyle = bg; g.fillRect(0, y, 1024, 128);
    g.strokeStyle = '#fff6'; g.lineWidth = 8; g.strokeRect(8, y + 8, 1008, 112);
    g.fillStyle = fg; g.font = 'bold 76px system-ui, "Segoe UI Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 512, y + 68);
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
function signPlane(list, row, w, h, x, y, z, ry) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (3 - row + uv.getY(i)) / 4);
  g.applyMatrix4(M(x, y, z, ry));
  list.push(g);
}

// ---------------------------------------------------------------- kurulum
export function initLuna(helpers) {
  H = helpers; const { scene, colliders } = helpers;
  root = new THREE.Group(); root.name = 'Lunapark'; root.visible = false; scene.add(root);
  const S = [], A = [], B = [], signs = [];
  const col = (x1, z1, x2, z2, top = 2.4) => colliders.push([x1, z1, x2, z2, top]);
  const cx = (LUNA.x1 + LUNA.x2) / 2, cz = (LUNA.z1 + LUNA.z2) / 2;

  // zemin, yol, çit
  S.push(colored(new THREE.PlaneGeometry(LUNA.x2 - LUNA.x1 + 8, LUNA.z2 - LUNA.z1 + 8), 0xe9eff8, M(cx, 0, cz, 0, -Math.PI / 2)));
  S.push(colored(new THREE.PlaneGeometry(31, 3.6), 0xb9c2d0, M(117.5, 0.012, 0, 0, -Math.PI / 2)));
  for (let x = LUNA.x1; x <= LUNA.x2; x += 2.5) for (const z of [LUNA.z1 - 0.3, LUNA.z2 + 0.3]) boxAt(S, 0.14, 1.0, 0.14, 0xf4f8ff, x, 0.5, z);
  for (let z = LUNA.z1; z <= LUNA.z2; z += 2.5) for (const x of [LUNA.x1 - 0.3, LUNA.x2 + 0.3]) boxAt(S, 0.14, 1.0, 0.14, 0xf4f8ff, x, 0.5, z);
  for (const z of [LUNA.z1 - 0.3, LUNA.z2 + 0.3]) for (const y of [0.45, 0.85]) boxAt(S, LUNA.x2 - LUNA.x1 + 0.6, 0.08, 0.06, 0xd4202c, cx, y, z);
  for (const x of [LUNA.x1 - 0.3, LUNA.x2 + 0.3]) for (const y of [0.45, 0.85]) boxAt(S, 0.06, 0.08, LUNA.z2 - LUNA.z1 + 0.6, 0xd4202c, x, y, cz);

  // 🚌 otobüs (kapısı doğuda) ve durak tabelası
  {
    const { x, z } = BUS;
    const bus = makeBus(); bus.position.set(x, 0, z); bus.rotation.y = -Math.PI / 2; root.add(bus); // B2'nin otobüsü (önü güneye)
    col(x - 1.3, z - 4.6, x + 1.3, z + 4.6, 3);
    cylAt(S, 0.05, 0.05, 2.6, 0x8a96a8, 103.4, 1.3, z - 3.4, 8);
    signPlane(signs, 3, 1.6, 0.45, 103.42, 2.45, z - 3.4, Math.PI / 2);   // "🚌 DURAK" (lunaparktan bakınca)
    signPlane(signs, 3, 1.6, 0.45, 103.38, 2.45, z - 3.4, -Math.PI / 2);
    col(103.3, z - 3.5, 103.5, z - 3.3, 2.6);
  }

  // 🎪 ışıklı giriş kemeri
  {
    const x = 107, r = 3.4, h = 3.8;
    for (const z of [-r, r]) { boxAt(S, 0.5, h, 0.5, 0xd4202c, x, h / 2, z); col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, h); }
    const arc = new THREE.TorusGeometry(r, 0.2, 6, 28, Math.PI); arc.rotateY(Math.PI / 2);
    S.push(colored(arc, 0xffd166, M(x, h, 0)));
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI; A.push({ v: new THREE.Vector3(x - 0.24, h + Math.sin(a) * r, Math.cos(a) * r) }); }
    for (let i = 0; i < 8; i++) for (const z of [-r, r]) A.push({ v: new THREE.Vector3(x - 0.28, 0.4 + i * 0.45, z) });
    signPlane(signs, 0, 4.6, 0.95, x - 0.3, h + 1.6, 0, -Math.PI / 2); // "🎡 LUNAPARK" (gelirken)
    signPlane(signs, 0, 4.6, 0.95, x + 0.3, h + 1.6, 0, Math.PI / 2);
  }

  // 🍪 / 🥤 stantlar
  LUNA_FOOD.forEach((f, si) => {
    const zc = f.z + (f.r ? -2.4 : 2.4), ry = f.r, sgn = f.r ? 1 : -1; // sgn: tezgâhın yola bakan yüzü (z)
    const L = (lx, ly, lz) => new THREE.Vector3(f.x + lx, ly, zc + sgn * lz);
    const add = (w, h, d, color, lx, ly, lz) => boxAt(S, w, h, d, color, ...L(lx, ly, lz).toArray(), ry);
    const [ca, cb] = si === 0 ? [0xff6fa8, 0xffffff] : [0x2f9be0, 0xffffff];
    add(4.2, 2.5, 0.2, 0x7a4b2a, 0, 1.25, -1.1);                       // arka duvar
    for (const lx of [-2.05, 2.05]) add(0.15, 2.5, 2.2, 0x7a4b2a, lx, 1.25, 0);
    add(4.2, 1.0, 0.6, ca, 0, 0.5, 0.95); add(4.3, 0.08, 0.75, 0xf6efe4, 0, 1.04, 0.95);  // tezgâh
    for (const lx of [-2.05, 2.05]) add(0.12, 2.9, 0.12, 0xffffff, lx, 1.45, 1.2);
    for (let i = 0; i < 9; i++) add(0.47, 0.08, 2.8, i % 2 ? cb : ca, -2.1 + 0.235 + i * 0.47, 3.05 - 0, 0.15); // çizgili tente
    add(4.3, 0.35, 0.08, ca, 0, 2.85, 1.55);                           // tente saçağı
    // tezgâhtaki ürünler
    for (let i = 0; i < 6; i++) {
      const p = L(-1.6 + i * 0.64, 1.14, 0.95);
      if (si === 0) { // kurabiye, elma şekeri, pamuk şeker
        const k = i % 3;
        if (k === 0) S.push(colored(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), 0xb5733c, M(p.x, p.y + 0.03, p.z)));
        else if (k === 1) { S.push(colored(new THREE.SphereGeometry(0.12, 8, 6), 0xd01a2a, M(p.x, p.y + 0.12, p.z))); cylAt(S, 0.012, 0.012, 0.3, 0xe8d5a8, p.x, p.y + 0.3, p.z, 4); }
        else { S.push(colored(new THREE.SphereGeometry(0.17, 8, 6), 0xffa6d2, M(p.x, p.y + 0.42, p.z))); cylAt(S, 0.012, 0.012, 0.3, 0xffffff, p.x, p.y + 0.15, p.z, 4); }
      } else { // bardaklar ve sıcak çikolata kazanı
        if (i === 2) { cylAt(S, 0.26, 0.22, 0.4, 0xc0c6d0, p.x, p.y + 0.2, p.z, 12); cylAt(S, 0.27, 0.27, 0.04, 0x5a3418, p.x, p.y + 0.41, p.z, 12); }
        else cylAt(S, 0.08, 0.06, 0.2, [0xffffff, 0xffd166, 0xffffff][i % 3], p.x, p.y + 0.1, p.z, 8);
      }
    }
    for (let i = 0; i <= 12; i++) A.push({ v: L(-2.1 + i * 0.35, 2.68, 1.6) });   // saçak ampulleri
    signPlane(signs, si + 1, 3.6, 0.8, ...L(0, 3.55, 1.25).toArray(), f.r ? 0 : Math.PI);
    // ürün alma noktaları: tezgâhın önü (sunucu: SHOP_ZONES.luna aynı kutuyu doğrular)
    f.items.forEach((k, i) => registerFoodSpot({ x: f.x - 1.2 + i * 1.2, z: f.z + (f.r ? -0.6 : 0.6), item: k, zone: 'luna', r: 0.8 }));
    const a = L(-2.2, 0, -1.3), b = L(2.2, 0, 1.3);
    col(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z), 2.5);
  });

  // 💡 yol kenarı lambaları ve aralarındaki ışık dizileri
  const posts = [110, 118, 126];
  for (const x of posts) for (const z of [-2.6, 2.6]) {
    cylAt(S, 0.07, 0.09, 3.2, 0x2b2f3a, x, 1.6, z, 8);
    A.push({ v: new THREE.Vector3(x, 3.3, z), c: 0xfff1c9, s: 2.6 });
    col(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 3.2);
  }
  for (const z of [-2.6, 2.6]) for (let k = 0; k < posts.length - 1; k++) {
    const x0 = posts[k], x1 = posts[k + 1];
    for (let i = 1; i < 12; i++) { const u = i / 12; (i % 2 ? A : B).push({ v: new THREE.Vector3(x0 + (x1 - x0) * u, 3.05 - Math.sin(u * Math.PI) * 0.6, z) }); }
  }

  // 🎄 ışıklı çam ağaçları
  for (const [x, z, s] of [[110, -15, 1.2], [110, 15, 1], [136, -15, 1.3], [137, 14, 1.1], [124, 16, 0.9], [104, -12, 0.9]]) {
    cylAt(S, 0.2 * s, 0.25 * s, 0.8 * s, 0x5b3a1e, x, 0.4 * s, z, 6);
    for (const [r, h, y] of [[1.6, 2.0, 1.6], [1.25, 1.7, 2.7], [0.85, 1.4, 3.7]]) S.push(colored(new THREE.ConeGeometry(r * s, h * s, 9), 0x1f6b3a, M(x, y * s, z)));
    for (let i = 0; i < 16; i++) { const a = i * 2.4, y = (0.9 + (i / 16) * 3.2) * s, r = (1.55 - (i / 16) * 1.25) * s; (i % 2 ? A : B).push({ v: new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r) }); }
    A.push({ v: new THREE.Vector3(x, 4.55 * s, z), c: 0xffe27a, s: 2.2 });
    col(x - 1.4 * s, z - 1.4 * s, x + 1.4 * s, z + 1.4 * s, 4 * s);
  }

  // 🎠 atlıkarınca (dönen kısım ayrı grupta, atlar InstancedMesh)
  {
    const C = { x: 123, z: -11 }, P = [];
    carousel = new THREE.Group(); carousel.position.set(C.x, 0, C.z); root.add(carousel);
    cylAt(S, 3.5, 3.6, 0.35, 0xc9a24a, C.x, 0.17, C.z, 20);            // sabit taban
    cylAt(P, 0.18, 0.18, 3.6, 0xffd166, 0, 2.0, 0, 10);
    P.push(colored(new THREE.ConeGeometry(3.8, 1.3, 16), 0xd4202c, M(0, 4.4, 0)));
    cylAt(P, 3.8, 3.8, 0.35, 0xffffff, 0, 3.6, 0, 16);
    cylAt(P, 3.3, 3.3, 0.06, 0xe8c070, 0, 0.38, 0, 20);
    carousel.add(merged(P, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; A.push({ v: new THREE.Vector3(C.x + Math.cos(a) * 3.85, 3.45, C.z + Math.sin(a) * 3.85) }); }
    A.push({ v: new THREE.Vector3(C.x, 5.15, C.z), c: 0xffe27a, s: 2.4 });
    const hg = [];
    boxAt(hg, 0.28, 0.38, 0.95, 0xffffff, 0, 1.25, 0); boxAt(hg, 0.22, 0.45, 0.25, 0xffffff, 0, 1.6, 0.48, 0, -0.5);
    for (const [dx, dz] of [[-0.09, -0.35], [0.09, -0.35], [-0.09, 0.35], [0.09, 0.35]]) boxAt(hg, 0.07, 0.5, 0.07, 0xffffff, dx, 0.85, dz);
    boxAt(hg, 0.3, 0.06, 0.4, 0xd4202c, 0, 1.47, -0.05);
    cylAt(hg, 0.03, 0.03, 3.2, 0xffd166, 0, 1.95, 0, 6);
    horses = new THREE.InstancedMesh(mergeGeometries(hg), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), 8);
    for (let i = 0; i < 8; i++) horses.setColorAt(i, new THREE.Color([0xffffff, 0xf0c8a0, 0xbcd7ff, 0xffd0e0][i % 4]));
    horses.frustumCulled = false; carousel.add(horses);
    col(C.x - 3.6, C.z - 3.6, C.x + 3.6, C.z + 3.6, 0.35);            // taban üstüne çıkılabilir
    col(C.x - 0.3, C.z - 0.3, C.x + 0.3, C.z + 0.3, 5);
  }

  // 🎡 dönme dolap: ayaklar sabit, çark döner, kabinler hep dik durur
  {
    const { x, y, z, R, N } = WHEEL;
    for (const dx of [-1.1, 1.1]) for (const dz of [-4.6, 4.6]) beam(S, new THREE.Vector3(x + dx, y, z), new THREE.Vector3(x + dx * 1.6, 0, z + dz), 0.3, 0xf4f4f4);
    for (const dx of [-1.1, 1.1]) boxAt(S, 0.25, 0.25, 9.6, 0xf4f4f4, x + dx * 1.45, 1.4, z);
    boxAt(S, 1.4, 0.18, 3.2, 0x8a96a8, x - 1.5, 0.09, z);             // biniş platformu: x 129.8..131.2, her yerinden kabine erişilir; 0.18 m (basamak sınırı 0.2, zıplamadan çıkılır)
    for (const dz of [-4.6, 4.6]) for (const dx of [-1.1, 1.1]) col(x + dx * 1.6 - 0.35, z + dz - 0.35, x + dx * 1.6 + 0.35, z + dz + 0.35, y);
    col(x - 2.2, z - 1.6, x - 0.8, z + 1.6, 0.18);
    wheel = new THREE.Group(); wheel.position.set(x, y, z); root.add(wheel);
    const W = [];
    for (const dx of [-0.75, 0.75]) {
      const rim = new THREE.TorusGeometry(R, 0.11, 5, 48); rim.rotateY(Math.PI / 2); W.push(colored(rim, 0xffffff, M(dx, 0, 0)));
      for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; beam(W, new THREE.Vector3(dx, 0, 0), new THREE.Vector3(dx, Math.sin(a) * R, Math.cos(a) * R), 0.09, 0xffffff); }
    }
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; boxAt(W, 1.7, 0.1, 0.1, 0xd4202c, 0, Math.sin(a) * R, Math.cos(a) * R); }
    W.push(colored(new THREE.CylinderGeometry(0.55, 0.55, 2.4, 14), 0xd4202c, M(0, 0, 0, 0, 0, Math.PI / 2)));
    wheel.add(merged(W, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 })));
    const wb = [];
    for (const dx of [-0.85, 0.85]) for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; wb.push({ v: new THREE.Vector3(dx, Math.sin(a) * R, Math.cos(a) * R), c: PAL[(i >> 1) % PAL.length] }); }
    for (let i = 0; i < N; i++) for (let k = 1; k < 5; k++) { const a = (i / N) * Math.PI * 2, r = (k / 5) * R; wb.push({ v: new THREE.Vector3(0.85, Math.sin(a) * r, Math.cos(a) * r), c: 0xfff3c4 }); }
    bulbW = bulbs(wb); wheel.add(bulbW);
    // kabinler: askı noktası rim üstünde (dingil çubuğu çatının içinden geçer); gövde aşağı sarkar.
    // Oturak askının 1.51 m, taban 1.95 m altında; çatının altı oturağın 1.25 m üstünde (oturanın başı içeride kalsın)
    const cg = [];
    cg.push(colored(new THREE.ConeGeometry(1.0, 0.4, 4), 0xffffff, M(0, -0.06, 0, Math.PI / 4)));
    boxAt(cg, 1.35, 0.08, 1.35, 0xffffff, 0, -1.95, 0);
    for (const [dx, dz, w, d] of [[0.64, 0, 0.06, 1.35], [-0.64, 0, 0.06, 1.35], [0, 0.64, 1.35, 0.06], [0, -0.64, 1.35, 0.06]]) boxAt(cg, w, 0.7, d, 0xffffff, dx, -1.6, dz);
    for (const dx of [-0.64, 0.64]) for (const dz of [-0.64, 0.64]) boxAt(cg, 0.05, 1.34, 0.05, 0xdddddd, dx, -0.93, dz); // köşe direkleri: taban duvarından çatıya
    boxAt(cg, 1.2, 0.08, 0.4, 0xffd166, 0, -1.55, -0.4);              // oturak
    cabins = new THREE.InstancedMesh(mergeGeometries(cg), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), N);
    for (let i = 0; i < N; i++) cabins.setColorAt(i, new THREE.Color(PAL[i % 6]));
    cabins.frustumCulled = false; root.add(cabins);
    for (let i = 0; i < N; i++) { const o = new THREE.Object3D(); o.name = `dolap-kabin-${i + 1}`; o.userData.cabin = i; root.add(o); lunaSeats.push(o); }
    placeCabins();
    // kabin en alttan geçerken platformdan E = "Bin"; inince platforma çıkılır
    lunaSeats.forEach((o, i) => attachSeat(o, { id: 'dolap' + i, r: 0, label: '🎡 Dönme dolaba bin', exit: [x - 1.1, 0.18, z] })); // iniş: platformun kabin tarafı (oturağa 1.1 m, "Bin" yazısı burada da çıkar)
  }

  // birleştir
  root.add(merged(S, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
  bulbA = bulbs(A); bulbB = bulbs(B); root.add(bulbA, bulbB);
  const tex = signAtlas([['🎡 LUNAPARK 🎡', '#7a1630', '#ffe27a'], ['🍪 TATLILAR 🍭', '#ff6fa8', '#ffffff'], ['🥤 İÇECEKLER ☕', '#2f9be0', '#ffffff'], ['🚌 DURAK', '#1f4f8a', '#ffffff']]);
  root.add(new THREE.Mesh(mergeGeometries(signs), new THREE.MeshBasicMaterial({ map: tex, fog: false })));
  applyQuality();
  addEventListener('yh-quality', applyQuality);
  const sp = SPOTS.busStop; if (sp) setYardStop(sp.x, sp.z, Math.PI); // bahçedeki durak (yard2.js)
  if (SPOTS.pergolaFire) setYardFire(SPOTS.pergolaFire);          // 🔥 çardaktaki ateşin çıtırtısı
  if (location.search.includes('debug')) window.__luna = { root, wheel, cabins, lunaSeats, LUNA_FOOD, setYardStop, stats, clock: () => clockOff, angle: t => -((((t + (clockOff || 0)) / 1000) * WHEEL.speed) % (Math.PI * 2)) };
  placeCabins();
}

// Kalite: Düşük'te ampullerin yarısı, atlar yerinde durur
let lowQ = false;
function applyQuality() {
  lowQ = document.body.dataset.quality === 'low';
  if (!bulbA) return;
  bulbB.visible = !lowQ;
  bulbW.count = lowQ ? 96 : bulbW.instanceMatrix.count;
}

function placeCabins() {
  const { x, y, z, R, N } = WHEEL, a0 = wheel.rotation.x;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 - a0, py = y + Math.sin(a) * R, pz = z + Math.cos(a) * R;
    const sway = Math.sin(t * 1.3 + i) * 0.03;
    tmpQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), sway); tmpP.set(x, py, pz);
    tmpM.compose(tmpP, tmpQ, tmpS); cabins.setMatrixAt(i, tmpM);
    lunaSeats[i].position.set(x, py - 1.51, pz - 0.4); lunaSeats[i].rotation.set(0, 0, 0); lunaSeats[i].updateMatrixWorld(); // oturağın üstü, kabinin içi
  }
  cabins.instanceMatrix.needsUpdate = true;
}

// Her kare (kamera lunaparkta değilse hiçbir şey yapmaz)
export function updateLuna(dt, camera) {
  if (!root) return;
  const here = camera.position.x > LUNA.edge;
  if (here !== shown) { shown = here; root.visible = here; }
  if (!here) return;
  t += dt;
  wheel.rotation.x = -wheelAngle(); // herkeste aynı açı: sunucu saatinden
  placeCabins();
  carousel.rotation.y += dt * 0.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    tmpP.set(Math.cos(a) * 2.6, lowQ ? 0 : Math.sin(t * 2.2 + i * 1.7) * 0.22, Math.sin(a) * 2.6);
    tmpQ.setFromAxisAngle(UP, -a); tmpM.compose(tmpP, tmpQ, tmpS); horses.setMatrixAt(i, tmpM);
  }
  horses.instanceMatrix.needsUpdate = true;
  // ampuller: iki takım sırayla parlar, çarktaki yavaşça nefes alır
  const k = lowQ ? 1 : 0.5 + 0.5 * Math.sin(t * 3.2);
  bulbA.material.color.setScalar(0.55 + 0.45 * k); bulbB.material.color.setScalar(1 - 0.45 * k);
  bulbW.material.color.setScalar(0.75 + 0.25 * Math.sin(t * 1.4));
}
// Sunucu saati (snapshot.now): en düşük gecikmeli örnek en doğrusu, yavaşça yeniden öğrenilir
export function lunaClock(now) {
  if (typeof now !== 'number') return;
  const off = now - Date.now();
  clockOff = clockOff === null ? off : Math.max(off, clockOff - 5);
}
const wheelAngle = () => ((((Date.now() + (clockOff || 0)) / 1000) * WHEEL.speed) % (Math.PI * 2));
function stats() { // ?debug: lunaparktaki çizim çağrısı ve üçgen sayısı
  let calls = 0, tris = 0;
  root.traverseVisible(o => { if (!o.isMesh) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; calls++; tris += n * (o.isInstancedMesh ? o.count : 1); });
  return { calls, tris: Math.round(tris) };
}

// ---------------------------------------------------------------- 🚌 otobüs yolculuğu
function ride(dest, r, text) {
  if (busy || !rider) return; busy = true;
  const from = rider.pos.clone();
  sfx('bus_go', { vol: 0.9 }); duck(4);
  H.feed?.(text);
  const fade = document.getElementById('fade');
  fade.classList.add('on');
  setTimeout(() => {
    // beklerken başka bir şey oyuncuyu taşıdıysa (Uzun Adam yakaladı, saklambaç başladı...) yolculuk iptal
    if (rider.pos.distanceTo(from) > 1.5) { fade.classList.remove('on'); busy = false; return; }
    H.teleport(dest, r, false); H.setYaw?.(r + Math.PI); // kamera da gidilen yöne baksın
    sfx('bus_arrive', { vol: 0.85 });
    setTimeout(() => { fade.classList.remove('on'); busy = false; }, 450);
  }, 1700);
}
export function goLuna() { ride(LUNA_ARRIVE, ARRIVE_R, '🚌 Lunaparka gidiyorsun...'); }
export function goHome() {
  const f = H.getFeat?.() || {};
  if (f.yard) ride(yardStop.out, yardStop.r, '🚌 Eve dönüyorsun...');
  else ride([0, 0, 5.6], Math.PI, '🚌 Eve dönüyorsun... (bahçe kapalı, evin içine indin)');
}

// E tuşu / telefondaki bağlam düğmesi (game.js interaction() içinden çağrılır)
export function lunaAction(me, { inYard } = {}) {
  if (!root || busy || me.pos.y > 0.6) return null;
  rider = me;
  const p = me.pos;
  if (inYard && Math.hypot(p.x - yardStop.x, p.z - yardStop.z) < yardStop.near + 0.3) return { btn: 'Bin', text: '🚌 Otobüse bin: lunaparka git', act: goLuna };
  if (inLunaP(p) && Math.hypot(p.x - (BUS.x + 1.6), p.z - (BUS.z + 2.6)) < 2.2) return { btn: 'Bin', text: '🚌 Otobüse bin: eve dön', act: goHome };
  return null;
}
