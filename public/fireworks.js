// 🎆 Havai fişek + 🎉 yılbaşı geri sayımı
// - Admin panelindeki "🎆 Havai fişek" (feat.fireworks) açıkken evin çevresinde, gökyüzünde ara ara fişek patlar.
//   Ev çatısız olduğu için içeriden de (duvarların / pencerelerin üstünden) görünür.
// - "🎉 Geri sayım" herkesin ekranında 10 sn sayar; sonunda MUTLU YILLAR! yazısı ve büyük gösteri.
// - Sesler: ElevenLabs dosyaları (sound.js: deliver, v_hohoho) + burada WebAudio ile üretilen ıslık / patlama / çıtırtı.
// Telefon için: kıvılcımlar tek bir THREE.Points'te, sabit büyüklükte bir havuzda (dolunca en eskisi yeniden kullanılır).
import * as THREE from 'three';
import { sfx, sfxPart, sfxOut, duck } from './sound.js';

const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const MAX = 1600;                    // havuzun en büyük hâli (Yüksek kalite); kullanılan kısmı Q.cap
// ⚙️ Kalite (B2'nin quality.js'i body.dataset.quality = low / medium / high yazar, değişince 'yh-quality' olayı gönderir).
// Değer yoksa eski davranış: telefonda orta, bilgisayarda yüksek. cap: aynı anda en çok kıvılcım, burst: patlama başına,
// rockets: havada aynı anda en çok roket, flash: gökyüzü / oda parlaması (0-1), trail: roket izi (her karede kıvılcım olasılığı),
// fin: final gösterisinde roketler arası süre (sn) ve üçlü atış olasılığı
const QUALITY = {
  low:    { cap: 400,  burst: 26, rockets: 3,  flash: 0.4, trail: 0.4, fin: [0.45, 0.75], triple: 0,    size: 4 },
  medium: { cap: 800,  burst: 50, rockets: 6,  flash: 0.8, trail: 0.7, fin: [0.24, 0.42], triple: 0.15, size: 4 },
  high:   { cap: 1600, burst: 90, rockets: 12, flash: 1,   trail: 1,   fin: [0.18, 0.32], triple: 0.25, size: 4.5 },
};
let Q = QUALITY.high;
function setQuality(level) {
  const q = QUALITY[level] || (TOUCH ? { ...QUALITY.medium, cap: 700, burst: 46, rockets: 8 } : QUALITY.high);
  if (q === Q) return;
  if (pts) { // havuz küçüldüyse sınırın dışında kalan kıvılcımları söndür
    for (let i = q.cap; i < Q.cap; i++) { life[i] = 0; posA[i * 3 + 1] = -999; colA[i * 3] = colA[i * 3 + 1] = colA[i * 3 + 2] = 0; }
    pts.geometry.setDrawRange(0, q.cap); pts.material.size = q.size;
    pts.geometry.attributes.position.needsUpdate = pts.geometry.attributes.color.needsUpdate = true;
  }
  if (head >= q.cap) head = 0;
  Q = q;
}
const GRAV = 5.5;                    // kıvılcımlar yavaşça düşsün
const PALETTE = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xc77dff, 0xff9f1c, 0xffffff, 0x80ffdb, 0xff5ec4];
const GOLD = new THREE.Color(0xffc65c), TRAIL = new THREE.Color(0xffb46b);
const CD_MS = 10000, FINALE = 11;    // geri sayım süresi, sonundaki gösterinin süresi (sn)

// ---------------------------- Kıvılcım havuzu ----------------------------
let pts = null, posA, colA, bgBase = null, scn = null, cam = null, hemi = null, hemiBase = null;
const vel = new Float32Array(MAX * 3), base = new Float32Array(MAX * 3);
const life = new Float32Array(MAX), maxLife = new Float32Array(MAX), drag = new Float32Array(MAX), grav = new Float32Array(MAX);
const twinkle = new Uint8Array(MAX);
let head = 0, busyT = 0;             // busyT: son kıvılcımdan beri geçen süre (boştayken güncelleme atlanır)
setQuality(document.body?.dataset.quality);
addEventListener('yh-quality', e => setQuality(e.detail?.level ?? document.body.dataset.quality));
const flash = new THREE.Color(), flashCol = new THREE.Color(); let flashK = 0;

