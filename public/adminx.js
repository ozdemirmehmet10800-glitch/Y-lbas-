// 👑 Admin güçleri + 🌍 herkesin açabildiği oyun alanları (sunucu: server.js adminPower, PUBLIC_FEAT)
//  - 🌍 Bahçe + Uzun Adam ve Gizli bodrum: herkes ⚙️ panelinden açıp kapatır (telefonda da ⚙️ alttaki ses düğmelerinin yanında).
//    Admin panelinde de "Oyun alanları (herkes)" başlığı altında durur. Aynı alan 5 sn'de bir değişir (sunucu söyler; adminler muaf).
//  Admin güçlerinde kısıt yok (kullanıcının kararı: "bana koyulan kısıtları kaldır"):
//  - 🩻 Röntgen (yalnızca istemcide): diğer oyuncular, hediyeler ve Uzun Adam duvarın ardından renkli siluet + ad etiketiyle görünür.
//    Görünen oyuncu / hediye (mavi / sarı): siluet yalnızca önü kapalı yerde çizilir (depthFunc: GreaterDepth), açıkta her zamanki gibi.
//    Saklambaçta saklanan oyuncu (mor), görünmez olan (🔥 Kitsune, görünmez admin: beyaz tel kafes) ve saklambaçta gizlenen hediye
//    (turuncu) de görünür: kendileri çizilmediği için siluetleri her yerde (derinlik testi kapalı). Etikette "saklanıyor" / "görünmez" yazar.
//    Siluetler sahnenin kökünde durur (avatarın çocuğu değil): avatar gizlenince silinmez; görünürlük her karede kaynaktan hesaplanır.
//    Düşük kalitede siluet yok, yalnızca etiketler (ucuz).
//  - 🧲 Işınlan: panelde oyuncu listesi (saklananlar dahil); sunucu yanına ışınlar ('tp' mesajı, kafe / bodrum / lunapark dahil).
//  - 🌫️ Görünmezlik: Tilki Ateşi'nin düzeneği (sunucuda invisible / snapshot inv:1, istemcide Avatar.initGhost / updateGhost).
//    Başkalarında kaybolur, kendinde yarı saydam; Uzun Adam kovalamaz. Admin kapatana kadar sürer (saklambaçta da, form değişince de).
import * as THREE from 'three';

let D = null, xray = false, lowQ = false, uiT = 0, syncT = 0, tpKey = '', areaKey = '';
const ov = new WeakMap();      // kaynak mesh -> siluet kaydı
const overlays = new Set();    // açık siluet kayıtları { s, src, top, kind, av, copyM }
let xg = null;                 // siluetlerin grubu (sahnenin kökünde)
const labels = new Map();      // anahtar -> { sp, text }
const COL = { player: 0x4cc9f0, gift: 0xffd166, monster: 0xff3b3b };
const silMat = {};
for (const [k, c] of Object.entries(COL)) silMat[k] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: k === 'gift' ? 0.6 : 0.5,
  depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, toneMapped: false }); // önünde bir şey varsa çizilir
