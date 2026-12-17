// 🎪 Oyunlu etkinlikler (sunucu): 🪑 Sandalye Kapmaca, 🥔 Sıcak Patates.
// events-server.js'teki kayıt yoluyla eklenir (EV.register); "tek etkinlik" ve admin denetimi orada.
// İstemci tarafı public/events-games.js. Giden mesajlar { t: 'fx', kind: 'event', k, upd: 1, ... } (eski sayfalara gitmez).

const SEAT_R = 0.8;           // oturak noktasına bu kadar yakın oturan "oturdu" sayılır
const POTATO_PASS = 1.2;      // patates bu mesafede başkasına geçer
const POTATO_LOCK = 1500;     // geçtikten sonra bu süre geri verilemez
const POTATO_PENALTY = 2;
const CHAIRS_PRIZE = 5;

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

// 🪑 oturaklar istemciden gelir (anim.js SLOTS, başlatan adminin sayfası); burada süzülür:
// lunapark / kafe / bodrum değil, bahçe kapalıysa yalnızca ev.
function cleanSeats(S, seats) {
  if (!Array.isArray(seats)) return [];
  const out = [];
  for (const s of seats.slice(0, 150)) {
    if (!Array.isArray(s) || s.length !== 3 || !s.every(Number.isFinite)) continue;
    const [x, h, z] = s;
    if (h < -0.3 || h > 6 || x > 60 || z < -60 || z > 38) continue;
    if (!S.feat.yard && !(Math.abs(x) < 10.5 && Math.abs(z) < 7.5)) continue;
    if (out.some(o => Math.hypot(o[0] - x, o[2] - z) < 0.5)) continue; // aynı koltuğun iki noktası
    out.push([+x.toFixed(2), +h.toFixed(2), +z.toFixed(2)]);
  }
  return out;
}
const live = (S, ids) => ids.filter(id => { const p = S.players().get(id); return p && p.joined && !p.away; });

const chairs = {
  name: '🪑 Sandalye Kapmaca', ms: 8 * 60000, min: 2, noHs: true,
  start(c, { m, players, now }) {
    const seats = cleanSeats(c.S, m.seats);
    if (seats.length < 1) return { error: 'Oturacak yer bulunamadı.' };
    c.st.seats = seats; c.st.told = {}; c.st.empty = 0;
    c.st.alive = players.map(p => p.id);
    c.pub.round = 0;
    music(c, now + 3000); // ilk turda duyuru okunsun
    return `${players.length} kişi. Müzik durunca parlayan oturaklardan birine koş, E ile otur! Oturamayan elenir.`;
  },
  step(c, now) {
    const S = c.S, st = c.st;
    const before = st.alive.length;
    st.alive = live(S, st.alive);
    if (st.alive.length !== before) { c.pub.alive = st.alive; if (st.alive.length <= 1) return win(c); c.emit({ alive: st.alive }); }
    if (st.phase === 'music') {
      for (const id of st.alive) { // müzik çalarken oturulmaz
        const p = S.players().get(id);
        if (p.pose && now > (st.told[id] || 0)) { st.told[id] = now + 1000; c.tell(p, { stand: 1 }); }
      }
      if (now >= st.t) grab(c, now);
    } else if (st.phase === 'grab' && now >= st.t) judge(c, now);
  },
  timeout: () => '🪑 Sandalye Kapmaca süre dolduğu için bitti.',
};
function music(c, at) {
  const st = c.st;
  st.phase = 'music'; st.t = at + rnd(8000, 15000);
  c.pub.round++; c.pub.phase = 'music'; c.pub.open = []; c.pub.alive = st.alive;
  if (c.pub.round > 1) c.emit({ phase: 'music', round: c.pub.round, alive: st.alive, open: [] });
}
// açık oturaklar: hayattakilerin ortasına yakın olanlardan rastgele (her tur değişir, ezber olmaz)
function grab(c, now) {
  const S = c.S, st = c.st, ps = st.alive.map(id => S.players().get(id));
  const cx = ps.reduce((a, p) => a + p.p[0], 0) / ps.length, cz = ps.reduce((a, p) => a + p.p[2], 0) / ps.length;
  const want = Math.min(ps.length - 1, st.seats.length);
  const near = st.seats.map(s => [s, Math.hypot(s[0] - cx, s[2] - cz)]).sort((a, b) => a[1] - b[1]);
  const cand = near.filter(([, d], i) => i < want * 2 + 2 || d < 6).slice(0, Math.max(want * 3, 6)).map(([s]) => s);
  const open = [];
  while (open.length < want && cand.length) open.push(cand.splice(Math.floor(Math.random() * cand.length), 1)[0]);
  const ms = 6000 + Math.min(ps.length - 2, 4) * 500;
  st.phase = 'grab'; st.t = now + ms; st.open = open;
  c.pub.phase = 'grab'; c.pub.open = open;
  c.emit({ phase: 'grab', open, ms, round: c.pub.round, alive: st.alive });
}
function judge(c, now) {
  const S = c.S, st = c.st, taken = new Map(); // oturak sırası -> oyuncu
  for (const id of st.alive) {
    const p = S.players().get(id);
    if (!p.pose || p.pose.k !== 'sit') continue;
    let bi = -1, bd = SEAT_R;
    st.open.forEach((s, i) => { const d = d2(p.p, s); if (d < bd && !taken.has(i)) { bd = d; bi = i; } });
    if (bi >= 0) taken.set(bi, id);
  }
  const sat = new Set(taken.values()), out = st.alive.filter(id => !sat.has(id));
  if (!sat.size) { // kimse oturmadı: tur yeniden; üst üste 3 kez olursa (herkes uzaktaysa) oyun biter
    if (++st.empty >= 3) return c.finish('🪑 Üç turdur kimse oturmadı, Sandalye Kapmaca bitti.');
    c.emit({ text: '🪑 Kimse oturamadı! Tur yeniden.' }); music(c, now + 1500); return;
  }
  st.empty = 0;
  st.alive = st.alive.filter(id => sat.has(id));
  const names = out.map(id => S.displayName(S.players().get(id))).join(', ');
  c.emit({ elim: out, alive: st.alive, text: `🪑 Elendi: ${names}` });
  c.pub.alive = st.alive;
  if (st.alive.length <= 1) return win(c);
  music(c, now + 2500);
}
function win(c) {
  const p = c.st.alive.length === 1 && c.S.players().get(c.st.alive[0]);
  if (!p) return c.finish('🪑 Sandalye Kapmaca bitti: kazanan çıkmadı.');
  p.score += CHAIRS_PRIZE; c.st.winner = p.id;
  c.finish(`🏆 ${c.S.displayName(p)} Sandalye Kapmaca'yı kazandı! +${CHAIRS_PRIZE}`);
}
chairs.end = c => ({ winner: c.st.winner });