function dotTexture() { // yumuşak yuvarlak nokta
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function init(scene) {
  scn = scene; setQuality(document.body.dataset.quality); // quality.js bizden sonra yüklendiyse
  const geo = new THREE.BufferGeometry();
  posA = new Float32Array(MAX * 3).fill(-999); colA = new Float32Array(MAX * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(posA, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(colA, 3).setUsage(THREE.DynamicDrawUsage));
  // sabit piksel boyu: fişekler çok uzakta (ufukta) patladığı için uzaklıkla küçülmesinler
  geo.setDrawRange(0, Q.cap);
  pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: Q.size, sizeAttenuation: false, map: dotTexture(), vertexColors: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  pts.frustumCulled = false;
  pts.renderOrder = -1; // pencere camlarından önce çizilsin: camın arkasında da görünsün
  scene.add(pts);
  if (scene.background?.isColor) bgBase = scene.background.clone();
  if (location.search.includes('debug')) window.__fw = { rockets, aim, lis, dbg, pts: () => pts, cam: () => cam, finale: sec => { finale = sec; }, q: () => Q, far: () => { let m = 0; if (!cam || !pts) return 0; for (let i = 0; i < MAX; i++) if (life[i] > 0 && posA[i * 3 + 1] > -900) m = Math.max(m, Math.hypot(posA[i * 3] - cam.position.x, posA[i * 3 + 1] - cam.position.y, posA[i * 3 + 2] - cam.position.z)); return m; }, alive: () => { let c = 0; for (let i = 0; i < MAX; i++) if (life[i] > 0) c++; return c; }, sounds: () => { boom(80, true); crackle(80); launchSound(1.1, 80); } }; // ?debug: hata ayıklama
  hemi = scene.children.find(o => o.isHemisphereLight) || null; // patlamalar odayı da renkli aydınlatsın
  if (hemi) hemiBase = hemi.color.clone();
  buildOverlay();
}
function spark(x, y, z, vx, vy, vz, l, c, d = 1.3, g = GRAV, tw = 0) {
  const i = head; head = (head + 1) % Q.cap;
  posA[i * 3] = x; posA[i * 3 + 1] = y; posA[i * 3 + 2] = z;
  vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
  base[i * 3] = c.r; base[i * 3 + 1] = c.g; base[i * 3 + 2] = c.b;
  life[i] = maxLife[i] = l; drag[i] = d; grav[i] = g; twinkle[i] = tw;
  busyT = 0;
}
function stepSparks(dt) {
  const n = Q.cap;
  for (let i = 0; i < n; i++) {
    if (life[i] <= 0) continue;
    const j = i * 3;
    life[i] -= dt;
    if (life[i] <= 0) { posA[j + 1] = -999; colA[j] = colA[j + 1] = colA[j + 2] = 0; continue; }
    const k = Math.exp(-drag[i] * dt);
    vel[j] *= k; vel[j + 1] = vel[j + 1] * k - grav[i] * dt; vel[j + 2] *= k;
    posA[j] += vel[j] * dt; posA[j + 1] += vel[j + 1] * dt; posA[j + 2] += vel[j + 2] * dt;
    const f = life[i] / maxLife[i];
    let a = f < 0.35 ? f / 0.35 : 1;
    if (twinkle[i]) a *= Math.random() < 0.5 ? 0.15 : 1;
    colA[j] = base[j] * a; colA[j + 1] = base[j + 1] * a; colA[j + 2] = base[j + 2] * a;
  }
  const P = pts.geometry.attributes.position, C = pts.geometry.attributes.color; // sadece kullanılan kısmı GPU'ya gönder
  P.clearUpdateRanges(); P.addUpdateRange(0, n * 3); P.needsUpdate = true;
  C.clearUpdateRanges(); C.addUpdateRange(0, n * 3); C.needsUpdate = true;
}

// ---------------------------- Roketler ve patlamalar ----------------------------
const rockets = [];
const tmp = new THREE.Color(), tmp2 = new THREE.Color();
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// Patlama yeri: kamera oyuncunun arkasından aşağı baktığı için gökyüzünden sadece ufka yakın ince bir şerit görünür
// (ekranın üstünü çoğu zaman uzaktaki karlı zemin kaplar). Bu yüzden fişekler her oyuncunun ekranında ayrı ayrı,
// bakılan yöne, karlı zeminin bittiği yerin ötesine (75-105 m) ve görünen gökyüzü şeridine nişanlanır.
// k: uzaklık ölçeği (uzaktaki patlama da ekranda aynı büyüklükte görünsün diye hızlar / yerçekimi bununla çarpılır)
const fwd = new THREE.Vector3();
// Uzaktaki kafe ve bodrum odaları birer kutu: arkalarında kalan fişeği kapatırlar, oraya nişanlanmaz
const ROOMS = [{ x1: -7.5, x2: 7.5, z1: -80.5, z2: -68.5 }, { x1: -5.5, x2: 5.5, z1: 40.5, z2: 49.5 }];
function hidesBehindRoom(ax, az, bx, bz) { // kamera (a) -> patlama (b) doğrusu bir odanın içinden geçiyor mu
  for (const r of ROOMS) {
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[ax, bx - ax, r.x1, r.x2], [az, bz - az, r.z1, r.z2]]) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
      let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) break;
    }
    if (t0 <= t1) return true;
  }
  return false;
}
function aim() {
  if (cam && lis.where !== 'deep') {
    cam.getWorldDirection(fwd);
    const yaw = Math.atan2(fwd.x, fwd.z), elev = Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1));
    const half = THREE.MathUtils.degToRad(cam.fov / 2), top = elev + half, side = Math.atan(Math.tan(half) * cam.aspect);
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, edge = -Math.atan2(cy, 62); // bundan aşağısını karlı zemin kapatır
    // ⚙️ Düşük / Orta kalitede kameranın görüş mesafesi (far) 60 / 90 m: kıvılcımlar onun içinde kalsın (patlama yarıçapı ~7·k m)
    const dMax = Math.min(105, (cam.far || 200) * 0.8 - 4), dMin = Math.min(75, dMax * 0.85);
    for (let i = 0; i < 8; i++) {
      const az = i < 6 && Math.random() < 0.85 ? yaw + rnd(-0.85, 0.85) * side : Math.random() * Math.PI * 2;
      const D = rnd(dMin, dMax);
      // karlı zemin 60 m'de biter: daha yakındaysa patlamanın merkezi yerden en az 4·k m yukarıda olsun (yarısı karın içine gömülmesin)
      const low = D < 62 ? Math.atan2(4 * D / 45 - cy, D) : edge + 0.035;
      const e = THREE.MathUtils.clamp(top - rnd(0.08, 0.15), low, 0.5);
      const x = cx + Math.sin(az) * D, z = cz + Math.cos(az) * D;
      if (i < 7 && hidesBehindRoom(cx, cz, x, z)) continue;
      return { x, z, h: cy + Math.tan(e) * D, k: D / 45, rise: rnd(8, 12) * D / 45 };
    }
  }
  const a = Math.random() * Math.PI * 2, r = rnd(18, 30), h = rnd(10, 16); // bodrumda / kafedeyken: evin çevresinde (görünmez, duyulur)
  return { x: Math.cos(a) * r, z: Math.sin(a) * r * 0.85, h, k: 1, rise: h };
}
function launch(big = false) {
  if (rockets.length >= Q.rockets) return;
  const p = aim(), dx = rnd(-1.5, 1.5) * p.k, dz = rnd(-1.5, 1.5) * p.k, dur = rnd(0.9, 1.3);
  rockets.push({ x0: p.x - dx, z0: p.z - dz, x: p.x - dx, y: p.h - p.rise, z: p.z - dz, dx, dz, y0: p.h - p.rise, rise: p.rise, k: p.k, age: 0, dur, big });
  const d = distTo(p.x, 0, p.z);
  launchSound(dur, d);
}
function stepRockets(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i]; r.age += dt;
    const s = Math.min(1, r.age / r.dur), e = 1 - (1 - s) * (1 - s);
    r.x = r.x0 + r.dx * s; r.z = r.z0 + r.dz * s; r.y = r.y0 + r.rise * e;
    if (Q.trail >= 1 || Math.random() < Q.trail) spark(r.x, r.y, r.z, rnd(-0.3, 0.3) * r.k, rnd(-1.5, -0.5) * r.k, rnd(-0.3, 0.3) * r.k, rnd(0.3, 0.55), TRAIL, 2, r.k);
    if (s >= 1) { rockets.splice(i, 1); burst(r.x, r.y, r.z, r.big, r.k); }
  }
}
function burst(x, y, z, big, k = 1) {
  const type = pick(['peony', 'peony', 'ring', 'willow', 'crackle']);
  const n = Math.round(Q.burst * (big ? 1.4 : 1) * (type === 'ring' ? 0.7 : 1));
  const S = (big ? 10 : 8) * rnd(0.85, 1.1) * k, G = GRAV * k;
  tmp.setHex(pick(PALETTE)); tmp2.setHex(pick(PALETTE));
  // halka için rastgele bir düzlem
  const u = new THREE.Vector3(rnd(-1, 1), rnd(-0.3, 0.3), rnd(-1, 1)).normalize(), w = new THREE.Vector3(0, 1, 0).cross(u).normalize();
  for (let i = 0; i < n; i++) {
    let vx, vy, vz;
    if (type === 'ring') {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      vx = (u.x * c + w.x * s) * S; vy = (u.y * c + w.y * s) * S; vz = (u.z * c + w.z * s) * S;
    } else { // küre üzerinde eşit dağılım, kabuk gibi (hızlar birbirine yakın)
      const t = rnd(-1, 1), a = Math.random() * Math.PI * 2, q = Math.sqrt(1 - t * t), sp = S * rnd(0.82, 1);
      vx = q * Math.cos(a) * sp; vy = t * sp; vz = q * Math.sin(a) * sp;
    }
    if (type === 'willow') spark(x, y, z, vx * 0.7, vy * 0.7, vz * 0.7, rnd(2.4, 3.2), GOLD, 1.9, G * 0.75, 1);
    else spark(x, y, z, vx, vy, vz, rnd(1.3, 2.0), i % 2 && type !== 'ring' ? tmp2 : tmp, 1.35, G, type === 'crackle' && i % 2 ? 1 : 0);
  }
  for (let i = 0; i < 6; i++) spark(x, y, z, 0, 0, 0, 0.14, WHITE.copy(tmp).lerp(ONE, 0.6), 0, 0);
  flashCol.copy(type === 'willow' ? GOLD : tmp); flashK = Math.min(1, flashK + (big ? 0.6 : 0.35));
  const d = distTo(x, y, z);
  boom(d, big);
  if (type === 'crackle') crackle(d);
}
const WHITE = new THREE.Color(), ONE = new THREE.Color(1, 1, 1);

