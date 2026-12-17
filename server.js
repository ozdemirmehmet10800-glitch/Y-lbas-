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
const ROUND_TIME = 180; // saniye
const MAX_GIFTS = 9;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };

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

// Hediyelerin çıkabileceği noktalar (ev içindeki boş alanlar)
const SPAWNS = [
  [-1.5, -5.8], [-8.5, 2], [-4, 5.8], [0.8, 4], [-1, -1.5], [-6.5, 1.2], [0.8, -3.5], [-8.8, 6],
  [4, -5.5], [8.5, -5.5], [6, -1], [3.5, -1.5], [9, -2.5],
  [4, 2], [8.5, 1.5], [3.5, 5.8], [6, 5.8], [3.4, 3.2],
];
const CHAR_NAMES = { 1: 'Enes', 2: 'Serenay', 3: 'Berkay' };
const COLORS = [0xd62828, 0x2a9d8f, 0x3a86ff, 0x8338ec, 0xff006e, 0xf77f00];

let players = new Map(); // id -> player
let gifts = [];
let nextId = 1, nextGift = 1;
let phase = 'play';

function hasChar3() { return fs.existsSync(path.join(PUB, 'models', 'karakter3.glb')); }

function spawnGift(at) {
  const free = SPAWNS.filter(s => !gifts.some(g => Math.hypot(g.p[0] - s[0], g.p[2] - s[1]) < 1));
  const s = at || free[Math.floor(Math.random() * free.length)] || SPAWNS[0];
  const gold = !at && Math.random() < 0.15;
  gifts.push({ id: nextGift++, p: [s[0] + (at ? 0 : (Math.random() - .5) * .6), 0, s[1] + (at ? 0 : (Math.random() - .5) * .6)],
    color: gold ? 0xffd700 : COLORS[Math.floor(Math.random() * COLORS.length)], gold, value: gold ? 3 : 1 });
}

function broadcast(msg) {
  const s = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1) c.send(s);
}

function snapshot() {
  return { t: 'snap', phase, hasChar3: hasChar3(),
    players: [...players.values()].filter(p => p.joined).map(p => ({ id: p.id, name: p.name, char: p.char,
      p: p.p, r: p.r, anim: p.anim, carry: p.carry ? p.carry.color : null, carryGold: p.carry ? p.carry.gold : false, score: p.score })),
    gifts: gifts.map(g => ({ id: g.id, p: g.p, color: g.color, gold: g.gold })) };
}


wss.on('connection', ws => {
  const me = { id: nextId++, ws, joined: false, name: '', char: 0, p: [-4, 0, 0], r: 0, anim: 'idle', carry: null, score: 0, lastSpecial: 0, lastChat: 0 };
  players.set(me.id, me);
  ws.send(JSON.stringify({ t: 'hello', id: me.id }));

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join') {
      const c = Number(m.char);
      if (![1, 2, 3].includes(c)) return;
      if ([...players.values()].some(p => p.joined && p.char === c && p !== me))
        return ws.send(JSON.stringify({ t: 'error', msg: 'Bu karakteri başka bir oyuncu seçti!' }));
      me.name = CHAR_NAMES[c]; me.char = c; me.joined = true;
      const start = [[-3, 0, 1], [-3, 0, -1], [-1.5, 0, 0]][c - 1];
      me.p = start.slice();
      ws.send(JSON.stringify({ t: 'joined', char: c, p: me.p }));
      while (gifts.length < MAX_GIFTS) spawnGift();
      broadcast({ t: 'fx', kind: 'msg', text: `${me.name} eve geldi! 🎄` });
    } else if (!me.joined) return;
    else if (m.t === 'state') {
      if (Array.isArray(m.p) && m.p.length === 3) me.p = m.p.map(Number);
      me.r = Number(m.r) || 0; me.anim = String(m.anim || 'idle').slice(0, 10);
    } else if (m.t === 'pickup' && !me.carry) {
      const i = gifts.findIndex(g => g.id === m.id);
      if (i >= 0 && Math.hypot(gifts[i].p[0] - me.p[0], gifts[i].p[2] - me.p[2]) < 2) {
        me.carry = gifts[i]; gifts.splice(i, 1);
        ws.send(JSON.stringify({ t: 'fx', kind: 'pickup' }));
      }
    } else if (m.t === 'deliver' && me.carry) {
      if (Math.hypot(me.p[0] - TREE[0], me.p[2] - TREE[1]) < 2.8) {
        me.score += me.carry.value;
        broadcast({ t: 'fx', kind: 'deliver', id: me.id, value: me.carry.value, text: `${me.name} +${me.carry.value} 🎁` });
        me.carry = null;
        spawnGift();
      }
    } else if (m.t === 'chat') {
      const now = Date.now();
      const text = String(m.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120);
      if (!text || now - me.lastChat < 700) return;
      me.lastChat = now;
      broadcast({ t: 'chat', id: me.id, name: me.name, char: me.char, text });
    } else if (m.t === 'special') {
      const now = Date.now();
      if (now - me.lastSpecial < 4000) return;
      me.lastSpecial = now;
      broadcast({ t: 'fx', kind: 'special', id: me.id });
      for (const o of players.values()) {
        if (o === me || !o.joined) continue;
        if (Math.hypot(o.p[0] - me.p[0], o.p[2] - me.p[2]) < 2.3) {
          if (o.carry) { const g = o.carry; o.carry = null; gifts.push({ ...g, p: [o.p[0] + (Math.random() - .5), 0, o.p[2] + (Math.random() - .5)] }); }
          broadcast({ t: 'fx', kind: 'stun', id: o.id, by: me.id });
        }
      }
    }
  });
  ws.on('close', () => {
    if (me.carry) gifts.push({ ...me.carry, p: me.p.slice() });
    players.delete(me.id);
    if (me.joined) broadcast({ t: 'fx', kind: 'msg', text: `${me.name} ayrıldı.` });
    if (![...players.values()].some(p => p.joined)) gifts = [];
  });
});

const TREE = [-7.5, -4.5]; // ağacın x,z konumu (istemcide de aynı)

setInterval(() => {
  broadcast(snapshot());
}, 66);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🎄 Yılbaşı Hediye Avı çalışıyor!`);
  console.log(`   Bu bilgisayar:  http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`   Aynı ağdakiler: http://${a.address}:${PORT}`);
  console.log('');
});
