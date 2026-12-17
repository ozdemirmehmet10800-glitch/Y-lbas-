// ⚙️ Görüntü kalitesi ve hız: Düşük / Orta / Yüksek / Otomatik, FPS göstergesi.
// Herkese yarayan hızlandırmalar (görüntüyü değiştirmez):
//  - Hazır eşyalar (OBJ) bölge başına tek parçada birleştirilir: her malzeme ayrı çizim çağrısıydı (~770 çağrı → 2).
//    Asıl eşyalar görünmez kalır; çarpışma ölçümü ve oturma yerleri onlara ışın atmaya devam eder.
//  - Nokta ışıklar yalnızca bulunduğun bölgede (ev+bahçe / kafe / bodrum) açık: her piksel 8 yerine 2–5 ışık hesaplar.
//  - Duvar ve ağaç ampulleri (~300 ayrı küre) tek çizimde, yanıp sönmeleri aynen sürer.
//  - Parlayan süsler ve çok küçük nesneler gölge düşürmez. Kafede ve bodrumda ay gölgesi yenilenmez.
//  - Bahçe dışındayken (bodrum, kafe, lunapark) bahçenin nesneleri (OUTDOOR) ve çamlar çizilmez.
//  - Uzak çamlar (sisin içi) ~40 üçgenlik basit bir gövdeyle, hepsi tek çizimde; yakındakiler asıl model.
// Diğer dosyalarla sözleşme: document.body.dataset.quality = 'low' | 'medium' | 'high' (otomatikte o an uygulanan),
// her değişimde window'a 'yh-quality' olayı ({ detail: { level } }).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DECOR_EXTRA, OUTDOOR } from './props.js';

const KEY = 'yh-quality', AUTO_KEY = 'yh-quality-auto', CAP_KEY = 'yh-quality-cap', FPS_KEY = 'yh-fps';
const LEVELS = ['low', 'medium', 'high'];
const NAMES = { auto: 'Otomatik', high: 'Yüksek', medium: 'Orta', low: 'Düşük' };
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// Seviye ayarları
const SPEC = {
  //       piksel oranı üst sınırı      gölge (0: yok)           gölge haritası  kaç karede bir  kar     süs       sis başı/sonu  görüş
  high:   { pr: TOUCH ? 1.5 : 2,       shadow: THREE.PCFSoftShadowMap, map: TOUCH ? 1024 : 2048, every: 1, snow: 1, extra: 2, fog: [25, 60], far: 200 },
  medium: { pr: 1.25,                  shadow: THREE.PCFShadowMap,     map: 1024,                every: 2, snow: 0.6, extra: 1, fog: [22, 48], far: 90 },
  low:    { pr: 0.85,                  shadow: 0,                      map: 512,                 every: 4, snow: 0.3, extra: 0, fog: [16, 36], far: 60 },
};

const chosen = () => { const v = get(KEY); return v === 'auto' || LEVELS.includes(v) ? v : 'auto'; };
// Otomatikte başlangıç: önceki oturumda düşürüldüyse oradan; değilse telefonda orta, bilgisayarda yüksek
// Tavan: otomatik bir kez düştüyse o seviye kaydedilir; sonraki açılışlarda üstüne çıkılmaz (her yenilemede yukarı-aşağı olmasın)
// (önceki açılışta kaydedilen otomatik seviye de tavandır: yukarı deneme yalnızca hiç kayıt yokken, bir kez yapılır)
const capIdx = () => Math.min(...[get(CAP_KEY), get(AUTO_KEY)].map(v => LEVELS.includes(v) ? LEVELS.indexOf(v) : 2));
let bootCap = capIdx(); // açılıştaki tavan (ilk apply otomatik seviyeyi yazmadan önce okunur)
const autoStart = () => { const v = get(AUTO_KEY); const i = Math.min(LEVELS.includes(v) ? LEVELS.indexOf(v) : TOUCH ? 1 : 2, capIdx()); return LEVELS[i]; };
const startLevel = () => { const c = chosen(); return c === 'auto' ? autoStart() : c; };

// Kenar yumuşatma renderer kurulurken belirlenir: game.js açılışta bunu sorar (değişiklik sayfa yenilenince geçerli)
export function qualityAA() { return startLevel() === 'high'; }
const BOOT_AA = qualityAA();

