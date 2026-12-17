// 🎪 Etkinlikler (istemci): 🎁 Hediye Yağmuru, 🌨️ Kar Fırtınası, 🪩 Yılbaşı Partisi, 👑 Altın Av.
// Sunucu tarafı events-server.js; buraya { t: 'fx', kind: 'event' } mesajı gelir (game.js onFx → onEvent).
// Admin panelindeki düğmeleri de bu dosya ekler (#cdBtn'in altına), index.html'e dokunmadan.
// Performans: efektler yalnızca kamera evde ya da bahçedeyken çizilir (lunapark, kafe, bodrumda gizli);
// parçacık sayısı kalite ayarına bağlı (body.dataset.quality, 'yh-quality' olayı).
import * as THREE from 'three';
import { sfx, duck, setEventAudio } from './sound.js';
import { standUp } from './anim.js';
import { chairs, potato } from './events-games.js'; // 🪑🥔 aynı kayıt yolundan (registerEvent)

// ➕ BAŞKA DOSYADAN ETKİNLİK EKLEMEK (B2, B3 ...): kendi modülünde
//   import { registerEvent } from './events.js';
//   registerEvent('raid', { name: '👹 Uzun Adam Baskını', short: '👹 Baskın', btn: 'uzun açıklama (düğmenin ipucu)', voice: 'ses_adı',
//     startData: () => ({ ... }),          // admin düğmeye basınca başlatma mesajına eklenir (isteğe bağlı)
//     onStart(m, X), onUpd(m, X), onEnd(m, X), update(dt, t, X), stop(X),
//     pill: X => 'üstteki yazı' | null });  // yoksa "ad · kalan sn" yazar
// m: sunucudan gelen { k, ms, pub, fresh } (başlangıç / sonradan giren), { upd: 1, ... } (c.emit), { end: true, ... }.
// Düğme, sayaç, duyuru yazısı, başlangıç / bitiş sesi, "aynı anda tek etkinlik" burada; tanım yalnızca kendi görüntüsüyle uğraşır.
// X: { H (scene, camera, send, feed, big, getMe, myId, avOf), cur ({ k, endAt, total, pub }), here (ev / bahçe mi), Q(), TOUCH, burst(x,y,z,n,renk), standUp(me) }

const EV = {
  rain:  { name: '🎁 Hediye Yağmuru', short: '🎁 Yağmur', btn: '🎁 Hediye yağmuru (45 sn)', voice: 'v_ev_rain' },
  storm: { name: '🌨️ Kar Fırtınası', short: '🌨️ Fırtına', btn: '🌨️ Kar fırtınası (60 sn)', voice: 'v_ev_storm' },
  party: { name: '🪩 Yılbaşı Partisi', short: '🪩 Parti', btn: '🪩 Yılbaşı partisi (45 sn)', voice: 'v_ev_party' },
  hunt:  { name: '👑 Altın Av', short: '👑 Altın av', btn: '👑 Altın av (tek büyük hediye, 2 dk)', voice: 'v_ev_hunt' },
};
const REG = {}; // registerEvent ile eklenenler
export function registerEvent(k, d) {
  if (!/^[a-z][a-z0-9]{1,15}$/.test(k) || EV[k] || REG[k] || !d || !d.name) { console.warn('🎪 registerEvent: geçersiz', k); return; }
  REG[k] = d;
  if (H) buttons();
}
const X = { // kayıtlı etkinliklere verilen yardımcılar
  get H() { return H; }, get cur() { return cur; }, get here() { return !!H && outdoorish(H.camera.position); },
  Q: () => Q(), get TOUCH() { return TOUCH; }, burst: (...a) => burst(...a), standUp,
};
const TOUCH = matchMedia('(pointer: coarse)').matches;
const HOUSE = { x: 10.5, z: 7.5 };                 // game.js snowSpot'taki ev dikdörtgeni
const inHouse = p => Math.abs(p.x) < HOUSE.x && Math.abs(p.z) < HOUSE.z;
const outdoorish = p => p.x <= 60 && p.z >= -60 && p.z <= 38; // ev + bahçe (lunapark, kafe, bodrum değil)
const DISCO = new THREE.Vector3(-4, 2.42, 0.4);     // salonun ortası, tavanın (2.8) hemen altı
const Q = () => document.body.dataset.quality || 'medium';

let H = null;            // game.js'ten: { scene, camera, giftMeshes, send, feed, big, isAdmin }
let cur = null;          // { k, endAt (performance.now), total, gid, known:Set }
const falls = new Map(); // hediye id -> { t0, h, dur }

