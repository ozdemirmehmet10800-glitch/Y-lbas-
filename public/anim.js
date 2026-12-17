// 🪑 Oturma, kalkma, yatağa uzanma, yere oturma ve el sallama
// Animasyon dosyası yok: hepsi kodla yapılır. Enes, Serenay, Berkay, Ahri ve Lee Sin aynı iskelete sahip
// (Hips, UpLeg/Leg/Foot/ToeBase, Arm/ForeArm), o yüzden tek kod hepsinde çalışır; yeni Meshy karakterlerinde de çalışır.
// Aga test karakterlerinde (kemik yok) bacak ve kol parçaları döndürülür.
import * as THREE from 'three';

export const WAVE_DUR = 2.2;  // el sallama süresi (sn)
const POSE_SPEED = 7;         // oturma / kalkma geçişi (~0.4 sn)
const SEAT_T = 0.1;           // otururken kalça ekleminin oturağın üstündeki yüksekliği
const SIT_FWD = -0.02;        // oturma noktası: eşyanın ortasından öne (+) / arkaya (-)
const EXIT_T = 0.3;           // kalkarken oturduğun yerden çıkış süresi
const SEAT_RE = /Chair|Couch|Sofa|Stool|Bench|Armchair/i, BED_RE = /(^|_)Bed(_|$)/i;

let D = null;                 // game.js'ten gelenler: send, remotes, getMe, isJoined, canAct
export const SLOTS = [];      // oturulacak / uzanılacak yerler { k: 'sit'|'lie', x, z, h, r }

// ---------------------------------------------------------------- kurulum
export function initAnim(deps) {
  D = deps;
  Promise.allSettled(deps.propLoads).then(() => { buildSlots(deps.scene); slotsReady = true; });
  addEventListener('keydown', e => {
    if (e.repeat || !D.isJoined() || document.activeElement?.tagName === 'INPUT') return;
    if (e.code === 'KeyV') wave();
    if (e.code === 'KeyX') floorSit();
  });
  addButtons();
  if (location.search.includes('debug')) window.dbgAnim = { SLOTS, wave, floorSit, takeSlot: s => takeSlot(D.getMe(), s), standUp: () => standUp(D.getMe()) };
}

// Eşyaların gerçek şekline bakarak oturma yerlerini bul: arkalığın olduğu taraf en yüksek, oturak öne bakar.
// Yatakta başlık en yüksek taraftır; yatağa iki kişi yan yana uzanabilir.
function buildSlots(scene) {
  const rc = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  const hAt = (o, x, z) => { rc.set(from.set(x, 6, z), down); const hit = rc.intersectObject(o, true)[0]; return hit ? hit.point.y : 0; };
  for (const o of scene.children) {
    const name = o.name || '', lie = BED_RE.test(name), sit = !lie && SEAT_RE.test(name), b = o.userData?.box;
    if (!(lie || sit) || !b) continue;
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, hx = (b.max.x - b.min.x) / 2, hz = (b.max.z - b.min.z) / 2;
    if (Math.min(hx, hz) < 0.2) continue; // kanepenin ince kol parçası: oturulmaz
    const sides = [[1, 0, hx], [-1, 0, hx], [0, 1, hz], [0, -1, hz]].map(([dx, dz, e]) => ({ dx, dz, e, h: hAt(o, cx + dx * e * 0.8, cz + dz * e * 0.8) }));
    const low = Math.min(...sides.map(s => s.h));
    let bx = 0, bz = 0; for (const s of sides) if (s.h > low + 0.2) { bx += s.dx; bz += s.dz; } // arkalık / başlık
    let fx = -bx, fz = -bz;
    if (!fx && !fz) { fx = Math.sin(o.rotation.y); fz = Math.cos(o.rotation.y); } // tabure: arkalık yok
    const fl = Math.hypot(fx, fz); fx /= fl; fz /= fl;
    const r = Math.atan2(fx, fz), depth = Math.abs(fx) * hx + Math.abs(fz) * hz, width = Math.abs(fz) * hx + Math.abs(fx) * hz;
    if (sit) {
      const x = cx + fx * SIT_FWD, z = cz + fz * SIT_FWD;
      SLOTS.push({ k: 'sit', x, z, h: hAt(o, cx + fx * depth * 0.25, cz + fz * depth * 0.25), r, name, box: [b.min.x, b.min.z, b.max.x, b.max.z] });
    } else {
      for (const off of width > 0.6 ? [-0.36, 0.36] : [0]) {
        const x = cx + fx * 0.05 - fz * off, z = cz + fz * 0.05 + fx * off;
        SLOTS.push({ k: 'lie', x, z, h: hAt(o, x, z), r, name, box: [b.min.x, b.min.z, b.max.x, b.max.z] });
      }
    }
  }
}