let D = null, level = startLevel(), mode = chosen();
document.body.dataset.quality = level;

export function initQuality(deps) {
  D = deps;
  apply(level, true);
  Promise.allSettled(deps.propLoads).then(() => { mergeProps(); trimShadows(); instanceBulbs(); });
  hookFrame();
  buildUI();
  if (location.search.includes('debug')) window.yhq = { get level() { return level; }, get mode() { return mode; }, setLevel: v => choose(v), apply, get shadowEvery() { return SPEC[level].every; }, onCamera: cam => { cullLights(cam); updatePines(cam, true); }, stats, auto, pines: () => pines };
}

// ---------------------------------------------------------------- seviyeyi uygula
function apply(lv, first = false) {
  const prevShadow = first ? null : SPEC[level].shadow;
  level = lv; const s = SPEC[lv], { renderer: R, scene, camera, moon, snowGeo, SNOW_N } = D;
  R.setPixelRatio(Math.min(devicePixelRatio, s.pr));
  R.setSize(innerWidth, innerHeight);
  // gölge
  R.shadowMap.enabled = !!s.shadow; moon.castShadow = !!s.shadow;
  if (s.shadow) R.shadowMap.type = s.shadow;
  R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true;
  if (moon.shadow.mapSize.x !== s.map) { moon.shadow.mapSize.set(s.map, s.map); if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; } }
  if (!first && prevShadow !== s.shadow) scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => (m.needsUpdate = true)); });
  // kar, süs, görüş mesafesi
  snowGeo.setDrawRange(0, Math.round(SNOW_N * s.snow));
  for (const { o, lvl } of DECOR_EXTRA) o.visible = s.extra >= lvl;
  if (scene.fog) { scene.fog.near = s.fog[0]; scene.fog.far = s.fog[1]; }
  camera.far = lastRegion === 3 ? Math.min(s.far, LUNA_FAR) : s.far; camera.updateProjectionMatrix();
  document.body.dataset.quality = lv;
  dispatchEvent(new CustomEvent('yh-quality', { detail: { level: lv } }));
  if (mode === 'auto') set(AUTO_KEY, lv);
  updateUI();
}
function choose(v) { // kullanıcı panelden seçti
  mode = v; set(KEY, v); auto.reset();
  // elle seçim ya da Otomatik'i yeniden seçmek tavanı sıfırlar: cihaz/tarayıcı değişince eski düşüşe takılı kalınmasın
  try { localStorage.removeItem(CAP_KEY); localStorage.removeItem(AUTO_KEY); } catch {}
  auto.triedUp = auto.lockedUp = false; bootCap = 2;
  apply(v === 'auto' ? autoStart() : v);
}

// ---------------------------------------------------------------- hazır eşyaları birleştir
function mergeProps() {
  const { scene } = D, regions = {}, col = new THREE.Color();
  for (const o of scene.children) {
    if (!/^(Prop_|Structure_)/.test(o.name) || !o.visible) continue;
    o.updateMatrixWorld(true);
    const reg = regionOf(o.position.x, o.position.z);
    if (reg === 3) continue; // lunapark eşyaları B4'te kalır
    let ok = true;
    o.traverse(m => { if (m.isMesh) for (const x of [].concat(m.material)) if (!x.isMeshStandardMaterial || x.map || x.transparent) ok = false; });
    if (!ok) continue; // dokulu ya da saydam malzemeli eşya: olduğu gibi kalsın
    o.traverse(m => {
      if (!m.isMesh || !m.visible) return;
      const mats = [].concat(m.material), g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      const n = g.attributes.position.count, c = new Float32Array(n * 3);
      for (const gr of g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }]) {
        col.copy(mats[gr.materialIndex || 0].color);
        for (let i = gr.start, e = Math.min(n, gr.start + gr.count); i < e; i++) col.toArray(c, i * 3);
      }
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.clearGroups(); g.applyMatrix4(m.matrixWorld);
      (regions[reg] ||= []).push(g);
      m.visible = false; // ışın testleri hâlâ bu asıl parçaya çarpar (Raycaster görünürlüğe bakmaz)
    });
    o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; // eşyalar yerinden oynamaz
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  for (const [k, geos] of Object.entries(regions)) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    geos.forEach(g => g.dispose());
    mesh.name = 'merged_props_' + k; mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    scene.add(mesh); regional(mesh, +k);
  }
  D.renderer.shadowMap.needsUpdate = true;
}
// ---------------------------------------------------------------- gölge düşürmesi gereksiz olanlar
function trimShadows() {
  const { scene } = D, ws = new THREE.Vector3();
  for (const top of scene.children) {
    if (isLunaRoot(top)) continue;
    let avatar = false; top.traverse(o => { if (o.isSkinnedMesh || o.isSprite) avatar = true; });
    if (avatar && top.isGroup) continue; // karakterler (etiketli) ve canavar olduğu gibi kalır
    top.traverse(o => {
      if (!o.isMesh || !o.castShadow || /^merged_/.test(o.name)) return;
      const ms = [].concat(o.material), glow = ms.some(m => m.emissive && m.emissive.getHex() && m.emissiveIntensity > 0.5) || ms.some(m => m.isMeshBasicMaterial);
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const r = o.geometry.boundingSphere.radius * o.getWorldScale(ws).x;
      if (glow || r < 0.15) o.castShadow = false; // ışık topları, ampuller, alevler, küçük süsler
    });
  }
  D.renderer.shadowMap.needsUpdate = true;
}

