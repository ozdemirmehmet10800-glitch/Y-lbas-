// Yılbaşı Hediye Avı - çok oyunculu sunucu
// Çalıştır: node server.js   ->  http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const THREE_DIR = path.join(__dirname, 'node_modules', 'three');
const MAX_GIFTS = 9;
// Bahçe + Uzun Adam kovalaması, kartopu, saklambaç ve gizli bodrum: adminler (Berkay, Aga1) oyunda 👑 panelinden açar/kapatır.
const ADMINS = [3, 6]; // Berkay + Aga1 (Claude'un test karakteri)
const LOOK_CHAR = 6;   // 🧪 Aga1 admin panelinden Enes/Serenay/Berkay/Ahri/Lee Sin kılığına girer (karakter güncellemesi testi)
const feat = { yard: false, snow: false, hs: false, cellar: false, fireworks: false }; // sunucu açılınca hepsi kapalı
const FEAT_NAMES = { yard: '🌲 Bahçe', snow: '❄️ Kartopu', hs: '🙈 Saklambaç', cellar: '🔦 Gizli bodrum', fireworks: '🎆 Havai fişek' };
let cdUntil = 0; // 🎉 yılbaşı geri sayımı + gösterisi bitene kadar yenisi başlamaz

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.mp3': 'audio/mpeg' };

function serve(req, res) {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') url = '/index.html';
  let file;
  if (url.startsWith('/three/')) file = path.join(THREE_DIR, url.slice(7));
  else file = path.join(PUB, url);
  const root = url.startsWith('/three/') ? THREE_DIR : PUB;
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Bulunamadı'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer(serve);
const wss = new WebSocketServer({ server });

// ---------------- Dünya bölgeleri (istemcide de aynı) ----------------
// Ev: x -10..10, z -7..7. Bahçe: çitle çevrili x -18..18, z -15..15. Gizli bodrum: z 42..48 (uzakta, merdivenle gidilir)
const inHouse = p => p[0] > -10.2 && p[0] < 10.2 && p[2] > -7.2 && p[2] < 7.2;
const inBasement = p => p[2] > 38;
const inCafe = p => p[2] < -60; // ☕ kafe: uzakta kurulu, salondaki kafe kapısından ışınlanılır
const LUNA_EDGE = 60; // 🎡 lunapark.js LUNA.edge ile aynı (alan x 100..140, z -20..20; tezgâhlar SHOP_ZONES.luna)
const inLuna = p => p[0] > LUNA_EDGE; // bahçedeki duraktan otobüsle gidilir
const inYard = p => !inHouse(p) && !inBasement(p) && !inCafe(p) && !inLuna(p);
const COUNTER_Z = -77.6;          // kafe tezgâhının önü
const COFFEES = { tk: '☕ Türk kahvesi', latte: '☕ Latte', amer: '☕ Americano', salep: '🥛 Salep', cikolata: '🍫 Sıcak çikolata', limonata: '🍋 Limonata', // 🍰 bütün ürünler (public/food.js ITEMS)
  baklava: '🍯 Baklava', lokum: '🍬 Lokum', kurabiye: '🍪 Zencefilli kurabiye', pasta: '🍰 Yılbaşı pastası', pamuk: '🍭 Pamuk şeker', elma: '🍎 Elma şekeri' };
const SHOP_ZONES = { // 🍰 ürün alınabilen yerler: her bölge tek satır (çardak standı, lunapark stantları buraya eklenir)
  cafe: p => inCafe(p) && (Math.abs(p[2] - COUNTER_Z) < 1.6 || p[0] > 3.5),
  gazebo: p => feat.yard && p[0] > -24.7 && p[0] < -22.5 && Math.abs(p[2]) < 2.4, // 🔥 çardak standının önündeki şerit (tezgâh x -25.4..-24.6, z ±2; müşteri doğuda, ateş -22)
  luna: p => inLuna(p) && Math.abs(p[0] - 114) < 2.6 && Math.abs(Math.abs(p[2]) - 6.2) < 1.3, // 🎡 lunapark tatlı / içecek tezgâhlarının önü
};
const SIPS = 3;                   // bir kahve 3 yudum
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const INSIDE_RESPAWN = [-1.5, 0, -2.5];   // canavar yakalayınca buraya döner
const SEEKER_START = [-5.5, 0, -2.2];     // saklambaçta ebe burada sayar
const CELLAR_EXIT = [8.6, 0, -4.3];       // bodrum kapanırsa içindekiler mutfağa çıkar

// Hediyelerin çıkabileceği noktalar (ev içi + bahçe)
const SPAWNS = [
  [-1.5, -5.8], [-8.5, 2], [-4, 5.8], [0.8, 4], [-1, -1.5], [-6.5, 1.2], [0.8, -3.5], [-8.8, 6],
  [4, -5.5], [8.5, -5.5], [6, -1], [3.5, -1.5], [9, -2.5],
  [4, 2], [8.5, 1.5], [3.5, 5.8], [6, 5.8], [3.4, 3.2],
];
// bahçe (canavarın dolaştığı yer!): sadece bahçe açıkken
const YARD_SPAWNS = [[-14.5, 12], [14.5, -12], [15.5, 6.5], [-15.5, -7], [3, 12.5], [7.5, -12], [-8, -12.5], [16.5, -2], [-3, -12.5], [-15.5, 0.5],
  [-27.5, 10], [-27, -11], [27.5, 2], [20, 11], [-14.5, -13.5], [28, -13]]; // 🌳 genişleyen bahçe (B2 planı, çit x ±30)
const SECRET_SPOT = [2.6, 46.6]; // bodrumdaki gizli hediye
const CHAR_NAMES = { 1: 'Enes', 2: 'Serenay', 3: 'Berkay', 4: 'Ahri', 5: 'Lee Sin', 6: 'Aga1', 7: 'Aga2', 8: 'Aga3' };
// 🧪 Claude'un test karakterleri: güncellemeler Enes/Serenay/Berkay yerine bunlarla denenir
const TEST_CHARS = [6, 7, 8];
const START_POS = { 1: [-3, 0, 1], 2: [-3, 0, -1], 3: [-1.5, 0, 0], 6: [-5.5, 0, -0.8], 7: [-5.5, 0, 0.4], 8: [-6.2, 0, -0.2] };
const FORM_OF = { 1: 5, 2: 4 }; // Enes -> Lee Sin, Serenay -> Ahri
const COLORS = [0xd62828, 0x2a9d8f, 0x3a86ff, 0x8338ec, 0xff006e, 0xf77f00];

// Saklambaç: saklanma yerleri (istemciye 'hello' ile gönderilir)
const HIDE_SPOTS = [
  { n: 'yatağın altı', x: 8.5, z: 5.6 },
  { n: 'şifonyerin içi', x: 2.6, z: 5.4 },
  { n: 'mutfak dolabı', x: 5.5, z: -6.5 },
  { n: 'salon perdesinin arkası', x: -9.6, z: 0 },
  { n: 'salon perdesinin arkası', x: -6, z: 6.6 },
  { n: 'mutfak perdesinin arkası', x: 9.6, z: -3 },
  { n: 'yatak odası perdesinin arkası', x: 9.6, z: 3.5 },
  { n: 'yatak odası perdesinin arkası', x: 6, z: 6.6 },
  { n: 'kanepenin arkası', x: -3, z: 4.1 },
  { n: 'yılbaşı ağacının arkası', x: -8.9, z: -6.0 },
  { n: 'kardan adamın arkası', x: -14, z: 3, a: 'yard' },
  { n: 'çalılığın içi', x: 16, z: 2.5, a: 'yard' },
  { n: 'bodrumdaki fıçıların arkası', x: -3, z: 47.2, a: 'cellar' },
];
const HS_COUNT = 15000; // ebenin sayma süresi (ms)

let players = new Map(); // id -> player
let gifts = [];
let nextId = 1, nextGift = 1;
let secretAt = 0;        // gizli hediye bu zamandan sonra yeniden çıkar
let hs = null;           // saklambaç durumu
let nextSeeker = null;   // bir önceki saklambaçta ilk bulunan
let balls = [], nextBall = 1;

// Kılığa girmiş test karakteri "Aga1 (Enes)" diye görünür, gerçek Enes'le karışmasın
const displayName = p => (p.form ? (TEST_CHARS.includes(p.char) ? `${p.name} (${CHAR_NAMES[p.form]})` : CHAR_NAMES[p.form]) : p.name);
const joinedPlayers = () => [...players.values()].filter(p => p.joined);

function spawnGift(pool = feat.yard ? [...SPAWNS, ...YARD_SPAWNS] : SPAWNS) {
  const free = pool.filter(s => !gifts.some(g => Math.hypot(g.p[0] - s[0], g.p[2] - s[1]) < 1));
  const s = free[Math.floor(Math.random() * free.length)] || pool[0];
  const gold = Math.random() < 0.15;
  gifts.push({ id: nextGift++, p: [s[0] + (Math.random() - .5) * .6, 0, s[1] + (Math.random() - .5) * .6],
    color: gold ? 0xffd700 : COLORS[Math.floor(Math.random() * COLORS.length)], gold, value: gold ? 3 : 1 });
}
function topUpGifts() { while (gifts.filter(g => !g.secret).length < MAX_GIFTS) spawnGift(); }
function secretCheck(now) {
  if (now < secretAt || !joinedPlayers().length) return;
  if (gifts.some(g => g.secret) || [...players.values()].some(p => p.carry?.secret)) return;
  gifts.push({ id: nextGift++, p: [SECRET_SPOT[0], 0, SECRET_SPOT[1]], color: 0x9b5de5, gold: true, value: 5, secret: true });
}
function dropGift(o, lockMs = 0) { // lockMs: düşüren bu süre boyunca geri alamaz (sersemlik / kartopu), başkaları alabilir
  if (!o.carry) return;
  const g = o.carry; o.carry = null;
  gifts.push({ ...g, p: [o.p[0] + (Math.random() - .5), 0, o.p[2] + (Math.random() - .5)], lock: lockMs ? { id: o.id, until: Date.now() + lockMs } : null });
}

function broadcast(msg) {
  const s = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1) c.send(s);
}
function tp(p, pos, fade) { p.p = pos.slice(); if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ t: 'tp', p: pos, fade: !!fade })); }