// ---------- kıvılcım patlamaları (hediye düşünce, sönünce, altın bulununca): tek Points havuzu ----------
const SPK = 260;
let spk, spkPos, spkVel, spkLife;
function burst(x, y, z, n = 14, color = 0xffd166) {
  if (Q() === 'low') n = Math.ceil(n / 2);
  for (let i = 0, c = 0; i < SPK && c < n; i++) {
    if (spkLife[i] > 0) continue;
    spkLife[i] = 0.6 + Math.random() * 0.4; c++;
    spkPos[i * 3] = x; spkPos[i * 3 + 1] = y; spkPos[i * 3 + 2] = z;
    const a = Math.random() * Math.PI * 2, s = 0.8 + Math.random() * 1.6;
    spkVel[i * 3] = Math.cos(a) * s; spkVel[i * 3 + 1] = 1.5 + Math.random() * 2; spkVel[i * 3 + 2] = Math.sin(a) * s;
  }
  spk.material.color.setHex(color);
}
function stepSparks(dt) {
  let any = false;
  for (let i = 0; i < SPK; i++) {
    if (spkLife[i] <= 0) continue;
    any = true; spkLife[i] -= dt;
    if (spkLife[i] <= 0) { spkPos[i * 3 + 1] = -999; continue; }
    spkVel[i * 3 + 1] -= 5 * dt;
    for (let k = 0; k < 3; k++) spkPos[i * 3 + k] += spkVel[i * 3 + k] * dt;
  }
  spk.visible = any;
  if (any) spk.geometry.attributes.position.needsUpdate = true;
}

// ---------- 🌨️ fırtına: kameranın çevresinde yoğun, yan esen kar (evin içine düşmez) + sis ----------
let storm, stormPos, stormN = 0, stormK = 0, fogBase = null, fogSet = null;
const STORM_R = 12, STORM_TOP = 9;
const STORM_FOG = new THREE.Color(0x46506a); let fogCol = null; // tipide sis grileşir (fireworks.js arka plana dokunduğu için gökyüzüne dokunmuyoruz)
const stormCount = () => Math.round({ low: 900, medium: 1800, high: 3200 }[Q()] * (TOUCH ? 0.6 : 1));
function stormSpot(i, cx, cz, top) {
  for (let t = 0; t < 4; t++) {
    const x = cx + (Math.random() * 2 - 1) * STORM_R, z = cz + (Math.random() * 2 - 1) * STORM_R;
    if (!inHouse({ x, z })) { stormPos[i * 3] = x; stormPos[i * 3 + 2] = z; stormPos[i * 3 + 1] = top ? STORM_TOP : Math.random() * STORM_TOP; return; }
  }
  stormPos[i * 3 + 1] = -999; // bu sefer yer bulunamadı (kamera evin ortasında): gizli bekler
}
function dot() { // yuvarlak kar tanesi (kameraya yakın taneler kare görünmesin)
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, '#fff'); r.addColorStop(0.6, '#fffd'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
function buildStorm() {
  const max = Math.round(3200 * (TOUCH ? 0.6 : 1));
  stormPos = new Float32Array(max * 3).fill(-999);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(stormPos, 3));
  storm = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, map: dot(), alphaTest: 0.35, transparent: true, opacity: 0.9, depthWrite: false }));
  storm.frustumCulled = false; storm.visible = false; storm.name = 'EventStorm';
  H.scene.add(storm);
}
function stepStorm(dt, cam, on) {
  // sis: quality.js değiştirirse (seviye değişimi) yeni taban olarak alınır
  const fog = H.scene.fog;
  const want = on ? (inHouse(cam.position) ? 0.65 : 0.38) : 0;
  stormK += (want - stormK) * Math.min(1, dt * (on ? 0.8 : 1.5));
  if (fog) {
    if (!fogBase || (fogSet && (fog.near !== fogSet[0] || fog.far !== fogSet[1]))) fogBase = [fog.near, fog.far];
    if (!fogCol) fogCol = fog.color.clone();
    if (stormK > 0.002) { fog.near = fogBase[0] * (1 - stormK * 0.9); fog.far = fogBase[1] * (1 - stormK); fogSet = [fog.near, fog.far]; fog.color.copy(fogCol).lerp(STORM_FOG, Math.min(1, stormK * 1.8)); }
    else if (fogSet) { fog.near = fogBase[0]; fog.far = fogBase[1]; fog.color.copy(fogCol); fogSet = null; fogBase = null; }
  }
  if (!on && stormK < 0.01) { storm.visible = false; stormN = 0; return; }
  const n = Math.round(stormCount() * Math.min(1, stormK / 0.38 + 0.05));
  if (n !== stormN) { if (n > stormN) for (let i = stormN; i < n; i++) stormSpot(i, cam.position.x, cam.position.z, false); else for (let i = n; i < stormN; i++) stormPos[i * 3 + 1] = -999; stormN = n; }
  storm.visible = true;
  storm.geometry.setDrawRange(0, stormN);
  const cx = cam.position.x, cz = cam.position.z, wind = 4.5;
  for (let i = 0; i < stormN; i++) {
    const j = i * 3;
    if (stormPos[j + 1] < -900) { if ((i & 15) === 0) stormSpot(i, cx, cz, true); continue; }
    stormPos[j] += (wind + Math.sin(i) * 1.2) * dt; stormPos[j + 1] -= (2.2 + (i % 5) * 0.35) * dt; stormPos[j + 2] += Math.cos(i * 1.7) * 0.8 * dt;
    if (stormPos[j + 1] < 0 || Math.abs(stormPos[j] - cx) > STORM_R || Math.abs(stormPos[j + 2] - cz) > STORM_R || inHouse({ x: stormPos[j], z: stormPos[j + 2] })) stormSpot(i, cx, cz, stormPos[j + 1] >= 0);
  }
  storm.geometry.attributes.position.needsUpdate = true;
}

