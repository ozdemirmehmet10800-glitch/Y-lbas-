import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { initAudio, sfxOut, sfx, duck, updateAudio, stepSounds } from './sound.js'; // 🔊 ElevenLabs sesleri
import { initAnim, initPose, applyPose, restorePose, copyPose, clearPose, poseInput, poseHold, poseAction, remoteEmote } from './anim.js'; // 🪑 oturma, uzanma, el sallama
import { initFood, makeFood, foodAction, useLabel, doneText, bite, isFood } from './food.js'; // 🍰 tatlılar, içecekler
import { updateFireworks, startCountdown } from './fireworks.js'; // 🎆 havai fişek + 🎉 yılbaşı geri sayımı
import { initLuna, updateLuna, lunaAction, inLunaP, LUNA, lunaClock } from './lunapark.js'; // 🎡 lunapark (otobüsle gidilir)
import { initRaid, raidHide } from './raid.js'; // 👹 Uzun Adam Baskını (etkinlik çatısına kendisi kaydolur)
import { initEvents, onEvent, updateEvents } from './events.js'; // 🎪 admin etkinlikleri (hediye yağmuru, fırtına, parti, altın av)
import { ReconnectingSocket } from './net.js'; // 🔌 kopunca kendiliğinden yeniden bağlanır, puan/yer/karakter korunur
import { initSnowman, snowmanAction } from './snowman.js'; // ⛄ kar topla, kardan adam yap
import { initAdminX } from './adminx.js'; // 👑 röntgen, ışınlan, görünmezlik; 🌍 herkes için bahçe / bodrum (⚙️ panelinde)
import { addDecor } from './props.js'; // 🎄 yılbaşı dekoru: yeni eşyalar ve süsler
import { initQuality, qualityAA } from './quality.js'; // ⚙️ görüntü kalitesi, FPS göstergesi, hızlandırmalar
import { addYard2, forestSpot, YARD } from './yard2.js'; // 🏡 çatı, ağaç ev, çardak, otobüs durağı, köy (bahçe genişledi)

// ------------------------------------------------------------------
// Karakter tanımları. 3. karakter: public/models/karakter3.glb dosyasını koy.
// (Running / Walking + 1 özel animasyon içeren Meshy rigli GLB önerilir.)
// ------------------------------------------------------------------
const CHARS = {
  1: { name: 'Enes', icon: '🧑', file: '/models/karakter1.glb', special: 'Uçan Tekme', desc: 'Hızlı ve atak. Özel hareketi: Uçan Tekme. T ile Lee Sin\'e ya da Buz Kurdu\'na dönüşür 🥋🐺' },
  2: { name: 'Serenay', icon: '👩🏾', file: '/models/karakter2.glb', special: 'Dans', desc: 'Neşeli dansçı. Özel hareketi: Shake It Off dansı. T ile Ahri\'ye ya da Kızıl Kitsune\'ye dönüşür 🦊' },
  3: { name: 'Berkay', icon: '🧔', file: '/models/karakter3.glb', special: 'Çekiç Darbesi', specialClip: 'hammer', desc: 'Güçlü ve havalı. Özel hareketi: Çekiç Darbesi. T ile Kızıl Gölge\'ye ya da Altın Geyik\'e dönüşür 🥷🦌',
    // 🎬 T panelindeki Animasyonlar (yalnızca Berkay / Aga1, EMOTE_CHARS): [dosyadaki klip adı, panelde adı, simge]; sunucuda ANIMS ile aynı
    emotes: [['Angry_Stomp', 'Öfkeli Tepinme', '😤'], ['Hand_on_Hip_Gesture', 'Eli Belinde', '💁'], ['Proud_Strut', 'Gururlu Yürüyüş', '😎']] },
  // Dönüşümler lobide seçilmez: Serenay T tuşuyla Ahri'ye, Enes Lee Sin'e dönüşür
  4: { name: 'Ahri', icon: '🦊', dat: "Ahri'ye", file: '/models/karakter4.glb', special: 'Kuyruk Savurma', specialSpin: true },
  5: { name: 'Lee Sin', icon: '🥋', dat: "Lee Sin'e", file: '/models/karakter5.glb', special: 'Sıçrayış' },
  // 🧪 Claude'un test karakterleri: güncellemeler Enes/Serenay/Berkay yerine bunlarla denenir. Model dosyası yok, kodla çizilir.
  6: { name: 'Aga1', icon: '🟠', color: 0xd97757, special: 'Test Döngüsü' },
  7: { name: 'Aga2', icon: '🟢', color: 0x3fa66b, special: 'Test Döngüsü' },
  8: { name: 'Aga3', icon: '🟣', color: 0x8e6ad8, special: 'Test Döngüsü' },
  // 🎭 Yeni dönüşümler (T tuşu / 🎭 butonu panel açar; kim neye: FORMS_OF). 9 (Azrail) ve 12 (Gece Muhafızı) kaldırıldı; numaralar boş kalır.
  // move: 'quad' = B1'in iskeletli dört ayaklıları (idle / walk / run / special klipleri; oturma / uzanma poseMover'da).
  // Kızıl Kitsune (Serenay): çevik, yüksek zıplar (~1,6 m), F = 🔥 Tilki Ateşi. Buz Kurdu (Enes): en hızlı, alçak zıplar, F = 🐾 atılış
  // clipTS: kliplerin adımı kısa, oyundaki hıza göre hızlandırılır
  // (ayakları tam oturtmak 4–6 kat ister, o da tuhaf görünür; gerçek dört ayaklı adım sıklığına yakın tutuldu)
  10: { name: 'Kızıl Kitsune', icon: '🦊', dat: "Kızıl Kitsune'ye", file: '/models/kitsune.glb', special: 'Tilki Ateşi', specialClip: 'special', move: 'quad', speed: 1.15, jump: 7.0, clipTS: { walk: 1.7, run: 1.6 } },
  11: { name: 'Buz Kurdu', icon: '🐺', dat: "Buz Kurdu'na", file: '/models/kurt.glb', special: 'Pençe Atılışı', specialClip: 'special', move: 'quad', speed: 1.35, jump: 4.6, clipTS: { walk: 1.9, run: 1.8 } },
  // Berkay'a özel (B1'in iskeletli dosyaları). Kızıl Gölge: iskeletli insan, Ahri / Lee Sin gibi normal yol, normal F özel hareketi.
  // carryUp: taşınan hediye bu kadar yukarıda (boyu 1,905 m; hediye 1,95'te başlayınca koşarken kapüşona değiyordu)
  13: { name: 'Kızıl Gölge', icon: '🥷', dat: "Kızıl Gölge'ye", file: '/models/golge.glb', special: 'Gölge Darbesi', idleClip: 'idle', carryUp: 0.1 },
  // Altın Geyik: en yüksek zıplayan form (~2 m), koşu ×1,25. F dururken 🦌 Kükreme (Uzun Adam donar), koşarken Boynuz Hamlesi.
  // oneShots: dosyada bu adlarla klip varsa bir kez oynar (jump / land zıplarken, ram / charge / roar F'de).
  // clipSpan: klibin kullanılan parçası [baş, son] sn. jump: çömelme atlanır, havada kalışı 1,03 sn'lik zıplamaya yayılır (clipTS 0,7);
  // land: klibin başındaki kendi sıçraması atlanır, yere değiş + toparlanma; charge: başını eğip büyü toplar, doğrulma kısmı yerine kükreme gelir
  14: { name: 'Altın Geyik', icon: '🦌', dat: "Altın Geyik'e", file: '/models/geyik.glb', special: 'Kükreme', specialClip: 'roar', move: 'quad', speed: 1.25, jump: 7.75,
    clipTS: { walk: 1.6, run: 1.6, jump: 0.7, land: 1.2 }, oneShots: ['jump', 'land', 'ram', 'charge', 'roar'], clipSpan: { jump: [0.3, 1.02], land: [0.8, 1.53], charge: [0, 1.9] },
    emotes: [['roar', 'Kükreme', '🦌'], ['charge', 'Büyü Toplama', '✨'], ['ram', 'Boynuz Hamlesi', '💥'], ['jump', 'Zıplama', '⬆️']] }, // 🎬 klipler bütünüyle, yalnızca görüntü (etki F'de)
};
const EMOTE_CHARS = [3, 6]; // 🎬 T panelinde Animasyonlar bölümü: Berkay ve test için Aga1 (Aga1 Berkay kılığında ya da Geyik'ken görür)
const TEST_CHARS = [6, 7, 8];
const FORM_OF = { 1: 5, 2: 4 }; // eski T dönüşümü (sunucuda hâlâ duruyor; istemci artık paneli açar)
// 🎭 Dönüşüm paneli (T / 🎭): kim neye dönüşebilir — sunucudaki FORMS_OF ile aynı olmalı.
// Test: Aga1 = Berkay yerine, Aga2 = Serenay yerine (yalnızca Kitsune), Aga3 = Enes yerine (yalnızca Buz Kurdu)
// Kitsune yalnızca Serenay'ın, Buz Kurdu yalnızca Enes'in. Berkay'ın listesi tek satır; sıra = paneldeki sıra
const BERKAY_FORMS = [13, 14];
const FORMS_OF = { 1: [5, 11], 2: [4, 10], 3: BERKAY_FORMS, 6: BERKAY_FORMS, 7: [10], 8: [11] };
// Forma özel F yetenekleri (sunucuda ABIL): bekleme süreleri sunucuyla aynı. speed / jump: yürüme-koşu çarpanı ve zıplama hızı
const ABILITY = {
  10: { k: 'foxfire', name: 'Tilki Ateşi', icon: '🔥', cd: 20, ms: 12000 }, // yakındakileri sersemletir + 12 sn görünmez (bekleme başlangıçtan)
  11: { k: 'pounce', name: 'Pençe Atılışı', icon: '🐾', cd: 8, dist: 6, dashT: 0.5 },
  // 🦌 iki hareket aynı beklemeyi paylaşır. roar: 0,8 sn büyü toplar + 1,3 sn şahlanıp kükrer (bu sürece yürüyemez).
  // Etki şahlanmanın tepesinde: sunucudaki roarDelay 1300 ms = chargeT + roar klibinin tepesi. ram: 3 m'yi 0,3 sn'de alır, klip (animT) toparlanmaya kadar
  14: { k: 'deer', name: 'Kükreme', icon: '🦌', cd: 25, roar: { chargeT: 0.8, roarT: 1.3 }, ram: { dist: 3, dashT: 0.3, animT: 0.55 } },
};
// Bahçe + Uzun Adam kovalaması, kartopu, saklambaç ve gizli bodrum: adminler (Berkay, Aga1) 👑 panelinden açar/kapatır.
// Açık/kapalı bilgisi sunucudan gelir (snapshot.feat).
const feat = { yard: false, snow: false, hs: false, cellar: false, fireworks: false };
const ADMINS = [3, 6]; // Berkay + Aga1 (Claude'un test karakteri)
const LOOK_CHAR = 6;   // 🧪 Aga1 admin panelinden Enes/Serenay/Berkay/Ahri/Lee Sin kılığına girer (karakter güncellemesi testi)
// Görünen ad: dönüşmüşse yeni adı; kılığa girmiş test karakteri "Aga1 (Enes)" diye görünür, gerçek Enes'le karışmasın
// Bu sayfanın tanımadığı form (sunucu daha yeni, sayfa yenilenmemiş) kendi hâli gibi görünür; yoksa her anlık görüntüde çökerdi
const formOf = p => (CHARS[p.form] ? p.form : 0);
const lookName = p => (formOf(p) ? (TEST_CHARS.includes(p.char) ? `${p.name} (${CHARS[p.form].name})` : CHARS[p.form].name) : p.name);
const FLY_V = 5, FLY_MAX = 25; // admin uçuşu: dikey hız, en fazla yükseklik
const TREE = new THREE.Vector3(-7.5, 0, -4.5);
const WALK = 2.6, RUN = 5.0, RADIUS = 0.35, JUMP_V = 5.8, GRAVITY = 15; // zıplama ~1.1 m: mutfak tezgâhına (1.15) yetişir
// Eşyaların üstüne çıkma: her çarpışma kutusunun bir üst yüksekliği var. Ayakların o yüksekliğin üstündeyse eşya seni durdurmaz,
// üstünde durursun. STEP: bu kadar alçak kenara kendiliğinden çıkılır. Duvarlar (WALL_TOP) aşılamaz.
const STEP = 0.2, FOOT = 0.2, WALL_TOP = 99;

// ---------------------------- Sahne -------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: qualityAA(), powerPreference: 'high-performance' }); // ⚙️ kenar yumuşatma yalnızca Yüksek kalitede
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (TOUCH) document.body.classList.add('touch');
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1530);
scene.fog = new THREE.Fog(0x0b1530, 25, 60);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 200);
function fitView() { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 78 : 60; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); }
fitView(); addEventListener('resize', fitView);

scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x3a2a1a, 0.9));
const moon = new THREE.DirectionalLight(0xb8cfff, 1.0);
moon.position.set(-12, 20, 10); moon.castShadow = true;
moon.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
Object.assign(moon.shadow.camera, { left: -20, right: 20, top: 17, bottom: -17, near: 1, far: 60 });
scene.add(moon);
const warm = new THREE.AmbientLight(0xffd9a8, 0.35); scene.add(warm);
const hemi = scene.children.find(o => o.isHemisphereLight);

// Dünya bölgeleri (sunucuda da aynı): ev, bahçe (çitle çevrili), gizli bodrum (uzakta, merdivenle gidilir)
const inHouseP = p => p.x > -10.2 && p.x < 10.2 && p.z > -7.2 && p.z < 7.2;
const inBasementP = p => p.z > 38;
const inCafeP = p => p.z < -60;                           // ☕ kafe (uzakta, salondaki kafe kapısından ışınlanılır)
const inYardP = p => !inHouseP(p) && !inBasementP(p) && !inCafeP(p) && !inLunaP(p); // 🎡 lunapark bahçe sayılmaz (kafe gibi)
const CAFE = { x1: -6, x2: 6, z1: -79, z2: -70 };        // kafe odası
const CAFE_DOOR = new THREE.Vector3(-9.9, 0, 3.0);         // salonun batı duvarındaki kafe kapısı
const CAFE_SPAWN = new THREE.Vector3(0, 0, CAFE.z2 - 1.8), CAFE_EXIT = new THREE.Vector3(0, 0, CAFE.z2 - 0.5);
const COUNTER_Z = CAFE.z1 + 1.4;                           // tezgâhın önü
const COFFEES = { tk: { name: 'Türk kahvesi', x: -2 }, latte: { name: 'Latte', x: 0 }, amer: { name: 'Americano', x: 2 } };
const SIPS = 3, SIP_DUR = 2.0;                             // bir kahve 3 yudum, bir yudum 2 sn
const YARD_X = YARD.x, YARD_Z = YARD.z;                 // çit (yard2.js: x ±30, z ±15)
const BASE = { x1: -4, x2: 4, z1: 42, z2: 48 };          // bodrum odası
const TRAPDOOR = new THREE.Vector3(9.0, 0, -5.3);         // mutfaktaki gizli kapak
const LADDER = new THREE.Vector3(-3, 0, 42.5);            // bodrum merdiveni
const SECRET_SPOT = new THREE.Vector3(2.6, 0, 46.6);

// Çarpışma kutuları (x1, z1, x2, z2, üst yükseklik) ve kamera engelleri
const colliders = [];
const camBlockers = [];
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });

function box(w, h, d, color, x, y, z, { collide = true, shadow = true, m, top = y + h / 2 } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m || mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  scene.add(mesh);
  if (collide) colliders.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2, top]);
  return mesh;
}

// --- Zemin: dışarıda kar, içeride parke / karo
const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat(0xe8f0ff, { roughness: 1 }));
snowGround.rotation.x = -Math.PI / 2; snowGround.position.y = -0.02; snowGround.receiveShadow = true; scene.add(snowGround);

function floorTex(c1, c2, tile) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  if (tile) { g.fillStyle = c1; g.fillRect(0, 0, 128, 128); g.fillStyle = c2; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); }
  else { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(0, i * 16, 128, 16); g.fillStyle = '#0002'; g.fillRect((i * 37) % 128, i * 16, 2, 16); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function floor(x1, z1, x2, z2, tex, rep) {
  const t = tex.clone(); t.needsUpdate = true; t.repeat.set((x2 - x1) / rep, (z2 - z1) / rep);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  f.rotation.x = -Math.PI / 2; f.position.set((x1 + x2) / 2, 0.01, (z1 + z2) / 2); f.receiveShadow = true; scene.add(f);
}
const wood = floorTex('#8a5a33', '#7a4c2a'), tiles = floorTex('#e9e3d5', '#b8c4cf', true), carpet = floorTex('#6b8fb5', '#6488ad');
floor(-10, -7, 2, 7, wood, 2);
floor(2, -7, 10, 0, tiles, 1.2);
floor(2, 0, 10, 7, carpet, 3);

// --- Duvarlar (pencereli dış duvarlar, kapılı iç duvarlar)
const H = 2.8, T = 0.2;
const wallMat = mat(0xf3e6cf), wallMat2 = mat(0xd9e8f5), kitchenWall = mat(0xfff4d6);
function wallX(x1, x2, z, m, windows = []) { // x ekseni boyunca duvar
  let segs = [[x1, x2]];
  for (const [a, b] of windows) segs = segs.flatMap(([s, e]) => (b <= s || a >= e) ? [[s, e]] : [[s, a], [b, e]].filter(([p, q]) => q - p > 0.01));
  for (const [s, e] of segs) camBlockers.push(box(e - s, H, T, 0, (s + e) / 2, H / 2, z, { m, top: WALL_TOP }));
  for (const [a, b, kind] of windows) { // pencere: alt + üst parça + cam (kapı: sadece üst parça)
    if (kind === 'door') { box(b - a, 0.6, T, 0, (a + b) / 2, H - 0.3, z, { m, collide: false }); continue; }
    box(b - a, 0.9, T, 0, (a + b) / 2, 0.45, z, { m, top: WALL_TOP }); // cam da geçirmez: pencereden atlanmaz
    box(b - a, 0.5, T, 0, (a + b) / 2, H - 0.25, z, { m, collide: false });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 1.4), new THREE.MeshStandardMaterial({ color: 0x9fc6ff, transparent: true, opacity: 0.18, emissive: 0x1a2a55 }));
    glass.position.set((a + b) / 2, 1.6, z); scene.add(glass);
  }
}
function wallZ(z1, z2, x, m, gaps = []) { // z ekseni boyunca duvar (gap = kapı / pencere)
  let segs = [[z1, z2]];
  for (const [a, b, kind] of gaps) segs = segs.flatMap(([s, e]) => (b <= s || a >= e) ? [[s, e]] : [[s, a], [b, e]].filter(([p, q]) => q - p > 0.01));
  for (const [s, e] of segs) camBlockers.push(box(T, H, e - s, 0, x, H / 2, (s + e) / 2, { m, top: WALL_TOP }));
  for (const [a, b, kind] of gaps) {
    if (kind === 'win') {
      box(T, 0.9, b - a, 0, x, 0.45, (a + b) / 2, { m, top: WALL_TOP });
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 1.4), new THREE.MeshStandardMaterial({ color: 0x9fc6ff, transparent: true, opacity: 0.18, emissive: 0x1a2a55 }));
      glass.rotation.y = Math.PI / 2; glass.position.set(x, 1.6, (a + b) / 2); scene.add(glass);
    }
    box(T, 0.6, b - a, 0, x, H - 0.3, (a + b) / 2, { m, collide: false }); // kapı/pencere üstü
  }
}
wallX(-10, 10, -7, wallMat, [[-1, 1], [6, 8]]);           // kuzey
wallX(-10, 10, 7, wallMat, [[-7, -5], [-1, 1, 'door'], [5, 7]]);   // güney (ortada ön kapı: bahçe açıkken açılır)
wallZ(-7, 7, -10, wallMat, [[-2, 2, 'win']]);             // batı
wallZ(-7, 7, 10, wallMat, [[-4, -2, 'win'], [2.5, 4.5, 'win']]); // doğu
wallZ(-7, 7, 2, wallMat2, [[-4.6, -3, 'door'], [2.4, 4, 'door']]); // salon | mutfak+yatak odası
// mutfak | yatak odası (z=0), kapı x 5..6.6
for (const [s, e] of [[2, 5], [6.6, 10]]) camBlockers.push(box(e - s, H, T, 0, (s + e) / 2, H / 2, 0, { m: kitchenWall, top: WALL_TOP }));
box(1.6, 0.6, T, 0, 5.8, H - 0.3, 0, { m: kitchenWall, collide: false });