function snapshot() {
  const now = Date.now();
  return { t: 'snap', hasChar3: true, now, feat, // now: 🎡 dönme dolap herkeste aynı açıda dönsün (lunapark.js lunaClock)
    players: joinedPlayers().map(p => ({ id: p.id, name: p.name, char: p.char,
      p: p.p, r: p.r, anim: p.anim, carry: p.carry ? p.carry.color : null, carryGold: p.carry ? p.carry.gold : false,
      score: p.score, form: p.form || 0, hidden: p.hidden, cup: p.cup || null, sips: p.sips || 0, pose: p.pose || null })),
    gifts: gifts.map(g => ({ id: g.id, p: g.p, color: g.color, gold: g.gold, secret: !!g.secret })),
    monster: { p: [+monster.x.toFixed(2), 0, +monster.z.toFixed(2)], r: +monster.r.toFixed(2), anim: monster.anim },
    hs: hs && { seeker: hs.seeker, phase: hs.phase, left: Math.max(0, Math.ceil((hs.countEnd - now) / 1000)), found: hs.found } };
}

// ---------------- Saklambaç ----------------
function startHs(by) {
  if (hs) return;
  const js = joinedPlayers().filter(p => !p.away); // 🔌 bağlantısı kopan oyuna alınmaz
  if (js.length < 2) { by.ws.send(JSON.stringify({ t: 'fx', kind: 'msg', text: 'Saklambaç için en az 2 oyuncu lazım.' })); return; }
  const seeker = js.find(p => p.id === nextSeeker) || js[Math.floor(Math.random() * js.length)];
  hs = { seeker: seeker.id, phase: 'count', countEnd: Date.now() + HS_COUNT, found: [] };
  for (const p of js) p.hidden = -1;
  tp(seeker, SEEKER_START, true);
  broadcast({ t: 'fx', kind: 'hs', text: `🙈 Saklambaç başladı! Ebe: ${displayName(seeker)}. ${HS_COUNT / 1000} saniye içinde saklanın!` });
}
// 👑 Admin bir özelliği açar/kapatır
function setFeature(k, on, by) {
  if (feat[k] === on) return;
  feat[k] = on;
  const js = joinedPlayers();
  if (k === 'yard') {
    if (on) { // birkaç hediye hemen bahçeye çıksın
      for (let i = 0; i < 3; i++) { const j = gifts.findIndex(g => !g.secret); if (j >= 0) gifts.splice(j, 1); spawnGift(YARD_SPAWNS); }
    } else { // bahçedekiler eve döner, bahçedeki hediyeler eve taşınır
      for (const p of js) if (inYard(p.p)) { p.hidden = -1; tp(p, INSIDE_RESPAWN, true); }
      gifts = gifts.filter(g => g.secret || !inYard(g.p)); balls = [];
      monster.chase = null; backToPath(); topUpGifts();
    }
  }
  if (k === 'snow' && !on) balls = [];
  if (k === 'hs' && !on && hs) endHs('🙈 Saklambaç kapatıldı.');
  if (k === 'cellar') {
    if (on) secretAt = 0;
    else {
      gifts = gifts.filter(g => !g.secret);
      for (const p of js) if (inBasement(p.p)) { p.hidden = -1; tp(p, CELLAR_EXIT, true); }
    }
  }
  broadcast({ t: 'fx', kind: 'feat', k, on, text: `👑 ${displayName(by)}: ${FEAT_NAMES[k]} ${on ? 'açıldı' : 'kapandı'}` });
}
function endHs(text, next) {
  hs = null; nextSeeker = next ?? null;
  for (const p of players.values()) p.hidden = -1;
  broadcast({ t: 'fx', kind: 'hs', text, end: true });
}
function hsStep(now) {
  if (!hs) return;
  const seeker = players.get(hs.seeker);
  if (!seeker || !seeker.joined) return endHs('Ebe oyundan çıktı, saklambaç bitti.');
  if (hs.phase === 'count') {
    if (now >= hs.countEnd) { hs.phase = 'seek'; broadcast({ t: 'fx', kind: 'hs', seek: true, text: `👀 ${displayName(seeker)} aramaya başladı!` }); } // seek: istemcide "sobe!" sesi
    return;
  }
  const hiders = joinedPlayers().filter(p => p !== seeker && !p.away); // 🔌 bağlantısı kopan turu kilitlemez
  if (!hiders.length) return endHs('Saklanacak kimse kalmadı, saklambaç bitti.');
  for (const h of hiders) {
    if (hs.found.includes(h.id)) continue;
    if (dist2(h.p, seeker.p) < (h.hidden >= 0 ? 1.8 : 1.3)) {
      hs.found.push(h.id); h.hidden = -1;
      broadcast({ t: 'fx', kind: 'found', id: h.id, text: `👀 Bulundu: ${displayName(h)}` });
    }
  }
  if (hiders.every(h => hs.found.includes(h.id))) {
    const first = players.get(hs.found[0]);
    endHs(`🎉 Herkes bulundu! Sıradaki ebe: ${first ? displayName(first) : '?'}`, hs.found[0]);
  }
}

