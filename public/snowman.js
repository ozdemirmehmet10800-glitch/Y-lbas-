// ⛄ Kardan adam (sunucu tarafı: server.js "Kardan adam" bölümü).
// Bahçedeki kar yığınlarının başında E ("Topla") ile kar toplanır, elde en çok 5 avuç. Yapım noktasında E ("Ekle") ile
// kardan adama eklenir: alt top, gövde, baş; sonra E ("Süsle") ile gözler + havuç burun, atkı, şapka. Herkes aynı kardan
// adamı görür, birlikte yapılır. Bitince yapanlara puan verilir, bir süre durur, sonra erir.
// Çizim: yığınlar + yapım yeri tek mesh, kardan adam tek mesh (köşe renkleriyle birleştirilmiş), yani 2 çizim çağrısı.
// ⛄🏁 Kardan Adam Yarışı'nda ikinci yapım yeri ('sm2', ön bahçe) de açılır: yalnızca yarışta görünür (public/snowrace.js, snowrace-server.js).
// Yarışta her takım yalnızca kendi yerine ekler; rakibin yerinde yalnızca ipucu çıkar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sfx } from './sound.js';
import { race } from './snowrace.js'; // ⛄🏁 yarış durumu (takımım, bitti mi); bu dosya yarışı etkinliklere de kaydeder // 🔊 sesler B4'ten (sm_take, sm_add, sm_deco, sm_done, sm_melt); dosya yoksa sessizce geçer

let D = null, held = 0, piles = null, hud = null, popRaf = 0;
const spots = [{ S: null, man: null, col: null, pop: 0 }, { S: null, man: null, col: null, pop: 0 }]; // 0: her zamanki yer ('sm'), 1: yarışın ikinci yeri ('sm2')
const S0 = () => spots[0].S;
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const C = { snow: 0xf4f8ff, shade: 0xdfe8f5, coal: 0x1b1b22, carrot: 0xf08a24, scarf: 0xc8283c, hat: 0x26232b, band: 0xc8283c };

// geometri + renk + konum (kardan adam +z'ye bakar; grup yön çevrilir)
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, sy = 1) {
  geo.rotateX(rx); geo.scale(1, sy, 1); geo.translate(x, y, z);
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(k)) geo.deleteAttribute(k);
  return geo.index ? geo.toNonIndexed() : geo;
}
const ball = (r, y, k = 1) => part(new THREE.SphereGeometry(r * k, 20, 14), C.snow, 0, y - r * (1 - k), 0, 0, 0.92);