// ---------------------------------------------------------------- yılbaşı ampulleri: yüzlerce ayrı küre → tek çizim
// Duvar ve ağaç ışıkları her biri kendi malzemesiyle ayrı çiziliyordu (~300 çağrı). Asılları görünmez kalır; game.js onların
// parlaklığını değiştirmeye devam eder, burada her karede o renkler tek bir InstancedMesh'e kopyalanır (yanıp sönme aynen).
const bulbSets = [];
function instanceBulbs() {
  const { scene } = D, buckets = new Map();
  for (const top of scene.children) {
    if (isLunaRoot(top)) continue; // dönme dolabın ampulleri dönerken yerinde kalmasın
    let avatar = false; top.traverse(o => { if (o.isSkinnedMesh || o.isSprite) avatar = true; });
    if (avatar && top.isGroup) continue;
    top.traverse(o => {
      const m = o.material;
      if (!o.isMesh || o.isInstancedMesh || !o.visible || o.geometry.type !== 'SphereGeometry' || Array.isArray(m) || !m.emissive || !m.emissive.getHex() || m.transparent || m.map) return;
      const r = +o.geometry.parameters.radius.toFixed(3);
      if (r > 0.12) return; // yalnızca ampul boyu
      o.updateMatrixWorld(true);
      const key = r + '|' + regionOf(o.matrixWorld.elements[12], o.matrixWorld.elements[14]); // bölge başına ayrı küme
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(o);
    });
  }
  const mx = new THREE.Matrix4();
  for (const [key, list] of buckets) {
    const [r, reg] = key.split('|').map(Number);
    if (list.length < 8) continue;
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(r, 0), new THREE.MeshBasicMaterial(), list.length); // 20 üçgen (küre 80): ışıyan renkte fark görünmez
    list.forEach((o, i) => { im.setMatrixAt(i, o.matrixWorld); im.setColorAt(i, o.material.emissive); o.visible = false; });
    im.name = 'bulbs_' + r + '_' + reg; im.matrixAutoUpdate = false; im.computeBoundingSphere(); scene.add(im); regional(im, reg);
    bulbSets.push({ im, list });
  }
}
const _c = new THREE.Color(), _d = new THREE.Color();
function syncBulbs() {
  for (const { im, list } of bulbSets) {
    for (let i = 0; i < list.length; i++) {
      const m = list[i].material; // ışıyan renk + biraz yüzey rengi: Standard malzemedeki parlak/sönük görünüme yakın
      _c.copy(m.emissive).multiplyScalar(m.emissiveIntensity * 0.85).add(_d.copy(m.color).multiplyScalar(0.12));
      im.setColorAt(i, _c);
    }
    im.instanceColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- her kare: ışık ayıklama, gölge, FPS ölçümü
// 0 ev+bahçe, 1 bodrum, 2 kafe, 3 lunapark (x > 60; B4'ün odası x 100..140)
const LUNA_X = 60, LUNA_FAR = 60; // lunaparktayken görüş 60 m (karşı köşe ~60 m): ev, bahçe ve orman çizilmez
const regionOf = (x, z) => x > LUNA_X ? 3 : z < -60 ? 2 : z > 30 ? 1 : 0;
const isLunaRoot = o => /^lunapark$/i.test(o.name); // B4'ün kökü: birleştirilmez, ampulleri ve gölgeleri ellenmez
let lights = null, lastRegion = -1;
// birleştirilmiş eşyalar ve ampul kümeleri (bu dosyanın yarattıkları): yalnızca kendi bölgelerindeyken çizilir (odalar kapalı)
const REGIONAL = [];
function regional(o, reg) { REGIONAL.push({ o, reg }); o.visible = lastRegion < 0 || reg === lastRegion; }
function cullLights(cam) { // yalnızca kameranın bulunduğu bölgenin nokta ışıkları (bölge değişince bir kez gölgelendirici derlenir)
  const { scene } = D, r = regionOf(cam.position.x, cam.position.z);
  if (!lights) { lights = []; scene.traverse(o => { if (o.isPointLight || o.isSpotLight) lights.push(o); }); }
  if (r === lastRegion) return; lastRegion = r;
  if (cam === D.camera) { const f = r === 3 ? Math.min(SPEC[level].far, LUNA_FAR) : SPEC[level].far; if (cam.far !== f) { cam.far = f; cam.updateProjectionMatrix(); } }
  const wp = new THREE.Vector3();
  for (const l of lights) { l.getWorldPosition(wp); l.visible = regionOf(wp.x, wp.z) === r; }
  for (const o of OUTDOOR) o.visible = r === 0; // bahçeye ait kökler (yard2, çit ampulleri, ağaçlar)
  for (const { o, reg } of REGIONAL) o.visible = reg === r;
}
let frame = 0, lastT = 0;
const stats = { fps: 0, ms: 0 };
const auto = {
  t0: performance.now(), win: [], since: performance.now(), triedUp: false, lockedUp: false,
  reset() { this.win = []; this.since = performance.now(); },
  push(dt) {
    // yükleme takılmaları, arka plandaki sekme ve tarayıcının yavaşlattığı kareler (4 FPS altı) sayılmaz
    if (mode !== 'auto' || document.hidden || dt > 0.25) { if (dt > 1) this.win = []; return; }
    const now = performance.now();
    if (now - this.t0 < 6000 || now - this.since < 3000) return; // açılışta ve seviye değişince biraz bekle
    this.win.push(dt);
    const sum = this.win.reduce((a, b) => a + b, 0);
    if (sum < 4 || this.win.length < 60) return;                     // en az 4 saniye ve 60 kare
    const fps = this.win.length / sum; this.win = [];
    const i = LEVELS.indexOf(level);
    if (fps < 40 && i > 0) { this.lockedUp = true; this.since = now; set(CAP_KEY, LEVELS[i - 1]); apply(LEVELS[i - 1]); return; } // yavaş: bir kademe düş, tavan olarak kaydet
    // hızlıysa bir kez bir kademe dene; orada yavaşlarsa geri düşer ve bu oturumda bir daha denenmez
    const cap = Math.min(bootCap, LEVELS.includes(get(CAP_KEY)) ? LEVELS.indexOf(get(CAP_KEY)) : 2);
    if (fps >= 57 && i < cap && !this.triedUp && !this.lockedUp && now - this.since > 20000) { this.triedUp = true; this.since = now; apply(LEVELS[i + 1]); }
  },
};
function hookFrame() {
  const { scene, renderer: R, camera } = D, prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, cam, ...rest) {
    if (prev) prev.call(this, r, s, cam, ...rest);
    if (cam !== camera) return; // yalnızca oyunun kendi karesi
    const now = performance.now(), dt = lastT ? (now - lastT) / 1000 : 0; lastT = now;
    if (dt) { stats.ms += (dt * 1000 - stats.ms) * 0.1; auto.push(dt); fpsTick(dt); }
    cullLights(cam); updatePines(cam); if (bulbSets.length) syncBulbs();
    frame++;
    const indoor = regionOf(cam.position.x, cam.position.z) !== 0; // kafe, bodrum ve lunaparkta ay gölgesi yenilenmez
    if (R.shadowMap.enabled) R.shadowMap.needsUpdate = !indoor && frame % SPEC[level].every === 0;
  };
}

// ---------------------------------------------------------------- uzak çamlar: basit gövde (tek çizim)
// Orman çamları 1.6–5 bin üçgen (34 tanesi ~120 bin). Bu mesafeden uzaktakiler (sisin içinde) 3 koni + gövdeden oluşan kopyayla
// çizilir; hepsi tek InstancedMesh. Asıl modeller yalnızca gizlenir (başka kod çamların görünürlüğüne dokunmuyor).
const PINE_LOD = { high: 40, medium: 26, low: 12 };
const pines = []; let pineIM = null, pineGeo = null, pineMat = null, pineTick = 0, pineOut = null;
function makePineGeo() { // taban (0,0,0), yükseklik 1, genişlik 1
  const parts = [], put = (g, hex, y) => {
    g.translate(0, y, 0); g = g.toNonIndexed(); g.deleteAttribute('uv');
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g);
  };
  put(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 5, 1, true), 0x4a3424, 0.08);
  for (const [y, h, r, c] of [[0.12, 0.42, 0.5, 0x23452d], [0.4, 0.36, 0.38, 0x284f33], [0.63, 0.37, 0.25, 0x2d5638]]) put(new THREE.ConeGeometry(r, h, 7, 1, true), c, y + h / 2);
  put(new THREE.ConeGeometry(0.13, 0.12, 7, 1, true), 0xdfe8f0, 0.94); // tepede kar
  return mergeGeometries(parts);
}
function scanPines() { // çamlar sonradan yüklenir: yeni gelenleri ekle
  const { scene } = D; let added = false;
  for (const o of scene.children) {
    if (o.userData.pineLod || !/^Pine_/.test(o.children[0]?.name || '')) continue;
    o.userData.pineLod = true; o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()), w = Math.max(sz.x, sz.z), x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2;
    pines.push({ o, x, z, r: w / 2, m: new THREE.Matrix4().compose(new THREE.Vector3(x, b.min.y, z), new THREE.Quaternion(), new THREE.Vector3(w, sz.y, w)) });
    added = true;
  }
  if (!added) return;
  if (pineIM) scene.remove(pineIM);
  pineGeo ||= makePineGeo(); pineMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  pineIM = new THREE.InstancedMesh(pineGeo, pineMat, pines.length); pineIM.name = 'pine_lod'; pineIM.count = 0; pineIM.frustumCulled = false;
  scene.add(pineIM);
}
function updatePines(cam, force = false) {
  const out = regionOf(cam.position.x, cam.position.z) !== 0;
  const changed = out !== pineOut; pineOut = out;
  if (!force && !changed && ++pineTick % 15) return; // 15 karede bir yeter (kamera yavaş yer değiştirir); bölge değişince hemen
  if (force || pineTick % 120 === 0) scanPines();   // çamlar sonradan yüklenir
  if (!pineIM) return;
  const d = PINE_LOD[level], { x: cx, z: cz } = cam.position;
  let n = 0;
  for (const p of pines) {
    const far = Math.hypot(p.x - cx, p.z - cz) - p.r > d;
    p.o.visible = !out && !far;
    if (!out && far) pineIM.setMatrixAt(n++, p.m);
  }
  pineIM.count = n; pineIM.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- arayüz: ⚙️ düğmesi, panel, FPS göstergesi
let btn, panel, fpsEl, fpsAcc = 0, fpsN = 0;
function fpsTick(dt) {
  fpsAcc += dt; fpsN++;
  if (fpsAcc < 0.5) return;
  stats.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
  if (fpsEl && fpsEl.style.display !== 'none') placeFps();
  if (fpsEl && fpsEl.style.display !== 'none') fpsEl.textContent = `${Math.round(stats.fps)} FPS · ${NAMES[level]}${mode === 'auto' ? ' (oto)' : ''}`;
}
function placeFps() { // skor tablosunun hemen altında, sağa yaslı (telefonda da üst yazılarla çakışmaz)
  const sc = document.getElementById('scores'), r = sc && sc.offsetParent ? sc.getBoundingClientRect() : null;
  fpsEl.style.top = (r && r.height ? Math.round(r.bottom + 6) : 56) + 'px';
  fpsEl.style.right = (r && r.height ? Math.max(4, Math.round(innerWidth - r.right)) : 10) + 'px';
  fpsEl.style.maxWidth = (r && r.width ? Math.round(r.width) : 200) + 'px'; // skor sütunundan taşmasın (soldaki akış yazısına binmesin)
}
function buildUI() {
  const box = document.getElementById('sndBox');
  btn = document.createElement('button'); btn.id = 'qualBtn'; btn.textContent = '⚙️'; btn.title = 'Görüntü kalitesi ve FPS';
  if (box) box.appendChild(btn); else { btn.style.cssText = 'position:fixed;top:14px;left:14px;z-index:30'; document.body.appendChild(btn); }
  panel = document.createElement('div'); panel.id = 'qualPanel';
  panel.style.cssText = 'position:fixed;z-index:40;display:none;background:#0d1b3ae8;color:#fff;border:2px solid #fff5;border-radius:12px;padding:10px 12px;font:14px system-ui,sans-serif;min-width:210px;box-shadow:0 6px 24px #0008';
  panel.innerHTML = `<div style="font-weight:700;margin-bottom:6px">⚙️ Görüntü kalitesi</div>
    <div id="qualOpts" style="display:grid;grid-template-columns:1fr 1fr;gap:6px"></div>
    <div id="qualNow" style="margin:8px 0 6px;opacity:.85;font-size:12px"></div>
    <label style="display:flex;gap:8px;align-items:center;justify-content:flex-start;cursor:pointer;margin:0;width:auto"><input type="checkbox" id="qualFps" style="width:auto;height:auto;margin:0;flex:none"><span>FPS göstergesi</span></label>
    <div id="qualNote" style="margin-top:6px;font-size:11px;opacity:.7"></div>`;
  document.body.appendChild(panel);
  const opts = panel.querySelector('#qualOpts');
  for (const v of ['auto', 'high', 'medium', 'low']) {
    const b = document.createElement('button'); b.dataset.v = v; b.textContent = NAMES[v];
    b.style.cssText = 'font-size:13px;padding:5px 6px;border-radius:8px;border:2px solid #fff5;background:#ffffff1f;color:#fff;cursor:pointer;box-shadow:none';
    b.onclick = e => { e.stopPropagation(); choose(v); };
    opts.appendChild(b);
  }
  fpsEl = document.createElement('div'); fpsEl.id = 'fpsMeter';
  fpsEl.style.cssText = 'position:fixed;z-index:35;right:10px;top:56px;padding:2px 8px;text-align:right;box-sizing:border-box;border-radius:8px;background:#000a;color:#7dff6b;font:600 12px ui-monospace,monospace;pointer-events:none';
  document.body.appendChild(fpsEl);
  const fpsBox = panel.querySelector('#qualFps');
  fpsBox.checked = get(FPS_KEY) === '1'; fpsEl.style.display = fpsBox.checked ? '' : 'none';
  fpsBox.onchange = () => { set(FPS_KEY, fpsBox.checked ? '1' : '0'); fpsEl.style.display = fpsBox.checked ? '' : 'none'; };
  const place = () => { const r = btn.getBoundingClientRect(), up = r.top > innerHeight / 2;
    panel.style.left = Math.max(6, Math.min(r.left, innerWidth - panel.offsetWidth - 6)) + 'px';
    if (up) { panel.style.top = ''; panel.style.bottom = (innerHeight - r.top + 6) + 'px'; } else { panel.style.bottom = ''; panel.style.top = (r.bottom + 6) + 'px'; } };
  btn.onclick = e => { e.stopPropagation(); if (document.pointerLockElement) document.exitPointerLock(); panel.style.display = panel.style.display === 'none' ? '' : 'none'; if (panel.style.display === '') place(); updateUI(); };
  panel.addEventListener('click', e => e.stopPropagation());
  ['mousedown', 'touchstart'].forEach(ev => panel.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  addEventListener('click', () => { panel.style.display = 'none'; });
  addEventListener('resize', () => { if (panel.style.display === '') place(); });
  updateUI();
}
function updateUI() {
  if (!panel) return;
  for (const b of panel.querySelectorAll('#qualOpts button')) { const on = b.dataset.v === mode; b.style.background = on ? '#ffd166' : '#ffffff1f'; b.style.color = on ? '#1a1a1a' : '#fff'; }
  panel.querySelector('#qualNow').textContent = mode === 'auto' ? `Şu an: ${NAMES[level]} (kare hızına göre kendiliğinden)` : `Şu an: ${NAMES[level]}`;
  panel.querySelector('#qualNote').textContent = BOOT_AA !== (level === 'high') ? 'Kenar yumuşatma sayfa yenilenince değişir.' : '';
}