// ---------------- 🔌 Yeniden bağlanma (istemci: public/net.js) ----------------
// Bağlantısı kopan oyuncunun yeri GRACE kadar tutulur (karakterini başkası alamaz); jetonuyla gelen yeni bağlantı aynı oyuncuya geçer.
// Tamamen ayrılanın puanı PARK_MS boyunca saklanır. Sunucu yeniden başladıysa (Render'da yeni sürüm) bellek boştur: istemci son bildiği
// durumu getirir, sunucu ilk RESTORE_WINDOW içinde makul sınırlarla kabul eder (puan 0..MAX_SCORE tamsayı, yer dünya içinde, kılık karaktere uygun).
// Puan için tanık kontrolü: her istemci son gördüğü skor tablosunu da getirir; başkalarının tablosunda daha düşük görünen puan o değere iner.
const crypto = require('crypto');
const GRACE = 60000, PARK_MS = 30 * 60000, RESTORE_WINDOW = 5 * 60000, MAX_SCORE = 2000;
const CD_SHOW = 11000; // 🎉 geri sayım bittikten sonraki gösteri süresi (countdown dalındaki cdUntil = now + 10000 + 11000)
const BOOT = Date.now(), BOOT_ID = crypto.randomBytes(3).toString('hex'); // jetonun başı: hangi sunucu açılışında verildiği
const VER = (() => { // istemci dosyalarının özeti; değişince açık sekmelere "yeni sürüm var" denir
  const h = crypto.createHash('sha1');
  try { for (const f of fs.readdirSync(PUB).filter(f => /\.(js|html|css)$/.test(f)).sort()) h.update(f).update(fs.readFileSync(path.join(PUB, f))); } catch {}
  return h.digest('hex').slice(0, 10);
})();
const parked = new Map(); // jeton -> ayrılan oyuncunun son durumu
const witness = {};       // karakter -> başka istemcilerin skor tablosunda görülen en yüksek puan (yeniden başlatmadan sonra)
let featRestored = false;
const newToken = () => BOOT_ID + crypto.randomBytes(9).toString('hex');
const okForm = (c, f) => f === 0 || f === FORM_OF[c] || (c === LOOK_CHAR && [1, 2, 3, 4, 5].includes(f));
const okPos = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && Math.abs(p[0]) < 200 && Math.abs(p[2]) < 200 && p[1] > -10 && p[1] < 40;
const okScore = s => Number.isInteger(s) && s >= 0 && s <= MAX_SCORE;
function okPose(q) { // 'pose' dalındaki doğrulamanın aynısı (h 0..40: dönme dolap kabini; s: hareketli koltuk)
  const k = q && ['sit', 'lie', 'floor'].includes(q.k) ? q.k : null, h = Number(q?.h);
  const r = k ? { k, h: Number.isFinite(h) ? Math.min(Math.max(h, 0), 40) : 0 } : null;
  if (r && typeof q.s === 'string' && /^[\w-]{1,32}$/.test(q.s)) r.s = q.s;
  return r;
}
function catchUp(ws) { // 🎉 geri sayım sürerken giren / geri dönen de kalan süreyi görsün
  const left = cdUntil - CD_SHOW - Date.now();
  if (left > 300) ws.send(JSON.stringify({ t: 'fx', kind: 'countdown', ms: left, text: '🎉 Yılbaşı geri sayımı sürüyor!' }));
  ws.send(smState()); // ⛄ kardan adamın şu anki hâli
}
function noteWitness(from, board) { // from: tabloyu getiren karakter (kendi puanına tanık olamaz)
  if (!board || typeof board !== 'object') return;
  for (const [k, v] of Object.entries(board)) {
    const c = Number(k);
    if (c === from || !CHAR_NAMES[c] || !okScore(v)) continue;
    witness[c] = Math.max(witness[c] ?? 0, v);
  }
  for (const p of joinedPlayers()) { // geri getirilen puan tanıklardan yüksekse indir (sonradan kazandığı korunur)
    const w = witness[p.char];
    if (p.claimed != null && w != null && p.claimed > w) { p.score = Math.max(0, p.score - (p.claimed - w)); p.claimed = w; }
  }
}
function goAway(p) { // bağlantı koptu: yeri GRACE kadar tutulur
  p.away = Date.now(); p.anim = 'idle'; p.pose = null; // 🪑 oturduğu yer boşalır (geri dönünce istemci pozunu yeniden bildirir)
  if (hs && hs.seeker === p.id) endHs('🙈 Ebenin bağlantısı koptu, saklambaç bitti.');
  else if (hs && p.hidden >= 0) p.hidden = -1; // saklanırken kopan turu kilitlemesin (hsStep kopanları saymaz)
  p.leaveT = setTimeout(() => dropPlayer(p), GRACE);
}
function dropPlayer(p) { // oyuncu gerçekten ayrıldı
  clearTimeout(p.leaveT);
  if (players.get(p.id) !== p) return;
  if (p.carry) gifts.push({ ...p.carry, p: p.p.slice() });
  players.delete(p.id);
  if (p.joined) {
    broadcast({ t: 'fx', kind: 'msg', text: `${p.name} ayrıldı.` });
    const now = Date.now();
    for (const [k, v] of parked) if (now - v.at > PARK_MS) parked.delete(k);
    if (p.token) parked.set(p.token, { char: p.char, score: p.score, form: p.form, p: p.p.slice(), at: now });
  }
  if (!joinedPlayers().length) { gifts = []; balls = []; hs = null; }
}
function leaveGame(p) { // 🚪 "Lobiye dön": karakteri hemen bırak, puanı saklama
  if (!p.joined) return;
  p.token = null; dropPlayer(p); p.joined = false;
}
function resume(tmp, ws, m) { // yeniden bağlanan istemci; dönen oyuncu bu bağlantının `me`si olur
  const c = Number(m.char), tok = /^[0-9a-f]{6,40}$/.test(m.token) ? m.token : '';
  const fail = (msg, busy) => (ws.send(JSON.stringify({ t: 'resume_fail', msg, busy: !!busy })), tmp);
  if (tmp.joined || !tok || ![1, 2, 3, ...TEST_CHARS].includes(c)) return fail('Oyuna geri dönülemedi.');
  const js = joinedPlayers();
  let me = js.find(p => p.token === tok), restored = false;
  if (me && me.char !== c) return fail('Oyuna geri dönülemedi.'); // jeton başka karakterin
  if (me) { // kısa kopma: aynı sunucu, yeri tutuluyordu
    if (!me.away && m.reload) return fail('Bu karakter başka bir sekmede açık.', true);
    clearTimeout(me.leaveT); me.away = 0;
    if (me.ws !== ws && me.ws.readyState <= 1) { try { me.ws.send(JSON.stringify({ t: 'kicked' })); me.ws.close(); } catch {} }
    me.ws = ws; players.delete(tmp.id); restored = true;
  } else {
    if (js.some(p => p.char === c)) return fail('Karakterin bu arada başka bir oyuncuya geçti.');
    me = tmp;
    me.name = CHAR_NAMES[c]; me.char = c; me.form = 0; me.hidden = -1; me.joined = true; me.token = tok;
    me.p = START_POS[c].slice();
    const park = parked.get(tok);
    if (park && park.char === c) { // aynı sunucudan ayrılmıştı: sunucunun kendi kaydı
      parked.delete(tok); me.score = park.score; me.form = park.form; me.p = park.p; restored = true;
    } else if (!tok.startsWith(BOOT_ID) && Date.now() - BOOT < RESTORE_WINDOW) { // sunucu yeniden başladı: istemcinin getirdiği durum
      const s = Number(m.score), f = Number(m.form);
      if (okScore(s) && s > 0) { me.score = me.claimed = s; restored = true; }
      if (okPos(m.p)) { me.p = m.p.map(Number); restored = true; }
      if (restored && okForm(c, f)) me.form = f;
      if (restored && Object.prototype.hasOwnProperty.call(COFFEES, m.cup) && Number.isInteger(m.sips) && m.sips >= 0 && m.sips < SIPS) { me.cup = m.cup; me.sips = m.sips; } // ☕ elindeki kahve
      noteWitness(c, m.board);
      if (restored && !featRestored && ADMINS.includes(c) && m.feat && typeof m.feat === 'object') { // adminin açtığı özellikler (yalnızca bir adminden, bir kez)
        featRestored = true;
        broadcast({ t: 'fx', kind: 'msg', text: '🔌 Sunucu yeniden başladı, oyun kaldığı yerden sürüyor.' });
        for (const k of Object.keys(feat)) if (m.feat[k] === true) setFeature(k, true, { name: 'Sunucu', form: 0 });
      }
    }
    topUpGifts();
    if (!restored) broadcast({ t: 'fx', kind: 'msg', text: `${me.name} eve geldi! 🎄` });
  }
  if (restored && me.hidden < 0) me.pose = okPose(m.pose); // 🪑 oturuyorduysa oturmaya devam (istemcideki poz ile aynı)
  if (inLuna(me.p) && me.p[1] > 0.5 && !me.pose) me.p = [me.p[0], 0, me.p[2]]; // 🎡 dönme dolapta yenileyen/kopan, kabine dönemiyorsa havada kalmaz: aynı yerde yere iner (ağaç ev bahçede, etkilenmez)
  ws.send(JSON.stringify({ t: 'resumed', id: me.id, char: me.char, p: me.p, token: me.token, spots: HIDE_SPOTS, restored, feat })); // feat: ilk snapshot'tan önce bahçe açık mı bilinsin
  catchUp(ws); ws.send(JSON.stringify({ t: 'smc', n: me.snow || 0 })); // ⛄ elindeki kar
  return me;
}
// 🛡️ Uzun Adam için güvenli bölgeler (çardağın altı, ağaç ev): içindekini görmez, kovalamaz, yakalamaz. [x1, z1, x2, z2] (B2'nin planıyla dolacak)
const SAFE_ZONES = [[-25.6, -3.1, -18.4, 3.1], [20.6, -9.6, 25.4, -0.8]]; // çardak, ağaç ev (merdiven dahil) — kaynak: B2 public/yard2.js ZONES.pergola / ZONES.treeHouse
const inSafe = p => SAFE_ZONES.some(([x1, z1, x2, z2]) => p[0] > x1 && p[0] < x2 && p[2] > z1 && p[2] < z2);