// aşamaya göre kardan adam; k: yarım kalan topun büyüklüğü (0..1)
function buildMan(st, prog, need) {
  const g = [], k = need ? 0.35 + 0.65 * prog / need : 1;
  const R = [[0.55, 0.5], [0.42, 1.25], [0.3, 1.85]]; // [yarıçap, merkez yüksekliği]
  for (let i = 0; i < 3; i++) {
    if (st > i) g.push(ball(R[i][0], R[i][1]));
    else if (st === i && prog > 0) g.push(ball(R[i][0], R[i][1], k));
  }
  if (st > 3) { // gözler, havuç burun, kömür düğmeler
    for (const x of [-0.1, 0.1]) g.push(part(new THREE.SphereGeometry(0.045, 8, 6), C.coal, x, 1.93, 0.26));
    g.push(part(new THREE.ConeGeometry(0.06, 0.32, 10), C.carrot, 0, 1.84, 0.42, Math.PI / 2));
    for (const y of [1.1, 1.3, 1.5]) g.push(part(new THREE.SphereGeometry(0.05, 8, 6), C.coal, 0, y, 0.4 - Math.abs(y - 1.3) * 0.25));
  }
  if (st > 4) { // atkı
    g.push(part(new THREE.TorusGeometry(0.3, 0.075, 8, 24), C.scarf, 0, 1.6, 0, Math.PI / 2));
    g.push(part(new THREE.BoxGeometry(0.14, 0.42, 0.06), C.scarf, 0.2, 1.4, 0.27));
  }
  if (st > 5) { // şapka
    g.push(part(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 20), C.hat, 0, 2.12, 0));
    g.push(part(new THREE.CylinderGeometry(0.21, 0.23, 0.36, 20), C.hat, 0, 2.31, 0));
    g.push(part(new THREE.CylinderGeometry(0.235, 0.235, 0.07, 20), C.band, 0, 2.17, 0));
  }
  return g;
}
function setMesh(old, geos, parent) {
  if (old) { parent.remove(old); old.geometry.dispose(); }
  if (!geos.length) return null;
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  m.castShadow = true; m.receiveShadow = true; parent.add(m);
  return m;
}
function buildPiles(s) {
  const g = [];
  for (const [x, z] of s.piles) {
    g.push(part(new THREE.SphereGeometry(0.85, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), C.snow, x, 0, z, 0, 0.38));
    g.push(part(new THREE.SphereGeometry(0.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.shade, x + 0.6, 0, z - 0.35, 0, 0.5));
  }
  // yapım yeri: hafif mavi kar halkası
  g.push(part(new THREE.CylinderGeometry(0.85, 0.9, 0.03, 28), 0xd6e6ff, s.pos[0], 0.015, s.pos[1]));
  piles = setMesh(piles, g, D.scene);
}

function onState(s, i = 0) {
  const sp = spots[i], prev = sp.S;
  if (i === 1 && !s.on) { // ikinci yer yarış bitince kalkar
    if (prev && prev.done) sfx('sm_melt', { pos: [prev.pos[0], 0, prev.pos[1]], range: 30 });
    sp.S = null; race.st[1] = 0; race.over = false;
    if (sp.man) { setMesh(sp.man.userData.mesh, [], sp.man); D.scene.remove(sp.man); sp.man = null; }
    setCol(sp, 0); D.prompt?.(); return;
  }
  const grew = prev && (s.st !== prev.st || s.prog !== prev.prog);
  if (prev) soundFor(prev, s);
  sp.S = s; race.st[i] = s.st;
  if (i === 0 && !piles) buildPiles(s);
  if (!sp.man) { sp.man = new THREE.Group(); sp.man.position.set(s.pos[0], 0, s.pos[1]); sp.man.rotation.y = Math.atan2(-s.pos[0], -s.pos[1]); D.scene.add(sp.man); } // eve doğru bakar
  sp.man.userData.mesh = setMesh(sp.man.userData.mesh, buildMan(s.st, s.prog, s.need), sp.man);
  // çarpışma: alt top yapıldıysa içinden geçilmez (üstüne çıkılabilir)
  setCol(sp, s.st >= 3 ? 2.1 : s.st === 2 ? 1.6 : s.st === 1 ? 1.0 : 0);
  if (grew) { sp.pop = 1; if (!popRaf) popRaf = requestAnimationFrame(bounce); }
  D.prompt?.(); // istem yenilensin
}
function setCol(sp, top) {
  if (sp.col) { const i = D.colliders.indexOf(sp.col); if (i >= 0) D.colliders.splice(i, 1); sp.col = null; }
  if (top) { const [x, z] = sp.S.pos; sp.col = [x - 0.45, z - 0.45, x + 0.45, z + 0.45, top]; D.colliders.push(sp.col); }
}
function soundFor(a, b) { // durum değişince çal: başkalarınınkini de duyarsın, kardan adamın yerinden (uzaklaştıkça kısılır)
  const o = { pos: [b.pos[0], 0, b.pos[1]], range: 30 };
  if (b.done && !a.done) sfx('sm_done', o);
  else if (a.done && !b.done) sfx('sm_melt', o);
  else if (b.st > a.st || b.prog > a.prog) sfx(a.need ? 'sm_add' : 'sm_deco', o); // kar eklendi / süs takıldı
}
function bounce() { // eklenince küçük bir zıplama
  let any = false;
  for (const sp of spots) {
    if (!sp.man || sp.pop <= 0) continue;
    sp.pop = Math.max(0, sp.pop - 0.06);
    const s = 1 + Math.sin(sp.pop * Math.PI) * 0.08;
    if (sp.pop > 0) { sp.man.scale.set(s, 2 - s, s); any = true; } else sp.man.scale.set(1, 1, 1);
  }
  popRaf = any ? requestAnimationFrame(bounce) : 0;
}
let hint = ''; // yalnızca yazı: eylem değil (E / telefon düğmesi başka eyleme düşebilsin)
function showHud() {
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'smHud'; // telefonda yeri index.html'deki #smHud kuralıyla (B4)
    hud.style.cssText = 'position:absolute;top:56px;left:50%;transform:translateX(-50%);background:#0008;color:#fff;padding:4px 12px;' +
      'border-radius:10px;font:600 15px "Segoe UI",system-ui,sans-serif;pointer-events:none;display:none';
    (document.getElementById('hud') || document.body).appendChild(hud);
  }
  hud.textContent = hint || `❄️ Elindeki kar: ${held}/${S0()?.hold || 5}`;
  hud.style.display = hint || held > 0 ? 'block' : 'none';
}
function setHint(t) { if (t !== hint) { hint = t; showHud(); } }
function setHeld(n) {
  if (n === held + 1) sfx('sm_take'); // kendi elindeki kar (yalnız sana gelir; yeniden bağlanınca çalmaz)
  held = n;
  showHud();
  D.prompt?.();
}