// --- Salon: yılbaşı ağacı
const treeGroup = new THREE.Group(); treeGroup.position.copy(TREE); scene.add(treeGroup);
const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.5), mat(0x5b3a1e)); trunk.position.y = 0.25; treeGroup.add(trunk);
const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.32, 0.4, 16), mat(0xb5172a)); pot.position.y = 0.2; treeGroup.add(pot);
const green = mat(0x1d6b3a, { roughness: 0.9 });
[[1.25, 1.2, 0.9], [1.0, 1.1, 1.6], [0.75, 1.0, 2.25], [0.45, 0.8, 2.8]].forEach(([r, h, y]) => {
  const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), green); c.position.y = y; c.castShadow = true; treeGroup.add(c);
});
const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffb000, emissiveIntensity: 2 }));
star.position.y = 3.35; treeGroup.add(star);
const treeLights = [];
const LCOL = [0xff3b3b, 0xffd23f, 0x3bb8ff, 0x7dff6b, 0xff5ee1];
for (let i = 0; i < 60; i++) {
  const y = 0.6 + Math.random() * 2.5, r = 1.25 * (1 - (y - 0.4) / 3.0) + 0.02, a = Math.random() * Math.PI * 2;
  const c = LCOL[i % LCOL.length];
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2 }));
  s.position.set(Math.cos(a) * r, y, Math.sin(a) * r); treeGroup.add(s); treeLights.push(s);
}
for (let i = 0; i < 14; i++) { // süs topları
  const y = 0.7 + Math.random() * 2.2, r = 1.2 * (1 - (y - 0.4) / 3.0), a = Math.random() * Math.PI * 2;
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshStandardMaterial({ color: LCOL[i % 5], metalness: 0.7, roughness: 0.2 }));
  b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); treeGroup.add(b);
}
const treeLight = new THREE.PointLight(0xffc87a, 6, 9, 1.6); treeLight.position.set(0, 2, 0.8); treeGroup.add(treeLight);
colliders.push([TREE.x - 0.7, TREE.z - 0.7, TREE.x + 0.7, TREE.z + 0.7, WALL_TOP]); // ağaca tırmanılmaz
// Ağaç altında teslim alanı halkası
const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.45, 48), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
ring.rotation.x = -Math.PI / 2; ring.position.set(TREE.x, 0.03, TREE.z); scene.add(ring);
const treePile = new THREE.Group(); treePile.position.copy(TREE); scene.add(treePile);

// --- Ev eşyaları: Modular House Collection (CC0) modelleri
const propCache = {};
function loadProp(name) {
  if (!propCache[name]) propCache[name] = new MTLLoader().setPath('/assets/house/').loadAsync(name + '.mtl')
    .then(m => { m.preload(); return new OBJLoader().setMaterials(m).setPath('/assets/house/').loadAsync(name + '.obj'); })
    .then(o => {
      o.traverse(c => {
        if (!c.isMesh) return;
        c.castShadow = c.receiveShadow = true;
        const conv = m => new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.85, side: THREE.DoubleSide });
        c.material = Array.isArray(c.material) ? c.material.map(conv) : conv(c.material);
      });
      return o;
    });
  return propCache[name];
}
// Üstüne basılabilen eşyalar: { o: model, box, col: çarpışma kutusu (lamba, TV, duvar dolabı gibi üst süslerde yok) }
const solidProps = [], propLoads = [];
const prop = (...a) => { const p = placeProp(...a); propLoads.push(p); return p; };
// (x, z) = eşyanın merkezi. minX/maxX/minZ/maxZ verilirse eşya o duvara yaslanır.
async function placeProp(name, x, z, { r = 0, s = 1, sx = 1, y = 0, collide = true, pad = 0.05, minX, maxX, minZ, maxZ } = {}) {
  const o = (await loadProp(name)).clone();
  o.rotation.y = r; o.scale.set(s * sx, s, s); o.position.set(0, y, 0);
  o.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(o);
  o.position.x = x - (b.min.x + b.max.x) / 2; o.position.z = z - (b.min.z + b.max.z) / 2;
  o.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(o);
  if (minX !== undefined) o.position.x += minX - b.min.x;
  if (maxX !== undefined) o.position.x += maxX - b.max.x;
  if (minZ !== undefined) o.position.z += minZ - b.min.z;
  if (maxZ !== undefined) o.position.z += maxZ - b.max.z;
  o.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(o);
  scene.add(o); o.name = name;
  const col = collide ? [b.min.x + pad, b.min.z + pad, b.max.x - pad, b.max.z - pad, b.max.y] : null;
  if (col) colliders.push(col); // eşyalar yüklenince refineColliders bunu gerçek üst yüzeye göre parçalara böler
  if (!/Rug|Curtains|Picture/.test(name)) solidProps.push({ o, box: b, col });
  o.userData.box = b;
  return o;
}
// Eşyaların gerçek üst yüzeyi: taban alanı küçük karelere bölünür, her karenin yüksekliği yukarıdan aşağı ışınla ölçülür
// (yatağın şiltesi alçak başlığı yüksek, sandalyenin oturağı alçak arkalığı yüksek...). Aynı yükseklikteki kareler birleştirilir.
function refineColliders() {
  const CELL = 0.25, rc = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  const SAMPLES = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]];
  for (const s of solidProps) {
    const i0 = s.col ? colliders.indexOf(s.col) : -1; if (i0 < 0) continue;
    const [x1, z1, x2, z2] = s.col;
    const near = solidProps.filter(q => q.box.max.x > x1 && q.box.min.x < x2 && q.box.max.z > z1 && q.box.min.z < z2).map(q => q.o);
    const nx = Math.max(1, Math.round((x2 - x1) / CELL)), nz = Math.max(1, Math.round((z2 - z1) / CELL));
    const cw = (x2 - x1) / nx, cd = (z2 - z1) / nz, tops = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      let h = -1; // -1: boşluk
      for (const [u, v] of SAMPLES) {
        rc.set(from.set(x1 + (i + u) * cw, 6, z1 + (j + v) * cd), down);
        const hit = rc.intersectObjects(near, true)[0];
        if (hit && hit.point.y > h) h = hit.point.y;
      }
      tops.push(h);
    }
    const out = [], col = {};
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx;) {
      const h = tops[j * nx + i]; if (h < 0) { i++; continue; }
      let k = i + 1, top = h;
      while (k < nx && tops[j * nx + k] >= 0 && Math.abs(tops[j * nx + k] - h) < 0.05) top = Math.max(top, tops[j * nx + k++]);
      const bx = [x1 + i * cw, z1 + j * cd, x1 + k * cw, z1 + (j + 1) * cd, top], prev = col[i + '|' + k];
      if (prev && prev[3] === bx[1] && Math.abs(prev[4] - top) < 0.05) { prev[3] = bx[3]; prev[4] = Math.max(prev[4], top); } // alttaki satırla birleştir
      else { bx.whole = s.col; out.push(bx); col[i + '|' + k] = bx; } // whole: eşyanın tamamı (içinden itmek için)
      i = k;
    }
    colliders.splice(i0, 1, ...out);
  }
}
const N = -6.9, S = 6.9, W = -9.9, E = 9.9; // dış duvarların iç yüzleri
const PI = Math.PI;

// Şömine (salon, kuzey duvar)
const flames = [];
const fireLight = new THREE.PointLight(0xff7a2a, 5, 8, 1.5); scene.add(fireLight);
prop('Prop_Fireplace', -3, -6, { minZ: N }).then(o => {
  const b = o.userData.box, fz = b.min.z + (b.max.z - b.min.z) * 0.55;
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffa21a : 0xff5a1a, transparent: true, opacity: 0.9 }));
    f.position.set(-3.3 + i * 0.15, 0.25, fz); scene.add(f); flames.push(f);
  }
  fireLight.position.set(-3, 0.8, b.max.z + 0.4);
  // Çoraplar şöminenin önünde
  [-3.5, -3, -2.5].forEach((x, i) => {
    box(0.22, 0.36, 0.06, [0xd62828, 0xffffff, 0x2a9d8f][i], x, 0.95, b.max.z + 0.04, { collide: false });
    box(0.24, 0.09, 0.08, 0xffffff, x, 1.12, b.max.z + 0.04, { collide: false });
  });
});

// Salon
for (const x of [-4, -3, -2]) prop('Prop_Living_Room_Modular_Couch_Center', x, 3.2, { r: PI });
prop('Prop_Living_Room_Modular_Couch_End', -4.6, 3.2, { r: PI });
prop('Prop_Living_Room_Modular_Couch_End', -1.4, 3.2, { r: PI, sx: -1 });
prop('Prop_Living_Room_Coffee_Table', -3, 1.4);
prop('Prop_Misc_Rug_Circle', -3, 1.8, { s: 4.2, y: 0.015, collide: false });
prop('Prop_Living_Room_Side_Table', -5.3, 3.2);
prop('Prop_Misc_Lamp', -5.3, 3.2, { y: 0.7, collide: false });
const lampL1 = new THREE.PointLight(0xffd59a, 2, 5); lampL1.position.set(-5.3, 1.6, 3.2); scene.add(lampL1);
prop('Prop_Living_Room_TV_Stand', -3, 6.4, { r: PI, maxZ: S });
prop('Prop_Living_Room_TV', -3, 6.5, { r: PI, y: 0.7, collide: false, maxZ: S - 0.25 });
prop('Prop_Curtains_Double', W, 0, { r: PI / 2, minX: W, collide: false });
prop('Prop_Curtains_Double', -6, S, { r: PI, maxZ: S, collide: false });
prop('Prop_Misc_Picture_Square_Large', W, 4.5, { r: PI / 2, y: 1.0, minX: W, collide: false });
prop('Prop_Misc_Picture_Landscape', -6, N, { y: 1.2, minZ: N, collide: false });

// Mutfak (kuzey duvar boyunca tezgâh, pencere x 6..8 arası)
prop('Prop_Kitchen_Oven', 2.6, -6.5, { minZ: N });
for (const x of [3.5, 4.5, 5.5, 6.5, 8.5]) prop('Structure_Kitchen_Cabinet_Base_Full', x, -6.5, { minZ: N });
prop('Structure_Kitchen_Cabinet_Base_Sink', 7.5, -6.5, { minZ: N });
for (const x of [3.5, 4.5, 5.5]) prop('Structure_Kitchen_Cabinet_Wall_Full', x, -6.5, { minZ: N, collide: false });
prop('Prop_Kitchen_Refrigerator', 9.45, -6.5, { minZ: N });
prop('Prop_Kitchen_Microwave', 4.5, -6.5, { y: 1.15, minZ: N, collide: false });
prop('Prop_Dining_Room_Table_Square', 6, -3);
prop('Prop_Dining_Room_Chair', 4.6, -3, { r: PI / 2 });
prop('Prop_Dining_Room_Chair', 7.4, -3, { r: -PI / 2 });
prop('Prop_Kitchen_Trashcan', 9.6, -0.6);
prop('Prop_Curtains_Double', E, -3, { r: -PI / 2, maxX: E, collide: false });
// Masada kurabiye ve süt
const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 20), mat(0xffffff)); plate.position.set(6, 0.97, -3); scene.add(plate);
for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), mat(0xc58b4a)); c.position.set(6 + Math.cos(i) * 0.12, 1.0, -3 + Math.sin(i) * 0.12); scene.add(c); }

// Yatak odası
prop('Prop_Bedroom_Bed_Queen', 8.5, 5.5, { r: PI, maxZ: S });
prop('Prop_Living_Room_Side_Table', 6.9, 6.4, { maxZ: S });
prop('Prop_Misc_Lamp', 6.9, 6.4, { y: 0.7, maxZ: S - 0.15, collide: false });
const lampL = new THREE.PointLight(0xffd59a, 2, 5); lampL.position.set(6.9, 1.6, 6.2); scene.add(lampL);
prop('Prop_Bedroom_Dresser_Double', 2.6, 5.4, { r: PI / 2, minX: 2.1 });
prop('Prop_Bedroom_Dresser_Mirror', 2.6, 5.4, { r: PI / 2, y: 0.95, minX: 2.1, collide: false });
prop('Prop_Misc_Rug_Rectangle', 5.5, 3, { s: 1.6, y: 0.015, collide: false });
prop('Prop_Curtains_Double', 6, S, { r: PI, maxZ: S, collide: false });
prop('Prop_Curtains_Double', E, 3.5, { r: -PI / 2, maxX: E, collide: false });

// --- Duvarlarda yılbaşı ışıkları (girlanda)
const garland = [];
function lightString(x1, z1, x2, z2, n) {
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = LCOL[i % 5];
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2 }));
    s.position.set(x1 + (x2 - x1) * t, 2.55 - Math.sin(t * Math.PI * (n / 4)) ** 2 * 0.15, z1 + (z2 - z1) * t);
    scene.add(s); garland.push(s);
  }
}
lightString(-9.85, -6.85, 1.85, -6.85, 60); lightString(-9.85, 6.85, 1.85, 6.85, 60);
lightString(-9.85, -6.85, -9.85, 6.85, 70); lightString(2.15, -6.85, 9.85, -6.85, 40);
lightString(2.15, 6.85, 9.85, 6.85, 40);
// Ökseotu / çelenk (kuzey duvar)
const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.12, 10, 24), mat(0x1d6b3a)); wreath.position.set(-7.5, 1.9, 6.85); scene.add(wreath);
const bow = box(0.25, 0.18, 0.05, 0xd62828, -7.5, 1.5, 6.8, { collide: false });

// --- Dışarısı: kardan adam, çam ağaçları, ev çevresi
const gltfLoader = new GLTFLoader();
const natureCache = {};
async function nature(name, x, z, h, r = 0) { // h: hedef yükseklik (m)
  if (!natureCache[name]) natureCache[name] = gltfLoader.loadAsync('/assets/nature/' + name + '.gltf').then(g => {
    g.scene.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    const b = new THREE.Box3().setFromObject(g.scene); g.scene.userData.h = b.max.y - b.min.y; return g.scene;
  });
  const base = await natureCache[name], o = base.clone();
  o.scale.setScalar(h / base.userData.h); o.position.set(x, 0, z); o.rotation.y = r; scene.add(o);
  return o;
}
// Herkeste aynı bahçe olsun diye sabit tohumlu rastgele
let seed = 20261217;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// Çitin dışında çam ormanı (manzara)
for (let i = 0; i < 34; i++) {
  const a = rnd() * PI * 2, d = 23 + rnd() * 13;
  nature('Pine_' + (1 + (i % 5)), ...forestSpot(Math.cos(a) * d, Math.sin(a) * d), 7 + rnd() * 5, rnd() * 6); // yeni bahçe/yol/köy alanından dışarı
}
// Bahçenin içinde: birkaç çam, kaya ve çalı (arkalarına saklanıp kartopu atılır)
for (const [x, z, h] of [[-15, -11.5, 6], [15.5, 11.5, 6.5], [15, -6.5, 5.5], [-16, 8.5, 6], [6, 13, 5]]) {
  nature('Pine_' + (1 + Math.floor(rnd() * 5)), x, z, h, rnd() * 6);
  colliders.push([x - 0.45, z - 0.45, x + 0.45, z + 0.45, WALL_TOP]);
}
for (const [name, x, z, h] of [['Rock_Medium_1', -12, -12.8, 1.1], ['Rock_Medium_2', 11, 12.6, 1.2], ['Bush_Common', 16, 2.5, 1.3],
  ['Bush_Common', -16.3, -3, 1.2], ['Rock_Medium_2', 3.8, -13, 1.0], ['Bush_Common', -6, 13, 1.3], ['Rock_Medium_1', 10.5, -13, 0.9]]) {
  propLoads.push(nature(name, x, z, h, rnd() * 6).then(o => {
    const b = new THREE.Box3().setFromObject(o), col = [b.min.x + 0.1, b.min.z + 0.1, b.max.x - 0.1, b.max.z - 0.1, b.max.y];
    colliders.push(col); solidProps.push({ o, box: b, col }); // kaya ve çalıların üstüne çıkılır
  }));
}
addDecor({ scene, prop, nature, mat, colliders, solidProps, propLoads, WALL_TOP, LCOL, CAFE, snowmanMesh, giftMesh }); // 🎄 props.js
addYard2({ scene, camera, colliders, solidProps, WALL_TOP, getMe: () => me, inHouseP }); // 🏡 yard2.js
setTimeout(() => Promise.allSettled(propLoads).then(() => { const t0 = performance.now(); refineColliders(); refineColliders.ms = performance.now() - t0; })); // bütün eşyalar (kafe dahil) yüklenince üst yüzeyleri ölç

// --- Çit (bahçe sınırı)
{
  const fenceM = mat(0x6b4a2b), capM = mat(0xf4f8ff, { roughness: 1 });
  const posts = [];
  for (let x = -YARD_X; x <= YARD_X + 0.01; x += 2) posts.push([x, -YARD_Z], [x, YARD_Z]);
  for (let z = -YARD_Z + 2; z <= YARD_Z - 1.99; z += 2) posts.push([-YARD_X, z], [YARD_X, z]);
  const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1.2, 0.16), fenceM, posts.length);
  const cap = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.08, 0.2), capM, posts.length);
  const mtx = new THREE.Matrix4();
  posts.forEach(([x, z], i) => { post.setMatrixAt(i, mtx.makeTranslation(x, 0.6, z)); cap.setMatrixAt(i, mtx.makeTranslation(x, 1.24, z)); });
  post.castShadow = true; scene.add(post, cap);
  for (const y of [0.45, 0.95]) {
    box(YARD_X * 2, 0.1, 0.06, 0, 0, y, -YARD_Z, { m: fenceM, collide: false }); box(YARD_X * 2, 0.1, 0.06, 0, 0, y, YARD_Z, { m: fenceM, collide: false });
    box(0.06, 0.1, YARD_Z * 2, 0, -YARD_X, y, 0, { m: fenceM, collide: false }); box(0.06, 0.1, YARD_Z * 2, 0, YARD_X, y, 0, { m: fenceM, collide: false });
  }
}

// --- Ön kapı (güney duvar, x -1..1): iki kanat (bahçe açıkken açılır), paspas ve veranda lambası
const doorLeaves = [], doorCol = [-1, 6.9, 1, 7.1, WALL_TOP]; colliders.push(doorCol); // kapalı kapı geçirmez
let doorOpen = false;
function setDoor(open) { doorOpen = open; doorCol.splice(0, 4, ...(open ? [1e4, 1e4, 1e4, 1e4] : [-1, 6.9, 1, 7.1])); }
{
  const doorM = mat(0x7a1f1f, { roughness: 0.6 });
  for (const s of [-1, 1]) {
    const leaf = new THREE.Group(); leaf.position.set(s * 1, 0, 7.1); leaf.userData.s = s; scene.add(leaf); doorLeaves.push(leaf);
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.2, 0.06), doorM); d.position.set(-s * 0.48, 1.1, 0); d.castShadow = true; leaf.add(d);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04), mat(0xffd166, { metalness: 0.8, roughness: 0.3 })); knob.position.set(-s * 0.85, 1.05, 0.06); leaf.add(knob);
  }
  box(1.8, 0.02, 0.9, 0x8c5a2b, 0, 0.012, 7.75, { collide: false, shadow: false });
  const porch = new THREE.PointLight(0xffc87a, 4, 9, 1.5); porch.position.set(0, 2.55, 7.6); scene.add(porch);
  const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.18), new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc060, emissiveIntensity: 2 }));
  lampBox.position.set(0, 2.55, 7.25); scene.add(lampBox);
}