// ---------------------------------------------------------------- kendi oyuncun
function setPose(me, pose, at, r) {
  me.poseFrom = me.pos.clone(); me.poseCur = me.pos.clone();
  me.pose = pose; me.poseAt = at; me.poseR = r; me.poseExitT = 0;
  D.send({ t: 'pose', k: pose.k, h: +pose.h.toFixed(3) });
}
export function standUp(me) {
  if (!me?.pose) return;
  const k = me.pose.k; me.pose = null;
  me.poseExitT = k === 'floor' ? 0 : EXIT_T; // sandalye / yataktan, oturmadan önce durduğun yere kalkarsın
  D.send({ t: 'pose', k: null });
}
export function clearPose(me) { // ışınlanınca: hemen bırak
  if (!me || !(me.pose || me.poseExitT > 0)) return;
  const was = !!me.pose; me.pose = null; me.poseExitT = 0;
  if (was) D.send({ t: 'pose', k: null });
}
function takeSlot(me, s) {
  if (!me || !D.canAct() || me.pose) return;
  setPose(me, { k: s.k, h: s.h }, new THREE.Vector3(s.x, s.h, s.z), s.r);
}
export function floorSit() {
  const me = D.getMe();
  if (!me || !D.isJoined()) return;
  if (me.pose) return standUp(me);
  if (!D.canAct() || me.fly || !me.grounded || me.poseExitT > 0) return;
  setPose(me, { k: 'floor', h: me.pos.y }, me.pos.clone(), me.r);
}
let lastWave = 0;
export function wave() {
  const me = D.getMe();
  if (!me || !D.canAct() || performance.now() - lastWave < 2500) return;
  lastWave = performance.now();
  me.avatar.emoteT = WAVE_DUR;
  D.send({ t: 'emote', e: 'wave' });
}
export function remoteEmote(av) { if (av) av.emoteT = WAVE_DUR; }