// ---------------------------- Sesler (WebAudio ile, kredi harcamadan) ----------------------------
const lis = { x: 0, y: 0, z: 0, on: false, where: 'out' }; // dinleyici: oyuncunun yeri
let noiseBuf = null, whistles = 0;
const dbg = { noAudio: false, noFlash: false };
let boomOk = 0, crackOk = 0; // final gösterisinde aynı anda çok fazla ses düğümü kurulmasın (telefon)
function distTo(x, y, z) { return lis.on ? Math.hypot(x - lis.x, y - lis.y, z - lis.z) : 80; }
const att = d => Math.max(0.25, 1 - d / 220); // uzaklıkla kısılma (fişekler 75-105 m ötede)
function audio() {
  if (dbg.noAudio) return null;
  const out = sfxOut(); if (!out) return null;
  const ctx = out.context;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return { ctx, out };
}
// içerideyken sesler boğuk ve kısık gelsin
const muffle = () => ({ out: [1, 9000], house: [0.6, 900], deep: [0.22, 350] }[lis.where]);
function chain(ctx, out, vol, lp) {
  const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.connect(g);
  return { g, f };
}
// ElevenLabs dosyaları (fw_launch / fw_boom / fw_crackle) önce denenir; yüklenmemişse aşağıdaki kodla üretilen sesler çalar
let launches = 0;
function launchSound(dur, d) {
  const a = audio(); if (!a) return;
  const [mv, mlp] = muffle();
  if (launches < 2 && sfx('fw_launch', { vol: att(d) * 0.35 * mv, rate: rnd(0.9, 1.15) * 1.6 / Math.max(1, dur * 1.25), lp: mlp < 9000 ? mlp : 0 })) {
    launches++; setTimeout(() => launches--, 1200); return;
  }
  if (Math.random() < 0.45 && whistles < 2) whistle(dur, d); else thump(d);
}
function boom(d, big) {
  const a = audio(); if (!a) return;
  const { ctx, out } = a, [mv, mlp] = muffle();
  if (ctx.currentTime < boomOk) return; boomOk = ctx.currentTime + (TOUCH ? 0.2 : 0.14);
  const vol = att(d) ** 1.2 * (big ? 0.55 : 0.4) * mv;
  const t0 = ctx.currentTime + Math.min(0.25, d / 340); // ses ışıktan biraz sonra gelir
  if (sfx('fw_boom', { vol: vol * 1.7, at: t0 - ctx.currentTime, rate: rnd(0.85, 1.15) * (big ? 0.9 : 1), lp: mlp < 9000 ? mlp : 0 })) return;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.playbackRate.value = rnd(0.8, 1.1);
  const c = chain(ctx, out, vol, Math.min(mlp, big ? 1600 : 1200));
  n.connect(c.f);
  c.g.gain.setValueAtTime(0, t0); c.g.gain.linearRampToValueAtTime(vol, t0 + 0.006); c.g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.5);
  n.start(t0, Math.random()); n.stop(t0 + 1.6);
  const o = ctx.createOscillator(), og = ctx.createGain(); // tok "güm"
  o.frequency.setValueAtTime(95, t0); o.frequency.exponentialRampToValueAtTime(32, t0 + 0.35);
  og.gain.setValueAtTime(vol * 1.4, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
  o.connect(og).connect(out); o.start(t0); o.stop(t0 + 0.6);
}
function whistle(dur, d) {
  const a = audio(); if (!a) return;
  const { ctx, out } = a, [mv, mlp] = muffle();
  const vol = att(d) * 0.05 * mv, t0 = ctx.currentTime;
  const o = ctx.createOscillator(), c = chain(ctx, out, vol, mlp);
  o.type = 'sine'; o.frequency.setValueAtTime(rnd(700, 900), t0); o.frequency.exponentialRampToValueAtTime(rnd(1900, 2600), t0 + dur);
  c.g.gain.setValueAtTime(0, t0); c.g.gain.linearRampToValueAtTime(vol, t0 + 0.1); c.g.gain.setValueAtTime(vol, t0 + dur * 0.8); c.g.gain.linearRampToValueAtTime(0, t0 + dur);
  o.connect(c.f); o.start(t0); o.stop(t0 + dur + 0.05);
  whistles++; o.onended = () => whistles--;
}
function thump(d) { // ıslıksız kalkış: kısa "füüş"
  const a = audio(); if (!a) return;
  const { ctx, out } = a, [mv] = muffle();
  const vol = att(d) * 0.12 * mv, t0 = ctx.currentTime;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf;
  const c = chain(ctx, out, vol, 500); n.connect(c.f);
  c.g.gain.setValueAtTime(0, t0); c.g.gain.linearRampToValueAtTime(vol, t0 + 0.03); c.g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
  n.start(t0, Math.random()); n.stop(t0 + 0.4);
}
function crackle(d) { // patlamadan sonra pıtır pıtır çıtırtı
  const a = audio(); if (!a) return;
  const { ctx, out } = a, [mv, mlp] = muffle();
  if (ctx.currentTime < crackOk) return; crackOk = ctx.currentTime + 0.8;
  const vol = att(d) * 0.25 * mv, start = ctx.currentTime + Math.min(0.25, d / 340) + 0.35;
  if (sfx('fw_crackle', { vol: vol * 1.6, at: start - ctx.currentTime, rate: rnd(0.9, 1.1), lp: mlp < 9000 ? mlp : 0 })) return;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
  const c = chain(ctx, out, vol, mlp); hp.connect(c.f); c.g.gain.value = vol;
  for (let i = 0; i < (TOUCH ? 10 : 18); i++) {
    const t = start + Math.random() * 1.1, n = ctx.createBufferSource(), g = ctx.createGain();
    n.buffer = noiseBuf; g.gain.setValueAtTime(rnd(0.4, 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    n.connect(g).connect(hp); n.start(t, Math.random()); n.stop(t + 0.04);
  }
}
function tick(final) { // geri sayımın her saniyesi
  const a = audio(); if (!a) return;
  const { ctx, out } = a, t0 = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = final ? 1320 : 880;
  g.gain.setValueAtTime(final ? 0.22 : 0.14, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + (final ? 0.35 : 0.18));
  o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.4);
}

// ---------------------------- Geri sayım ekranı ----------------------------
// v_countdown.mp3 içindeki her kelimenin yeri (sn, ElevenLabs'ın verdiği zaman damgaları): sayı ekranda değişince o parça çalar
const VOICE = { 10: [0.12, 0.72], 9: [0.92, 0.88], 8: [1.93, 0.88], 7: [2.97, 0.72], 6: [3.88, 0.8], 5: [4.84, 0.78],
  4: [5.83, 0.88], 3: [6.76, 0.84], 2: [7.6, 0.84], 1: [8.44, 0.78], 0: [9.22, 1.25] }; // 0: "MUTLU YILLAR!"
const say = n => sfxPart('v_countdown', VOICE[n][0], VOICE[n][1], { vol: n ? 1 : 1.1 });
let skyOn = false, cdEl, cdNum, nyEl, cd = null, finale = 0, launchT = 0, wasOn = false;
function buildOverlay() {
  const st = document.createElement('style');
  st.textContent = `
  #timer { transition: opacity .6s; }
  body.fw-sky #timer { opacity: .18; } /* gösteri sırasında üstteki başlık fişeklerin önünü kapatmasın */
  #fwCd { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; flex-direction: column; pointer-events: none; z-index: 40; }
  #fwCd.on { display: flex; }
  #fwCd .t { font-size: clamp(16px, 3vw, 24px); font-weight: 800; color: #ffd166; text-shadow: 0 2px 8px #000a; letter-spacing: 1px; }
  #fwCd .n { font-size: clamp(110px, 24vw, 220px); font-weight: 900; color: #fff; line-height: 1; text-shadow: 0 0 30px #4cc9f0, 0 6px 18px #000c; }
  #fwCd .n.hot { color: #ffd166; text-shadow: 0 0 40px #ff4d6d, 0 6px 18px #000c; }
  #fwCd .n.pop { animation: fwPop .9s ease-out; }
  @keyframes fwPop { 0% { transform: scale(1.7); opacity: 0; } 25% { opacity: 1; } 100% { transform: scale(1); opacity: .85; } }
  #fwNY { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; flex-direction: column; pointer-events: none; z-index: 40; text-align: center; }
  #fwNY.on { display: flex; animation: fwNY 7s ease-out forwards; }
  #fwNY b { font-size: clamp(54px, 12vw, 130px); font-weight: 900; background: linear-gradient(90deg, #ff4d6d, #ffd166, #06d6a0, #4cc9f0, #c77dff);
    -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 4px 14px #000c); }
  #fwNY span { font-size: clamp(28px, 6vw, 56px); font-weight: 800; color: #fff; text-shadow: 0 0 20px #ffd166, 0 4px 10px #000c; }
  @keyframes fwNY { 0% { transform: scale(.3); opacity: 0; } 8% { transform: scale(1.15); opacity: 1; } 14% { transform: scale(1); } 80% { opacity: 1; } 100% { opacity: 0; } }`;
  document.head.appendChild(st);
  cdEl = document.createElement('div'); cdEl.id = 'fwCd';
  cdEl.innerHTML = '<div class="t">🎉 YILBAŞI GERİ SAYIMI 🎉</div><div class="n"></div>';
  cdNum = cdEl.querySelector('.n');
  const now = new Date(), year = now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0); // aralıkta oynanıyorsa gelecek yıl
  nyEl = document.createElement('div'); nyEl.id = 'fwNY';
  nyEl.innerHTML = `<b>MUTLU YILLAR!</b><span>🎆 ${year} 🎆</span>`;
  document.body.append(cdEl, nyEl);
}
// sunucudan "countdown" gelince herkeste aynı anda başlar (ms: kalan süre)
export function startCountdown(ms = CD_MS) {
  if (!cdEl) return; // sahne daha kurulmadı
  cd = { end: performance.now() + ms, last: -1 };
  nyEl.classList.remove('on'); cdEl.classList.add('on');
  duck(ms / 1000 + FINALE);
}
function stepCountdown() {
  if (!cd) return;
  const left = (cd.end - performance.now()) / 1000;
  if (left <= 0) { // 🎆 sıfır!
    cd = null; cdEl.classList.remove('on');
    if (left < -3) return; // sekme arka plandaydı (kareler durmuştu): geç kalmış gösteriyi oynatma
    void nyEl.offsetWidth; nyEl.classList.add('on');
    finale = FINALE; launchT = 0;
    for (let i = 0; i < Math.min(4, Q.rockets); i++) launch(true);
    say(0) || tick(true);                                            // "MUTLU YILLAR!"
    sfx('crowd_cheer', { at: 0.15, vol: 0.8 }) || sfx('deliver', { vol: 0.9 }); // kalabalık sevinç çığlığı
    sfx('v_hohoho', { at: 2.6, vol: 0.8 });
    return;
  }
  const n = Math.ceil(left);
  if (n !== cd.last) {
    cd.last = n; cdNum.textContent = n;
    cdNum.classList.toggle('hot', n <= 3);
    cdNum.classList.remove('pop'); void cdNum.offsetWidth; cdNum.classList.add('pop');
    say(n) || tick(false);
  }
}

