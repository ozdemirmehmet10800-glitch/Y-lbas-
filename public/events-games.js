// 🎪 Oyunlu etkinlikler (istemci): 🪑 Sandalye Kapmaca, 🥔 Sıcak Patates.
// events.js bunları registerEvent ile kaydeder (B2 / B3'ün etkinlikleri de aynı yoldan). Sunucu: events-games.js (kök).
// Çizim: sandalye kapmacada açık oturak işaretleri 2 çağrı (yalnızca "otur" anında), patates 2 çağrı. Işık kaynağı yok.
import * as THREE from 'three';
import { sfx, setEventAudio } from './sound.js';
import { SLOTS } from './anim.js';

const add = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const mine = (X, ids) => (ids || []).includes(X.H.myId());
let standT = 0;
function keepStanding(X, dt) { // müzik çalarken / patates elindeyken oturulmaz
  const me = X.H.getMe();
  if ((standT -= dt) > 0 || !me?.pose) return;
  standT = 0.5; X.standUp(me);
}

// ---------------- 🪑 Sandalye Kapmaca ----------------
const MAXO = 12;
let ring, col, chairSt = null;
function buildChairs(scene) {
  // normal karışım: karın beyazında da yeşil görünsün (toplamalı karışım beyazda kaybolur)
  ring = new THREE.InstancedMesh(new THREE.TorusGeometry(0.45, 0.07, 6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1fe05a }), MAXO);
  col = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.4, 2.4, 14, 1, true).translate(0, 1.2, 0), new THREE.MeshBasicMaterial({ color: 0x22dd55, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }), MAXO);
  for (const o of [ring, col]) { o.count = 0; o.frustumCulled = false; o.visible = false; o.name = 'EventChairs'; scene.add(o); }
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
function setChairs(st, m) {
  if (m.phase) { st.phase = m.phase; st.open = m.open || []; }
  if (m.alive) st.alive = m.alive;
  if (m.round) st.round = m.round;
}
export const chairs = {
  name: '🪑 Sandalye Kapmaca', short: '🪑 Sandalye', btn: '🪑 Sandalye kapmaca: müzik durunca açık oturağa otur, oturamayan elenir (en az 2 kişi)',
  // oturaklar başlatan adminin sayfasından gider (anim.js SLOTS); sunucu bölgeye göre süzer
  startData: () => ({ seats: SLOTS.filter(s => s.k === 'sit' && !s.moving).slice(0, 150).map(s => [+s.x.toFixed(2), +s.h.toFixed(2), +s.z.toFixed(2)]) }),
  onStart(m, X) {
    if (!ring) buildChairs(X.H.scene);
    chairSt = { phase: 'music', open: [], alive: [], round: 1, grabEnd: 0 };
    setChairs(chairSt, m.pub || {});
    setEventAudio('game', 1); setEventAudio('party', chairSt.phase === 'music' ? 1 : 0);
    if (!mine(X, chairSt.alive)) X.H.feed('🪑 Sen izleyicisin; bir sonraki oyunda katılırsın.');
  },
  onUpd(m, X) {
    const st = chairSt; if (!st) return;
    const was = st.phase, me = X.H.getMe(), alive = mine(X, st.alive);
    setChairs(st, m);
    if (m.stand && me?.pose) X.standUp(me);
    if (m.elim) {
      sfx('ev_whistle', { vol: 0.8 });
      if (mine(X, m.elim)) X.H.big('😵 Elendin! Artık izleyicisin');
    }
    if (m.phase === 'grab' && was !== 'grab') {
      setEventAudio('party', 0); st.grabEnd = performance.now() + (m.ms || 6000);
      if (alive) { X.H.big('🪑 Müzik durdu! Parlayan yere otur (E)'); sfx('ev_gold', { vol: 0.8 }); }
    }
    if (m.phase === 'music' && was !== 'music') {
      setEventAudio('party', 1);
      if (mine(X, st.alive)) X.H.big(`🎵 ${st.round}. tur: ${st.alive.length} kişi, ${st.alive.length - 1} oturak`);
    }
  },
  onEnd(m, X) { if (m.winner !== undefined && m.winner === X.H.myId()) X.H.big('🏆 Kazandın! +5'); },
  stop() { setEventAudio('party', 0); setEventAudio('game', 0); if (ring) ring.visible = col.visible = false; chairSt = null; },
  update(dt, t, X) {
    const st = chairSt; if (!st || !ring) return;
    const alive = mine(X, st.alive);
    if (st.phase === 'music' && alive) keepStanding(X, dt);
    const show = st.phase === 'grab' && X.here && st.open.length > 0;
    ring.visible = col.visible = show;
    if (!show) return;
    const n = Math.min(st.open.length, MAXO), pulse = 1 + Math.sin(t * 6) * 0.12;
    for (let i = 0; i < n; i++) {
      const [x, h, z] = st.open[i];
      _m.compose(_p.set(x, h + 0.05, z), _q, _s.setScalar(pulse)); ring.setMatrixAt(i, _m);
      _m.compose(_p.set(x, Math.max(0, h - 0.4), z), _q, _s.set(1, 1, 1)); col.setMatrixAt(i, _m);
    }
    ring.count = col.count = n;
    ring.instanceMatrix.needsUpdate = col.instanceMatrix.needsUpdate = true;
    col.material.opacity = 0.32 + Math.sin(t * 6) * 0.1;
  },
  pill(X) {
    const st = chairSt; if (!st) return '';
    const watch = mine(X, st.alive) ? '' : ' · izleyici', n = st.alive.length;
    if (st.phase === 'grab') {
      const sec = Math.max(0, Math.ceil((st.grabEnd - performance.now()) / 1000));
      return X.TOUCH ? `🪑 Otur! ${sec}` : `🪑 Otur! ${sec} sn · ${n} kişi${watch}`;
    }
    return X.TOUCH ? `🎵 ${n} kişi` : `🪑 ${st.round}. tur · 🎵 müzik · ${n} kişi${watch}`;
  },
};