// ---------------- ⛄ Kardan adam (istemci: public/snowman.js) ----------------
// Bahçedeki kar yığınlarından E ile kar toplanır (elde en çok SM_HOLD), yapım noktasında kardan adama eklenir.
// Aşamalar: alt top, gövde, baş (kar ister), sonra göz/burun, atkı, şapka (yalnızca E). Herkes aynı kardan adamı görür, birlikte yapılır.
// Tamamlanınca yapan herkese SM_PRIZE puan; SM_STAY kadar durur, sonra erir ve yenisi yapılabilir. Sunucu yeniden başlarsa sıfırdan başlar.
const SM_POS = [-0.5, -12.8];                                // yapım noktası (arka bahçe, boş alan)
const SM_PILES = [[-13, 12.5], [13.5, -12.8], [-24, 10.5]];   // kar yığınları (bahçenin boş köşeleri)
const SM_STAGES = [{ n: 'alt top', need: 4 }, { n: 'gövde', need: 3 }, { n: 'baş', need: 2 },
  { n: 'gözler ve havuç burun', need: 0 }, { n: 'atkı', need: 0 }, { n: 'şapka', need: 0 }];
const SM_HOLD = 5, SM_PRIZE = 2, SM_STAY = 120000;
let sm = { st: 0, prog: 0, by: new Map(), doneAt: 0 }; // by: oyuncu id -> ad
const smState = () => JSON.stringify({ t: 'sm', st: sm.st, prog: sm.prog, need: SM_STAGES[sm.st]?.need ?? 0,
  n: SM_STAGES[sm.st]?.n || '', done: sm.st >= SM_STAGES.length, pos: SM_POS, piles: SM_PILES, hold: SM_HOLD });