// ---------- 🪩 parti: disko topu, dönen renkli huzmeler, evin lambaları renk değiştirir ----------
let disco, ball, beams, partyLights = null;
const BEAMS = 10;
function buildDisco() {
  disco = new THREE.Group(); disco.name = 'EventDisco'; disco.position.copy(DISCO); disco.visible = false;
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 4), new THREE.MeshBasicMaterial({ color: 0x888888 }));
  string.position.y = 0.2; disco.add(string);
  ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), new THREE.MeshStandardMaterial({ color: 0xdde6ff, metalness: 1, roughness: 0.15, flatShading: true, emissive: 0x334466 }));
  disco.add(ball);
  const cone = new THREE.ConeGeometry(0.55, 3.2, 12, 1, true); cone.translate(0, -1.6, 0); // tepe topta, ağız aşağıda
  beams = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), BEAMS);
  beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage); beams.frustumCulled = false;
  for (let i = 0; i < BEAMS; i++) beams.setColorAt(i, new THREE.Color().setHSL(i / BEAMS, 1, 0.55));
  disco.add(beams);
  H.scene.add(disco);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _c = new THREE.Color();
function stepParty(dt, t, show) {
  disco.visible = show;
  if (!show) return;
  ball.rotation.y += dt * 1.6;
  const n = Q() === 'low' ? 5 : Q() === 'medium' ? 8 : BEAMS;
  beams.count = n;
  for (let i = 0; i < n; i++) {
    const a = t * 0.9 + (i / n) * Math.PI * 2, tilt = 0.55 + Math.sin(t * 1.3 + i) * 0.25;
    _e.set(Math.cos(a) * tilt, 0, Math.sin(a) * tilt); _q.setFromEuler(_e);
    beams.setMatrixAt(i, _m.compose(_p.set(0, 0, 0), _q, _s));
    if ((i + Math.floor(t * 4)) % 3 === 0) beams.setColorAt(i, _c.setHSL((t * 0.15 + i / n) % 1, 1, 0.55));
  }
  beams.instanceMatrix.needsUpdate = true; if (beams.instanceColor) beams.instanceColor.needsUpdate = true;
  if (partyLights) partyLights.forEach((o, i) => o.l.color.setHSL((t * 0.35 + i * 0.21) % 1, 0.9, 0.6));
}
function lightsOn() { // evin içindeki nokta ışıkları (şömine dahil) renk değiştirir; bitince eski renklerine döner
  if (partyLights) return;
  partyLights = [];
  const wp = new THREE.Vector3();
  H.scene.traverse(o => { if (o.isPointLight) { o.getWorldPosition(wp); if (inHouse(wp)) partyLights.push({ l: o, c: o.color.clone() }); } });
}
function lightsOff() { if (partyLights) partyLights.forEach(o => o.l.color.copy(o.c)); partyLights = null; }