// game.js tick: hareket girişinden hemen sonra. true dönerse bu karede yürüme yok (kalkıyor)
export function poseInput(me, moving) {
  if (!me.seatChk) { me.spawnP ??= me.pos.clone(); if (slotsReady) { me.seatChk = true; unstick(me, me.spawnP); } } // ilk yer: çarpışma itmeden önce
  if (me.poseExitT > 0) return true;
  if (me.pose && moving) { standUp(me); return me.poseExitT > 0; }
  return false;
}
// game.js tick: yerçekiminden sonra. Oturan / uzanan yerinde kalır, döner; zıplarsa, saklanırsa, vurulursa kalkar.
export function poseHold(me, dt) {
  const av = me.avatar;
  if (me.pose && (me.hidden || me.fly || av.stunT > 0 || av.specialT > 0 || me.vy > 0.1)) standUp(me);
  if (me.pose) {
    me.poseCur.lerp(me.poseAt, Math.min(1, dt * 9));
    me.pos.copy(me.poseCur); me.vy = 0; me.grounded = true;
    let dr = me.poseR - me.r; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); me.r += dr * Math.min(1, dt * 10);
  } else if (me.poseExitT > 0) {
    me.poseExitT -= dt;
    me.poseCur.lerp(me.poseFrom, Math.min(1, dt * 14));
    if (me.poseExitT <= 0) me.poseCur.copy(me.poseFrom);
    me.pos.copy(me.poseCur); me.vy = 0; me.grounded = true;
  }
  av.poseWant = me.pose;
}
// game.js interaction(): oturma yerleri ve "Kalk". Elinde kahve varken otururken E = iç (game.js halleder).
export function poseAction(me) {
  if (me.pose) {
    if (me.cup && me.pose.k !== 'lie') return null;
    return { btn: 'Kalk', text: '🧍 Kalk', act: () => standUp(me) };
  }
  if (me.poseExitT > 0 || me.fly || !me.grounded) return null;
  const s = nearestSlot(me);
  if (!s) return null;
  return s.k === 'lie' ? { btn: 'Uzan', text: '🛏️ Yatağa uzan', act: () => takeSlot(me, s) }
    : { btn: 'Otur', text: '🪑 Otur', act: () => takeSlot(me, s) };
}
function nearestSlot(me) {
  let best = null, bd = 1.25;
  for (const s of SLOTS) {
    if (s.k === 'lie' && me.cup) continue;          // elinde kahveyle yatılmaz
    if (me.pos.y > s.h + 0.5) continue;
    const d = Math.hypot(me.pos.x - s.x, me.pos.z - s.z) - (s.k === 'lie' ? 0.45 : 0); // yatak geniş: kenarından uzanılır
    if (d >= bd || taken(s)) continue;
    if (me.cup && s.box && edgeDist(me.pos, s.box) > 0.6) continue; // elinde kahve varken E önce "İç": oturmak için eşyanın dibine gel
    bd = d; best = s;
  }
  return best;
}
const edgeDist = (p, [x1, z1, x2, z2]) => Math.hypot(Math.max(x1 - p.x, 0, p.x - x2), Math.max(z1 - p.z, 0, p.z - z2));
// Sayfa yenilenince / geri bağlanınca kayıtlı yer oturma noktası olabilir: oyuncu koltuğun içinde ayakta başlamasın, önüne konsun.
let slotsReady = false;
function unstick(me, p0) {
  if (me.pose || me.pos.distanceTo(p0) > 1.5) return; // bu arada yürüyüp gittiyse dokunma
  const s = SLOTS.find(s => s.box && edgeDist(p0, s.box) === 0 && p0.y <= s.h + 0.3);
  if (!s) return;
  const fx = Math.sin(s.r), fz = Math.cos(s.r), p = { x: s.x, z: s.z };
  for (let d = 0; d < 4 && edgeDist(p, s.box) < 0.45; d += 0.05) { p.x = s.x + fx * d; p.z = s.z + fz * d; }
  me.pos.set(p.x, 0, p.z); me.vy = 0; me.r = s.r;
}
function taken(s) {
  for (const [, r] of D.remotes) if (r.avatar.poseWant && r.avatar.poseWant.k !== 'floor' && Math.hypot(r.target.x - s.x, r.target.z - s.z) < 0.4) return true;
  return false;
}
export function copyPose(nu, old) { nu.poseWant = old.poseWant; nu.poseW = old.poseW; nu.poseK = old.poseK; nu.emoteT = old.emoteT; }

// ---------------------------------------------------------------- avatar: kemikleri kodla oynat
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const bU = new THREE.Vector3(), bF = new THREE.Vector3(), bR = new THREE.Vector3(), out = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _f = new THREE.Vector3();
function aim(bone, child, dir, w) { // kemiği, çocuğuna giden yön 'dir' olacak şekilde döndür (w: animasyonla karışım)
  if (!bone || !child || w <= 0) return;
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  _f.subVectors(_b, _a).normalize(); _d.copy(dir).normalize();
  _q.setFromUnitVectors(_f, _d);
  bone.getWorldQuaternion(_q2).premultiply(_q);
  bone.parent.getWorldQuaternion(_q3).invert().multiply(_q2);
  bone.quaternion.slerp(_q3, w);
  bone.updateMatrixWorld(true);
}
const v = (x, y, z) => _d.set(0, 0, 0).addScaledVector(bU, y).addScaledVector(bF, z).addScaledVector(out, x).clone();