function smMelt() { sm = { st: 0, prog: 0, by: new Map(), doneAt: 0 }; broadcast({ t: 'fx', kind: 'msg', text: '⛄ Kardan adam eridi. Yenisini yapabilirsiniz!' }); broadcast(JSON.parse(smState())); }
function snowMsg(me, m, now) {
  if (!feat.yard || me.hidden >= 0 || !inYard(me.p) || now - (me.lastSm || 0) < 450) return;
  me.lastSm = now;
  const smc = () => me.ws.readyState === 1 && me.ws.send(JSON.stringify({ t: 'smc', n: me.snow || 0 }));
  if (m.t === 'sm_take') { // kar yığınından bir avuç
    if ((me.snow || 0) >= SM_HOLD || !SM_PILES.some(([x, z]) => Math.hypot(me.p[0] - x, me.p[2] - z) < 1.8)) return;
    me.snow = (me.snow || 0) + 1; return smc();
  }
  // sm_add: yapım noktasında ekle / süsle
  if (sm.st >= SM_STAGES.length || Math.hypot(me.p[0] - SM_POS[0], me.p[2] - SM_POS[1]) > 2) return;
  const s = SM_STAGES[sm.st];
  if (s.need) {
    if (!me.snow) return;
    const use = Math.min(me.snow, s.need - sm.prog);
    me.snow -= use; sm.prog += use; smc();
    if (sm.prog < s.need) { sm.by.set(me.id, me.name); return broadcast(JSON.parse(smState())); }
  }
  sm.by.set(me.id, me.name); sm.st++; sm.prog = 0;
  if (sm.st < SM_STAGES.length) {
    broadcast({ t: 'fx', kind: 'msg', text: `⛄ ${displayName(me)}: ${s.n} tamam!` });
  } else { // bitti: ödül
    sm.doneAt = now;
    const names = [];
    for (const id of sm.by.keys()) { const p = players.get(id); if (p && p.joined) { p.score += SM_PRIZE; names.push(displayName(p)); } }
    broadcast({ t: 'fx', kind: 'msg', text: `⛄ Kardan adam tamamlandı! Yapanlar: ${names.join(', ')} (+${SM_PRIZE} 🎁)` });
    setTimeout(smMelt, SM_STAY);
  }
  broadcast(JSON.parse(smState()));
}
function heldFor(ws, m) { // lobideki sekme: bu tarayıcının jetonlarıyla tutulan (bağlantısı kopmuş) oyuncular lobide boş görünsün
  const toks = Array.isArray(m.tokens) ? m.tokens.slice(0, 10) : [];
  ws.send(JSON.stringify({ t: 'held', ids: joinedPlayers().filter(p => p.away && toks.includes(p.token)).map(p => p.id) }));
}
setInterval(() => { // yarı açık kalmış bağlantıları bul (ping'e yanıt vermeyen kapatılır, yeri GRACE kadar tutulur)
  for (const c of wss.clients) { if (c.alive === false) { c.terminate(); continue; } c.alive = false; c.ping(); }
}, 15000);