// --- Gizli bodrum: mutfakta yerde bir kapak, aşağıda taş bir oda (uzakta kurulu, merdivenle ışınlanılır)
const cellarHatch = new THREE.Group(); // kapak sadece bodrum açıkken görünür
{
  const hatch = cellarHatch; hatch.position.copy(TRAPDOOR); hatch.visible = false; scene.add(hatch);
  const hm = mat(0x9a8f80, { roughness: 0.9 });
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.025, 0.9), hm); lid.position.y = 0.022; lid.receiveShadow = true; hatch.add(lid);
  for (const z of [-0.3, 0.3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.04), mat(0x6f655a)); p.position.set(0, 0.03, z); hatch.add(p); }
  const ringH = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 14), mat(0x444444, { metalness: 0.8 })); ringH.rotation.x = Math.PI / 2; ringH.position.set(0.3, 0.04, 0); hatch.add(ringH);

  const { x1, x2, z1, z2 } = BASE, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1, h = 2.6;
  floor(x1, z1, x2, z2, floorTex('#5c5650', '#4d4842', true), 1);
  const stone = mat(0x6b625a, { roughness: 1 });
  camBlockers.push(box(w + 0.4, h, 0.2, 0, cx, h / 2, z1 - 0.1, { m: stone, top: WALL_TOP }), box(w + 0.4, h, 0.2, 0, cx, h / 2, z2 + 0.1, { m: stone, top: WALL_TOP }),
    box(0.2, h, d, 0, x1 - 0.1, h / 2, cz, { m: stone, top: WALL_TOP }), box(0.2, h, d, 0, x2 + 0.1, h / 2, cz, { m: stone, top: WALL_TOP }),
    box(w + 0.4, 0.2, d + 0.4, 0, cx, h + 0.1, cz, { m: stone, collide: false }));
  // merdiven (kuzey duvarda)
  const lm = mat(0x7a5230);
  for (const s of [-0.28, 0.28]) box(0.06, h, 0.06, 0, LADDER.x + s, h / 2, z1 + 0.08, { m: lm, collide: false });
  for (let y = 0.3; y < h; y += 0.35) box(0.56, 0.05, 0.05, 0, LADDER.x, y, z1 + 0.08, { m: lm, collide: false });
  // fıçılar ve sandıklar
  const barrelM = mat(0x6e4523), hoop = mat(0x333333, { metalness: 0.6 });
  for (const [x, z] of [[-3.3, 47.4], [-2.5, 47.5], [-3.4, 46.6]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14), barrelM); b.position.set(x, 0.45, z); b.castShadow = true; scene.add(b);
    for (const y of [0.18, 0.72]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.015, 4, 18), hoop); r.rotation.x = Math.PI / 2; r.position.set(x, y, z); scene.add(r); }
    colliders.push([x - 0.32, z - 0.32, x + 0.32, z + 0.32, 0.9]);
  }
  box(0.7, 0.6, 0.7, 0x8a6a40, 3.2, 0.3, 43, {}); box(0.5, 0.45, 0.5, 0x7d5e38, 3.3, 0.83, 43, {}); // üst üste sandık: basamak gibi çıkılır
  box(0.7, 0.6, 0.7, 0x8a6a40, -0.8, 0.3, 47.55, {});
  // kandil ve hediyenin parıltısı
  const lantern = new THREE.PointLight(0xffb060, 3.5, 9, 1.4); lantern.position.set(0, 2.2, 45); scene.add(lantern);
  const lanternBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), new THREE.MeshStandardMaterial({ color: 0xffd090, emissive: 0xffa040, emissiveIntensity: 2 }));
  lanternBox.position.set(0, 2.25, 45); scene.add(lanternBox);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), new THREE.MeshBasicMaterial({ color: 0xb57bff, transparent: true, opacity: 0.25 }));
  glow.rotation.x = -Math.PI / 2; glow.position.set(SECRET_SPOT.x, 0.02, SECRET_SPOT.z); scene.add(glow);
}