// Avatar.load'da: bacak / kol kemiklerini bul, kalça yüksekliğini ölç
export function initPose(av, model) {
  const find = re => { let b = null; model.traverse(o => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
  const hips = find(/Hips$/);
  const limb = (side, a, b, c, d) => ({ up: find(new RegExp(side + a + '$')), mid: find(new RegExp(side + b + '$')), end: find(new RegExp(side + c + '$')), tip: d ? find(new RegExp(side + d + '$')) : null });
  const legs = [limb('Left', 'UpLeg', 'Leg', 'Foot', 'ToeBase'), limb('Right', 'UpLeg', 'Leg', 'Foot', 'ToeBase')];
  const arms = [limb('Left', 'Arm', 'ForeArm', 'Hand'), limb('Right', 'Arm', 'ForeArm', 'Hand')];
  av.poseModel = model;
  if (!hips || [...legs, ...arms].some(l => !l.up || !l.mid || !l.end)) return;
  model.updateMatrixWorld(true);
  const hipH = (model.worldToLocal(legs[0].up.getWorldPosition(new THREE.Vector3())).y + model.worldToLocal(legs[1].up.getWorldPosition(new THREE.Vector3())).y) / 2;
  av.poseRig = { hips, legs, arms }; av.hipH = hipH;
  av.poseBones = [...legs, ...arms].flatMap(l => [l.up, l.mid, l.end, l.tip]).filter(Boolean);
  av.poseSaved = av.poseBones.map(b => b.quaternion.clone());
}
// Duran karakterde animasyon kemikleri her karede yeniden yazmaz (değer değişmediyse three.js dokunmaz).
// O yüzden kodla büktüğümüz kemikleri, animasyonun son verdiği hâle biz döndürürüz: Avatar.update'in başında.
export function restorePose(av) {
  if (av.poseBones && av.poseClean) av.poseBones.forEach((b, i) => b.quaternion.copy(av.poseSaved[i]));
}
function savePose(av) { av.poseBones.forEach((b, i) => av.poseSaved[i].copy(b.quaternion)); av.poseClean = true; }

const ease = x => x * x * (3 - 2 * x);
// Avatar.update'te, kahve kolundan önce: oturma / uzanma / yere oturma ve el sallama
export function applyPose(av, dt, t) {
  const model = av.poseModel || av.model;
  if (!model) return;
  const want = av.specialT > 0 || av.stunT > 0 ? null : av.poseWant; // özel hareket ya da sersemleme: önce ayağa kalkar
  if (want) av.poseK = want.k;
  av.poseW = (av.poseW || 0) + ((want ? 1 : 0) - (av.poseW || 0)) * Math.min(1, dt * POSE_SPEED);
  if (!want && av.poseW < 0.002) av.poseW = 0;
  if (av.emoteT > 0) av.emoteT -= dt;
  const u = av.emoteT > 0 ? 1 - av.emoteT / WAVE_DUR : 1;
  const we = u >= 1 ? 0 : ease(Math.min(1, u / 0.12, (1 - u) / 0.15));
  const w = ease(Math.min(1, av.poseW)), k = av.poseK, test = !!av.legs;
  if (av.poseBones) savePose(av); // animasyonun bu karedeki temiz hâli (kahve kolu da bundan sonra bükülür)
  // gövde: oturunca kalça oturağa iner; uzanınca gövde kalçanın etrafında arkaya yatar
  if (!test) model.position.y = 0;
  model.position.z = 0; model.rotation.x = 0;
  const hipH = test ? 0.48 : (av.hipH || 0.95);
  if (w > 0) {
    if (k === 'lie') {
      const th = -Math.PI / 2 * w, ty = THREE.MathUtils.lerp(hipH, test ? 0.34 : 0.14, w);
      model.rotation.x = th; model.position.y += ty - hipH * Math.cos(th); model.position.z = -hipH * Math.sin(th);
    } else model.position.y += w * (SEAT_T - hipH);
    const dy = k === 'lie' ? -1.2 * w : w * (SEAT_T - hipH);
    av.label.position.y = 2.15 + (k === 'lie' ? -1.15 * w : dy);
    av.carryDy = dy; av.carryDz = k === 'lie' ? -0.35 * w : 0; // taşınan hediye: otururken başın üstünde, uzanırken göğsün üstünde
  } else { av.label.position.y = 2.15; av.carryDy = av.carryDz = 0; }
  if (w <= 0 && we <= 0) return;
  av.root.updateMatrixWorld(true);
  if (test) return testPose(av, w, we, k, t);
  const rig = av.poseRig; if (!rig) return;
  model.getWorldQuaternion(_q); bU.set(0, 1, 0).applyQuaternion(_q); bF.set(0, 0, 1).applyQuaternion(_q); bR.crossVectors(bF, bU);
  if (w > 0) {
    for (let i = 0; i < 2; i++) { // bacaklar: 0 sol, 1 sağ
      const L = rig.legs[i]; out.copy(bR).multiplyScalar(i ? 1 : -1);
      if (k === 'sit') { aim(L.up, L.mid, v(0.08, 0, 1), w); aim(L.mid, L.end, v(0.02, -1, 0.1), w); aim(L.end, L.tip, v(0, -0.25, 1), w); }
      else if (k === 'floor') { aim(L.up, L.mid, v(0.12, -0.05, 1), w); aim(L.mid, L.end, v(0.05, -0.12, 1), w); aim(L.end, L.tip, v(0.2, 0.8, 0.4), w); }
      else { aim(L.up, L.mid, v(0.04, -1, 0), w); aim(L.mid, L.end, v(0.02, -1, 0), w); aim(L.end, L.tip, v(0.1, -0.3, 0.9), w); }
    }
    for (let i = 0; i < 2; i++) { // kollar (sağ kolu sonra kahve kodu kullanabilir)
      const A = rig.arms[i]; out.copy(bR).multiplyScalar(i ? 1 : -1);
      if (k === 'sit') { aim(A.up, A.mid, v(0.12, -0.9, 0.35), w); aim(A.mid, A.end, v(-0.1, -0.35, 0.9), w); }
      else if (k === 'floor') { aim(A.up, A.mid, v(0.3, -0.85, -0.45), w); aim(A.mid, A.end, v(0.15, -0.9, -0.3), w); }
      else { aim(A.up, A.mid, v(0.2, -0.95, 0), w); aim(A.mid, A.end, v(0.06, -1, 0.06), w); }
    }
  }
  if (we > 0) { // 👋 sol el havada sallanır
    const A = rig.arms[0]; out.copy(bR).multiplyScalar(-1);
    const a = 0.15 + 0.45 * Math.sin(t * 10);
    aim(A.up, A.mid, v(0.65, 0.7, 0.25), we);
    aim(A.mid, A.end, v(Math.sin(a), Math.cos(a), 0.15), we);
  }
}
function testPose(av, w, we, k, t) { // 🧪 Aga'lar: tek parça bacak / kol döner
  const L = THREE.MathUtils.lerp;
  const legX = k === 'lie' ? 0 : k === 'floor' ? -1.5 : -Math.PI / 2, armX = k === 'sit' ? -0.5 : k === 'floor' ? 0.55 : 0;
  av.legs.forEach((g, i) => { g.rotation.x = L(g.rotation.x, legX, w); g.rotation.z = (i ? 1 : -1) * 0.06 * w; });
  av.arms.forEach(g => { g.rotation.x = L(g.rotation.x, armX, w); });
  const arm = av.arms[1]; // sol kol (+x)
  arm.rotation.z = we * (2.5 + 0.35 * Math.sin(t * 10));
  if (we > 0) arm.rotation.x *= 1 - we;
}

// ---------------------------------------------------------------- telefon düğmeleri
function addButtons() {
  const touch = document.getElementById('touch'); if (!touch) return;
  const css = document.createElement('style');
  css.textContent = '#btnWave, #btnFloor { width: 52px; height: 52px; font-size: 24px; background: #ffffff26; }'
    + ' #btnWave { right: 196px; bottom: 206px; } #btnFloor { right: 256px; bottom: 206px; }'; // yan yana, ortadaki yazının (alttan 300 px) altında
  document.head.appendChild(css);
  const mk = (id, txt, title, fn) => {
    const b = document.createElement('button'); b.id = id; b.className = 'tbtn'; b.textContent = txt; b.title = title;
    b.addEventListener('touchstart', e => { e.preventDefault(); fn(); }, { passive: false });
    touch.appendChild(b);
  };
  mk('btnWave', '👋', 'El salla (V)', wave);
  mk('btnFloor', '🧘', 'Yere otur / kalk (X)', floorSit);
}