// ---------------- 🥔 Sıcak Patates ----------------
let pot, glow, potSt = null;
function buildPotato(scene) {
  const g = new THREE.Group(); g.name = 'EventPotato';
  pot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 1).scale(1.25, 0.9, 0.9), new THREE.MeshBasicMaterial({ color: 0xc98a3a }));
  glow = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), add(0xff6a1a)); glow.material.opacity = 0.32; // parlama patatesi örtmesin
  g.add(pot, glow); g.visible = false; scene.add(g);
  return g;
}
let potG = null;
const holderPos = (X, id) => X.H.avOf(id)?.root?.position || null;
export const potato = {
  name: '🥔 Sıcak Patates', short: '🥔 Patates', btn: '🥔 Sıcak patates: birine yaklaşıp elinden kurtul; patladığında elinde kalan sersemler, −2 puan (en az 2 kişi)',
  onStart(m, X) {
    if (!potG) potG = buildPotato(X.H.scene);
    potSt = { holder: m.pub?.holder, tickT: 0.5 };
    if (potSt.holder === X.H.myId()) X.H.big('🥔 Patates sende! Birine yaklaş!');
  },
  onUpd(m, X) {
    if (!potSt) return;
    const me = X.H.getMe();
    if (m.stand && me?.pose) X.standUp(me);
    if (m.holder === undefined) return;
    const from = holderPos(X, potSt.holder);
    potSt.holder = m.holder;
    const to = holderPos(X, m.holder);
    if (to && X.here) { X.burst(to.x, 2.4, to.z, 12, 0xff8a3a); sfx('gift_drop', { pos: to, range: 16, vol: 0.6 }); }
    if (m.holder === X.H.myId()) X.H.big('🥔 Patates sende! Birine yaklaş!');
    else if (m.from === X.H.myId()) X.H.big('✅ Kurtuldun!');
    else if (from) { /* başkaları arasında geçti */ }
  },
  onEnd(m, X) {
    if (m.boom === undefined) return;
    const p = holderPos(X, m.boom), av = X.H.avOf(m.boom);
    if (p && X.here) { X.burst(p.x, 2.2, p.z, 45, 0xff7a2a); X.burst(p.x, 1.4, p.z, 25, 0xffd166); }
    sfx('ev_boom', p && m.boom !== X.H.myId() ? { pos: p, range: 30 } : { vol: 0.95 });
    if (av) av.stunT = 3; // 3 sn sersem (sunucunun 'stun' mesajı 1,2 sn verir, üstüne yazılır)
    if (m.boom === X.H.myId()) X.H.big('💥 Patates elinde patladı! −2');
  },
  stop() { if (potG) potG.visible = false; potSt = null; },
  update(dt, t, X) {
    if (!potSt || !potG) return;
    const p = holderPos(X, potSt.holder), meHold = potSt.holder === X.H.myId();
    if (meHold) keepStanding(X, dt);
    potG.visible = !!p && X.here;
    if (!p) return;
    const left = Math.max(0, X.cur.endAt - performance.now()) / 1000, hot = 1 - Math.min(1, left / 40);
    potG.position.set(p.x, p.y + 2.45 + Math.sin(t * 5) * 0.05, p.z);
    pot.rotation.y += dt * (2 + hot * 8); pot.rotation.x = Math.sin(t * 9) * 0.3 * hot;
    glow.material.color.setHSL(0.07 - hot * 0.07, 1, 0.5);
    glow.scale.setScalar(1 + Math.sin(t * (6 + hot * 18)) * (0.12 + hot * 0.2));
    if ((potSt.tickT -= dt) <= 0) { // tik tak sona doğru hızlanır
      potSt.tickT = 0.22 + Math.min(1, left / 40) * 0.8;
      if (X.here || meHold) sfx('ev_tick', meHold ? { vol: 0.7 } : { pos: p, range: 18, vol: 0.6 });
    }
  },
  pill(X) {
    if (!potSt) return '';
    return potSt.holder === X.H.myId() ? (X.TOUCH ? '🥔 Sende!' : '🥔 Patates sende! Birine yaklaş') : '🥔 Sıcak Patates';
  },
};