const HID = { hidden: 0xc77dff, inv: 0xf0f0f0, giftHid: 0xff9f1c }; // kendisi çizilmeyenler: her yerde görünür
const hidMat = {
  hidden: new THREE.MeshBasicMaterial({ color: HID.hidden, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false, fog: false, toneMapped: false }),
  inv: new THREE.MeshBasicMaterial({ color: HID.inv, transparent: true, opacity: 0.55, wireframe: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }),
  giftHid: new THREE.MeshBasicMaterial({ color: HID.giftHid, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, fog: false, toneMapped: false }),
};
const AREA = p => p[2] > 38 ? 'bodrum' : p[2] < -60 ? 'kafe' : p[0] > 60 ? 'lunapark' : (Math.abs(p[0]) < 10.2 && Math.abs(p[2]) < 7.2) ? 'ev' : 'bahçe';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function initAdminX(deps) {
  D = deps;
  lowQ = document.body.dataset.quality === 'low';
  addEventListener('yh-quality', e => { const lo = e.detail?.level === 'low'; if (lo !== lowQ) { lowQ = lo; clearOverlays(); } });
  const st = document.createElement('style');
  st.textContent = `#admin button[data-ax].on::after { content: ' ✓'; }
    #axTp { display: flex; flex-wrap: wrap; gap: 4px; } #axTp button { font-size: 13px !important; padding: 4px 8px !important; }
    #axTp small { opacity: .6; } #qualArea button.on { background: linear-gradient(#2a9d8f, #1b6e64) !important; border-color: #7fffd4aa !important; }
    /* 📏 panel her pencere yüksekliğinde sığar ve kayar; başlık (✕) üstte sabit kalır */
    #admin { max-height: calc(100vh - 150px); overflow-y: auto; overscroll-behavior: contain; scroll-padding-top: 46px; } /* scroll-padding: sabit başlığın altında kalmasın */
    #admin > * { flex-shrink: 0; }
    #admin h3 { position: sticky; top: -12px; z-index: 2; background: #0b1530; margin: -12px -14px 2px; padding: 10px 14px 6px; border-radius: 14px 14px 0 0; }
    body.touch #admin { max-height: calc(100vh - 16px); }
    body.touch #admin h3 { top: -10px; margin: -10px -12px 2px; padding: 8px 12px 6px; }
    @media (max-height: 720px) { #admin { gap: 4px; padding-top: 10px; padding-bottom: 10px; } #admin h3 { top: -10px; margin-top: -10px; } #admin button { padding: 5px 10px; font-size: 14px; } #admin .sec { margin-top: 3px; } }
    @media (max-height: 560px) { body:not(.touch) #admin { top: 8px; max-height: calc(100vh - 16px); } } /* kısa pencere: panel yukarı (skor tablosunun üstüne) */
    #qualPanel { max-height: calc(100vh - 56px); overflow-y: auto; overscroll-behavior: contain; }`;
  document.head.appendChild(st);
  adminPanel();
  // 📱 game.js pencerede her touchmove'u engeller (kamera / joystick): paneller içinde kaydırma tarayıcıya kalsın, oyuna sızmasın
  for (const id of ['admin', 'qualPanel']) document.getElementById(id)?.addEventListener('touchmove', e => e.stopPropagation(), { passive: true });
  areaPanel();
  const prev = D.scene.onBeforeRender; // quality.js da aynı kancayı zincirler
  D.scene.onBeforeRender = function (r, s, cam, ...rest) {
    if (prev) prev.call(this, r, s, cam, ...rest);
    if (cam === D.camera) frame();
  };
  if (location.search.includes('debug')) window.axd = { get xray() { return xray; }, setXray, overlays, labels };
}

// ---------------------------------------------------------------- paneller
function adminPanel() {
  const adm = document.getElementById('admin'); if (!adm) return;
  // "Oyun özellikleri" ikiye ayrılır: alanlar (herkes) ve etkinlikler (yalnızca admin)
  const sec = adm.querySelector('.sec'), yard = adm.querySelector('[data-feat="yard"]'), cellar = adm.querySelector('[data-feat="cellar"]'), snow = adm.querySelector('[data-feat="snow"]');
  if (sec && yard && cellar && snow) {
    sec.textContent = '🌍 Oyun alanları (herkes açabilir, ⚙️ panelinden)';
    yard.after(cellar);
    const ev = document.createElement('div'); ev.className = 'sec'; ev.textContent = '🎉 Etkinlikler (sadece admin)';
    snow.before(ev);
  }
  const fast = adm.querySelector('[data-pow="fast"]'); if (!fast) return;
  const box = document.createElement('div'); box.style.cssText = 'display:contents';
  box.innerHTML = `<button data-ax="xray">🩻 Röntgen (duvar ardını gör)</button>
    <button data-ax="inv">🌫️ Görünmezlik</button>
    <div class="sec">🧲 Işınlan (oyuncunun yanına)</div><div id="axTp"><small>Oyunda başka kimse yok</small></div>`;
  (fast.nextElementSibling?.tagName === 'SMALL' ? fast.nextElementSibling : fast).after(...box.children); // uçma ipucunun altına
  adm.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !D.isAdmin()) return;
    if (b.dataset.ax === 'xray') { setXray(!xray); D.feed(`👑 🩻 Röntgen ${xray ? 'açık' : 'kapalı'}`); }
    else if (b.dataset.ax === 'inv') { const on = !myInv(); D.send({ t: 'ax_inv', on }); D.feed(`👑 🌫️ Görünmezlik ${on ? 'açılıyor' : 'kapanıyor'}`); }
    else if (b.dataset.axTp) D.send({ t: 'ax_tp', id: +b.dataset.axTp });
  });
}
function areaPanel() { // ⚙️ panelinde herkese: bahçe ve bodrum
  const qp = document.getElementById('qualPanel'); if (!qp) return;
  const d = document.createElement('div'); d.id = 'qualArea'; d.style.display = 'none';
  const bs = 'font-size:13px;padding:5px 6px;border-radius:8px;border:2px solid #fff5;background:#ffffff1f;color:#fff;cursor:pointer;box-shadow:none';
  d.innerHTML = `<div style="font-weight:700;margin:10px 0 6px">🌍 Oyun alanları</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      <button data-area="yard" style="${bs}">🌲 Bahçe</button><button data-area="cellar" style="${bs}">🔦 Bodrum</button></div>
    <div style="margin-top:6px;font-size:11px;opacity:.7">Herkes açıp kapatabilir. Bahçe açılınca Uzun Adam da gelir.</div>`;
  qp.appendChild(d);
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-area]'); if (!b || !D.isJoined()) return;
    const k = b.dataset.area; D.send({ t: 'feature', k, on: !D.getFeat()[k] });
  });
}
function myInv() { const s = D.getSnap(), id = D.getMyId(); return !!s?.players?.find(p => p.id === id)?.inv; }