// ---------- 👑 altın av: büyük hediye + gökyüzüne uzanan altın ışık sütunu ----------
let pillar;
function buildPillar() {
  pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 30, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  pillar.position.y = 15; pillar.visible = false; pillar.name = 'EventPillar'; pillar.frustumCulled = false;
  H.scene.add(pillar);
}

// ---------- zaman çizelgesi ve arayüz ----------
let pill;
function setPill(text) {
  if (!pill) {
    pill = document.createElement('div'); pill.id = 'evPill';
    pill.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);background:#000a;color:#fff;padding:4px 14px;border-radius:12px;font:700 15px system-ui,sans-serif;z-index:6;pointer-events:none;white-space:nowrap;max-width:60vw;overflow:hidden;text-overflow:ellipsis';
    if (TOUCH) Object.assign(pill.style, { top: '90px', left: 'auto', right: '8px', transform: 'none', fontSize: '12px', padding: '3px 10px' }); // telefonda: skor tablosunun altında, sağda (üstte durum yazısı ve skor var)
    document.body.appendChild(pill);
  }
  pill.style.display = text ? '' : 'none';
  if (text) pill.textContent = text;
}
// admin panelinde #cdBtn'in altında iki sütunlu düğme ızgarası (kısa adlar; uzun açıklama ipucunda)
function buttons() {
  const cd = document.getElementById('cdBtn');
  if (!cd) return;
  let grid = document.getElementById('evGrid');
  if (!grid) {
    const st = document.createElement('style');
    st.textContent = '#evGrid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; } #evGrid button { padding: 7px 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } body.touch #evGrid { gap: 4px; } body.touch #evGrid button { padding: 6px 6px; font-size: 13px; } #evGrid button.busy { opacity: .55; }';
    document.head.appendChild(st);
    grid = document.createElement('div'); grid.id = 'evGrid'; cd.after(grid);
  }
  grid.textContent = '';
  for (const [k, e] of [...Object.entries(EV), ...Object.entries(REG)]) {
    const b = document.createElement('button'); b.dataset.ev = k; b.textContent = e.short || e.name; b.title = e.btn || e.name;
    b.addEventListener('click', () => { if (H.isAdmin()) H.send({ t: 'event', k, ...(REG[k]?.startData?.(X) || {}) }); });
    grid.appendChild(b);
  }
  markButtons();
}
function markButtons() {
  for (const b of document.querySelectorAll('#admin button[data-ev]')) {
    b.classList.toggle('on', !!cur && cur.k === b.dataset.ev);
    b.classList.toggle('busy', !!cur && cur.k !== b.dataset.ev);
  }
}

export function initEvents(h) {
  H = h;
  spkPos = new Float32Array(SPK * 3).fill(-999); spkVel = new Float32Array(SPK * 3); spkLife = new Float32Array(SPK);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(spkPos, 3));
  spk = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd166, size: 0.14, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  spk.frustumCulled = false; spk.visible = false; spk.name = 'EventSparks'; H.scene.add(spk);
  registerEvent('chairs', chairs); registerEvent('potato', potato);
  buildStorm(); buildDisco(); buildPillar(); buttons();
  if (location.search.includes('debug')) window.__ev = { get cur() { return cur; }, storm: () => storm, disco: () => disco, pillar: () => pillar, falls, stats: () => ({ stormN, beams: beams.count, sparks: spkLife.filter(l => l > 0).length }) };
}

function stop(k) {
  if (!cur || cur.k !== k) return;
  if (REG[k]) try { REG[k].stop?.(X); } catch (e) { console.error(e); }
  if (k === 'party') { lightsOff(); setEventAudio('party', 0); }
  if (k === 'storm') setEventAudio('storm', 0);
  if (k === 'hunt') pillar.visible = false;
  falls.clear();
  cur = null; setPill(''); markButtons();
}