// --- ☕ Kafe: salonun batı duvarında bir kapı; içerisi uzakta kurulu sıcak bir oda (kapıdan ışınlanılır)
function signTex(text, { w = 512, h = 128, bg = '#3b2416', fg = '#ffe3b3', px = 60 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = fg; g.font = `bold ${px}px "Segoe UI", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = text.split('\n');
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * px * 1.25));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const signMesh = (text, w, h, o) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTex(text, o) }));
function wallDoor(x, z, ry, label) { // duvara yaslı kapı: açılmaz, yanına gelip E ile geçilir
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  const part = (w, h, d, m, px, py, pz) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const frameM = mat(0x4a2c18), leafM = mat(0x8b5a2b, { roughness: 0.6 }), panelM = mat(0x76491f, { roughness: 0.6 });
  part(1.0, 2.1, 0.05, leafM, 0, 1.05, 0.03);
  part(0.08, 2.2, 0.08, frameM, -0.54, 1.1, 0.04); part(0.08, 2.2, 0.08, frameM, 0.54, 1.1, 0.04); part(1.16, 0.08, 0.08, frameM, 0, 2.18, 0.04);
  part(0.72, 0.62, 0.02, panelM, 0, 0.58, 0.065); part(0.72, 0.8, 0.02, panelM, 0, 1.5, 0.065);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), mat(0xffd166, { metalness: 0.8, roughness: 0.3 })); knob.position.set(0.37, 1.02, 0.1); g.add(knob);
  const s = signMesh(label, 0.95, 0.24); s.position.set(0, 2.42, 0.06); g.add(s);
  return g;
}
wallDoor(CAFE_DOOR.x, CAFE_DOOR.z, Math.PI / 2, '☕ KAFE');
const cafeLights = [];
{
  const { x1, x2, z1, z2 } = CAFE, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1, h = 3;
  floor(x1, z1, x2, z2, floorTex('#7b5236', '#6a4630'), 1.5);
  const wallC = mat(0xead2ad), woodM = mat(0x5e3a22, { roughness: 0.7 });
  camBlockers.push(box(w + 0.4, h, 0.2, 0, cx, h / 2, z1 - 0.1, { m: wallC }), box(w + 0.4, h, 0.2, 0, cx, h / 2, z2 + 0.1, { m: wallC }),
    box(0.2, h, d, 0, x1 - 0.1, h / 2, cz, { m: wallC }), box(0.2, h, d, 0, x2 + 0.1, h / 2, cz, { m: wallC }),
    box(w + 0.4, 0.2, d + 0.4, 0, cx, h + 0.1, cz, { m: mat(0xf4e6d0), collide: false }));
  for (const [bw, bd, bx, bz] of [[w, 0.04, cx, z1 + 0.02], [w, 0.04, cx, z2 - 0.02], [0.04, d, x1 + 0.02, cz], [0.04, d, x2 - 0.02, cz]])
    box(bw, 1.0, bd, 0, bx, 0.5, bz, { m: woodM, collide: false, shadow: false }); // duvar dibinde ahşap lambri
  wallDoor(0, z2, Math.PI, '🚪 EVE DÖN');
  // tezgâh: ahşap gövde, mermer üst, önünde kahve adları
  const tz = z1 + 0.55;
  box(7, 1.0, 0.8, 0, 0, 0.5, tz, { m: woodM });
  box(7.1, 0.06, 0.9, 0, 0, 1.03, tz, { m: mat(0xf2efe9, { roughness: 0.25 }), collide: false });
  // espresso makinesi, cezve, karton bardaklar
  const steel = mat(0xc9ced6, { metalness: 0.8, roughness: 0.25 });
  box(0.75, 0.5, 0.45, 0, 0, 1.31, z1 + 0.3, { m: steel, collide: false });
  box(0.75, 0.08, 0.45, 0, 0, 1.6, z1 + 0.3, { m: mat(0x2b2b2b), collide: false });
  for (const sx of [-0.18, 0.18]) box(0.08, 0.1, 0.08, 0, sx, 1.16, z1 + 0.58, { m: mat(0x333333), collide: false, shadow: false });
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), new THREE.MeshStandardMaterial({ color: 0x113322, emissive: 0x33ff99, emissiveIntensity: 0.8 }));
  disp.position.set(0, 1.42, z1 + 0.53); scene.add(disp);
  const cezve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 16), mat(0xb8733d, { metalness: 0.7, roughness: 0.35 }));
  cezve.position.set(-2.4, 1.14, z1 + 0.3); scene.add(cezve);
  const sap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, 0.03), mat(0x3b2314)); sap.position.set(-2.2, 1.18, z1 + 0.3); sap.rotation.z = 0.3; scene.add(sap);
  for (let i = 0; i < 3; i++) { const c = makeCup('amer'); c.position.set(2.45, 1.06 + i * 0.16, z1 + 0.3); scene.add(c); }
  for (const [k, c] of Object.entries(COFFEES)) { // örnek bardak + isim levhası
    const cup = makeCup(k); cup.scale.setScalar(1.6); cup.position.set(c.x, 1.06, z1 + 0.85); scene.add(cup);
    const s = signMesh(c.name, 0.8, 0.2, { px: 52 }); s.position.set(c.x, 0.78, tz + 0.41); scene.add(s);
  }
  const menu = signMesh('☕ KAFE MENÜ\nTürk kahvesi · Latte · Americano', 3.4, 1.0, { w: 1024, h: 300, bg: '#1f2d24', fg: '#f4f1de', px: 66 });
  menu.position.set(0, 2.25, z1 + 0.02); scene.add(menu);
  // yılbaşı ışıkları (arka duvar)
  const bulbG = new THREE.SphereGeometry(0.05, 8, 6);
  for (let i = 0; i < 17; i++) {
    const b = new THREE.Mesh(bulbG, new THREE.MeshStandardMaterial({ color: LCOL[i % 5], emissive: LCOL[i % 5], emissiveIntensity: 1.6 }));
    b.position.set(-4 + i * 0.5, 2.88 - Math.abs(Math.sin(i * 0.9)) * 0.08, z1 + 0.06); scene.add(b);
  }
  // masalar, sandalyeler, kanepe köşesi
  for (const tx of [-3.6, 3.6]) {
    prop('Prop_Dining_Room_Table_Square', tx, z1 + 3.8);
    prop('Prop_Dining_Room_Chair', tx - 1.4, z1 + 3.8, { r: Math.PI / 2 });
    prop('Prop_Dining_Room_Chair', tx + 1.4, z1 + 3.8, { r: -Math.PI / 2 });
  }
  for (const dz of [2.3, 3.3]) prop('Prop_Living_Room_Modular_Couch_Center', x1 + 0.5, z2 - dz, { r: Math.PI / 2, minX: x1 }); // kanepe odaya bakar
  prop('Prop_Living_Room_Modular_Couch_End', x1 + 0.5, z2 - 1.72, { r: Math.PI / 2, minX: x1 });
  prop('Prop_Living_Room_Modular_Couch_End', x1 + 0.5, z2 - 3.88, { r: Math.PI / 2, sx: -1, minX: x1 });
  prop('Prop_Living_Room_Coffee_Table', -3.3, z2 - 2.8); // kanepenin önünde durulabilsin (~0.8 m boşluk)
  prop('Prop_Misc_Rug_Rectangle', 0, z1 + 4.6, { s: 1.8, y: 0.015, collide: false });
  prop('Prop_Living_Room_Side_Table', x2 - 0.4, z2 - 0.7, { maxX: x2 });
  prop('Prop_Misc_Lamp', x2 - 0.4, z2 - 0.7, { y: 0.7, maxX: x2, collide: false });
  prop('Prop_Misc_Picture_Landscape', x1, z1 + 3.8, { r: Math.PI / 2, y: 1.3, minX: x1, collide: false });
  prop('Prop_Misc_Picture_Portrait', x2, z1 + 3.8, { r: -Math.PI / 2, y: 1.3, maxX: x2, collide: false });
  // sarkıt lambalar (ışıkları sadece kafedeyken yanar)
  for (const lx of [-2.6, 2.6]) {
    const ly = 2.5, lz = z1 + 4.4;
    box(0.02, 0.45, 0.02, 0, lx, h - 0.22, lz, { m: mat(0x222222), collide: false, shadow: false });
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.26, 18, 1, true), mat(0x2f4f3a, { side: THREE.DoubleSide })); shade.position.set(lx, ly + 0.08, lz); scene.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffd08a, emissiveIntensity: 2 })); bulb.position.set(lx, ly - 0.03, lz); scene.add(bulb);
    const l = new THREE.PointLight(0xffc98a, 0, 11, 1.3); l.position.set(lx, ly - 0.15, lz); scene.add(l); cafeLights.push(l);
  }
}

function snowmanMesh() {
  const g = new THREE.Group(); const w = mat(0xffffff, { roughness: 0.6 });
  [[0.5, 0.5], [0.36, 1.25], [0.26, 1.8]].forEach(([r, y]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), w); s.position.y = y; s.castShadow = true; g.add(s); });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.25, 8), mat(0xff7f11)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.8, 0.3); g.add(nose);
  [-0.09, 0.09].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03), mat(0x111111)); e.position.set(x, 1.88, 0.23); g.add(e); });
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 16), mat(0x111111)); hat.position.y = 2.12; g.add(hat);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 16), mat(0x111111)); brim.position.y = 1.98; g.add(brim);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 8, 20), mat(0xd62828)); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.58; g.add(scarf);
  return g;
}
const outsideSnowman = snowmanMesh(); outsideSnowman.position.set(-13, 0, 3); outsideSnowman.rotation.y = Math.PI / 2; scene.add(outsideSnowman);
colliders.push([-13.5, 2.5, -12.5, 3.5, 2.25]);

// --- Kar yağışı (ev dışında)
const SNOW_N = TOUCH ? 1200 : 2500;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW_N * 3);
function snowSpot(i) {
  let x, z;
  do { x = (Math.random() - 0.5) * 60; z = (Math.random() - 0.5) * 60; } while (x > -10.5 && x < 10.5 && z > -7.5 && z < 7.5);
  snowPos[i * 3] = x; snowPos[i * 3 + 2] = z;
}
for (let i = 0; i < SNOW_N; i++) { snowSpot(i); snowPos[i * 3 + 1] = Math.random() * 15; }
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9 }));
scene.add(snow);

// ---------------------------- Hediye kutuları ----------------------------
function giftMesh(color, gold) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.45), new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: gold ? 0.8 : 0.1, emissive: gold ? 0x553300 : 0 }));
  b.position.y = 0.2; b.castShadow = true; g.add(b);
  const rib = mat(gold ? 0xd62828 : 0xffd166, { roughness: 0.3 });
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.41, 0.08), rib); r1.position.y = 0.2; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.41, 0.47), rib); r2.position.y = 0.2; g.add(r2);
  const k = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.03, 6, 12), rib); k.position.y = 0.44; g.add(k);
  return g;
}
const giftMeshes = new Map(); // id -> mesh
function syncGifts(list) {
  const seen = new Set();
  for (const g of list) {
    seen.add(g.id);
    if (!giftMeshes.has(g.id)) { const m = giftMesh(g.color, g.gold); m.position.set(g.p[0], 0, g.p[2]); m.userData = g; scene.add(m); giftMeshes.set(g.id, m); }
  }
  for (const [id, m] of giftMeshes) if (!seen.has(id)) { scene.remove(m); giftMeshes.delete(id); }
}
function addToPile(color) {
  if (treePile.children.length > 30) treePile.remove(treePile.children[0]);
  const m = giftMesh(color); const a = Math.random() * Math.PI * 2, d = 1 + Math.random() * 0.9;
  m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); m.rotation.y = Math.random() * 3; m.scale.setScalar(0.7 + Math.random() * 0.4);
  treePile.add(m);
}
for (let i = 0; i < 6; i++) addToPile(LCOL[i % 5]);

// ---------------------------- Karakterler ----------------------------
const loader = new GLTFLoader();
const gltfCache = {};
async function loadChar(c) {
  const file = c === 3 && !lastSnap?.hasChar3 ? CHARS[1].file : CHARS[c].file;
  if (!gltfCache[file]) gltfCache[file] = loader.loadAsync(file).catch(() => { delete gltfCache[file]; return null; }); // 🎭 dosya sonradan gelirse yeniden denensin
  return gltfCache[file];
}
const _tq1 = new THREE.Quaternion(), _tq2 = new THREE.Quaternion(), _tq3 = new THREE.Quaternion(), _tq4 = new THREE.Quaternion();
const _tv1 = new THREE.Vector3(), _tv2 = new THREE.Vector3(), _tv3 = new THREE.Vector3();
// ☕ Kahve içme: model dosyasında animasyon yok, kol kodla (iki kemikli IK) kaldırılır. Bütün karakterler aynı iskelette
// (RightArm / RightForeArm / RightHand / Head), o yüzden tek kod hepsinde çalışır.
const _aq = new THREE.Quaternion(), _aq2 = new THREE.Quaternion(), _aq3 = new THREE.Quaternion();
const _fw = new THREE.Vector3(), _upv = new THREE.Vector3(0, 1, 0), _rt = new THREE.Vector3(), _sd = new THREE.Vector3();
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _H = new THREE.Vector3(), _M = new THREE.Vector3(), _T = new THREE.Vector3();
const _P = new THREE.Vector3(), _D = new THREE.Vector3(), _o1 = new THREE.Vector3(), _o2 = new THREE.Vector3(), _a1 = new THREE.Vector3(), _a2 = new THREE.Vector3();
function aimBone(bone, from, to, w) { // kemiği, dünya yönü 'from' 'to'ya bakacak şekilde döndür (w: animasyonla karışım)
  _aq.setFromUnitVectors(from, to);
  bone.getWorldQuaternion(_aq2).premultiply(_aq);
  bone.parent.getWorldQuaternion(_aq3).invert().multiply(_aq2);
  bone.quaternion.slerp(_aq3, w);
  bone.updateMatrixWorld(true);
}
function makeCup(kind) { // tabanı y=0'da (kafe sahnesi daha önce çağırdığı için malzemeler fonksiyonda saklanır)
  if (!COFFEES[kind]) return makeFood(kind) || makeCup('tk'); // 🍰 tatlı / diğer içecekler food.js'te
  const cupM = makeCup.m ||= { white: mat(0xffffff, { roughness: 0.35 }), coffee: mat(0x3b2314, { roughness: 0.2 }), foam: mat(0xf3e3c8, { roughness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xdff1ff, transparent: true, opacity: 0.35, roughness: 0.1 }), latte: mat(0xc89b6d, { roughness: 0.5 }),
    sleeve: mat(0x8a5a2b), lid: mat(0x2b2b2b, { roughness: 0.5 }) };
  const g = new THREE.Group(), add = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; g.add(o); return o; };
  if (kind === 'tk') { // Türk kahvesi: fincan ve tabağı
    add(new THREE.CylinderGeometry(0.075, 0.07, 0.012, 20), cupM.white, 0.006);
    add(new THREE.CylinderGeometry(0.042, 0.032, 0.06, 18), cupM.white, 0.042);
    add(new THREE.CylinderGeometry(0.039, 0.039, 0.004, 18), cupM.coffee, 0.071);
    add(new THREE.TorusGeometry(0.018, 0.005, 6, 12), cupM.white, 0.045).position.x = 0.046;
  } else if (kind === 'latte') { // cam bardakta latte
    add(new THREE.CylinderGeometry(0.042, 0.036, 0.13, 18), cupM.glass, 0.065);
    add(new THREE.CylinderGeometry(0.038, 0.033, 0.085, 18), cupM.latte, 0.045);
    add(new THREE.CylinderGeometry(0.039, 0.038, 0.03, 18), cupM.foam, 0.1);
  } else { // Americano: karton bardak, kılıf, kapak
    add(new THREE.CylinderGeometry(0.046, 0.034, 0.14, 18), cupM.white, 0.07);
    add(new THREE.CylinderGeometry(0.044, 0.04, 0.045, 18), cupM.sleeve, 0.07);
    add(new THREE.CylinderGeometry(0.049, 0.047, 0.016, 18), cupM.lid, 0.146);
  }
  g.scale.setScalar(1.25);
  return g;
}
class Avatar {
  constructor(char, name, isMe, fallback = null) { // fallback: bu modelin dosyası yoksa yerine çizilecek karakter (🎭 form → kendi hâli)
    this.char = char; this.isMe = isMe; this.root = new THREE.Group(); scene.add(this.root);
    this.mixer = null; this.actions = {}; this.cur = null; this.fallback = fallback;
    this.animName = 'idle'; this.specialT = 0; this.stunT = 0;
    this.cupW = 0; this.sipT = 0; this.cupKind = null; this.cupWant = null; // ☕
    this.label = makeLabel(name, isMe); this.label.position.y = 2.15; this.root.add(this.label);
    this.carry = null; this.carryColor = null;
    this.ready = this.load();
  }
  async load() {
    const ch = CHARS[this.char];
    if (ch.color) return this.buildTest(ch.color); // 🧪 Aga1-3
    const gltf = await loadChar(this.char);
    if (!gltf) { // 🎭 dosya yok / yüklenemedi: başkası bu formdaysa kendi hâli görünür, dönüşümde eski görünüş kalır (swapAvatar)
      if (this.fallback != null && this.fallback !== this.char) { this.char = this.fallback; this.fallback = null; return this.load(); }
      this.failed = true; return;
    }
    const model = SkeletonUtils.clone(gltf.scene);
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    if (ABILITY[this.char]?.k === 'foxfire') this.initGhost(model); // 🔥 görünmezlik için kendi malzemeleri
    const clips = gltf.animations;
    // 🎭 Dört ayaklı dönüşümler (B1: kitsune / kurt / geyik.glb): klipler aşağıda, oturma / uzanma poseMover'da.
    // Dosyada klip yoksa model kıpırdamadan durur (eski kodla sallanma yolu kaldırıldı; bütün formların klipleri var).
    if (ch.move) { this.buildMover(model, clips.length > 0); if (!clips.length) return; }
    else this.root.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    const find = k => clips.find(a => a.name.toLowerCase().includes(k));
    const walk = find('walk'), run = find('run'), idleC = ch.move || ch.idleClip ? find(ch.idleClip || 'idle') : null; // idle klibi yalnızca yeni formlarda (eskiler bozulmasın)
    const sk = ch.specialClip;
    const special = (sk && find(sk)) || clips.find(a => a !== walk && a !== run && a !== idleC);
    if (walk) this.actions.walk = this.mixer.clipAction(walk);
    if (run) this.actions.run = this.mixer.clipAction(run);
    else if (walk) { const a = this.mixer.clipAction(walk.clone()); a.timeScale = 1.7; this.actions.run = a; } // koşu animasyonu yoksa hızlı yürüyüş
    if (special) { const a = this.mixer.clipAction(special); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; this.actions.special = a; this.specialDur = special.duration; }
    if (idleC) this.actions.idle = this.mixer.clipAction(idleC);
    else if (walk) { const idle = this.mixer.clipAction(walk.clone()); idle.timeScale = 0; this.actions.idle = idle; }
    if (ch.specialSpin) this.specialDur = 1.0;
    if (ch.move) { // özel hareket süresi oyundan gelir (atılış 0,75 sn); klip bu süreye sığdırılır
      const d = this.moverDur; if (special) this.actions.special.timeScale = special.duration / d; this.specialDur = d;
      for (const n of ch.oneShots || []) { // 🦌 adıyla bir kez oynayan klipler (tam ad: 'run' ile 'ram' karışmasın)
        const c = clips.find(a => a.name.toLowerCase() === n);
        if (c && !this.actions[n]) { const a = this.mixer.clipAction(c); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; this.actions[n] = a; }
      }
      for (const k in ch.clipTS || {}) if (this.actions[k] && clips.includes(this.actions[k].getClip())) this.actions[k].timeScale = ch.clipTS[k];
      this.span = ch.clipSpan || null;
      for (const k of ['sit', 'lie']) { const c = clips.find(a => a.name.toLowerCase() === k); if (c) (this.poseActs ||= {})[k] = this.mixer.clipAction(c); } // 🪑 B1'in oturma / uzanma klipleri (döngülü duruş)
      if (this.poseActs) this.measurePoses(model);
      this.initEmotes(clips);
      return this.play(this.animName, true); // dört ayaklıda kahve kolu / insan oturuşu yok: poseMover
    }
    this.initEmotes(clips);
    // Kuyruk kemikleri (Tail_01, Tail_02...) varsa kodla sallanır
    const tail = [];
    model.traverse(o => { if (o.isBone && /^Tail_\d+$/.test(o.name)) tail.push(o); });
    if (tail.length) {
      tail.sort((a, b) => a.name.localeCompare(b.name));
      this.model = model; this.tail = tail.map(b => ({ b, rest: b.quaternion.clone() }));
      this.tailPhase = 0; this.tailTurn = 0; this.prevYaw = null;
    }
    this.initArm(model); initPose(this, model);
    this.play(this.animName, true);
  }
  // ☕ Kahve: sağ kol kemiklerini bul (Meshy/Mixamo iskeleti: "RightArm" ya da "mixamorigRightArm")
  initArm(model) {
    const find = re => { let b = null; model.traverse(o => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
    const up = find(/RightArm$/), fore = find(/RightForeArm$/), hand = find(/RightHand$/), head = find(/Head$/); // GLTFLoader ':' işaretini siler
    if (up && fore && hand && head) this.rig = { up, fore, hand, head, face: find(/^headfront$/) };
  }
  setCup(kind) { this.cupWant = kind || null; }
  sip() { if (this.cupKind || this.cupWant) this.sipT = SIP_DUR; }
  updateArm(dt) {
    if (this.sipT > 0) this.sipT -= dt;
    if (this.cupWant !== this.cupKind && !(this.sipT > 0)) { // bardak değişti (yudum bitince)
      if (this.cupMesh) { this.root.remove(this.cupMesh); this.cupMesh = null; }
      this.cupKind = this.cupWant;
      if (this.cupKind) { this.cupMesh = makeCup(this.cupKind); this.cupMesh.visible = false; this.root.add(this.cupMesh); }
    }
    this.cupW += ((this.cupKind ? 1 : 0) - this.cupW) * Math.min(1, dt * 6);
    if (!this.cupMesh || this.cupW < 0.01 || !(this.rig || this.arms)) return;
    const u = this.sipT > 0 ? 1 - this.sipT / SIP_DUR : 0;          // yudum: kaldır, iç, indir
    const s = u <= 0 ? 0 : u < 0.25 ? u / 0.25 : u < 0.75 ? 1 : (1 - u) / 0.25, e = s * s * (3 - 2 * s);
    if (this.rig) this.armIK(e); else this.armTest(e);
  }
  armIK(e) {
    const { up, fore, hand, head, face } = this.rig, w = this.cupW;
    this.root.updateMatrixWorld(true);
    _fw.set(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(_aq)); _rt.crossVectors(_fw, _upv); // karakterin önü ve sağı
    up.getWorldPosition(_S); fore.getWorldPosition(_E); hand.getWorldPosition(_H); head.getWorldPosition(_M);
    const a = _S.distanceTo(_E), b = _E.distanceTo(_H);
    _sd.copy(_rt).multiplyScalar(Math.sign(_a1.subVectors(_S, _M).dot(_rt)) || 1); // kolun olduğu taraf
    if (face) face.getWorldPosition(_M); else _M.addScaledVector(_fw, 0.09);
    _M.addScaledVector(_upv, 0.05); // ağız
    // bilekten bardağa: tutarken avuç önünde, içerken ağza doğru
    _o1.set(0, 0, 0).addScaledVector(_fw, 0.06).addScaledVector(_sd, -0.01).addScaledVector(_upv, -0.05);
    _o2.set(0, 0, 0).addScaledVector(_fw, 0.03).addScaledVector(_sd, -0.05).addScaledVector(_upv, -0.04);
    _o1.lerp(_o2, e);
    // bilek hedefi: bel önünde tutma ↔ bardak ağızda
    _T.copy(_S).addScaledVector(_fw, 0.27).addScaledVector(_upv, -0.32).addScaledVector(_sd, 0.02);
    _a2.copy(_M).addScaledVector(_fw, 0.07).addScaledVector(_upv, -0.1).sub(_o1);
    _T.lerp(_a2, e);
    // iki kemikli IK: dirsek aşağı ve biraz dışarı baksın
    _D.subVectors(_T, _S); let dist = _D.length(); _D.divideScalar(dist || 1);
    dist = THREE.MathUtils.clamp(dist, Math.abs(a - b) + 0.01, a + b - 0.002);
    const cosA = THREE.MathUtils.clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    _P.copy(_upv).negate().addScaledVector(_sd, 0.8).addScaledVector(_fw, -0.2);
    _P.addScaledVector(_D, -_P.dot(_D)).normalize();
    _a1.copy(_S).addScaledVector(_D, a * cosA).addScaledVector(_P, a * sinA); // dirsek hedefi
    aimBone(up, _a2.subVectors(_E, _S).normalize(), _a1.sub(_S).normalize(), w);
    fore.getWorldPosition(_E); hand.getWorldPosition(_H);
    _a1.copy(_S).addScaledVector(_D, dist);                                  // bilek hedefi
    aimBone(fore, _a2.subVectors(_H, _E).normalize(), _a1.sub(_E).normalize(), w);
    hand.getWorldPosition(_H);
    this.placeCup(_a1.copy(_H).add(_o1), e);
  }
  armTest(e) { // 🧪 Aga'lar: kemik yok, kol parçası döner
    const arm = this.arms[0], w = this.cupW;
    arm.rotation.x += (THREE.MathUtils.lerp(-1.25, -2.55, e) - arm.rotation.x) * w;
    arm.rotation.z = w * THREE.MathUtils.lerp(0.15, 0.55, e);
    this.root.updateMatrixWorld(true);
    this.placeCup(arm.localToWorld(_a1.set(0, -0.5, 0.05)), e);
  }
  placeCup(wp, e) { // bardak dik durur, yudumda ağza doğru eğilir
    this.cupMesh.position.copy(this.root.worldToLocal(wp));
    this.cupMesh.rotation.set(-e * (this.cupMesh.userData.food ? 0.35 : 1.1), 0, 0); // 🍰 yiyecek az eğilir
    this.cupMesh.visible = true;
  }
  updateTail(dt) {
    const spin = this.specialT > 0 && CHARS[this.char].specialSpin;
    const mode = spin ? 3 : this.animName === 'run' ? 2 : this.animName === 'walk' ? 1 : 0;
    const freq = [1.6, 4.2, 6.5, 11][mode], amp = [0.07, 0.12, 0.17, 0.32][mode];
    this.tailPhase += dt * freq;
    // dönerken kuyruk geriden gelsin
    const yaw = this.root.rotation.y;
    if (this.prevYaw === null) this.prevYaw = yaw;
    const dy = Math.atan2(Math.sin(yaw - this.prevYaw), Math.cos(yaw - this.prevYaw)); this.prevYaw = yaw;
    const turn = THREE.MathUtils.clamp(dy / Math.max(dt, 1e-3), -5, 5);
    this.tailTurn += (turn - this.tailTurn) * Math.min(1, dt * 5);
    // Kuyruk Savurma: gövde bir tur döner
    if (this.model) this.model.rotation.y = spin ? (1 - Math.max(0, this.specialT) / this.specialDur) * Math.PI * 2 : 0;
    this.model.getWorldQuaternion(_tq1);
    const side = _tv1.set(0, 0, 1).applyQuaternion(_tq1), up = _tv2.set(1, 0, 0).applyQuaternion(_tq1);
    this.tail.forEach(({ b, rest }, i) => {
      const k = 0.55 + i * 0.13;
      const a = (Math.sin(this.tailPhase - i * 0.55) * amp - this.tailTurn * 0.035) * k;
      const lift = (mode >= 2 ? Math.sin(this.tailPhase * 2 - i * 0.5) * amp * 0.35 : Math.sin(this.tailPhase * 0.7 + i) * 0.02) * k;
      b.parent.getWorldQuaternion(_tq2).invert();
      _tq3.setFromAxisAngle(_tv3.copy(side).applyQuaternion(_tq2), a);
      _tq4.setFromAxisAngle(_tv3.copy(up).applyQuaternion(_tq2), lift);
      b.quaternion.copy(_tq3).multiply(_tq4).multiply(rest);
    });
  }
  // 🎬 T panelinden tetiklenen klipler (CHARS.emotes). Klibin kopyası: F'de / zıplamada aynı klibe verilen hız ve parça burayı etkilemesin.
  initEmotes(clips) {
    this.emoteActs = {};
    for (const [n] of CHARS[this.char].emotes || []) {
      const c = clips.find(a => a.name === n);
      if (c) { const a = this.mixer.clipAction(c.clone()); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; this.emoteActs[n] = a; }
    }
  }
  // Yalnızca görüntü: oyuncu kilitlenmez. Durdukça sürer; yürüyünce, zıplayınca (Geyik), F'de, sersemleyince, oturunca kesilir.
  trigger(n) {
    const a = this.emoteActs?.[n];
    if (!a || this.poseW > 0.05 || this.specialT > 0 || this.castT > 0 || this.stunT > 0) return false;
    this.seqQ = null; this.trigT = a.getClip().duration - 0.15;
    a.reset(); a.setEffectiveWeight(1).fadeIn(0.2).play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.2);
    this.cur = a; this.animName = 'trig';
    return true;
  }
  play(name, force) {
    if (this.castT > 0 && name !== 'special') { this.castWant = name; return; } // 🔥 cast klibi bitene kadar yürüme / koşu bekler
    if (this.trigT > 0) { if (name === 'idle' && !force) return; this.trigT = 0; } // 🎬 tetiklenen klip: durdukça sürer, başka her hareket keser
    if (this.poseClip) { this.animName = name; return; } // 🪑 sit / lie klibi sürerken: hareket hatırlanır, kalkınca o oynar (poseClips)
    this.seqQ = null; // 🦌 sıralı klipler (Kükreme) yarıda kalır
    if (!force && name === this.animName) return;
    this.animName = name;
    const a = this.actions[name] || this.actions.idle; if (!a) return;
    if (a === this.cur && !force) return;
    a.reset(); if (name === 'idle') a.time = 0;
    if (this.span?.[name]) a.time = this.span[name][0]; // 🦌 klibin kullanılan parçasından başla
    a.setEffectiveWeight(1).fadeIn(0.2).play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.2);
    this.cur = a;
  }
  // 🔥 Kilitlemeden oynayan özel klip (Kitsune'nin Tilki Ateşi): oyuncu yürümeye devam eder, yalnızca görüntü.
  // Klip dönüşü kendi içinde yapar (root kemiği); kod ayrıca döndürmez. Otururken / uzanırken oynamaz.
  cast() {
    const a = this.actions.special;
    if (!a || !this.rigged || this.poseW > 0.05) return false;
    this.trigT = 0;
    this.castWant = ['special', 'trig'].includes(this.animName) ? 'idle' : this.animName;
    this.castT = a.getClip().duration / (a.timeScale || 1);
    a.reset(); a.setEffectiveWeight(1).fadeIn(0.12).play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.12);
    this.cur = a; this.animName = 'special';
    return true;
  }
  // 🦌 Adıyla klipleri sırayla oynatır, her birini verilen süreye sığdırır: [['charge', 0.8], ['roar', 1.0]].
  // Dosyada olmayan klip atlanır; hiçbiri yoksa false (o zaman updateMover'daki kod hareketi oynar). Süreyi çağıran specialT ile tutar.
  seq(steps) {
    this.seqQ = this.rigged ? steps.filter(([n]) => this.actions[n]) : [];
    if (!this.seqQ.length) { this.seqQ = null; return false; }
    this.trigT = 0; this.seqT = 0; this.nextSeq(); return true;
  }
  nextSeq() {
    const s = this.seqQ?.shift(); if (!s) { this.seqQ = null; return; }
    const a = this.actions[s[0]], [st, en] = this.span?.[s[0]] || [0, a.getClip().duration]; this.seqT = s[1];
    a.timeScale = (en - st) / s[1]; // klibin kullanılan parçası verilen süreye sığar
    a.reset(); a.time = st; a.setEffectiveWeight(1).fadeIn(0.12).play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.12);
    this.cur = a; this.animName = 'special';
  }
  setCarry(color, gold) {
    if (color === this.carryColor) return;
    this.carryColor = color; this.carryGold = gold;
    if (this.carry) { this.root.remove(this.carry); this.carry = null; }
    if (color != null) { this.carry = giftMesh(color, gold); this.carry.position.y = 1.95; this.carry.scale.setScalar(0.9); this.root.add(this.carry); }
  }
  say(text) {
    if (this.bubble) { this.root.remove(this.bubble); this.bubble.material.map.dispose(); }
    this.bubble = makeBubble(text); this.bubble.position.y = 2.6; this.root.add(this.bubble);
    clearTimeout(this.bubbleT);
    this.bubbleT = setTimeout(() => { if (this.bubble) { this.root.remove(this.bubble); this.bubble = null; } }, 5000);
  }
  // 🧪 Claude'un test karakteri (Aga1-3): model dosyası yok, basit şekillerle çizilir, yürüyüşü kodla yapılır
  buildTest(color) {
    const G = Avatar.testGeo ||= {
      body: new THREE.CapsuleGeometry(0.3, 0.5, 6, 14), head: new THREE.SphereGeometry(0.28, 20, 14),
      eye: new THREE.SphereGeometry(0.05, 10, 8), limb: new THREE.CapsuleGeometry(0.075, 0.32, 4, 8),
      stick: new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), ball: new THREE.SphereGeometry(0.07, 10, 8),
    };
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a2e, roughness: 0.3 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: color, emissiveIntensity: 0.9 });
    const model = new THREE.Group();
    const add = (geo, m, x, y, z, parent = model) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    add(G.body, mat, 0, 0.95, 0); add(G.head, mat, 0, 1.6, 0);
    add(G.eye, dark, -0.1, 1.64, 0.24); add(G.eye, dark, 0.1, 1.64, 0.24);
    add(G.stick, dark, 0, 1.92, 0); add(G.ball, glow, 0, 2.0, 0); // anten
    const limb = (x, y) => { const pivot = new THREE.Group(); pivot.position.set(x, y, 0); model.add(pivot); add(G.limb, mat, 0, -0.22, 0, pivot); return pivot; };
    this.legs = [limb(-0.14, 0.48), limb(0.14, 0.48)];
    this.arms = [limb(-0.4, 1.28), limb(0.4, 1.28)];
    this.root.add(model); this.model = model; this.walkPh = 0; this.specialDur = 0.9;
  }
  updateTest(dt, t) { // yürü / koş / özel hareket (dönerek zıplar)
    const k = this.animName === 'run' ? 2 : this.animName === 'walk' ? 1 : 0;
    this.walkPh += dt * [0, 8, 13][k];
    const sw = Math.sin(this.walkPh) * [0, 0.55, 0.85][k];
    this.legs[0].rotation.x = sw; this.legs[1].rotation.x = -sw;
    this.arms[0].rotation.x = -sw * 0.8; this.arms[1].rotation.x = sw * 0.8;
    const sp = this.specialT > 0 ? 1 - this.specialT / this.specialDur : -1;
    this.model.rotation.y = sp >= 0 ? sp * Math.PI * 2 : 0;
    this.model.position.y = sp >= 0 ? Math.sin(sp * Math.PI) * 0.6 : k ? Math.abs(Math.sin(this.walkPh)) * 0.05 * k : (Math.sin(t * 2) + 1) * 0.01;
  }
  // 🎭 İskeletli dört ayaklılar (Kitsune, Kurt, Geyik). root > model (oturma / uzanma: poseMover) > body (V sevinci, sersemleme) > sahne.
  // Yürüyüş, koşu ve özel hareketi klipler yapar. Dosyada klip yoksa model kıpırdamadan durur (çökmez).
  buildMover(scn, rigged = false) {
    scn.updateMatrixWorld(true); // boy: daha bir yere bağlanmadan (oyuncunun dönüşünden bağımsız); iskeletlide bağ duruşu
    scn.traverse(o => o.isSkinnedMesh && o.skeleton.update()); // kemik matrisleri hazır olmazsa kutu sıfır çıkar
    this.size = new THREE.Box3().setFromObject(scn).getSize(new THREE.Vector3());
    const model = new THREE.Group(), body = new THREE.Group();
    body.add(scn); model.add(body); this.root.add(model);
    this.model = model; this.body = body; this.rigged = rigged;
    // özel hareket süresi yetenekten: atılış = atılma 0,5 + pençe atıp inme payı 0,25 sn; 🦌 kükreme = büyü toplama + şahlanma; Kitsune 1 sn
    const ab = ABILITY[this.char];
    this.specialDur = this.moverDur = ab?.k === 'pounce' ? ab.dashT + 0.25 : ab?.k === 'deer' ? ab.roar.chargeT + ab.roar.roarT : 1.0;
  }
  // 🔥 Tilki Ateşi: görünmezlik. Bu avatarın malzemeleri kopyalanır (aynı modeli kullanan başka oyuncu etkilenmesin).
  initGhost(model) {
    const seen = new Map(), one = m => { if (!seen.has(m)) seen.set(m, m.clone()); return seen.get(m); };
    this.ghostMeshes = [];
    model.traverse(o => { if (o.isMesh) { this.ghostMeshes.push(o); o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); } });
    this.ghostMats = [...seen.values()]; this.ghost = 1; this.wasInvis = false;
  }
  updateGhost(dt) { // başkalarında tamamen kaybolur (gölgesi de), kendinde yarı saydam; başlarken / biterken tilki ateşi saçılır
    if (!this.ghostMats) return;
    if (!!this.invis !== this.wasInvis) { if (this.root.parent) poof(this.root.position, { n: 55, y: 0.7, speed: 1.8, color: 0xff5a1f, size: 0.13 }); this.wasInvis = !!this.invis; }
    const want = this.invis ? (this.isMe ? 0.3 : 0) : 1;
    if (this.ghost === want) return;
    this.ghost += (want - this.ghost) * Math.min(1, dt * 7); if (Math.abs(want - this.ghost) < 0.01) this.ghost = want;
    const a = this.ghost, tr = a < 1;
    for (const m of this.ghostMats) { m.opacity = a; if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; } }
    for (const o of this.ghostMeshes) { o.visible = a > 0.02; o.castShadow = a > 0.6; }
  }
  // 🪑 applyPose insan kemiklerine göre; dört ayaklının iskeleti başka. Onun gövde indirmesi / arkaya yatırması burada geri alınır:
  // dosyada sit / lie klibi varsa (B1) duruşu klip yapar, yoksa model karnının üstüne çöker (bacaklar yatağa / yere gömülür).
  poseMover() {
    const x = Math.min(1, this.poseW || 0), w = x * x * (3 - 2 * x);
    this.model.rotation.x = 0;
    this.model.position.set(0, w > 0 && !this.poseActs ? -w * this.size.y * ({ lie: 0.32, floor: 0.25 }[this.poseK] || 0.06) : 0, 0);
    if (w > 0 && this.poseDrop) { // ad etiketi ve hediye modelin tepesi kadar iner (oturan geyiğin boynuzu yukarıda kalır)
      const d = w * this.poseDrop[this.poseK === 'lie' ? 'lie' : 'sit'];
      this.label.position.y = 2.15 - d; this.carryDy = -d; this.carryDz = 0;
    }
  }
  // 🪑 sit / lie kliplerinde modelin tepesi ayaktakine göre ne kadar alçalıyor (yüklenince bir kez; Kurt otururken biraz yükselir)
  measurePoses(scn) {
    const top = () => {
      scn.updateMatrixWorld(true); let hi = -Infinity;
      scn.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); hi = Math.max(hi, o.boundingBox.clone().applyMatrix4(o.matrixWorld).max.y); } });
      return hi;
    };
    const h = {};
    for (const [k, a] of [['idle', this.actions.idle], ['sit', this.poseActs.sit], ['lie', this.poseActs.lie]]) {
      if (!a) continue;
      this.mixer.stopAllAction(); a.reset().play(); this.mixer.update(0); h[k] = top();
    }
    this.mixer.stopAllAction();
    if (Number.isFinite(h.idle)) this.poseDrop = { sit: Number.isFinite(h.sit) ? h.idle - h.sit : 0, lie: Number.isFinite(h.lie) ? h.idle - h.lie : 0 };
  }
  poseClips() { // 🪑 otururken (sandalye, yer) 'sit', uzanırken 'lie' klibi; özel hareket / sersemlemede önce kalkar (applyPose gibi)
    const pw = this.specialT > 0 || this.stunT > 0 ? null : this.poseWant;
    const want = pw ? (pw.k === 'lie' ? 'lie' : 'sit') : null;
    if (want === this.poseClip || (want && !this.poseActs[want])) return;
    this.poseClip = want;
    if (!want) return this.play(this.animName, true); // kalktı: hatırlanan hareket
    const a = this.poseActs[want];
    a.reset(); a.setEffectiveWeight(1).fadeIn(0.35).play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.35);
    this.cur = a;
  }
  updateMover(dt, t) { // yürüyüşü klipler yapar; burada yalnızca 👋 V sevinci ve 💫 sersemleme
    const calm = 1 - Math.min(1, this.poseW || 0); // otururken / uzanırken durur
    this.body.position.y = this.emoteT > 0 ? Math.abs(Math.sin(t * 9)) * 0.12 * calm : 0;
    this.body.rotation.z = this.stunT > 0 ? Math.sin(t * 18) * 0.12 * calm : 0;
  }
  update(dt, t) {
    restorePose(this); // 🪑 kodla bükülen kemikler (oturma, kahve kolu) önce animasyondaki hâline döner
    if (this.castT > 0 && (this.castT -= dt) <= 0) this.play(this.castWant || 'idle', true); // 🔥 cast bitti: yürüyüşe dön
    if (this.seqQ && (this.seqT -= dt) <= 0) this.nextSeq(); // 🦌 büyü toplama → kükreme
    if (this.trigT > 0 && ((this.trigT -= dt) <= 0 || this.stunT > 0 || this.poseW > 0.05)) { this.trigT = 0; this.play('idle', true); } // 🎬 bitti / kesildi
    if (this.poseActs) this.poseClips(); // 🪑 dört ayaklının sit / lie klibi
    if (this.mixer) this.mixer.update(dt);
    if (this.tail) this.updateTail(dt);
    if (this.legs) this.updateTest(dt, t);
    if (this.body) this.updateMover(dt, t); // 🎭
    applyPose(this, dt, t); // 🪑
    if (this.body) this.poseMover(); // 🎭 tek parça modelin oturuşu (applyPose'un gövde indirmesinin yerine)
    this.updateArm(dt);
    this.updateGhost(dt); // 🔥
    const seen = this.isMe || !(this.ghost < 0.5); // görünmezken adı, hediyesi, konuşma balonu da görünmez
    if (this.carry) { this.carry.visible = seen; this.carry.rotation.y += dt * 1.5; this.carry.position.y = 1.95 + (CHARS[this.char].carryUp || 0) + (this.carryDy || 0) + Math.sin(t * 4) * 0.04 + (this.stunT > 0 ? 0.3 : 0); this.carry.position.z = this.carryDz || 0; } // 🪑 carryDy/Dz: oturunca / uzanınca hediye de iner
    if (this.bubble) this.bubble.visible = seen;
    this.label.visible = !this.isMe && seen;
  }
  dispose() { scene.remove(this.root); clearTimeout(this.bubbleT); this.ghostMats?.forEach(m => m.dispose()); }
}

// Dönüşüm: oyuncunun avatarını başka bir karakter modeliyle değiştirir (yeni model yüklenince)
function swapAvatar(h, char, isMe, name = CHARS[char].name) {
  if (h.pending == null ? h.avatar.char === char : h.pending === char) return;
  if (h.avatar.char === char) { h.pending = null; return; }
  if (h.failed === char) return; // 🎭 bu formun modeli yüklenemedi: eski görünüş kalır (başka forma geçince yeniden dener)
  h.failed = null; h.pending = char;
  const nu = new Avatar(char, name, isMe);
  nu.root.visible = false;
  nu.ready.then(() => {
    if (h.pending !== char) { nu.dispose(); return; }
    if (nu.failed) { nu.dispose(); h.pending = null; h.failed = char; return; }
    const old = h.avatar;
    nu.root.position.copy(old.root.position); nu.root.rotation.copy(old.root.rotation);
    nu.setCarry(old.carryColor, old.carryGold); nu.stunT = old.stunT; nu.setCup(old.cupWant); copyPose(nu, old);
    nu.play(['special', 'trig'].includes(old.animName) ? 'idle' : old.animName, true);
    nu.root.visible = true; old.dispose(); h.avatar = nu; h.pending = null;
    poof(nu.root.position);
  });
}
const poofs = [];
function poof(pos, { n = 46, y = 1, speed = 1.4, color = 0xbfe3ff, size = 0.12, add = true } = {}) {
  const arr = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    arr.set([pos.x, pos.y + y, pos.z], i * 3);
    const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u);
    vel.push(new THREE.Vector3(Math.cos(a) * s, u, Math.sin(a) * s).multiplyScalar(speed * (1 + Math.random() * 1.15)));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  pts.frustumCulled = false; scene.add(pts); poofs.push({ pts, vel, t: 0 });
}
function updatePoofs(dt) {
  for (let i = poofs.length - 1; i >= 0; i--) {
    const p = poofs[i]; p.t += dt;
    const a = p.pts.geometry.attributes.position;
    p.vel.forEach((v, j) => { a.array[j * 3] += v.x * dt; a.array[j * 3 + 1] += v.y * dt; a.array[j * 3 + 2] += v.z * dt; v.multiplyScalar(1 - Math.min(1, dt * 2.5)); });
    a.needsUpdate = true; p.pts.material.opacity = Math.max(0, 1 - p.t / 0.9);
    if (p.t > 0.9) { scene.remove(p.pts); p.pts.geometry.dispose(); p.pts.material.dispose(); poofs.splice(i, 1); }
  }
}

// ---------------------------- Canavar (Uzun Adam) ----------------------------
const monster = { root: new THREE.Group(), target: new THREE.Vector3(-12.5, 0, -9.5), r: 0, anim: 'idle', mixer: null, actions: {}, cur: null, seen: false };
monster.root.visible = false; scene.add(monster.root);
loader.loadAsync('/models/canavar.glb').then(g => {
  const m = g.scene;
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  monster.root.add(m);
  monster.mixer = new THREE.AnimationMixer(m);
  for (const [k, n] of [['idle', 'Idle_Loop'], ['walk', 'Walk_Loop'], ['run', 'Sprint_Loop']]) {
    const c = g.animations.find(a => a.name === n); if (c) monster.actions[k] = monster.mixer.clipAction(c);
  }
  monsterPlay(monster.anim, true);
}).catch(() => {});
function monsterPlay(name, force) {
  if (!force && name === monster.anim) return;
  monster.anim = name;
  const a = monster.actions[name]; if (!a) return;
  a.reset().fadeIn(0.3).play(); if (name === 'walk') a.timeScale = 0.8;
  if (monster.cur && monster.cur !== a) monster.cur.fadeOut(0.3);
  monster.cur = a;
}
function updateMonster(dt) {
  if (!monster.seen) return;
  monster.root.visible = !inLunaP(camera.position) && !inCafeP(camera.position) && !inBasementP(camera.position); // kamera lunapark/kafe/bodrumdayken bahçedeki Uzun Adam çizilmez
  monster.root.position.lerp(monster.target, Math.min(1, dt * 6));
  let dr = monster.r - monster.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
  monster.root.rotation.y += dr * Math.min(1, dt * 5);
  const frozen = (monster.frozenT = (monster.frozenT || 0) - dt) > 0; // 🦌 kükremeyle dondu: olduğu pozda kalır, üstünden buz saçılır
  if (frozen && (monster.iceT = (monster.iceT || 0) - dt) <= 0 && monster.root.visible) { monster.iceT = 0.5; poof(monster.root.position, { n: 14, y: 1.8, speed: 0.6, color: 0x9be7ff, size: 0.1 }); }
  monster.mixer?.update(frozen ? 0 : dt);
}

function makeBubble(text) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = 512; g.font = '28px Segoe UI, sans-serif';
  const words = text.split(' '), lines = []; let line = '';
  for (const w of words) { const tr = line ? line + ' ' + w : w; if (g.measureText(tr).width > 460 && line) { lines.push(line); line = w; } else line = tr; }
  lines.push(line); lines.splice(4);
  cv.height = 40 + lines.length * 36;
  g.font = '28px Segoe UI, sans-serif';
  g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.roundRect(4, 4, 504, cv.height - 8, 22); g.fill();
  g.fillStyle = '#1a1a2e'; g.textAlign = 'center'; g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 256, 22 + i * 36));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, toneMapped: false }));
  sp.scale.set(1.5, 1.5 * cv.height / 512, 1); sp.renderOrder = -1; sp.material.depthTest = true; sp.material.depthWrite = false; sp.center.set(0.5, 0); return sp; // duvarın ardından görünmez (saklananı ele vermez); cam ve kardan önce çizilir
}
function makeLabel(text, isMe) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = isMe ? 'rgba(255,209,102,.9)' : 'rgba(0,0,0,.6)'; g.beginPath(); g.roundRect(8, 8, 240, 48, 20); g.fill();
  g.fillStyle = isMe ? '#222' : '#fff'; g.font = 'bold 28px Segoe UI'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, toneMapped: false }));
  sp.scale.set(1.2, 0.3, 1); sp.renderOrder = -1; sp.material.depthTest = true; sp.material.depthWrite = false; return sp; // isim de duvarın / eşyanın ardından görünmez; cam ve kardan önce çizilir
}

// ---------------------------- Ağ ----------------------------
const $ = id => document.getElementById(id);
const ws = new ReconnectingSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`); // WebSocket ile aynı arayüz
let myId = null, joined = false, myChar = 0, selChar = 0, lastSnap = null;
const remotes = new Map(); // id -> {avatar, target, r}
let me = null; // { avatar, pos, r }
let SPOTS = [];      // saklambaç saklanma yerleri (sunucudan gelir)
let hsState = null;  // saklambaç durumu (snapshot'tan)

// ---------------------------- Işınlanma (bodrum, yakalanma, saklanma) ----------------------------
function teleport(p, r, fade) {
  const go = () => {
    clearPose(me); me.pos.set(p[0], 0, p[2]); me.vy = 0; if (r !== undefined) me.r = r;
    me.avatar.root.position.copy(me.pos);
    send({ t: 'state', p: [me.pos.x, 0, me.pos.z], r: me.r, anim: 'idle' });
  };
  if (!fade) return go();
  $('fade').classList.add('on');
  setTimeout(() => { go(); setTimeout(() => $('fade').classList.remove('on'), 120); }, 280);
}

// ---------------------------- Kartopu ----------------------------
const balls = new Map(); // anahtar: sunucu id'si (ya da kendi topumuz için 'c'+cid)
const ballGeo = new THREE.SphereGeometry(0.11, 10, 8), ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
function spawnBall(key, p, v) {
  const m = new THREE.Mesh(ballGeo, ballMat); m.castShadow = true; m.position.set(...p); scene.add(m);
  balls.set(key, { m, v: new THREE.Vector3(...v), t: 0 });
}
function updateBalls(dt) {
  for (const [k, b] of balls) {
    b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt); b.t += dt;
    const p = b.m.position;
    if (p.y <= 0.05 || b.t > 4 || inHouseP(p) || Math.abs(p.x) > 19 || Math.abs(p.z) > 16) {
      if (p.y <= 0.2) poof(p, { n: 14, y: 0.05, speed: 0.9, color: 0xffffff, size: 0.07, add: false });
      scene.remove(b.m); balls.delete(k);
    }
  }
}
let cidN = 0, lastThrow = 0;
function sipCoffee() { if (canAct() && me.cup && !(me.avatar.sipT > 0)) send({ t: 'sip' }); }
function canAct() { return joined && me && !me.hidden && me.avatar.stunT <= 0 && !(hsState && hsState.phase === 'count' && hsState.seeker === myId); }
function throwSnow() {
  if (!feat.snow || !feat.yard || !canAct() || !inYardP(me.pos) || performance.now() - lastThrow < 750) return;
  lastThrow = performance.now();
  const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)); // kameranın baktığı yön
  me.r = Math.atan2(f.x, f.z);
  const up = THREE.MathUtils.clamp(1.6 + (0.45 - pitch) * 5, 0.2, 4.2);
  const p = [me.pos.x + f.x * 0.5, me.pos.y + 1.45, me.pos.z + f.z * 0.5], v = [f.x * 15, up, f.z * 15];
  const cid = ++cidN;
  spawnBall('c' + cid, p, v);
  send({ t: 'snow', p: p.map(n => +n.toFixed(3)), v: v.map(n => +n.toFixed(3)), cid });
  sfx('snow_throw', { vary: 0.08 }) || beep(320, 0.05, 'triangle', 0, 0.08);
}