wss.on('connection', ws => {
  let me = { id: nextId++, ws, joined: false, name: '', char: 0, p: [-4, 0, 0], r: 0, anim: 'idle', carry: null, score: 0,
    lastSpecial: 0, lastChat: 0, form: 0, lastForm: 0, hidden: -1, lastSnow: 0, lastHs: 0 };
  players.set(me.id, me);
  ws.alive = true; ws.on('pong', () => (ws.alive = true));
  ws.send(JSON.stringify({ t: 'hello', id: me.id, spots: HIDE_SPOTS, ver: VER }));

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const now = Date.now();
    if (me.ws !== ws) return; // bu oyuncu yeni bir bağlantıya geçti
    if (m.t === 'resume') { me = resume(me, ws, m); return; } // 🔌
    if (m.t === 'held') return heldFor(ws, m);
    if (m.t === 'leave') return leaveGame(me); // 🚪 Lobiye dön
    if (m.t === 'join') {
      const c = Number(m.char);
      if (![1, 2, 3, ...TEST_CHARS].includes(c)) return; // Ahri (4) ve Lee Sin (5) seçilmez, dönüşümle gelir
      if ([...players.values()].some(p => p.joined && p.char === c && p !== me))
        return ws.send(JSON.stringify({ t: 'error', msg: 'Bu karakteri başka bir oyuncu seçti!' }));
      me.name = CHAR_NAMES[c]; me.char = c; me.form = 0; me.hidden = -1; me.joined = true;
      me.p = START_POS[c].slice();
      ws.send(JSON.stringify({ t: 'joined', char: c, p: me.p, feat, token: (me.token = newToken()) })); catchUp(ws); // 🔌 jeton: yeniden bağlanınca aynı oyuncuya dönmek için; 🎉 süren geri sayım
      topUpGifts();
      broadcast({ t: 'fx', kind: 'msg', text: `${me.name} eve geldi! 🎄` });
    } else if (!me.joined) return;
    else if (m.t === 'sm_take' || m.t === 'sm_add') snowMsg(me, m, now); // ⛄ kar topla / kardan adama ekle
    else if ((m.t === 'snow' && !(feat.snow && feat.yard)) || (['hs_start', 'hide'].includes(m.t) && !feat.hs)) return; // kapalı özellikler
    else if (m.t === 'state') {
      if (me.hidden >= 0) return; // saklanan oyuncu yerinden kıpırdamaz
      if (Array.isArray(m.p) && m.p.length === 3 && m.p.every(Number.isFinite)) me.p = m.p.map(Number);
      me.r = Number(m.r) || 0; me.anim = String(m.anim || 'idle').slice(0, 10);
    } else if (m.t === 'pickup' && !me.carry && !hs) {
      const i = gifts.findIndex(g => g.id === m.id);
      if (i >= 0 && gifts[i].lock && gifts[i].lock.id === me.id && now < gifts[i].lock.until) return; // sersemleyen düşürdüğünü hemen geri alamaz
      if (i >= 0 && Math.hypot(gifts[i].p[0] - me.p[0], gifts[i].p[2] - me.p[2]) < 2) {
        me.carry = gifts[i]; gifts.splice(i, 1);
        if (me.carry.secret) { secretAt = now + 45000; broadcast({ t: 'fx', kind: 'msg', text: `💎 ${displayName(me)} gizli hediyeyi buldu!` }); }
        ws.send(JSON.stringify({ t: 'fx', kind: 'pickup' }));
      }
    } else if (m.t === 'deliver' && me.carry && !hs) {
      if (Math.hypot(me.p[0] - TREE[0], me.p[2] - TREE[1]) < 2.8) {
        const g = me.carry;
        me.score += g.value;
        broadcast({ t: 'fx', kind: 'deliver', id: me.id, value: g.value, text: `${displayName(me)} +${g.value} ${g.secret ? '💎' : '🎁'}` });
        me.carry = null;
        if (!g.secret) spawnGift();
      }
    } else if (m.t === 'chat') {
      const text = String(m.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120);
      if (!text || now - me.lastChat < 700) return;
      me.lastChat = now;
      broadcast({ t: 'chat', id: me.id, name: displayName(me), char: me.form || me.char, text });
    } else if (m.t === 'transform') {
      // Enes Lee Sin'e, Serenay Ahri'ye istediği zaman dönüşür / geri döner
      if (!FORM_OF[me.char] || now - me.lastForm < 800) return;
      me.lastForm = now;
      me.form = me.form ? 0 : FORM_OF[me.char];
      broadcast({ t: 'fx', kind: 'transform', id: me.id, name: me.name, char: me.char, form: me.form });
    } else if (m.t === 'look') {
      // 🧪 Aga1 kılık değiştirir (0 = kendi hâli). Lobideki Enes/Serenay/Berkay yerleri boş kalır.
      const f = Number(m.form);
      if (me.char !== LOOK_CHAR || ![0, 1, 2, 3, 4, 5].includes(f) || f === me.form || now - me.lastForm < 400) return;
      me.lastForm = now; me.form = f;
      broadcast({ t: 'fx', kind: 'transform', test: true, id: me.id, name: me.name, char: me.char, form: me.form });
    } else if (m.t === 'pose') {
      // 🪑 oturma / yatağa uzanma / yere oturma: başkaları da görsün
      const k = ['sit', 'lie', 'floor'].includes(m.k) ? m.k : null, h = Number(m.h);
      me.pose = k && me.hidden < 0 ? { k, h: Number.isFinite(h) ? Math.min(Math.max(h, 0), 40) : 0 } : null;
      if (me.pose && typeof m.s === 'string' && /^[\w-]{1,32}$/.test(m.s)) me.pose.s = m.s; // hareketli koltuk (dönme dolap kabini)
    } else if (m.t === 'emote') {
      // 👋 el sallama
      if (m.e !== 'wave' || me.hidden >= 0 || now - (me.lastEmote || 0) < 2000) return;
      me.lastEmote = now;
      broadcast({ t: 'fx', kind: 'emote', id: me.id, e: 'wave' });
    } else if (m.t === 'coffee') {
      // ☕ kafede tezgâhtan kahve al
      const zone = Object.prototype.hasOwnProperty.call(SHOP_ZONES, m.zone || 'cafe') ? SHOP_ZONES[m.zone || 'cafe'] : null;
      if (!Object.prototype.hasOwnProperty.call(COFFEES, m.k) || me.cup || me.hidden >= 0 || !zone || !zone(me.p)) return;
      me.cup = m.k; me.sips = 0;
      broadcast({ t: 'fx', kind: 'coffee', id: me.id, k: m.k, text: `${displayName(me)} ${COFFEES[m.k]} aldı` });
    } else if (m.t === 'sip') {
      // bir yudum: herkes içme hareketini görür; 3. yudumda bardak biter
      if (!me.cup || me.hidden >= 0 || now - (me.lastSip || 0) < 2000) return;
      me.lastSip = now; me.sips = (me.sips || 0) + 1;
      const last = me.sips >= SIPS;
      broadcast({ t: 'fx', kind: 'sip', id: me.id, last });
      if (last) { me.cup = null; me.sips = 0; }
    } else if (m.t === 'special') {
      if (now - me.lastSpecial < 4000 || me.hidden >= 0) return;
      me.lastSpecial = now;
      broadcast({ t: 'fx', kind: 'special', id: me.id });
      for (const o of players.values()) {
        if (o === me || !o.joined || o.hidden >= 0) continue;
        if (dist2(o.p, me.p) < 2.3) {
          dropGift(o, 2500); // istemcide sersemlik 1,2 sn + ~1,3 sn
          broadcast({ t: 'fx', kind: 'stun', id: o.id, by: me.id });
        }
      }
    } else if (m.t === 'feature') {
      // 👑 sadece adminler (Berkay, Aga1) özellikleri açıp kapatabilir
      if (!ADMINS.includes(me.char) || !Object.prototype.hasOwnProperty.call(feat, m.k) || now - (me.lastFeat || 0) < 250) return;
      me.lastFeat = now;
      setFeature(m.k, !!m.on, me);
    } else if (m.t === 'countdown') {
      // 🎉 admin herkes için 10 sn'lik yılbaşı geri sayımını başlatır (istemcide fireworks.js)
      if (!ADMINS.includes(me.char) || now < cdUntil) return;
      cdUntil = now + 10000 + 11000;
      broadcast({ t: 'fx', kind: 'countdown', ms: 10000, text: `👑 ${displayName(me)} yılbaşı geri sayımını başlattı! 🎉` });
    } else if (m.t === 'snow') {
      // kartopu: sadece bahçede, saniyede ~1 tane
      if (!inYard(me.p) || me.hidden >= 0 || now - me.lastSnow < 700) return;
      if (!Array.isArray(m.p) || !Array.isArray(m.v) || m.p.length !== 3 || m.v.length !== 3) return;
      const p = m.p.map(Number), v = m.v.map(Number);
      if (![...p, ...v].every(Number.isFinite) || dist2(p, me.p) > 2 || Math.hypot(...v) > 22) return;
      me.lastSnow = now;
      const b = { id: nextBall++, owner: me.id, p, v, t: 0 };
      balls.push(b);
      broadcast({ t: 'fx', kind: 'snow', id: me.id, bid: b.id, cid: m.cid, p, v });
    } else if (m.t === 'hs_start') {
      if (now - me.lastHs < 1000) return; me.lastHs = now;
      startHs(me);
    } else if (m.t === 'hs_stop') {
      if (!hs || now - me.lastHs < 1000) return; me.lastHs = now;
      endHs(`${displayName(me)} saklambacı bitirdi.`);
    } else if (m.t === 'hide') {
      const s = HIDE_SPOTS[m.i];
      if (!hs || !s || me.id === hs.seeker || hs.found.includes(me.id) || me.hidden >= 0) return;
      if ((s.a && !feat[s.a]) || dist2(me.p, [s.x, 0, s.z]) > 2.2) return;
      dropGift(me);
      me.hidden = m.i; tp(me, [s.x, 0, s.z]);
    } else if (m.t === 'unhide') {
      me.hidden = -1;
    }
  });
  ws.on('close', () => {
    if (me.ws !== ws) return; // oyuncu yeni bir bağlantıya geçti
    if (!me.joined) return dropPlayer(me);
    goAway(me); // 🔌 yeri GRACE kadar tutulur; jetonuyla geri gelmezse ayrılır
  });
});