// game.js onFx → { kind: 'event', k, ms, total, fresh, gid, end, poof, found, text }
export function onEvent(m) {
  if (!EV[m.k] && !REG[m.k]) return;
  if (m.text) H.feed(m.text);
  if (REG[m.k]) return onReg(REG[m.k], m);
  if (m.found !== undefined) { // 👑 altın hediye bulundu
    sfx('ev_gold', { vol: 0.9 });
    const g = H.giftMeshes.get(cur?.gid); if (g) burst(g.position.x, 0.6, g.position.z, 30, 0xffd34d);
    return;
  }
  if (m.end) {
    for (const [x, z] of m.poof || []) burst(x, 0.4, z, 8, 0xffffff);
    if (cur && cur.k === m.k) { sfx('ev_end', { vol: 0.8 }); stop(m.k); }
    return;
  }
  if (cur && cur.k !== m.k) stop(cur.k);
  cur = { k: m.k, endAt: performance.now() + m.ms, total: m.total || m.ms, gid: m.gid, known: new Set(H.giftMeshes.keys()) };
  if (m.fresh) {
    H.big(EV[m.k].name);
    sfx('ev_start', { vol: 0.85 }); sfx(EV[m.k].voice, { at: 1.6 }); duck(4);
  }
  if (m.k === 'party') { lightsOn(); setEventAudio('party', 1); }
  if (m.k === 'storm') setEventAudio('storm', 1);
  markButtons();
}

function onReg(d, m) {
  const call = (fn, ...a) => { try { return fn?.(...a); } catch (e) { console.error('🎪', m.k, e); } };
  if (m.end) {
    for (const [x, z] of m.poof || []) burst(x, 0.4, z, 8, 0xffffff);
    if (cur && cur.k === m.k) { call(d.onEnd, m, X); sfx('ev_end', { vol: 0.8 }); stop(m.k); }
    return;
  }
  if (m.upd) {
    if (!cur || cur.k !== m.k) return;
    if (m.ms > 0) cur.endAt = performance.now() + m.ms;
    call(d.onUpd, m, X);
    return;
  }
  if (cur) stop(cur.k);
  cur = { k: m.k, endAt: performance.now() + m.ms, total: m.total || m.ms, pub: m.pub || {} };
  if (m.fresh) { H.big(d.name); sfx('ev_start', { vol: 0.85 }); if (d.voice) sfx(d.voice, { at: 1.6 }); duck(4); }
  call(d.onStart, m, X);
  markButtons();
}

// her karede (game.js tick'inde hediyelerin zıplama satırından SONRA çağrılır)
let pillT = 0;
export function updateEvents(dt, t) {
  if (!H) return;
  const cam = H.camera, here = outdoorish(cam.position);
  if (cur && performance.now() > cur.endAt + 4000) stop(cur.k); // sunucudan "bitti" gelmediyse (yeniden başladıysa) kendimiz kapatırız
  stepSparks(dt);
  stepStorm(dt, cam, !!cur && cur.k === 'storm' && here);
  stepParty(dt, t, !!cur && cur.k === 'party' && here);
  if (!cur) return;
  const d = REG[cur.k];
  if (d) {
    try { d.update?.(dt, t, X); } catch (e) { console.error('🎪', cur.k, e); }
    if (!cur) return;
    if ((pillT -= dt) <= 0) {
      pillT = 0.25;
      const sec = Math.max(0, Math.ceil((cur.endAt - performance.now()) / 1000));
      setPill(d.pill ? d.pill(X) : TOUCH ? `${(d.short || d.name).split(' ')[0]} ${sec} sn` : `${d.name} · ${sec} sn`);
    }
    return;
  }
  if (cur.k === 'rain') {
    const now = performance.now();
    for (const [id, m] of H.giftMeshes) {
      if (!cur.known.has(id)) { cur.known.add(id); falls.set(id, { t0: now, h: inHouse(m.position) ? 2.2 : 11, dur: inHouse(m.position) ? 600 : 1300 }); }
      const f = falls.get(id); if (!f) continue;
      const u = (now - f.t0) / f.dur;
      if (u >= 1) { falls.delete(id); m.rotation.x = 0; if (here) { burst(m.position.x, 0.3, m.position.z, 10); sfx('gift_drop', { pos: m.position, range: 18, vol: 0.7, vary: 0.1 }); } continue; }
      m.position.y += f.h * (1 - u) * (1 - u); m.rotation.x = (1 - u) * 3;
    }
  }
  if (cur.k === 'hunt') {
    const g = H.giftMeshes.get(cur.gid);
    if (g) { g.scale.setScalar(2.2); pillar.position.x = g.position.x; pillar.position.z = g.position.z; pillar.material.opacity = 0.22 + Math.sin(t * 3) * 0.08; }
    pillar.visible = !!g && here;
  }
  pillT -= dt;
  if (pillT <= 0) { pillT = 0.25; const sec = Math.max(0, Math.ceil((cur.endAt - performance.now()) / 1000)); setPill(TOUCH ? `${EV[cur.k].name.split(' ')[0]} ${sec} sn` : `${EV[cur.k].name} · ${sec} sn`); }
}