// ---------------------------- Etkileşim (E tuşu / telefonda bağlam butonu) ----------------------------
function nearestSpot() {
  let best = -1, bd = 1.8;
  SPOTS.forEach((s, i) => { if (s.a && !feat[s.a]) return; const d = Math.hypot(s.x - me.pos.x, s.z - me.pos.z); if (d < bd) { bd = d; best = i; } });
  return best;
}
function interaction() {
  if (!joined || !me) return null;
  const counting = hsState && hsState.phase === 'count' && hsState.seeker === myId;
  if (counting) return null;
  if (me.hidden) return { btn: 'Çık', text: `🤫 Saklandın: ${SPOTS[me.hidden - 1]?.n || ''}`, key: 'çıkmak için', act: () => { me.hidden = 0; me.hideReq = performance.now(); send({ t: 'unhide' }); } };
  if (hsState && hsState.seeker !== myId && !hsState.found.includes(myId)) {
    const i = nearestSpot();
    if (i >= 0) return { btn: 'Saklan', text: `Saklan: ${SPOTS[i].n}`, act: () => { me.hidden = i + 1; me.hideReq = performance.now(); send({ t: 'hide', i }); } };
  }
  if (!hsState && raidHide()) { const i = nearestSpot(); if (i >= 0 && SPOTS[i].a !== 'cellar') return { btn: 'Saklan', text: `👹 Saklan: ${SPOTS[i].n}`, act: () => { me.hidden = i + 1; me.hideReq = performance.now(); send({ t: 'hide', i }); } }; } // 👹 baskında saklambaç olmadan (raid.js)
  // ☕ Kafe: salondaki kapı, kafeden çıkış, tezgâhtan kahve alma
  if (inHouseP(me.pos) && me.pos.y < 0.5 && Math.hypot(me.pos.x - CAFE_DOOR.x, me.pos.z - CAFE_DOOR.z) < 1.3)
    return { btn: 'Gir', text: '☕ Kafeye gir', act: () => teleport([CAFE_SPAWN.x, 0, CAFE_SPAWN.z], Math.PI, true) };
  if (inCafeP(me.pos)) {
    if (Math.hypot(me.pos.x - CAFE_EXIT.x, me.pos.z - CAFE_EXIT.z) < 1.2)
      return { btn: 'Çık', text: '🚪 Eve dön', act: () => teleport([CAFE_DOOR.x + 0.9, 0, CAFE_DOOR.z], Math.PI / 2, true) };
    if (!me.cup && Math.abs(me.pos.z - COUNTER_Z) < 1.3) {
      const k = Object.keys(COFFEES).find(k => Math.abs(me.pos.x - COFFEES[k].x) < 0.95);
      if (k) return { btn: 'Al', text: `☕ ${COFFEES[k].name} al`, act: () => send({ t: 'coffee', k }) };
    }
  }
  const lu = lunaAction(me, { inYard: feat.yard && inYardP(me.pos) }); if (lu) return lu; // 🚌 otobüse bin (bahçedeki durak / lunapark)
  if (feat.cellar && me.pos.y < 0.5 && Math.hypot(me.pos.x - TRAPDOOR.x, me.pos.z - TRAPDOOR.z) < 0.9)
    return { btn: 'Aç', text: '🔦 Gizli kapağı aç', act: () => { teleport([LADDER.x, 0, LADDER.z + 0.9], 0, true); sfx('trapdoor') || beep(150, 0.3, 'square', 0, 0.06); } };
  if (inBasementP(me.pos) && Math.hypot(me.pos.x - LADDER.x, me.pos.z - LADDER.z) < 1.1)
    return { btn: 'Çık', text: '🪜 Merdivenden yukarı çık', act: () => { teleport([TRAPDOOR.x - 0.4, 0, TRAPDOOR.z + 1.0], Math.PI, true); sfx('trapdoor', { vol: 0.7, rate: 1.1 }); } };
  const sa = snowmanAction(me); if (sa) return sa; // ⛄ kar topla / kardan adama ekle
  const fa = foodAction(me); if (fa) return fa; // 🍰 tatlı / içecek al
  const pa = poseAction(me); if (pa) return pa; // 🪑 otur / uzan / kalk
  if (me.cup && !(me.avatar.sipT > 0)) return { ...useLabel(me.cup, SIPS - (me.sips || 0)), act: sipCoffee }; // 🍰 iç / ye
  if (feat.yard && feat.snow && inYardP(me.pos)) return { btn: '❄️', text: null, act: throwSnow };
  return null;
}
let curAct = null, promptKey = '';
function updatePrompt() {
  curAct = interaction();
  const key = curAct ? curAct.btn + '|' + curAct.text : '';
  if (key === promptKey) return; promptKey = key;
  const btn = $('btnAct');
  btn.style.display = curAct ? 'block' : 'none'; if (curAct) btn.textContent = curAct.btn;
  const pr = $('prompt');
  if (curAct && curAct.text) { pr.innerHTML = TOUCH ? `${esc(curAct.text)} <b>(${esc(curAct.btn)})</b>` : `<kbd>E</kbd> ${esc(curAct.text)}`; pr.style.display = 'block'; }
  else pr.style.display = 'none';
}
function doAct() { if (curAct && curAct.btn !== '❄️') curAct.act(); }
function toggleHs() { if (feat.hs && joined) send({ t: hsState ? 'hs_stop' : 'hs_start' }); }
const send = m => ws.readyState === 1 && ws.send(JSON.stringify(m));

ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.t === 'hello') { myId = m.id; SPOTS = m.spots || []; }
  else if (m.t === 'tp') { if (me) teleport(m.p, undefined, m.fade); }
  else if (m.t === 'error') { $('err').textContent = m.msg; $('joinBtn').disabled = false; }
  else if (m.t === 'joined') { if (m.feat) applyFeat(m.feat); startLocal(m.char, m.p); } // 🔌 feat önce: bahçede yenileyen ilk karede eve sıkıştırılmasın
  else if (m.t === 'snap') onSnap(m);
  else if (m.t === 'fx') onFx(m);
  else if (m.t === 'chat') onChat(m);
};
ws.onclose = () => { $('status').textContent = 'Sunucu bağlantısı koptu. Sayfayı yenile.'; $('err').textContent = 'Sunucuya bağlanılamadı.'; };