const TREE = [-7.5, -4.5]; // ağacın x,z konumu (istemcide de aynı)

// ---------------- Kartopları (sunucuda uçar, isabeti sunucu belirler) ----------------
function ballsStep(dt) {
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    b.v[1] -= 9.8 * dt; b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt; b.t += dt;
    if (b.p[1] <= 0 || b.t > 4 || inHouse(b.p) || Math.abs(b.p[0]) > 31 || Math.abs(b.p[2]) > 16) { balls.splice(i, 1); continue; }
    for (const o of players.values()) {
      if (!o.joined || o.id === b.owner || o.hidden >= 0) continue;
      const dy = b.p[1] - (o.p[1] || 0);
      if (Math.abs(b.p[0] - o.p[0]) < 0.5 && Math.abs(b.p[2] - o.p[2]) < 0.5 && dy > 0.1 && dy < 1.95) {
        dropGift(o, 3200); // istemcide kartopu yavaşlığı 2 sn + ~1,2 sn
        balls.splice(i, 1);
        broadcast({ t: 'fx', kind: 'snowhit', id: o.id, by: b.owner, bid: b.id, p: b.p.map(v => +v.toFixed(2)) });
        break;
      }
    }
  }
}

// ---------------- Canavar (Uzun Adam): bahçede dolaşır, pencereden bakar, bahçedekileri kovalar ----------------
// Canavar evin 2,5 m dışındaki dikdörtgen yolda yürür. w: pencere/kapı -> [bakma noktası x, z, yüz yönü]
const PATH = [
  { x: -12.5, z: -9.5 },
  { x: 0, z: -9.5, w: [0, -7.9, 0] }, { x: 7, z: -9.5, w: [7, -7.9, 0] },
  { x: 12.5, z: -9.5 },
  { x: 12.5, z: -3, w: [10.9, -3, -Math.PI / 2] }, { x: 12.5, z: 3.5, w: [10.9, 3.5, -Math.PI / 2] },
  { x: 12.5, z: 9.5 },
  { x: 6, z: 9.5, w: [6, 7.9, Math.PI] }, { x: 0, z: 9.5, w: [0, 7.9, Math.PI] }, { x: -6, z: 9.5, w: [-6, 7.9, Math.PI] },
  { x: -12.5, z: 9.5 },
  { x: -12.5, z: 0, w: [-10.9, 0, Math.PI / 2] },
];
const MONSTER_SPEED = 1.1, CHASE_SPEED = 3.3, SEE_R = 9, CATCH_R = 0.9;
const monster = { x: -12.5, z: -9.5, r: 0, anim: 'idle', i: 0, dir: 1, mode: 'walk', tx: 0, tz: 0, wait: 2, lastStare: 0, chase: null, cool: 0 };
function monsterTarget() { const pt = PATH[monster.i]; monster.tx = pt.x; monster.tz = pt.z; }
monsterTarget();
const blocked = (x, z) => x > -10.8 && x < 10.8 && z > -7.8 && z < 7.8; // canavar eve giremez
function monsterMove(tx, tz, speed, dt) { // hedefe yürür, eve girmeden duvar boyunca kayar; vardıysa true
  const m = monster, dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return true;
  const step = Math.min(d, speed * dt);
  let nx = m.x + dx / d * step, nz = m.z + dz / d * step;
  if (blocked(nx, nz)) {
    if (!blocked(nx, m.z)) nz = m.z; else if (!blocked(m.x, nz)) nx = m.x; else { nx = m.x; nz = m.z; }
  }
  m.x = Math.max(-29.5, Math.min(29.5, nx)); /* 🌳 çit x ±30 */ m.z = Math.max(-14.5, Math.min(14.5, nz)); m.r = Math.atan2(dx, dz);
  return false;
}
function backToPath() {
  const m = monster; let bi = 0, bd = Infinity;
  PATH.forEach((pt, i) => { const d = Math.hypot(pt.x - m.x, pt.z - m.z); if (d < bd) { bd = d; bi = i; } });
  m.i = bi; m.mode = 'walk'; monsterTarget();
}
function monsterStep(dt) {
  const m = monster, now = Date.now();
  // Bahçedeki (saklanmamış) en yakın oyuncuyu görürse kovalar
  if (feat.yard && !m.chase && now > m.cool) {
    let best = null, bd = SEE_R;
    for (const p of players.values()) {
      if (!p.joined || p.hidden >= 0 || !inYard(p.p) || (p.p[1] || 0) > 1.5 || inSafe(p.p)) continue; // uçanı ve güvenli bölgedekini yakalayamaz
      const d = Math.hypot(p.p[0] - m.x, p.p[2] - m.z);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { m.chase = best.id; m.wait = 0; m.mode = 'chase'; broadcast({ t: 'fx', kind: 'chase', id: best.id, name: displayName(best) }); }
  }
  if (m.chase) {
    const p = players.get(m.chase);
    if (!feat.yard || !p || !p.joined || p.hidden >= 0 || !inYard(p.p) || (p.p[1] || 0) > 1.5 || inSafe(p.p) || Math.hypot(p.p[0] - m.x, p.p[2] - m.z) > SEE_R + 5) {
      m.chase = null; m.cool = now + 3000; backToPath(); return;
    }
    m.anim = 'run';
    if (Math.hypot(p.p[0] - m.x, p.p[2] - m.z) < CATCH_R) { // yakaladı!
      dropGift(p);
      tp(p, INSIDE_RESPAWN, true);
      broadcast({ t: 'fx', kind: 'caught', id: p.id, name: displayName(p) });
      m.chase = null; m.cool = now + 7000; m.wait = 2.5; m.r = Math.atan2(p.p[0] - m.x, p.p[2] - m.z); backToPath();
      return;
    }
    monsterMove(p.p[0], p.p[2], CHASE_SPEED, dt);
    return;
  }
  if (m.wait > 0) { m.wait -= dt; m.anim = 'idle'; if (m.wait > 0) return; }
  if (!monsterMove(m.tx, m.tz, MONSTER_SPEED, dt)) { m.anim = 'walk'; return; }
  const pt = PATH[m.i];
  if (m.mode === 'walk') {
    if (pt.w && now - m.lastStare > 15000 && Math.random() < 0.5) {
      m.mode = 'approach'; m.tx = pt.w[0]; m.tz = pt.w[1]; return;
    }
    if (Math.random() < 0.15) m.wait = 1.5 + Math.random() * 2.5;      // ara sıra durup bekler
    if (Math.random() < 0.08) m.dir *= -1;                               // bazen geri döner
    m.i = (m.i + m.dir + PATH.length) % PATH.length; monsterTarget();
  } else if (m.mode === 'approach') {                                    // pencereye vardı: içeri bakar
    m.mode = 'stare'; m.r = pt.w[2]; m.wait = 5 + Math.random() * 4; m.lastStare = now;
    broadcast({ t: 'fx', kind: 'stare', p: [pt.w[0], 0, pt.w[1]] });
  } else if (m.mode === 'stare') {                                       // geri çekilir
    m.mode = 'leave'; m.tx = pt.x; m.tz = pt.z;
  } else if (m.mode === 'leave') {
    m.mode = 'walk'; m.i = (m.i + m.dir + PATH.length) % PATH.length; monsterTarget();
  } else backToPath();
}

let lastTick = Date.now();
setInterval(() => {
  const now = Date.now(), dt = Math.min(0.2, (now - lastTick) / 1000); lastTick = now;
  monsterStep(dt);
  for (let k = 0; k < 4; k++) ballsStep(dt / 4);
  hsStep(now);
  if (feat.cellar) secretCheck(now);
  broadcast(snapshot());
}, 66);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🎄 Yılbaşı Hediye Avı çalışıyor!`);
  console.log(`   Bu bilgisayar:  http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`   Aynı ağdakiler: http://${a.address}:${PORT}`);
  console.log('');
});
