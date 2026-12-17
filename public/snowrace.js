// ⛄🏁 Kardan Adam Yarışı (istemci). Sunucu: snowrace-server.js; B4'ün kayıt yolundan (registerEvent) eklenir:
// admin düğmesi, duyuru yazısı, başlangıç / bitiş sesi, "aynı anda tek etkinlik" events.js'te.
// Burada: takım işaretleri (iki yapım yerinde renkli halka + bayrak, tek mesh), oyuncuların başında takım rozeti,
// üstteki sayaç yazısı (süre + iki takımın aşaması). Kardan adamların kendisi ve E eylemleri snowman.js'te (race nesnesine bakar).
// Çizim yükü yalnızca yarışta: işaretler 1 çağrı, ikinci kardan adam 1 çağrı, rozetler oyuncu başına 1 küçük sprite.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerEvent } from './events.js';

const NAME = { r: '🔴 Kırmızı', b: '🔵 Mavi' };
const WHERE = { r: 'evin arkasında', b: 'ön bahçede' };
const HEX = { r: 0xff3b3b, b: 0x3b82ff };
const STAGES = 6; // snowman: alt top, gövde, baş, yüz, atkı, şapka

// snowman.js ile paylaşılan durum (snowman.js 'sm' / 'sm2' / 'hello' mesajlarından st ve myId'yi yazar)
export const race = {
  on: false, over: false, teams: {}, myId: null, st: [0, 0],
  mine() { const id = X0?.H?.myId?.() ?? this.myId; return this.teams[id] || null; },
  spotOf: t => (t === 'r' ? 0 : 1),
  label: i => NAME[i === 0 ? 'r' : 'b'],
  where: t => WHERE[t],
};
let X0 = null, marks = null, badgeT = 0;
const badges = new Map(); // oyuncu id -> sprite

function markers(scene, pos) { // iki yerde takım renginde halka + bayraklı direk (köşe renkli, ışıksız malzeme: gece de seçilir)
  const geos = [];
  const paint = (g, hex) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'color'].includes(k)) g.deleteAttribute(k);
    return g.index ? g.toNonIndexed() : g;
  };
  for (const t of ['r', 'b']) {
    const [x, z] = pos[t], px = x + 0.8, pz = z + 0.8; // direk halkanın kenarında, kardan adamın yanında
    geos.push(paint(new THREE.RingGeometry(0.95, 1.12, 36).rotateX(-Math.PI / 2).translate(x, 0.035, z), HEX[t]));
    geos.push(paint(new THREE.CylinderGeometry(0.03, 0.035, 2.6, 6).translate(px, 1.3, pz), 0xdddddd));
    geos.push(paint(new THREE.BoxGeometry(0.62, 0.4, 0.02).translate(px + 0.33, 2.36, pz), HEX[t]));
  }
  const g = mergeGeometries(geos);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.name = 'SnowRaceMarks';
  scene.add(m);
  return m;
}
const badgeMat = {};
function badgeMaterial(t) { // yuvarlak renkli rozet (beyaz kenarlı)
  if (badgeMat[t]) return badgeMat[t];
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = t === 'r' ? '#e8262b' : '#2563eb'; g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.fill();
  return (badgeMat[t] = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), toneMapped: false, depthWrite: false }));
}
function syncBadges(X) { // başlarında takım rozeti (dönüşünce avatar değişir: yenisine taşınır)
  const avOf = X.H?.avOf;
  if (!avOf) return;
  for (const [id, sp] of badges) if (!race.teams[id]) { sp.parent?.remove(sp); badges.delete(id); }
  for (const [id, t] of Object.entries(race.teams)) {
    const av = avOf(Number(id));
    let sp = badges.get(id);
    if (!av?.root) { if (sp) sp.visible = false; continue; }
    if (!sp || sp.material !== badgeMaterial(t)) { sp?.parent?.remove(sp); sp = new THREE.Sprite(badgeMaterial(t)); sp.scale.set(0.24, 0.24, 1); badges.set(id, sp); }
    if (sp.parent !== av.root) av.root.add(sp);
    const lab = av.label;
    sp.position.y = (lab ? lab.position.y : 2.15) + 0.36;
    sp.visible = av.isMe ? true : lab ? lab.visible : true; // saklanan / uzaktaki oyuncuyu ele vermesin (ismi nasıl görünüyorsa)
  }
}
function clearAll() {
  for (const sp of badges.values()) sp.parent?.remove(sp);
  badges.clear();
  if (marks) { marks.parent?.remove(marks); marks.geometry.dispose(); marks.material.dispose(); marks = null; }
}
function apply(pub, X) {
  if (!pub) return;
  if (pub.teams) race.teams = pub.teams;
  if (pub.pos && !marks && X.H?.scene) marks = markers(X.H.scene, pub.pos);
  badgeT = 0;
}

registerEvent('snowrace', {
  name: '⛄ Kardan Adam Yarışı', short: '⛄ Yarış', btn: '⛄ Kardan adam yarışı: iki takım, kendi yerinde ilk bitiren kazanır (180 sn, bahçe açık, en az 2 kişi)',
  onStart(m, X) {
    X0 = X; race.on = true; race.over = false; clearAll(); apply(m.pub, X);
    const t = race.mine();
    if (t && m.fresh) setTimeout(() => X.H.big?.(`${NAME[t]} takımdasın! Yerin ${WHERE[t]}`), 1500);
  },
  onUpd(m, X) { apply(m.pub, X); },
  onEnd(m) {
    race.over = true; // ikinci yer sunucu sıfırlayana kadar (snowman.js 'sm2' kapanınca over'ı indirir)
    const t = race.mine();
    if (t && m.win) X0?.H?.big?.(m.win === t ? '🏆 Takımın kazandı! +3' : `${NAME[m.win]} takım kazandı`);
  },
  stop() { race.on = false; race.teams = {}; clearAll(); },
  update(dt, t, X) {
    if ((badgeT -= dt) <= 0) { badgeT = 0.25; syncBadges(X); }
    if (marks) marks.visible = X.here; // lunapark / kafe / bodrumda çizilmez
  },
  pill(X) {
    const sec = Math.max(0, Math.ceil((X.cur.endAt - performance.now()) / 1000)), mm = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const t = race.mine(), sc = `🔴 ${race.st[0]}/${STAGES} · 🔵 ${race.st[1]}/${STAGES}`;
    return X.TOUCH ? `⛄ ${mm} · ${sc}` : `⛄ Kardan Adam Yarışı · ${mm} · ${sc}${t ? ` · Sen: ${NAME[t]}` : ''}`;
  },
});
