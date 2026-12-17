// 👹 Uzun Adam Baskını (istemci). Sunucu: raid-server.js; mesajlar B4'ün etkinlik çatısından gelir (events.js registerEvent:
// düğme, sayaç, başlangıç / bitiş sesi ve duyurusu orada). Burada yalnızca: ışıkların sönmesi, uyarılar, saklanma izni (game.js
// interaction kancası raidHide()), Uzun Adam'ın kapıda belirmesi.
// Işıklar: her karede çizimden hemen önce ev ve bahçe ışıkları ile pozlama (renderer.toneMappingExposure) kısılır, çizimden sonra eski
// değerlerine döner (scene.onBeforeRender / onAfterRender). Başka dosyaların ışık ayarlarıyla (parti, ateş titremesi) çakışmaz, bitince
// hiçbir şey kalıcı değişmez. Yeni ışık eklenmez, pozlama yalnızca bir uniform: gölgelendirici yeniden derlenmez.
// Pozlama gerekli: düşük kalitede gölge yok, ay ışığı evin içini de aydınlatır; yalnızca ışıkları kısmak ekranı ~%8 karartıyordu.
// Hedef her kalitede ekran parlaklığının ~%35-45'i (ölçüm: readPixels, salon). Düşükte lambalar titremez.
// Kamera kafe / lunapark / bodrumdayken karartma yok.
import { registerEvent } from './events.js';
import * as THREE from 'three';
import { sfx, duck } from './sound.js';

// karanlıkta çarpanlar: ortam (gök + ortam ışığı), ay, lambalar, pozlama
const DARK = { low: { amb: 0.4, moon: 0.3, lamp: 0.15, exp: 0.62 }, medium: { amb: 0.35, moon: 0.3, lamp: 0.1, exp: 0.72 }, high: { amb: 0.35, moon: 0.3, lamp: 0.1, exp: 0.72 } };
const Q = () => document.body.dataset.quality || 'medium';
const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
const homeArea = p => Math.abs(p.x) < 31 && Math.abs(p.z) < 16;  // ev + bahçe (çit x ±30, z ±15)

let D = null;          // game.js'ten { scene, camera, monster, feed, big, getMe }
let st = null;         // null | 'warn' | 'hunt'
let u = 0;             // karanlık oranı 0 (normal) .. 1 (tam karanlık), yumuşak geçiş
let lights = null;     // [{ l, kind }] (bir kez toplanır)
const saved = []; let savedExp = null;
let flick = 1, flickT = 0;

// game.js interaction(): baskında saklambaç olmadan saklanma düğmesi
export const raidHide = () => !!st;

function collect() {
  lights = [];
  const wp = { x: 0, y: 0, z: 0 }, v = new THREE.Vector3();
  D.scene.traverse(o => {
    if (!o.isLight) return;
    if (o.isAmbientLight || o.isHemisphereLight) return lights.push({ l: o, kind: 'amb' });
    if (o.isDirectionalLight) return lights.push({ l: o, kind: 'moon' });
    o.getWorldPosition(v); wp.x = v.x; wp.z = v.z;
    if (homeArea(wp) && v.y < 6) lights.push({ l: o, kind: 'lamp' });
  });
}

const mix = x => 1 - u * (1 - x);
function preRender(r) {
  if (u < 0.005) return;
  if (!lights) collect();
  const d = DARK[Q()] || DARK.medium;
  saved.length = 0;
  for (const o of lights) {
    saved.push(o.l.intensity);
    o.l.intensity *= o.kind === 'moon' ? mix(d.moon) : o.kind === 'lamp' ? mix(d.lamp) * flick : mix(d.amb);
  }
  savedExp = r.toneMappingExposure; r.toneMappingExposure = savedExp * mix(d.exp);
}
function postRender(r) {
  if (savedExp !== null) { r.toneMappingExposure = savedExp; savedExp = null; }
  if (!saved.length) return;
  lights.forEach((o, i) => { o.l.intensity = saved[i]; });
  saved.length = 0;
}

export function initRaid(deps) {
  D = deps;
  const prevB = D.scene.onBeforeRender, prevA = D.scene.onAfterRender;
  D.scene.onBeforeRender = function (r, s, cam, ...rest) { prevB.call(this, r, s, cam, ...rest); if (cam === D.camera) preRender(r); };
  D.scene.onAfterRender = function (r, s, cam, ...rest) { prevA.call(this, r, s, cam, ...rest); if (cam === D.camera) postRender(r); };
  if (location.search.includes('debug')) window.__raid = { get st() { return st; }, get u() { return u; }, get lights() { return lights; } };
}

function update(dt) {
  const target = st && homeArea(D.camera.position) ? 1 : 0;
  u = target > u ? Math.min(1, u + dt / 1.5) : Math.max(0, u - dt / 0.8); // söner 1,5 sn, geri yanar 0,8 sn
  if (st === 'hunt' && Q() !== 'low') { // ara sıra lambalar titrer
    if ((flickT -= dt) <= 0) { flickT = 0.05 + Math.random() * 0.12; flick = Math.random() < 0.08 ? 0.15 + Math.random() * 0.4 : 1; }
  } else flick = 1;
}

registerEvent('raid', {
  name: '👹 Uzun Adam Baskını', short: '👹 Baskın',
  btn: '👹 Uzun Adam Baskını (60 sn): ışıklar söner, Uzun Adam evin içine girer. Saklanma yerleri açık; o da ara ara bakar. Yakalanmayana +3',
  onStart(m) {
    st = (m.pub && m.pub.st) || 'warn';
    if (st === 'warn' && m.fresh) setTimeout(() => { if (st === 'warn') { sfx('stare', { vol: 0.8 }); D.feed('💡 Işıklar söndü... Saklanma yerlerinde E ile saklanabilirsin.'); } }, 900);
    if (st === 'hunt' && !m.fresh) D.feed('👹 Uzun Adam evin içinde! Saklan ya da kaç.');
  },
  onUpd(m) {
    if (!st) return;
    if (m.st === 'hunt') {
      st = 'hunt';
      D.monster.seen = false; // bir sonraki anlık görüntüde kapının önünde belirir (bahçeden kayarak gelmez)
      D.big('👹 Uzun Adam eve girdi! Saklan ya da kaç!'); duck(5);
      if (sfx('chase', { vol: 0.8 })) sfx('v_chase', { at: 0.7 });
    }
    if (m.st === 'look' && m.p) {
      const me = D.getMe();
      if (me && near(me.pos, m.p[0], m.p[2], 9)) { sfx('stare', { vol: 0.9 }); D.feed(`👀 Uzun Adam ${m.n || 'bir saklanma yerine'} bakıyor...`); }
    }
  },
  onEnd() { st = null; },
  stop() { st = null; },
  update(dt) { update(dt); },
  pill(X) {
    const sec = Math.max(0, Math.ceil((X.cur.endAt - performance.now()) / 1000));
    if (st === 'warn') return `👹 Işıklar sönüyor... ${Math.max(1, sec - 60)}`; // sayaç 63 sn (3 uyarı + 60 av)
    const hid = D.getMe()?.hidden ? ' · 🙈' : '';
    return X.TOUCH ? `👹 ${sec} sn${hid}` : `👹 Uzun Adam Baskını · ${sec} sn${hid}`;
  },
});

// baskın bittikten sonra da ışıklar yumuşakça geri gelsin (events.js update yalnızca etkinlik sürerken çağırır)
let last = performance.now();
(function tick() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (D && !st && u > 0) update(dt);
  requestAnimationFrame(tick);
})();