function ui() {
  const joined = D.isJoined(), feat = D.getFeat();
  const area = document.getElementById('qualArea');
  if (area) {
    const k = joined + '|' + feat.yard + '|' + feat.cellar;
    if (k !== areaKey) {
      areaKey = k; area.style.display = joined ? '' : 'none';
      for (const b of area.querySelectorAll('[data-area]')) { const on = !!feat[b.dataset.area]; b.classList.toggle('on', on); b.textContent = (b.dataset.area === 'yard' ? '🌲 Bahçe' : '🔦 Bodrum') + (on ? ' ✓' : ''); }
    }
  }
  const adm = document.getElementById('admin');
  if (!adm || !D.isAdmin()) { if (xray) setXray(false); return; }
  adm.querySelector('[data-ax="xray"]')?.classList.toggle('on', xray);
  adm.querySelector('[data-ax="inv"]')?.classList.toggle('on', myInv());
  if (adm.classList.contains('hidden')) return;
  const s = D.getSnap(), id = D.getMyId(), list = (s?.players || []).filter(p => p.id !== id);
  const key = list.map(p => `${p.id}:${p.name}:${AREA(p.p)}:${p.hidden >= 0}:${!!p.inv}`).join(',');
  if (key === tpKey) return; tpKey = key;
  const box = document.getElementById('axTp'); if (!box) return;
  box.innerHTML = list.length ? list.map(p => `<button data-ax-tp="${p.id}">${esc(p.name)} <small>· ${AREA(p.p)}${p.hidden >= 0 ? ' · 🙈 saklanıyor' : p.inv ? ' · görünmez' : ''}</small></button>`).join('')
    : '<small>Oyunda başka kimse yok</small>';
}

// ---------------------------------------------------------------- her kare (sahne çizilmeden hemen önce)
function frame() {
  const now = performance.now();
  ghostPatch();
  if (now - uiT > 250) { uiT = now; ui(); }
  if (!xray) return;
  if (now - syncT > 300) { syncT = now; syncOverlays(); }
  updateOverlays(); placeLabels();
}
// 🌫️ Görünmez admin: Kitsune'nin görünmezliği yalnızca onun malzemeleriyle kurulur; görünmez olan başka avatar için de kur (bir kez)
function ghostPatch() {
  const fix = av => { if (av && av.invis && !av.ghostMats && av.model) av.initGhost(av.model); };
  fix(D.getMe()?.avatar);
  for (const [, r] of D.remotes) fix(r.avatar);
}