// Lobi kartları
let cardsKey = '';
function renderCards() {
  const key = selChar + '|' + lastSnap?.hasChar3 + '|' + (lastSnap?.players || []).map(p => p.id + ':' + p.char + ':' + p.name).join(',');
  if (key === cardsKey) return; cardsKey = key;
  const taken = new Set((lastSnap?.players || []).filter(p => p.id !== myId).map(p => p.char));
  const card = c => {
    const ch = CHARS[c], test = TEST_CHARS.includes(c);
    const t = taken.has(c), owner = (lastSnap?.players || []).find(p => p.char === c && p.id !== myId);
    const desc = ch.desc;
    return `<div class="card ${test ? 'test' : ''} ${selChar === c ? 'sel' : ''} ${t ? 'taken' : ''}" data-c="${c}">
      <div class="ico">${ch.icon}</div><b>${ch.name}</b>
      ${desc ? `<small>${desc}</small>` : ''}${t ? `<small style="color:#ffd166;margin-top:6px">${test ? 'kullanımda' : owner.name + ' seçti'}</small>` : ''}</div>`;
  };
  // 🧪 Aga1-3 ayrı, küçük bir satırda: Claude güncellemeleri bunlarla dener
  $('cards').innerHTML = [1, 2, 3].map(card).join('') +
    `<div class="testrow"><div class="testhead">🧪 Test karakterleri: Claude güncellemeleri bunlarla dener</div>${TEST_CHARS.map(card).join('')}</div>`;
  for (const el of document.querySelectorAll('.card')) el.onclick = () => { const c = +el.dataset.c; if (!taken.has(c)) { selChar = c; renderCards(); } };
}
renderCards();
$('joinBtn').onclick = () => {
  if (!selChar) return ($('err').textContent = 'Bir karakter seç!');
  $('err').textContent = ''; $('joinBtn').disabled = true;
  ensureAudio();
  if (TOUCH) try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {}); } catch {}
  send({ t: 'join', char: selChar });
};

function startLocal(char, p) {
  myChar = char;
  me = { avatar: new Avatar(char, CHARS[char].name, true), pos: new THREE.Vector3(...p), r: Math.PI, vel: new THREE.Vector3(), vy: 0 };
  joined = true; // 🔌 me hazır olunca: Avatar hata verirse onSnap me=null ile her karede çökmesin
  me.avatar.root.position.copy(me.pos);
  $('lobby').classList.add('hidden'); $('hud').classList.remove('hidden');
  setTimeout(() => { loadChar(4); loadChar(5); }, 2500); // dönüşüm modellerini önceden yükle (dönüşüm anında olsun)
  if (char === LOOK_CHAR) document.body.classList.add('looker'); // 🎭 karakter testi bölümü görünür
  const forms = FORMS_OF[char];
  if (forms) { // 🎭 dönüşüm paneli: yalnızca bu karakterin formları görünür
    document.body.classList.add('canform'); $('btnForm').textContent = '🎭';
    $('morphSelf').textContent = `${CHARS[char].icon} Kendi hâline dön`;
    document.querySelectorAll('#morph [data-morph]').forEach(b => b.classList.toggle('hidden', +b.dataset.morph !== 0 && !forms.includes(+b.dataset.morph)));
    forms.forEach(f => { const b = $('morph').querySelector(`.mgrid [data-morph="${f}"]`); b?.parentNode.appendChild(b); }); // panel sırası = FORMS_OF sırası = 1, 2, 3... tuşları
    $('morphKeys').textContent = forms.length > 1 ? `1–${forms.length}` : '1';
    const names = forms.map(f => CHARS[f].name).join(forms.length > 2 ? ', ' : ' ya da ');
    setTimeout(() => feed(`🎭 ${TOUCH ? '🎭 butonuyla' : 'T tuşuyla'} dönüş: ${names}`), 1500);
    setTimeout(() => forms.forEach(loadChar), 6000); // modelleri önceden indir: dönüşüm anında olsun
  }
  if (ADMINS.includes(char)) { document.body.classList.add('admin'); setTimeout(() => feed(TOUCH ? '👑 Adminsin! 👑 butonuyla admin panelini aç.' : '👑 Adminsin! P tuşuyla admin panelini aç.'), 2500); }
  lockPointer();
}

function applyFeat(f) {
  let changed = false;
  for (const k in feat) if (feat[k] !== !!f[k]) { feat[k] = !!f[k]; changed = true; document.body.classList.toggle('f-' + k, feat[k]); }
  if (!changed) return;
  setDoor(feat.yard); cellarHatch.visible = feat.cellar;
  document.querySelectorAll('#admin [data-feat]').forEach(b => b.classList.toggle('on', feat[b.dataset.feat]));
  promptKey = ''; // istem yenilensin
}
function onSnap(s) {
  lastSnap = s;
  lunaClock(s.now); // 🎡 sunucu saati: dönme dolabın açısı
  if (s.feat) applyFeat(s.feat);
  if (!joined) { renderCards(); return; }
  syncGifts(s.gifts);
  const wasHs = hsState;
  hsState = s.hs || null;
  if (!hsState && wasHs) giftMeshes.forEach(m => (m.visible = true));
  if (hsState) giftMeshes.forEach(m => (m.visible = false)); // saklambaçta hediyeler kaybolur
  if (s.monster) {
    monster.target.set(...s.monster.p); monster.r = s.monster.r; monsterPlay(s.monster.anim);
    if (!monster.seen) { monster.root.position.copy(monster.target); monster.root.rotation.y = monster.r; monster.seen = true; }
  }
  const ids = new Set();
  for (const p of s.players) {
    const look = formOf(p) || p.char;
    if (p.id === myId) {
      me.score = p.score; me.carrying = p.carry != null; me.avatar.setCarry(p.carry, p.carryGold); swapAvatar(me, look, true); me.cup = p.cup || null; me.sips = p.sips || 0; me.avatar.setCup(me.cup);
      if (myChar === LOOK_CHAR) markLook(p.form);
      if ((p.form || 0) !== myForm) markMorph(p.form || 0); // 🎭 şu anki form (yetenek ve hız buna göre)
      me.avatar.invis = !!p.inv; // 🔥 Tilki Ateşi (kendinde yarı saydam)
      if (me.hideReq && performance.now() - me.hideReq < 600) continue; // sunucu henüz işlemedi
      me.hidden = p.hidden >= 0 ? p.hidden + 1 : 0; continue; // 0 = saklanmadı, n = SPOTS[n-1]
    }
    ids.add(p.id);
    let r = remotes.get(p.id);
    if (!r) { r = { avatar: new Avatar(look, lookName(p), false, p.char), target: new THREE.Vector3(...p.p), r: p.r }; r.avatar.root.position.copy(r.target); remotes.set(p.id, r); }
    swapAvatar(r, look, false, lookName(p));
    r.target.set(...p.p); r.r = p.r; r.hidden = p.hidden >= 0; r.avatar.setCup(p.cup); r.avatar.poseWant = p.pose || null;
    r.avatar.invis = !!p.inv; // 🔥 Tilki Ateşi: görünmez
    if (r.avatar.specialT <= 0 && r.avatar.stunT <= 0) r.avatar.play(p.anim);
    r.avatar.setCarry(p.carry, p.carryGold);
  }
  for (const [id, r] of remotes) if (!ids.has(id)) { r.avatar.dispose(); remotes.delete(id); }
  // HUD
  $('timer').textContent = '🎄 Yılbaşı Hediye Avı';
  $('scores').innerHTML = '<div style="opacity:.7"><span>Oyuncu</span><span>🎁</span></div>' + [...s.players].sort((a, b) => b.score - a.score)
    .map(p => `<div class="${p.id === myId ? 'me' : ''}"><span>${CHARS[formOf(p) || p.char].icon} ${esc(lookName(p))}</span><span>${p.score}</span></div>`).join('');
  const nameOf = id => { const p = s.players.find(q => q.id === id); return p ? lookName(p) : '?'; };
  let st;
  if (hsState) {
    const hiders = s.players.length - 1, seeker = nameOf(hsState.seeker), iAmSeeker = hsState.seeker === myId;
    if (hsState.phase === 'count') st = iAmSeeker ? `🙈 Sen ebesin! Gözlerini kapattın... <b>${hsState.left}</b>` : `🙈 Ebe: <b>${seeker}</b> sayıyor... <b>${hsState.left}</b> — Hemen saklan!`;
    else if (iAmSeeker) st = `👀 Ara bul! Bulunan: <b>${hsState.found.length}/${hiders}</b> (yanlarına git)`;
    else if (hsState.found.includes(myId)) st = `👀 Bulundun! Ebe: <b>${seeker}</b> · Bulunan: ${hsState.found.length}/${hiders}`;
    else st = `🤫 Ebe <b>${seeker}</b> arıyor... Bulunan: ${hsState.found.length}/${hiders}`;
    $('blind').classList.toggle('on', iAmSeeker && hsState.phase === 'count');
    $('blindN').textContent = hsState.left;
  } else {
    $('blind').classList.remove('on');
    st = me.carrying ? '🎁 Hediyeyi <b>yılbaşı ağacının</b> altına götür! (salonun köşesi)' : (feat.yard ? 'Evde ve bahçede hediye bul, üstüne yürü!' : 'Evde dolaşıp bir hediye bul ve üstüne yürü!');
  }
  $('status').innerHTML = st;
  $('hsBtn').textContent = hsState ? '⏹ Saklambacı bitir' : '🙈 Saklambaç';
}
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function feed(text) { const d = document.createElement('div'); d.textContent = text; $('feed').appendChild(d); setTimeout(() => d.remove(), 4000); }
function big(text) { const b = $('big'); b.textContent = text; b.style.opacity = 1; clearTimeout(big.t); big.t = setTimeout(() => b.style.opacity = 0, 1300); }

function onFx(m) {
  if (!joined) return;
  if (m.kind === 'event') return onEvent(m); // 🎪 etkinlikler (events.js)
  if (m.kind === 'msg') feed(m.text);
  else if (m.kind === 'countdown') { feed(m.text); startCountdown(m.ms); } // 🎉 herkeste aynı anda 10 sn
  else if (m.kind === 'pickup') sfx('pickup', { vol: 0.8 }) || beep(880, 0.08, 'triangle');
  else if (m.kind === 'stare') {
    if (me && Math.hypot(me.pos.x - m.p[0], me.pos.z - m.p[2]) < 8) {
      feed('Pencereden biri bakıyor... 👀');
      duck(5);
      if (sfx('stare', { vol: 0.9 })) sfx('v_see', { at: 1.1, vol: 0.9 }); // Uzun Adam fısıldar: "Seni... görüyorum..."
      else { beep(70, 1.6, 'sawtooth', 0, 0.06); beep(73, 1.6, 'sawtooth', 0.1, 0.05); }
    }
  }
  else if (m.kind === 'deliver') {
    feed(m.text); addToPile(LCOL[Math.floor(Math.random() * 5)]);
    if (m.id === myId) {
      big(`+${m.value}`);
      if (sfx('deliver')) { if (m.value >= 3) sfx('v_hohoho', { at: 0.35 }); } // altın / gizli hediyede "Ho ho ho!"
      else jingle();
    } else sfx('deliver', { vol: 0.3 });
  }
  else if (m.kind === 'special') {
    const av = m.id === myId ? me.avatar : remotes.get(m.id)?.avatar;
    if (av) { av.specialT = Math.min(av.specialDur || 1.2, 2.5); av.play('special', true); }
    sfx('special', { pos: m.id === myId ? null : av?.root.position }) || beep(220, 0.2, 'sawtooth');
  } else if (m.kind === 'hs') {
    feed(m.text); big(m.end ? '🎉' : '🙈');
    // başlarken düdük, ebe saymayı bitirince "Önüm arkam sağım solum sobe!", bitince kutlama
    if (!sfx(m.end ? 'deliver' : m.seek ? 'v_sobe' : 'hs_start')) { beep(m.end ? 880 : 520, 0.15, 'triangle'); beep(m.end ? 1100 : 660, 0.2, 'triangle', 0.12); }
    if (m.end && me) { me.hidden = 0; }
  } else if (m.kind === 'found') {
    feed(m.text); sfx('found') || beep(990, 0.1, 'square', 0, 0.08);
    if (m.id === myId) { big('👀 Bulundun!'); me.hidden = 0; }
  } else if (m.kind === 'chase') {
    if (m.id === myId) {
      big('😱 Uzun Adam peşinde! KOŞ!'); duck(6);
      if (sfx('chase')) sfx('v_chase', { at: 0.7 }); // "Kaçamazsın..."
      else { beep(65, 1.2, 'sawtooth', 0, 0.09); beep(98, 1.2, 'sawtooth', 0.05, 0.06); }
    }
    else feed(`😱 Uzun Adam ${m.name} peşinde!`);
  } else if (m.kind === 'caught') {
    if (m.id === myId) { big('Uzun Adam seni yakaladı! 😵'); duck(4); if (!sfx('caught')) { beep(55, 1.5, 'sawtooth', 0, 0.12); beep(110, 0.4, 'square', 0, 0.08); } }
    else feed(`😵 Uzun Adam ${({ Enes: "Enes'i", Serenay: "Serenay'ı", Berkay: "Berkay'ı", Ahri: "Ahri'yi", 'Lee Sin': "Lee Sin'i", Aga1: "Aga1'i", Aga2: "Aga2'yi", Aga3: "Aga3'ü", 'Kızıl Kitsune': "Kızıl Kitsune'yi", 'Buz Kurdu': "Buz Kurdu'nu", 'Kızıl Gölge': "Kızıl Gölge'yi", 'Altın Geyik': "Altın Geyik'i" })[m.name] || m.name} yakaladı!`);
  } else if (m.kind === 'snow') {
    if (m.id === myId) { const b = balls.get('c' + m.cid); if (b) { balls.delete('c' + m.cid); balls.set(m.bid, b); } }
    else { spawnBall(m.bid, m.p, m.v); sfx('snow_throw', { pos: m.p, vary: 0.08 }); }
  } else if (m.kind === 'snowhit') {
    const b = balls.get(m.bid); if (b) { scene.remove(b.m); balls.delete(m.bid); }
    poof(new THREE.Vector3(...m.p), { n: 24, y: 0, speed: 1.2, color: 0xffffff, size: 0.09, add: false });
    if (m.id === myId) { me.slowT = 2; big('❄️ Kartopu yedin!'); sfx('snow_hit', { vary: 0.08 }) || beep(200, 0.15, 'triangle'); }
    else {
      sfx('snow_hit', { pos: m.p, vary: 0.08 });
      if (m.by === myId) { feed('❄️ İsabet!'); beep(1200, 0.08, 'sine', 0.05, 0.08); }
    }
  } else if (m.kind === 'emote') {
    if (m.id !== myId) remoteEmote(remotes.get(m.id)?.avatar); // 👋
  } else if (m.kind === 'anim') { // 🎬 T panelinden tetiklenen klip (kendinde de sunucu onaylayınca başlar)
    (m.id === myId ? me?.avatar : remotes.get(m.id)?.avatar)?.trigger(m.clip);
  } else if (m.kind === 'coffee') {
    feed(m.text); if (m.id === myId) sfx('pickup', { rate: 0.85, vol: 0.7 }) || beep(660, 0.1, 'sine');
  } else if (m.kind === 'sip') {
    const av = m.id === myId ? me?.avatar : remotes.get(m.id)?.avatar;
    if (av) { av.sip(); bite(av); } // 🍰 ısırınca küçülür
    if (m.id === myId) { const k = me.cup; sfx(isFood(k) ? 'eat' : 'sip', { at: 0.5, vol: 0.7 }) || beep(isFood(k) ? 420 : 260, isFood(k) ? 0.08 : 0.3, isFood(k) ? 'square' : 'sine', 0.5, 0.05); if (m.last) setTimeout(() => feed(doneText(k)), SIP_DUR * 1000); } // 🍰
  } else if (m.kind === 'feat') {
    feed(m.text); sfx('feat', { rate: m.on ? 1 : 0.85 }) || beep(m.on ? 880 : 440, 0.12, 'triangle');
  } else if (m.kind === 'transform') {
    if (m.form && !CHARS[m.form]) return; // bu sayfanın tanımadığı yeni form
    if (m.test) feed(m.form ? `🧪 ${m.name} test için ${CHARS[m.form].icon} ${CHARS[m.form].name} kılığında` : `🧪 ${m.name} kendi hâline döndü`);
    else feed(m.form ? `${m.name} ${CHARS[m.form].dat} dönüştü! ${CHARS[m.form].icon}` : `${CHARS[m.from || FORM_OF[m.char]]?.name || 'O'} tekrar ${m.name} oldu.`); // 🎭 m.from: neyden döndü
    if (m.id === myId) me.dash = null; // (yetenek beklemesi formdan bağımsız sürer: form değiştirip sıfırlanmaz)
    const tav = m.id === myId ? null : remotes.get(m.id)?.avatar;
    if (!sfx('transform', { pos: tav?.root.position })) { beep(660, 0.12, 'triangle'); beep(990, 0.18, 'triangle', 0.1); beep(1320, 0.25, 'sine', 0.2, 0.1); }
  } else if (m.kind === 'abilwait') { // sunucu: yetenek henüz hazır değil (sayfa yenilenmişse istemci bilmiyordu)
    abilNext[m.a] = performance.now() + m.left;
    if (me.dash) { me.dash = null; me.avatar.specialT = 0; } // sunucu kabul etmedi: atılışı / boynuz hamlesini kes
    const ab = Object.values(ABILITY).find(a => a.k === m.a);
    if (ab) feed(`${ab.icon} ${ab.name} ${Math.ceil(m.left / 1000)} sn sonra hazır`);
  } else if (m.kind === 'ability') { // 🔥 Tilki Ateşi / 🐾 Pençe Atılışı
    const mine = m.id === myId, av = mine ? me.avatar : remotes.get(m.id)?.avatar;
    if (mine) abilNext[m.k || m.a] = performance.now() + m.cd; // 🦌 kükreme ve hamle ortak 'deer' beklemesinde
    if (m.a === 'foxfire') {
      av?.cast(); // çöküp zıplar, havada döner, kuyruklar açılır (başkalarında bu sırada kaybolur)
      sfx('special', { pos: mine ? null : av?.root.position, rate: 1.35 }) || beep(880, 0.15, 'sine');
      if (mine) { big('🔥 Görünmezsin!'); feed(`🔥 Tilki Ateşi: ${m.ms / 1000} sn kimse seni göremez, Uzun Adam da`); }
    } else if (m.a === 'roar') { // 🦌 büyü toplar, sonra şahlanıp kükrer (etkisi 'roar' ile gelir); bu sırada yürüyemez
      const R = ABILITY[14].roar;
      if (av) { av.specialT = R.chargeT + R.roarT; if (!av.seq([['charge', R.chargeT], ['roar', R.roarT]])) av.play('special', true); }
      if (mine) me.dash = null;
      sfx('special', { pos: mine ? null : av?.root.position, rate: 0.8 }) || beep(330, 0.5, 'sine');
      if (av) poof(av.root.position, { n: 30, y: 0.5, speed: 0.5, color: 0xffd166, size: 0.09 }); // altın büyü kıvılcımları
    } else if (m.a === 'ram') { // 🦌 Boynuz Hamlesi (kendinde F'ye basınca başladı)
      const t = ABILITY[14].ram.animT;
      if (av && !mine) { av.specialT = t; if (!av.seq([['ram', t]])) av.play('special', true); }
      sfx('special', { pos: mine ? null : av?.root.position, rate: 0.7 }) || beep(160, 0.2, 'sawtooth');
    } else {
      if (av && !mine) { av.specialT = av.specialDur || 0.6; av.play('special', true); }
      sfx('special', { pos: mine ? null : av?.root.position }) || beep(220, 0.2, 'sawtooth');
    }
  } else if (m.kind === 'roar') { // 🦌 kükreme anı: altın dalga; Uzun Adam yakındaysa donar ve kovalamayı bırakır
    const mine = m.id === myId, av = mine ? me.avatar : remotes.get(m.id)?.avatar;
    if (av) poof(av.root.position, { n: 80, y: 1.3, speed: 3.4, color: 0xffd166, size: 0.14 });
    sfx('special', { pos: mine ? null : av?.root.position, rate: 0.5 }) || beep(110, 0.7, 'sawtooth', 0, 0.08); // (ayrı ses dosyası yok: özel hareket sesi kalın)
    if (m.hit) {
      poof(new THREE.Vector3(...m.p), { n: 70, y: 2.2, speed: 1.3, color: 0x9be7ff, size: 0.16 }); // Uzun Adam'ın üstünde buz
      monster.frozenT = m.ms / 1000;
      if (mine) big('🦌 Uzun Adam dondu!');
      feed(`🦌 ${m.name} kükredi: Uzun Adam ${m.ms / 1000} sn dondu!`);
    } else if (mine) feed('🦌 Kükreme: yakında Uzun Adam yok');
  } else if (m.kind === 'stun') {
    const av = m.id === myId ? me.avatar : remotes.get(m.id)?.avatar;
    if (av) av.stunT = 1.2;
    if (m.id === myId) { big('Sersemledin! 💫'); sfx('stun') || beep(140, 0.3, 'square'); }
    else sfx('stun', { pos: av?.root.position, vol: 0.7 });
  }
}