const potato = {
  name: '🥔 Sıcak Patates', ms: 60000, min: 2, noHs: true,
  start(c, { players, now }) {
    const h = pick(players);
    c.pub.holder = h.id; c.st.lock = now + POTATO_LOCK; c.st.told = 0;
    c.setLeft(rnd(30000, 45000)); // gizli süre = etkinliğin süresi (patlayınca biter)
    return `Patates ${c.S.displayName(h)} oyuncusunda! Elinden kurtulmak için birine yaklaş. Patladığında elinde kalan sersemler ve −${POTATO_PENALTY} puan.`;
  },
  step(c, now) {
    const S = c.S, st = c.st;
    const pool = S.joinedPlayers().filter(p => !p.away && !S.inLuna(p.p));
    let h = S.players().get(c.pub.holder);
    if (!h || !h.joined || h.away) { // taşıyan çıktı: rastgele birine geçer
      if (pool.length < 2) return c.finish('🥔 Oyuncu kalmadı, Sıcak Patates bitti.');
      h = pick(pool); c.pub.holder = h.id; st.lock = now + POTATO_LOCK;
      c.emit({ holder: h.id, text: `🥔 Patates ${S.displayName(h)} oyuncusuna geçti.` });
      return;
    }
    if (!pool.some(p => p !== h)) return c.finish('🥔 Yanında kimse kalmadı, Sıcak Patates bitti.');
    if (h.pose && now > st.told) { st.told = now + 1000; c.tell(h, { stand: 1 }); } // taşıyan oturamaz
    if (now < st.lock) return;
    let to = null, bd = POTATO_PASS;
    for (const o of pool) { if (o === h || o.hidden >= 0) continue; const d = d2(o.p, h.p); if (d < bd) { bd = d; to = o; } }
    if (to) { c.pub.holder = to.id; st.lock = now + POTATO_LOCK; c.emit({ holder: to.id, from: h.id }); }
  },
  timeout(c) { // 💥 süre doldu: elinde kalan sersemler
    const S = c.S, h = S.players().get(c.pub.holder);
    if (!h) return '🥔 Patates soğudu.';
    S.dropGift(h, 3000);
    h.score = Math.max(0, h.score - POTATO_PENALTY);
    S.broadcast({ t: 'fx', kind: 'stun', id: h.id, by: h.id });
    c.st.boom = h.id;
    return `💥 Patates patladı! Elinde kalan: ${S.displayName(h)} (−${POTATO_PENALTY} puan)`;
  },
  end: c => ({ boom: c.st.boom }),
};

module.exports = { chairs, potato };