// ---------------------------------------------------------------- 🩻 röntgen
function setXray(on) {
  xray = !!on;
  if (!xray) { clearOverlays(); for (const [, l] of labels) l.sp.visible = false; }
  else syncT = 0;
}
function drop(rec) { xg?.remove(rec.s); overlays.delete(rec); if (ov.get(rec.src) === rec) ov.delete(rec.src); }
function clearOverlays() { for (const rec of [...overlays]) drop(rec); }
function addOverlays(top, kind, av = null) {
  if (!xg) { xg = new THREE.Group(); xg.name = 'xray'; D.scene.add(xg); }
  top.traverse(o => {
    if (!o.isMesh || ov.has(o)) return;
    let s;
    if (o.isSkinnedMesh) { s = new THREE.SkinnedMesh(o.geometry, silMat[kind]); s.bindMode = o.bindMode; s.bind(o.skeleton, o.bindMatrix); } // kemikler dünya uzayında: siluet aynı pozda
    else s = new THREE.Mesh(o.geometry, silMat[kind]);
    s.frustumCulled = false; s.raycast = () => {}; s.renderOrder = 5; s.matrixAutoUpdate = false;
    // eklenik (attached) kemikli mesh: model matrisi çarpımda sadeleşir, kökte birim matrisle doğru yerde. Diğerleri kaynağın matrisini alır.
    const rec = { s, src: o, top, kind, av, copyM: !o.isSkinnedMesh || o.bindMode !== 'attached' };
    xg.add(s); ov.set(o, rec); overlays.add(rec);
  });
}
function syncOverlays() {
  if (lowQ) return; // düşük kalitede yalnızca etiket
  for (const [, r] of D.remotes) if (r.avatar?.root) addOverlays(r.avatar.root, 'player', r.avatar);
  for (const [, m] of D.giftMeshes) addOverlays(m, 'gift');
  if (D.getFeat().yard) addOverlays(D.monster.root, 'monster');
}
function updateOverlays() { // her kare: kaynak hâlâ sahnede mi, görünür mü, saklanmış / görünmez mi
  const hiddenIds = new Set((D.getSnap()?.players || []).filter(p => p.hidden >= 0).map(p => p.id));
  const hiddenRoots = new Set(); for (const [id, r] of D.remotes) if (hiddenIds.has(id) && r.avatar) hiddenRoots.add(r.avatar.root);
  for (const rec of [...overlays]) {
    const { s, src, top, kind, av } = rec, ghost = av?.ghostMeshes;
    let o = src, vis = true;
    while (o && o !== top) { if (!o.visible && !(ghost && ghost.includes(o))) vis = false; o = o.parent; } // 🔥 görünmezliğin gizlediği parça sayılmaz
    let t = top; while (t.parent) t = t.parent;
    if (o !== top || t !== D.scene) { drop(rec); continue; } // avatar değişti / hediye alındı
    let mat = silMat[kind];
    if (kind === 'player') { if (hiddenRoots.has(top)) mat = hidMat.hidden; else if (av?.invis) mat = hidMat.inv; else if (!top.visible) vis = false; }
    else if (kind === 'gift') { if (!top.visible) mat = hidMat.giftHid; }
    else if (!top.visible) vis = false; // Uzun Adam: kamera başka bölgedeyken çizilmez
    s.visible = vis; if (s.material !== mat) s.material = mat;
    if (vis && rec.copyM) s.matrixWorld.copy(src.matrixWorld);
  }
}
function label(key, text, color) {
  let l = labels.get(key);
  if (l && l.text === text) return l.sp;
  if (l) { l.sp.material.map.dispose(); l.sp.material.dispose(); D.scene.remove(l.sp); }
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.roundRect(6, 8, 308, 48, 20); g.fill();
  g.strokeStyle = '#' + color.toString(16).padStart(6, '0'); g.lineWidth = 4; g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 26px Segoe UI'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 160, 33, 296);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  sp.renderOrder = 999; sp.raycast = () => {};
  D.scene.add(sp); labels.set(key, { sp, text });
  return sp;
}
function placeLabels() {
  const seen = new Set(), s = D.getSnap(), cam = D.camera.position;
  const show = (key, text, color, x, y, z) => {
    const sp = label(key, text, color); seen.add(key);
    sp.position.set(x, y, z); sp.visible = true;
    const d = Math.hypot(x - cam.x, z - cam.z); sp.scale.set(2, 0.4, 1).multiplyScalar(Math.max(1, d / 9)); // uzaktakiler de okunsun
    sp.updateMatrixWorld();
  };
  for (const [id, r] of D.remotes) {
    const av = r.avatar, p = s?.players?.find(q => q.id === id);
    if (!av || !p) continue;
    const hid = p.hidden >= 0, inv = !!p.inv, pos = av.root.position;
    show('p' + id, '🩻 ' + p.name + (hid ? ' · 🙈 saklanıyor' : inv ? ' · görünmez' : '') + (lowQ ? ` · ${AREA(p.p)}` : ''),
      hid ? HID.hidden : inv ? HID.inv : COL.player, pos.x, pos.y + 2.5, pos.z);
  }
  if (D.getFeat().yard && D.monster.root.visible) { const m = D.monster.root.position; show('mon', '👹 Uzun Adam', COL.monster, m.x, m.y + 3.4, m.z); }
  if (lowQ) for (const [id, m] of D.giftMeshes) show('g' + id, m.userData.secret ? '💎 Gizli hediye' : '🎁 Hediye', m.visible ? COL.gift : HID.giftHid, m.position.x, 0.9, m.position.z);
  for (const [k, l] of labels) if (!seen.has(k)) {
    if (k[0] === 'p' && !D.remotes.has(+k.slice(1)) || k[0] === 'g' && !D.giftMeshes.has(+k.slice(1))) { l.sp.material.map.dispose(); l.sp.material.dispose(); D.scene.remove(l.sp); labels.delete(k); }
    else l.sp.visible = false;
  }
}