// ---------------------------- Sohbet ----------------------------
function chatLine(name, char, text) {
  const d = document.createElement('div');
  const b = document.createElement('b'); b.textContent = (CHARS[char]?.icon || '') + ' ' + name + ': ';
  d.appendChild(b); d.appendChild(document.createTextNode(text));
  const log = $('chatLog'); log.appendChild(d);
  while (log.children.length > 30) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  $('chat').classList.add('recent'); clearTimeout(chatLine.t);
  chatLine.t = setTimeout(() => $('chat').classList.remove('recent'), 8000);
}
function onChat(m) {
  if (!joined) return;
  chatLine(m.name, m.char, m.text);
  const av = m.id === myId ? me?.avatar : remotes.get(m.id)?.avatar;
  av?.say(m.text);
  if (m.id !== myId) sfx('chat', { vol: 0.6 }) || beep(990, 0.06, 'sine');
}
function openChat() {
  $('chat').classList.add('open');
  if (document.pointerLockElement) document.exitPointerLock();
  for (const k in keys) keys[k] = false;
  $('chatInput').focus();
}
function closeChat() { $('chat').classList.remove('open'); $('chatInput').blur(); }
function sendChat() {
  const text = $('chatInput').value.trim();
  if (text) send({ t: 'chat', text });
  $('chatInput').value = ''; closeChat();
}
$('chatBtn').addEventListener('click', () => $('chat').classList.contains('open') ? closeChat() : openChat());
$('chatSend').addEventListener('click', sendChat);

// ---------------------------- Ses ----------------------------
// Asıl sesler ElevenLabs ile üretildi: sound.js (efektler, seslendirmeler, şömine/rüzgâr, müzik). beep() yedek: dosya yüklenmezse çalar.
let actx = null;
function ensureAudio() { actx = initAudio(); }
function beep(f, d, type = 'sine', at = 0, vol = 0.15) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + at;
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
  o.connect(g).connect(sfxOut()); o.start(t0); o.stop(t0 + d);
}
function jingle() { // Jingle Bells (halk ezgisi) ilk cümlesi
  const E = 659, G = 784, C = 523, D = 587;
  [[E, .2], [E, .2], [E, .4], [E, .2], [E, .2], [E, .4], [E, .2], [G, .2], [C, .3], [D, .1], [E, .5]]
    .reduce((t, [f, d]) => (beep(f, d * 0.95, 'triangle', t, 0.1), t + d * 0.8), 0);
}

// ---------------------------- Kontroller ----------------------------
const keys = {};
addEventListener('keydown', e => {
  if (document.activeElement === $('chatInput')) {
    if (e.key === 'Enter') { e.preventDefault(); sendChat(); }
    else if (e.key === 'Escape') closeChat();
    return;
  }
  if ((e.key === 'Enter' || (e.code === 'KeyG' && !e.repeat && $('admin').classList.contains('hidden') && !$('settings')?.offsetParent)) && joined) { e.preventDefault(); openChat(); return; } // G de sohbeti açar (kutuya 'g' yazılmaz)
  if (!$('morph').classList.contains('hidden')) { // 🎭 panel açıkken: 1..n form, sonraki rakamlar 🎬 animasyon, 0 kendi hâli, T / Esc kapat
    const d = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    if (d) {
      const i = +d[1], fs = FORMS_OF[myChar] || [];
      if (!i) morphTo(0); else if (i <= fs.length) morphTo(fs[i - 1]); else { const em = emoteList()[i - fs.length - 1]; if (em) triggerAnim(em[0]); }
      return;
    }
    if (e.code === 'Escape' || (e.code === 'KeyT' && !e.repeat)) { toggleMorph(false); return; }
  }
  keys[e.code] = true;
  if (e.code === 'KeyF') special(e.repeat);
  if (e.code === 'KeyT' && !e.repeat) transform();
  if (e.code === 'KeyE' && !e.repeat) doAct();
  if (e.code === 'KeyQ') throwSnow();
  if (e.code === 'KeyH' && !e.repeat) toggleHs();
  if (e.code === 'KeyP' && !e.repeat) toggleAdmin();
  if (e.code === 'Escape') toggleAdmin(false);
  if (e.code === 'Space') { e.preventDefault(); jump(); }
});
addEventListener('keyup', e => keys[e.code] = false);
let yaw = 0, pitch = 0.45, dragging = false;
renderer.domElement.addEventListener('click', () => { if (joined) { ensureAudio(); lockPointer(); } });
// fare kilitliyken sol tık = kartopu (bahçede)
renderer.domElement.addEventListener('mousedown', e => { if (e.button === 0 && document.pointerLockElement === renderer.domElement && me && inYardP(me.pos)) throwSnow(); });
$('hsBtn').addEventListener('click', e => { e.stopPropagation(); ensureAudio(); toggleHs(); });
$('btnAct').addEventListener('touchstart', e => { e.preventDefault(); ensureAudio(); if (curAct) curAct.act(); }, { passive: false });
$('btnAct').addEventListener('click', () => { if (curAct) curAct.act(); });
renderer.domElement.addEventListener('mousedown', () => dragging = true);
addEventListener('mouseup', () => dragging = false);
addEventListener('mousemove', e => {
  if (document.pointerLockElement === renderer.domElement || dragging) {
    yaw -= e.movementX * 0.0035; pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.003, 0.05, 1.25);
  }
});

function collide(p, ghost) {
  if (!ghost) for (const c of colliders) {
    const [x1, z1, x2, z2, top] = c;
    if (top <= p.y + STEP) continue; // eşyanın üstündesin (ya da alçak kenar): engel değil
    const cx = THREE.MathUtils.clamp(p.x, x1, x2), cz = THREE.MathUtils.clamp(p.z, z1, z2);
    const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < RADIUS * RADIUS) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2), push = RADIUS - d; p.x += dx / d * push; p.z += dz / d * push; }
      else { // merkez eşyanın içinde (ör. yatağın altından çıkınca): eşyanın tamamından, duvar olmayan en yakın kenara it
        const [a1, b1, a2, b2] = c.whole || c;
        const opts = [[p.x - a1 + RADIUS, -1, 0], [a2 - p.x + RADIUS, 1, 0], [p.z - b1 + RADIUS, 0, -1], [b2 - p.z + RADIUS, 0, 1]].sort((a, b) => a[0] - b[0]);
        const o = opts.find(([d, sx, sz]) => !nearWall(p.x + sx * d, p.z + sz * d)) || opts[0];
        p.x += o[1] * o[0]; p.z += o[2] * o[0];
      }
    }
  }
  if (inCafeP(p)) { p.x = THREE.MathUtils.clamp(p.x, CAFE.x1 + RADIUS, CAFE.x2 - RADIUS); p.z = THREE.MathUtils.clamp(p.z, CAFE.z1 + RADIUS, CAFE.z2 - RADIUS); }
  else if (inBasementP(p)) { p.x = THREE.MathUtils.clamp(p.x, BASE.x1 + RADIUS, BASE.x2 - RADIUS); p.z = THREE.MathUtils.clamp(p.z, BASE.z1 + RADIUS, BASE.z2 - RADIUS); }
  else if (inLunaP(p)) { p.x = THREE.MathUtils.clamp(p.x, LUNA.x1 + RADIUS, LUNA.x2 - RADIUS); p.z = THREE.MathUtils.clamp(p.z, LUNA.z1 + RADIUS, LUNA.z2 - RADIUS); } // 🎡
  else if (!feat.yard && !ghost) { p.x = THREE.MathUtils.clamp(p.x, -9.8 + RADIUS, 9.8 - RADIUS); p.z = THREE.MathUtils.clamp(p.z, -6.8 + RADIUS, 6.8 - RADIUS); } // sadece ev
  else { p.x = THREE.MathUtils.clamp(p.x, -YARD_X + 0.4 + RADIUS, YARD_X - 0.4 - RADIUS); p.z = THREE.MathUtils.clamp(p.z, -YARD_Z + 0.4 + RADIUS, YARD_Z - 0.4 - RADIUS); }
}
const nearWall = (x, z) => colliders.some(([x1, z1, x2, z2, top]) => top >= WALL_TOP &&
  (x - THREE.MathUtils.clamp(x, x1, x2)) ** 2 + (z - THREE.MathUtils.clamp(z, z1, z2)) ** 2 < RADIUS * RADIUS);
// Ayağının altındaki zemin: üstüne çıkabildiğin en yüksek eşya (yoksa yer, 0)
function groundAt(p) {
  let g = 0;
  for (const [x1, z1, x2, z2, top] of colliders) {
    if (top > p.y + STEP || top <= g) continue;
    const dx = p.x - THREE.MathUtils.clamp(p.x, x1, x2), dz = p.z - THREE.MathUtils.clamp(p.z, z1, z2);
    if (dx * dx + dz * dz < FOOT * FOOT) g = top;
  }
  return g;
}

// ---------------------------- Telefon kontrolleri ----------------------------
const joy = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
let runOn = false, look = { id: null, x: 0, y: 0 };
const joyBase = $('joy'), joyKnob = $('joyKnob');
function special(repeat) {
  if (!joined || me.avatar.stunT > 0 || (hsState?.phase === 'count' && hsState.seeker === myId)) return; // ebe gözü kapalı sayarken F yok (atılış onu yerinden de oynatırdı)
  const ab = ABILITY[myForm];
  if (ab) { if (!repeat) useAbility(ab); return; } // 🦊🐺 forma özel yetenek (basılı tutunca tekrar tekrar denemesin)
  if (me.avatar.specialT <= 0) send({ t: 'special' });
}
$('btnSpecial').addEventListener('touchstart', e => { e.preventDefault(); ensureAudio(); special(); }, { passive: false });
// 🔥🐾 Forma özel yetenekler. Bekleme süresini sunucu da tutar; abilNext yalnızca göstermek ve boşuna göndermemek için.
const abilNext = {};
function useAbility(ab) {
  const left = Math.ceil(((abilNext[ab.k] || 0) - performance.now()) / 1000);
  if (left > 0) return feed(`${ab.icon} ${ab.name} ${left} sn sonra hazır`);
  if (me.hidden) return;
  if (ab.k === 'foxfire') {
    abilNext.foxfire = performance.now() + 1000; send({ t: 'ability' }); // sunucu onaylayınca gerçek bekleme gelir
  } else if (ab.k === 'pounce') {
    if (me.avatar.specialT > 0 || me.dash) return;
    abilNext.pounce = performance.now() + ab.cd * 1000; send({ t: 'ability' });
    me.dash = { left: ab.dashT, v: ab.dist / ab.dashT, dx: Math.sin(me.r), dz: Math.cos(me.r) }; // baktığı yöne
    me.avatar.specialT = me.avatar.specialDur || ab.dashT; me.avatar.play('special', true);
  } else if (ab.k === 'deer') { // 🦌 koşarken Boynuz Hamlesi, dururken / yürürken Kükreme (ortak bekleme)
    if (me.avatar.specialT > 0 || me.dash || !me.grounded) return;
    if (me.gait === 'run') {
      const r = ab.ram;
      abilNext.deer = performance.now() + ab.cd * 1000; send({ t: 'ability', mode: 'ram' });
      me.dash = { left: r.dashT, v: r.dist / r.dashT, dx: Math.sin(me.r), dz: Math.cos(me.r) };
      me.avatar.specialT = r.animT; if (!me.avatar.seq([['ram', r.animT]])) me.avatar.play('special', true);
    } else { abilNext.deer = performance.now() + 1000; send({ t: 'ability', mode: 'roar' }); } // sunucu onaylayınca kükrer
  }
}
let abilTxt = '';
function abilityHud() { // telefonda Özel düğmesi: yeteneğin simgesi ve kalan bekleme
  const ab = ABILITY[myForm]; let s = 'Özel';
  if (ab) { const left = Math.ceil(((abilNext[ab.k] || 0) - performance.now()) / 1000); s = left > 0 ? `${ab.icon} ${left}` : ab.icon; }
  if (s !== abilTxt) { abilTxt = s; $('btnSpecial').textContent = s; $('btnSpecial').classList.toggle('abil', !!ab); }
}
function transform() {
  if (joined && FORMS_OF[myChar]) return toggleMorph(); // 🎭 dönüşüm paneli
  if (joined && FORM_OF[myChar] && me.avatar.specialT <= 0) send({ t: 'transform' });
}
$('btnForm').addEventListener('touchstart', e => { e.preventDefault(); ensureAudio(); transform(); }, { passive: false });