// ---------------------------- Her kare ----------------------------
// on: feat.fireworks, pos: oyuncunun yeri (lobi: null), camera: fişekleri bakılan yöne nişanlamak için
export function updateFireworks(dt, scene, on, pos, camera) {
  if (!pts) init(scene);
  cam = camera || null;
  if (pos) {
    lis.x = pos.x; lis.y = pos.y; lis.z = pos.z; lis.on = true;
    lis.where = pos.z > 38 || pos.z < -60 ? 'deep' : Math.abs(pos.x) < 10.2 && Math.abs(pos.z) < 7.2 ? 'house' : 'out'; // bodrum / kafe : ev : bahçe
  } else lis.on = false;
  stepCountdown();
  if (on && !wasOn) launchT = 0.4; // açılınca hemen başlasın
  wasOn = on;
  // başlık yalnızca fişek gerçekten görünürken solsun: geri sayım / final her yerde; normalde dışarıda ya da evde (çatısız)
  // ve havada roket / kıvılcım varken. Kafe ve bodrumda (deep) gökyüzü görünmez, başlık normal kalır.
  const sky = finale > 0 || !!cd || (on && lis.on && lis.where !== 'deep' && (rockets.length > 0 || busyT < 2.5));
  if (sky !== skyOn) { skyOn = sky; document.body.classList.toggle('fw-sky', sky); }
  if (finale > 0) {
    finale -= dt; launchT -= dt;
    if (launchT <= 0) { const k = Math.random() < Q.triple ? 3 : 1; for (let i = 0; i < k; i++) launch(Math.random() < 0.5); launchT = rnd(Q.fin[0], Q.fin[1]); }
  } else if (on) {
    launchT -= dt;
    if (launchT <= 0) { launch(Math.random() < 0.2); if (Math.random() < 0.2) launch(); launchT = rnd(0.7, 1.8); }
  }
  busyT += dt;
  if (rockets.length || busyT < 3.5) { stepRockets(dt); stepSparks(dt); }
  // patlamalar gökyüzünü ve odayı bir an renkli aydınlatsın (bodrum ve kafede değil)
  flashK = Math.max(0, flashK - dt * 2.2);
  const f = lis.where === 'deep' || dbg.noFlash ? 0 : flashK * Q.flash;
  if (bgBase && scene.background?.isColor) {
    if (f > 0.001) scene.background.copy(bgBase).lerp(flash.copy(flashCol).multiplyScalar(0.35), f * 0.5);
    else if (!scene.background.equals(bgBase)) scene.background.copy(bgBase);
  }
  if (hemi) {
    if (f > 0.001) hemi.color.copy(hemiBase).lerp(flashCol, f * 0.45);
    else if (!hemi.color.equals(hemiBase)) hemi.color.copy(hemiBase);
  }
}