export function initSnowman(deps) { // deps: { scene, ws, send, colliders, getFeat, canAct, prompt }
  D = deps;
  D.ws.addEventListener('message', e => {
    const d = e.data;
    if (typeof d !== 'string') return;
    if (d.startsWith('{"t":"hello"') || d.startsWith('{"t":"resumed"')) { race.myId = JSON.parse(d).id; return; } // ⛄🏁 takımımı bulmak için kendi id'm
    if (!d.startsWith('{"t":"sm')) return;
    const m = JSON.parse(d);
    if (m.t === 'sm') onState(m); else if (m.t === 'sm2') onState(m, 1); else if (m.t === 'smc') setHeld(m.n);
  });
}

// game.js interaction(): E / telefonda bağlam düğmesi
export function snowmanAction(me) {
  const a = snowmanAct(me); if (!a || a.act) setHint(''); return a && a.act ? a : null; // ipucunun eylemi yok: null döner
}
function snowmanAct(me) {
  const S = S0();
  if (!S || !D.getFeat().yard || !D.canAct() || me.pos.y > 0.6) return null;
  const x = me.pos.x, z = me.pos.z, hold = S.hold || 5;
  const i = spots.findIndex(sp => sp.S && Math.hypot(x - sp.S.pos[0], z - sp.S.pos[1]) < 1.9), at = i >= 0 ? spots[i].S : null;
  const atPile = S.piles.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.7);
  if (me.cup) { // elde ürün varken eylem yok (E iç/ye olarak kalsın), yalnızca ipucu
    if (!(at && !at.done) && !atPile) return null;
    setHint('⛄ Önce elindekini bitir, sonra kar topla'); return { act: null };
  }
  if (at) {
    if (race.on || race.over || i === 1) { // ⛄🏁 yarış: yalnızca kendi takımının yeri
      const mine = race.mine();
      if (race.over) { setHint('⛄ Yarış bitti, yerler birazdan sıfırlanıyor'); return { act: null }; }
      if (!mine) { setHint('⛄ Bu yarışta takımın yok: izle, sonrakine katıl'); return { act: null }; }
      if (race.spotOf(mine) !== i) { setHint(`⛄ Burası ${race.label(i)} takımın yeri; seninki ${race.where(mine)}`); return { act: null }; }
    }
    if (at.done) return null;
    if (at.need) {
      if (!held) { setHint(`⛄ Kardan adam (${at.n}): önce kar yığınından kar topla`); return { act: null }; }
      return { btn: 'Ekle', text: `⛄ Kar ekle: ${at.n} (${at.prog}/${at.need})`, act: () => D.send({ t: 'sm_add' }) };
    }
    return { btn: 'Süsle', text: `⛄ Kardan adama ${at.n} tak`, act: () => D.send({ t: 'sm_add' }) };
  }
  if (atPile && held >= hold) { setHint(`❄️ Elin dolu (${held}/${hold}): ${race.on && race.mine() ? `${race.where(race.mine())}ki yerine götür` : 'kardan adama götür'}`); return { act: null }; }
  if (atPile)
    return { btn: 'Topla', text: `❄️ Kar topla (${held}/${hold})`, act: () => D.send({ t: 'sm_take' }) };
  return null;
}