// ---------------------------- 🎭 Dönüşüm paneli: yalnızca kendi formların (FORMS_OF) ----------------------------
let myForm = -1; // ilk anlık görüntüde paneldeki işaret yerine otursun
function toggleMorph(open = $('morph').classList.contains('hidden')) {
  if (open && !(joined && FORMS_OF[myChar])) return;
  $('morph').classList.toggle('hidden', !open);
  if (!open) return;
  $('admin').classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  for (const k in keys) keys[k] = false;
  fillEmotes();
  FORMS_OF[myChar].forEach(c => { // önizleme resmi: model inince bir kez çizilir
    const th = $('morph').querySelector(`[data-morph="${c}"] .th`);
    if (th && !th.dataset.done) {
      th.dataset.done = 1;
      loadChar(c).then(g => {
        th.parentNode.classList.toggle('soon', !g); if (!g) delete th.dataset.done; // 🎭 dosyası henüz yok: soluk durur, panel yeniden açılınca dener
        const u = g && morphThumb(g); if (u) { th.style.backgroundImage = `url(${u})`; th.textContent = ''; }
      });
    }
  });
}
function morphTo(f) {
  if (!joined || !(f === 0 || FORMS_OF[myChar]?.includes(f))) return;
  toggleMorph(false); lockPointer();
  if (f === myForm) return;
  if (!f) return send({ t: 'morph', form: 0 });
  loadChar(f).then(g => { // 🎭 modeli inmeyen forma dönüşülmez (dosya henüz yoksa oyun bozulmasın)
    if (g) send({ t: 'morph', form: f });
    else feed(`${CHARS[f].icon} ${CHARS[f].name} henüz hazır değil (model dosyası yok)`);
  });
}
// 🎬 Animasyonlar: o anki görünüşün klipleri (Berkay kendi hâli, Altın Geyik; Kızıl Gölge'de fazladan klip yok → bölüm gizli).
// Yalnızca görüntü; sunucu karakteri, görünüşü ve klip adını denetleyip herkese yayar (ANIMS).
function emoteList() { return EMOTE_CHARS.includes(myChar) ? CHARS[myForm > 0 ? myForm : myChar]?.emotes || [] : []; }
function fillEmotes() {
  const list = emoteList(), n0 = (FORMS_OF[myChar] || []).length;
  $('emoBox').classList.toggle('hidden', !list.length);
  $('emoGrid').innerHTML = list.map(([c, name, icon], i) => `<button data-emo="${c}"><kbd>${n0 + i + 1}</kbd>${icon} ${name}</button>`).join('');
  $('emoKeys').textContent = list.length ? ` · ${n0 + 1}–${n0 + list.length} animasyon` : '';
}
function triggerAnim(c) {
  toggleMorph(false); lockPointer();
  if (!canAct() || me.pose || me.avatar.specialT > 0) return;
  send({ t: 'anim', clip: c });
}
function markMorph(f) {
  myForm = f;
  document.querySelectorAll('#morph [data-morph]').forEach(b => b.classList.toggle('on', +b.dataset.morph === f));
}
let thumbRT = null;
function morphThumb(g) { // modeli ekran dışında küçük bir resme çizer (oyunun kendi çizicisiyle)
  try {
    const S = 160, sc = new THREE.Scene(), o = SkeletonUtils.clone(g.scene); // iskeletli (Ahri, Lee Sin) de doğru çizilsin
    const idle = g.animations?.find(a => /idle/i.test(a.name)); // iskeletli Kitsune / Kurt: bağlama pozu yerine duruş klibi (Kurt'un başı öne baksın)
    if (idle) { const mx = new THREE.AnimationMixer(o); mx.clipAction(idle).play(); mx.update(0); }
    sc.add(o, new THREE.HemisphereLight(0xffffff, 0x445566, 2.2));
    const dl = new THREE.DirectionalLight(0xffffff, 2.4); dl.position.set(1.5, 3, 4); sc.add(dl);
    sc.updateMatrixWorld(true); // kemikli modelde kutu kemiklerin yerinden hesaplanır
    const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50), d = Math.max(sz.y, sz.x, sz.z * 0.75) / 2 / Math.tan(THREE.MathUtils.degToRad(15)) * 1.1;
    cam.position.set(c.x + d * 0.35, c.y + sz.y * 0.08, c.z + d); cam.lookAt(c);
    thumbRT ||= new THREE.WebGLRenderTarget(S, S, { samples: 4 });
    const prev = renderer.getRenderTarget(), px = new Uint8Array(S * S * 4);
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(thumbRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
    renderer.readRenderTargetPixels(thumbRT, 0, 0, S, S, px); renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca);
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S);
    const lin = v => Math.round(255 * Math.min(1, Math.pow(v / 255, 1 / 2.2))); // çizim hedefi doğrusal renkte: ekrana göre aç
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { // WebGL'de satırlar alttan başlar
      const i = ((S - 1 - y) * S + x) * 4, j = (y * S + x) * 4;
      img.data[j] = lin(px[i]); img.data[j + 1] = lin(px[i + 1]); img.data[j + 2] = lin(px[i + 2]); img.data[j + 3] = px[i + 3];
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL();
  } catch { return null; }
}
$('morph').addEventListener('click', e => {
  e.stopPropagation();
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'morphClose') toggleMorph(false);
  else if (b.dataset.emo) triggerAnim(b.dataset.emo);
  else if (b.dataset.morph) morphTo(+b.dataset.morph);
});
function jump() { if (joined && !me.fly && me.grounded && me.avatar.stunT <= 0 && me.avatar.specialT <= 0) { me.vy = CHARS[myForm]?.jump || JUMP_V; me.grounded = false; sfx('jump', { vol: 0.45, vary: 0.1 }) || beep(520, 0.08, 'sine'); } }
$('btnJump').addEventListener('touchstart', e => { e.preventDefault(); ensureAudio(); hold.up = true; jump(); }, { passive: false });
$('btnJump').addEventListener('touchend', () => hold.up = false);
$('btnDown').addEventListener('touchstart', e => { e.preventDefault(); hold.down = true; }, { passive: false });
$('btnDown').addEventListener('touchend', () => hold.down = false);

// ---------------------------- 👑 Admin paneli (Berkay ve Aga1) ----------------------------
const hold = { up: false, down: false }; // telefonda uçarken yüksel / alçal
const POW_NAMES = { fly: '🕊️ Uçma', ghost: '👻 Duvardan geçme', fast: '⚡ Süper hız' };
const isAdmin = () => joined && ADMINS.includes(myChar);
let shownLook = -1;
function markLook(f) { // 🎭 Aga1'in şu anki kılığı panelde işaretli olsun
  if (f === shownLook) return; shownLook = f;
  document.querySelectorAll('#admin [data-look]').forEach(b => b.classList.toggle('on', +b.dataset.look === f));
}
function toggleAdmin(open = $('admin').classList.contains('hidden')) {
  if (!isAdmin() && open) return;
  $('admin').classList.toggle('hidden', !open);
  if (open) { $('morph').classList.add('hidden'); if (document.pointerLockElement) document.exitPointerLock(); for (const k in keys) keys[k] = false; }
}
function setPower(k, on) {
  if (!isAdmin()) return;
  me[k] = on;
  $('admin').querySelector(`[data-pow="${k}"]`).classList.toggle('on', on);
  document.body.classList.toggle('flying', !!me.fly);
  if (k === 'fly') { me.vy = 0; hold.up = hold.down = false; }
  feed(`👑 ${POW_NAMES[k]} ${on ? 'açık' : 'kapalı'}`);
}
$('adminBtn').addEventListener('touchstart', e => { e.preventDefault(); ensureAudio(); toggleAdmin(); }, { passive: false });
$('adminBtn').addEventListener('click', e => { e.stopPropagation(); toggleAdmin(); });
$('admin').addEventListener('click', e => {
  e.stopPropagation();
  const b = e.target.closest('button'); if (!b || !isAdmin()) return;
  if (b.dataset.feat) send({ t: 'feature', k: b.dataset.feat, on: !feat[b.dataset.feat] });
  else if (b.id === 'cdBtn') send({ t: 'countdown' }); // 🎉 yılbaşı geri sayımı
  else if (b.dataset.pow) setPower(b.dataset.pow, !me[b.dataset.pow]);
  else if (b.dataset.look && myChar === LOOK_CHAR) send({ t: 'look', form: +b.dataset.look });
  else if (b.id === 'adminClose') toggleAdmin(false);
});
$('btnRun').addEventListener('touchstart', e => { e.preventDefault(); runOn = !runOn; $('btnRun').classList.toggle('on', runOn); }, { passive: false });
const R = 55; // joystick yarıçapı (px)
addEventListener('touchstart', e => {
  if (!joined) return;
  for (const t of e.changedTouches) {
    if (t.target.closest('button, input, #chat, #admin, #morph')) continue;
    if (t.clientX < innerWidth * 0.45 && joy.id === null) {
      joy.id = t.identifier; joy.cx = t.clientX; joy.cy = t.clientY; joy.x = joy.y = 0;
      joyBase.style.left = (t.clientX - R) + 'px'; joyBase.style.top = (t.clientY - R) + 'px'; joyBase.classList.add('active');
      joyKnob.style.transform = 'translate(0px,0px)';
    } else if (look.id === null) { look.id = t.identifier; look.x = t.clientX; look.y = t.clientY; }
  }
}, { passive: true });
addEventListener('touchmove', e => {
  if (!joined) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) {
      let dx = t.clientX - joy.cx, dy = t.clientY - joy.cy; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      joy.x = dx / R; joy.y = dy / R;
      joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    } else if (t.identifier === look.id) {
      yaw -= (t.clientX - look.x) * 0.006; pitch = THREE.MathUtils.clamp(pitch + (t.clientY - look.y) * 0.005, 0.05, 1.25);
      look.x = t.clientX; look.y = t.clientY;
    }
  }
}, { passive: false });
function touchEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; joyBase.classList.remove('active'); joyBase.style.left = joyBase.style.top = ''; joyKnob.style.transform = ''; }
    if (t.identifier === look.id) look.id = null;
  }
}
addEventListener('touchend', touchEnd); addEventListener('touchcancel', touchEnd);

// ---------------------------- Döngü ----------------------------
const clock = new THREE.Clock();
const ray = new THREE.Raycaster();
let sendT = 0, pickT = 0;
camera.position.set(-2, 10, 14); camera.lookAt(-2, 0, 0);

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  // Dekor animasyonları
  treeLights.forEach((l, i) => l.material.emissiveIntensity = 1 + Math.sin(t * 3 + i * 1.7) * 1.2);
  garland.forEach((l, i) => l.material.emissiveIntensity = ((Math.floor(t * 2) + i) % 3 === 0) ? 0.3 : 2.2);
  star.rotation.y = t; star.material.emissiveIntensity = 1.5 + Math.sin(t * 4) * 0.7;
  flames.forEach((f, i) => { f.scale.y = 0.8 + Math.sin(t * 13 + i * 2) * 0.25 + Math.random() * 0.1; });
  fireLight.intensity = 4.5 + Math.sin(t * 17) * 0.6 + Math.random() * 0.8;
  for (const [, m] of giftMeshes) { m.rotation.y += dt; m.position.y = 0.05 + Math.abs(Math.sin(t * 3 + m.userData.id)) * 0.12; }
  for (let i = 0; i < SNOW_N; i++) {
    snowPos[i * 3 + 1] -= dt * (0.8 + (i % 7) * 0.12); snowPos[i * 3] += Math.sin(t + i) * dt * 0.2;
    if (snowPos[i * 3 + 1] < 0) { snowSpot(i); snowPos[i * 3 + 1] = 15; }
  }
  snowGeo.attributes.position.needsUpdate = true;
  doorLeaves.forEach(l => { const tr = doorOpen ? l.userData.s * -1.75 : 0; l.rotation.y += (tr - l.rotation.y) * Math.min(1, dt * 5); });
  ring.material.opacity = me?.carrying ? 0.5 + Math.sin(t * 6) * 0.35 : 0.25;

  if (joined && me) {
    const av = me.avatar;
    av.specialT -= dt; av.stunT -= dt; me.slowT = (me.slowT || 0) - dt;
    const blind = hsState && hsState.phase === 'count' && hsState.seeker === myId; // ebe sayarken kıpırdayamaz
    const playing = !me.hidden && !blind;
    let mx = 0, mz = 0;
    if (av.stunT <= 0 && av.specialT <= 0 && playing) {
      if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1;
      if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
      if (joy.id !== null && Math.hypot(joy.x, joy.y) > 0.15) { mx = joy.x; mz = joy.y; }
    }
    if (poseInput(me, mx || mz)) mx = mz = 0; // 🪑 otururken yürürsen kalkarsın
    const running = keys.ShiftLeft || keys.ShiftRight || runOn;
    let anim = 'idle';
    if (mx || mz) {
      const len = Math.hypot(mx, mz); mx /= len; mz /= len;
      // kameraya göre yön
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const wx = mx * cos + mz * sin, wz = -mx * sin + mz * cos;
      const sp = (running ? RUN : WALK) * (me.slowT > 0 ? 0.5 : 1) * (me.fast ? 2.2 : 1) * (CHARS[myForm]?.speed || 1); // kartopu yiyen yavaşlar, admin süper hızlı, 🦊🐺 formlar hızlı
      me.pos.x += wx * sp * dt; me.pos.z += wz * sp * dt;
      const targetR = Math.atan2(wx, wz);
      let dr = targetR - me.r; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); me.r += dr * Math.min(1, dt * 12);
      anim = running ? 'run' : 'walk';
    }
    me.gait = anim; // 🦌 F koşarken başka (Boynuz Hamlesi)
    if (me.dash) { // 🐾 Pençe Atılışı: baktığı yöne hızla atılır; bitince vardığı yeri sunucuya söyler (sunucu yolu denetler, çarptığını sersemletir)
      const d = me.dash, st = Math.min(dt, d.left); d.left -= dt;
      me.pos.x += d.dx * d.v * st; me.pos.z += d.dz * d.v * st;
      if (d.left <= 0 || av.stunT > 0 || me.hidden || me.pose) { me.dash = null; collide(me.pos, me.ghost); send({ t: 'pounce', p: [+me.pos.x.toFixed(3), +me.pos.y.toFixed(3), +me.pos.z.toFixed(3)] }); }
    }
    collide(me.pos, me.ghost);
    // Zıplama / yerçekimi: zemin yer ya da üstüne çıktığın eşya (duvardan geçerken eşyalar da yok sayılır)
    const ground = me.ghost ? 0 : groundAt(me.pos);
    if (me.fly) { // 👑 uçma: Boşluk yüksel, C alçal
      const v = ((keys.Space || hold.up) ? 1 : 0) - ((keys.KeyC || hold.down) ? 1 : 0);
      me.vy = 0; me.pos.y = THREE.MathUtils.clamp(me.pos.y + v * FLY_V * dt, ground, FLY_MAX);
    } else { me.vy -= GRAVITY * dt; me.pos.y += me.vy * dt; }
    me.grounded = false;
    if (me.pos.y <= ground && me.vy <= 0) { me.pos.y = ground; me.vy = 0; me.grounded = true; } // yükselirken kenara değersen zıplaman kesilmez
    poseHold(me, dt); // 🪑 oturan / uzanan yerinde kalır
    stepSounds(dt, me.grounded, anim === 'walk' || anim === 'run', anim === 'run', inYardP(me.pos) || inLunaP(me.pos) ? 'snow' : 'wood'); // 🔊 ayak sesleri
    if (av.specialT > 0) anim = 'special';
    else if (av.actions.jump && !me.fly) { // 🦌 zıplarken 'jump', yüksekten inince kısa 'land' klibi (başkalarına da anim adıyla gider)
      if (!me.grounded) { me.airT = (me.airT || 0) + dt; me.airTop = Math.max(me.airTop ?? me.pos.y, me.pos.y); if (me.vy > 0.5 || me.airT > 0.25) anim = 'jump'; } // basamaktan inmek zıplama sayılmaz
      else {
        const L = av.actions.land, ls = L && (av.span?.land || [0, L.getClip().duration]);
        if (me.airTop != null && me.airTop - me.pos.y > 0.8 && L) me.landT = Math.min(0.8, (ls[1] - ls[0]) / (L.timeScale || 1)); // yere değip toparlanma (~0,6 sn)
        me.airT = 0; me.airTop = null;
        if ((me.landT = (me.landT || 0) - dt) > 0) anim = 'land';
      }
    }
    if (av.stunT > 0) { anim = 'idle'; av.root.rotation.z = Math.sin(t * 20) * 0.08; } else av.root.rotation.z = 0;
    if (anim !== 'special') av.play(anim);
    av.root.position.copy(me.pos); av.root.rotation.y = me.r;
    av.root.visible = !me.hidden;
    av.update(dt, t);
    updatePrompt(); abilityHud();

    // Hediye toplama & teslim (saklambaçta kapalı)
    pickT -= dt;
    if (pickT <= 0 && !hsState && !me.hidden && me.pos.y < 1.2) {
      if (!me.carrying) {
        for (const [id, m] of giftMeshes) if (Math.hypot(m.position.x - me.pos.x, m.position.z - me.pos.z) < 0.9) { send({ t: 'pickup', id }); pickT = 0.3; break; }
      } else if (Math.hypot(me.pos.x - TREE.x, me.pos.z - TREE.z) < 2.45) { send({ t: 'deliver' }); pickT = 0.3; }
    }
    sendT -= dt;
    if (sendT <= 0) { sendT = 0.066; send({ t: 'state', p: [+me.pos.x.toFixed(3), +me.pos.y.toFixed(3), +me.pos.z.toFixed(3)], r: +me.r.toFixed(3), anim }); }

    // Kamera (duvarlara girmesin)
    if (!window.dbgFreeCam) {
    const head = me.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
    const dist = 5.5;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    ray.set(head, dir); ray.far = dist;
    const hit = ray.intersectObjects(camBlockers, false)[0];
    const d = hit ? Math.max(0.6, hit.distance - 0.25) : dist;
    camera.position.copy(head).addScaledVector(dir, d);
    camera.lookAt(head);
    }
  } else if (!window.dbgFreeCam) {
    camera.position.set(Math.sin(t * 0.1) * 18 - 2, 11, Math.cos(t * 0.1) * 18);
    camera.lookAt(-2, 0, 0);
  }
  for (const [, r] of remotes) {
    const av = r.avatar;
    av.specialT -= dt; av.stunT -= dt;
    av.root.position.lerp(r.target, Math.min(1, dt * 12));
    let dr = r.r - av.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); av.root.rotation.y += dr * Math.min(1, dt * 12);
    av.root.rotation.z = av.stunT > 0 ? Math.sin(t * 20) * 0.08 : 0;
    av.update(dt, t);
  }
  for (const [, r] of remotes) r.avatar.root.visible = !r.hidden; // saklananlar görünmez
  updateMonster(dt);
  updatePoofs(dt);
  updateBalls(dt);
  // 🔊 şömine çıtırtısı, rüzgâr, müzik kısma (kafe de içeri sayılır)
  updateAudio(dt, joined && me ? me.pos : null, !(joined && me) ? 'lobby' : inBasementP(me.pos) ? 'cellar' : inLunaP(me.pos) ? 'luna' : inYardP(me.pos) ? 'yard' : 'house', fireLight.position);
  updateFireworks(dt, scene, feat.fireworks, joined && me ? me.pos : null, camera); // 🎆 havai fişek + geri sayım gösterisi
  updateLuna(dt, camera); // 🎡 lunapark yalnızca kamera oradayken çizilir ve döner
  updateEvents(dt, t); // 🎪 etkinlik efektleri (hediyelerin zıplamasından sonra: düşen hediyeler)
  // Bodrumdayken dışarının ay ışığı içeri vurmasın
  const where = !me ? 0 : inCafeP(me.pos) ? 2 : inBasementP(me.pos) ? 1 : 0, k = Math.min(1, dt * 4); // 0 ev/bahçe, 1 bodrum, 2 kafe
  moon.intensity += ([1.0, 0.05, 0.05][where] - moon.intensity) * k;
  hemi.intensity += ([0.9, 0.12, 0.35][where] - hemi.intensity) * k;
  warm.intensity += ([0.35, 0.12, 0.45][where] - warm.intensity) * k;
  for (const l of cafeLights) l.intensity += ((where === 2 ? 5 : 0) - l.intensity) * k;
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
initFood({ scene, send, CAFE, colliders }); // 🍰 kafede tatlı vitrini, ürün noktaları
initAnim({ scene, propLoads, send, remotes, getMe: () => me, isJoined: () => joined, canAct }); // 🪑 oturma, uzanma, el sallama
initSnowman({ scene, ws, send, colliders, getFeat: () => feat, canAct }); // ⛄ kardan adam
initLuna({ scene, colliders, teleport, feed, getFeat: () => feat, setYaw: v => { yaw = v; } }); // 🎡 lunapark
initEvents({ scene, camera, giftMeshes, send, feed, big, isAdmin, getMe: () => me, myId: () => myId, avOf: id => (id === myId ? me?.avatar : remotes.get(id)?.avatar) }); // 🎪 etkinlikler (admin panelindeki düğmeleri de ekler)
initRaid({ scene, camera, monster, feed, big, getMe: () => me }); // 👹 baskın: ışıklar, uyarılar (raid.js)
initQuality({ renderer, scene, camera, moon, snowGeo, SNOW_N, propLoads }); // ⚙️ kalite seviyeleri (quality.js)
initAdminX({ scene, camera, send, remotes, giftMeshes, monster, feed, isAdmin, getMe: () => me, getSnap: () => lastSnap, getFeat: () => feat, getMyId: () => myId, isJoined: () => joined }); // 👑 adminx.js (⚙️ paneli kurulduktan sonra)
tick();
function lockPointer() { if (TOUCH) return; try { renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
if (location.search.includes('debug')) window.dbg = { scene, camera, colliders, collide, groundAt, keys, refineColliders, interaction, throwSnow, balls, remotes, get me() { return me; }, get hs() { return hsState; }, get feat() { return feat; }, setPower, toggleAdmin };
