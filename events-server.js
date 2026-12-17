// 🎪 Etkinlikler (yalnızca admin başlatır): 🎁 Hediye Yağmuru, 🌨️ Kar Fırtınası, 🪩 Yılbaşı Partisi, 👑 Altın Av.
// server.js'e yalnızca kanca satırları girer (require, mesaj dalı, tick, catchUp, Uzun Adam hızı); bütün mantık burada.
// Aynı anda en çok bir etkinlik (geri sayım ayrı, onunla birlikte olabilir). Durum bellektedir: sunucu yeniden başlarsa
// etkinlik kendiliğinden biter, istemciler de kendi süreleri dolunca kapatır (public/events.js).
// İstemciye giden tek yeni mesaj { t: 'fx', kind: 'event', ... }: eski sayfalara hiç gitmez (server.js'teki süzgeç).
//
// ➕ BAŞKA DOSYADAN ETKİNLİK EKLEMEK (B2, B3 ...): server.js'te EV oluşturulduktan sonra tek satır:
//   EV.register('raid', require('./raid-server')(/* kendi ihtiyaçların */));
// Tanım (hepsi isteğe bağlı, name ve ms dışında):
//   { name: '👹 Uzun Adam Baskını', ms: 60000,     // ms: en uzun süre (bitince timeout/end çağrılır)
//     min: 2,                                     // en az oyuncu (lunapark ve kopanlar hariç)
//     noHs: true,                                 // saklambaçla aynı anda olmaz (iki yönde de)
//     start(c, { me, m, players, now }) -> 'duyuruya eklenecek cümle' | { error: 'neden başlamadı' },
//     step(c, now),                               // her tick (66 ms)
//     onMsg(c, me, m, now),                       // istemciden { t: 'event', k, act: ..., ... } (admin olmayan da yollar)
//     timeout(c) -> 'bitiş duyurusu',             // süre dolunca
//     end(c, text) -> { bitiş mesajına ek alanlar },
//     monsterK(c) -> Uzun Adam hız çarpanı }
// c (bağlam): { S, k, st: sunucuya özel durum {}, pub: istemciye giden durum {} (başlangıç ve sonradan girene gider;
//   c her çağrıda yeni nesnedir ama st ve pub etkinlik boyunca AYNI nesnelerdir: etkinliği st'nin kimliğiyle tanıyabilirsin),
//   emit(x): herkese { t:'fx', kind:'event', k, upd:1, ...x }, tell(oyuncu, x): tek kişiye aynısı,
//   left(): kalan ms, setLeft(ms): kalan süreyi değiştir (istemciye { ms } ile bildir), finish(text): bitir }
// Aynı anda tek etkinlik ve admin denetimi burada; tanımın bununla uğraşmasına gerek yok.

const EVENTS = {
  rain:  { name: '🎁 Hediye Yağmuru', ms: 45000 },
  storm: { name: '🌨️ Kar Fırtınası', ms: 60000 },
  party: { name: '🪩 Yılbaşı Partisi', ms: 45000 },
  hunt:  { name: '👑 Altın Av', ms: 120000 },
};
const RAIN_MAX = 30;        // yağmurda yerde en çok bu kadar hediye (normalde 9)
const RAIN_GOLD = [5, 16];  // bu sıradaki yağmur hediyeleri kesin altın (arada rastgele de çıkar)
const HUNT_VALUE = 10;      // altın avın hediyesi ağaca götürülünce
const STORM_MONSTER = 1.3;  // fırtınada (bahçe açıksa) Uzun Adam bu kat hızlı

// S: server.js'ten gelen erişimler (broadcast, sendTo, joinedPlayers(), inLuna(p), hsActive(), dropGift(p, ms), ADMINS, feat, displayName, players(), gifts(), setGifts(v), newGift(g), topUp(), SPAWNS, YARD_SPAWNS, COLORS)
module.exports = function events(S) {
  const REG = {}; // dışarıdan kaydedilenler (EV.register)
  const def = k => (Object.prototype.hasOwnProperty.call(EVENTS, k) ? EVENTS[k] : Object.prototype.hasOwnProperty.call(REG, k) ? REG[k] : null);
  function register(k, d) {
    if (!/^[a-z][a-z0-9]{1,15}$/.test(k) || def(k)) throw new Error(`etkinlik anahtarı geçersiz ya da kullanılmış: ${k}`);
    if (!d || typeof d.name !== 'string' || !(d.ms > 0)) throw new Error(`etkinlik tanımı eksik (name, ms): ${k}`);
    REG[k] = d;
  }
  const say = (p, text) => send(p.ws, { t: 'fx', kind: 'msg', text });
  const ctx = () => {
    const k = cur.k, c = cur;
    return { S, k, st: c.st, pub: c.pub,
      emit: (x = {}) => S.broadcast({ t: 'fx', kind: 'event', k, upd: 1, ...x }),
      tell: (p, x = {}) => send(p.ws, { t: 'fx', kind: 'event', k, upd: 1, ...x }),
      left: () => c.until - Date.now(),
      setLeft: ms => { c.until = Date.now() + ms; },
      finish: text => { if (cur === c) end(text); } };
  };
  const guard = (fn, fallback) => { try { return fn(); } catch (e) { console.error('🎪 etkinlik hatası', cur && cur.k, e); if (cur) end(); return fallback; } };
  let cur = null; // { k, until, n, next, gid, carrier, carrierScore, by }
  const send = (ws, o) => { if (S.sendTo) S.sendTo(ws, o); else if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }; // sendTo: eski sayfalara süzerek (server.js)
  const pool = () => (S.feat.yard ? [...S.SPAWNS, ...S.YARD_SPAWNS] : S.SPAWNS);
  const isYardSpot = s => S.YARD_SPAWNS.includes(s);
  const free = (s, d = 1.1) => !S.gifts().some(g => Math.hypot(g.p[0] - s[0], g.p[2] - s[1]) < d);
  const startMsg = (ms, extra) => ({ t: 'fx', kind: 'event', k: cur.k, ms, total: def(cur.k).ms, yard: !!S.feat.yard, ...(cur.gid && { gid: cur.gid }), ...(cur.pub && { pub: cur.pub }), ...extra });

  function rainGift() {
    const spots = pool();
    let s = null;
    for (let i = 0; i < 8 && !s; i++) { const c = spots[Math.floor(Math.random() * spots.length)]; if (free(c, 0.9)) s = c; }
    if (!s) s = spots[Math.floor(Math.random() * spots.length)];
    const gold = RAIN_GOLD.includes(cur.n) || Math.random() < 0.06;
    cur.n++;
    S.newGift({ p: [s[0] + (Math.random() - 0.5) * 1.0, 0, s[1] + (Math.random() - 0.5) * 1.0],
      color: gold ? 0xffd700 : S.COLORS[Math.floor(Math.random() * S.COLORS.length)], gold, value: gold ? 3 : 1, rain: true });
  }
  function huntGift() {
    const spots = pool().filter(s => free(s, 2));
    const s = spots[Math.floor(Math.random() * spots.length)] || pool()[0];
    const id = S.newGift({ p: [s[0], 0, s[1]], color: 0xffd700, gold: true, value: HUNT_VALUE, hunt: true });
    return { id, where: isYardSpot(s) ? 'bahçede' : 'evde' };
  }

  function start(me, k, now, m = {}) {
    const d = def(k);
    if (!d) return;
    if (m.act !== undefined) { // süren etkinliğe oyuncudan gelen mesaj (kayıtlı etkinlikler)
      if (cur && cur.k === k && REG[k] && REG[k].onMsg) guard(() => REG[k].onMsg(ctx(), me, m, now));
      return;
    }
    if (!S.ADMINS.includes(me.char)) return;
    if (now - (me.lastEv || 0) < 800) return;
    me.lastEv = now;
    if (cur) { say(me, `Önce ${def(cur.k).name} bitsin${REG[cur.k] ? '' : ` (${Math.ceil((cur.until - now) / 1000)} sn)`}.`); return; }
    if (REG[k]) return startReg(me, k, now, m);
    cur = { k, until: now + EVENTS[k].ms, n: 0, next: now + 400, by: S.displayName(me) };
    let tail = '';
    if (k === 'rain') tail = ' Gökten hediye yağıyor, kapan kapana!';
    if (k === 'storm') tail = S.feat.yard ? ' Bahçede görüş azaldı, Uzun Adam hızlandı!' : ' Pencerelerden bakın: dışarıda tipi var.';
    if (k === 'party') tail = ' Salonda disko! V ile el salla, F ile şov yap!';
    if (k === 'hunt') { const h = huntGift(); cur.gid = h.id; tail = ` Büyük altın hediye ${h.where} bir yerde! İlk ağaca götüren +${HUNT_VALUE}.`; }
    S.broadcast({ ...startMsg(EVENTS[k].ms, { fresh: true }), text: `👑 ${cur.by}: ${EVENTS[k].name} başladı!${tail}` });
  }

  function startReg(me, k, now, m) {
    const d = REG[k], players = S.joinedPlayers().filter(p => !p.away && !S.inLuna(p.p));
    const no = d.min && players.length < d.min ? `${d.name} için en az ${d.min} oyuncu gerek (lunapark hariç).`
      : d.noHs && S.hsActive() ? `Saklambaç sürerken ${d.name} başlamaz.` : null;
    if (no) return say(me, no);
    cur = { k, until: now + d.ms, by: S.displayName(me), st: {}, pub: {} };
    const r = d.start ? guard(() => d.start(ctx(), { me, m, players, now }), { error: 'Etkinlik başlatılamadı.' }) : '';
    if (r && r.error) { cur = null; return say(me, r.error); }
    if (!cur) return;
    S.broadcast({ ...startMsg(Math.round(cur.until - now), { fresh: true }), text: `👑 ${cur.by}: ${d.name} başladı!${typeof r === 'string' && r ? ' ' + r : ''}` });
  }
  // saklambaç başlarken (server.js startHs): süren etkinlik izin vermiyorsa söyler, true döner
  function noHs(by) {
    if (!cur || !def(cur.k).noHs) return false;
    say(by, `Önce ${def(cur.k).name} bitsin.`);
    return true;
  }

  function end(text) {
    const k = cur.k, poof = [];
    let extra = {};
    if (REG[k] && REG[k].end) { try { extra = REG[k].end(ctx(), text) || {}; } catch (e) { console.error('🎪 etkinlik hatası (end)', k, e); } }
    if (k === 'rain') { // yağmurdan yerde kalanlar söner; sayı yine 9'a tamamlanır
      S.setGifts(S.gifts().filter(g => { if (g.rain) { poof.push([g.p[0], g.p[2]]); return false; } return true; }));
      S.topUp();
    }
    if (k === 'hunt') { S.setGifts(S.gifts().filter(g => { if (g.hunt) { poof.push([g.p[0], g.p[2]]); return false; } return true; })); S.topUp(); }
    cur = null;
    S.broadcast({ ...extra, t: 'fx', kind: 'event', k, end: true, poof: poof.slice(0, 40), text: text || `${def(k).name} bitti.` });
  }

  function step(now) {
    if (!cur) return;
    if (REG[cur.k]) {
      const d = REG[cur.k];
      if (d.step) guard(() => d.step(ctx(), now));
      if (cur && REG[cur.k] === d && now >= cur.until) { const t = d.timeout ? guard(() => d.timeout(ctx()), null) : null; if (cur) end(t); }
      return;
    }
    if (cur.k === 'rain') {
      while (now >= cur.next && S.gifts().filter(g => g.rain).length < RAIN_MAX) { rainGift(); cur.next += 900 + Math.random() * 700; }
      if (now >= cur.next) cur.next = now + 500; // dolu: yer açılınca devam
    }
    if (cur.k === 'hunt') {
      const c = [...S.players().values()].find(p => p.carry && p.carry.hunt);
      if (c && cur.carrier !== c.id) {
        cur.carrier = c.id; cur.carrierScore = c.score; cur.carrierName = S.displayName(c);
        S.broadcast({ t: 'fx', kind: 'event', k: 'hunt', found: c.id, text: `👑 ${cur.carrierName} altın hediyeyi buldu! Ağaca götürürse +${HUNT_VALUE}` });
      }
      if (!c && !S.gifts().some(g => g.hunt)) { // ne yerde ne elde: ağaca götürüldü (ya da sahibi oyundan çıktı)
        const p = S.players().get(cur.carrier);
        if (p && p.score >= (cur.carrierScore || 0) + HUNT_VALUE) end(`👑 ${cur.carrierName} altın hediyeyi ağaca götürdü! +${HUNT_VALUE} 🏆`);
        else end('👑 Altın hediye kayboldu, Altın Av bitti.');
        return;
      }
    }
    if (now >= cur.until) {
      if (cur.k === 'hunt' && cur.carrier && [...S.players().values()].some(p => p.carry && p.carry.hunt)) { cur.until = now + 15000; return; } // elindeyse götürmesine izin ver
      end(cur.k === 'hunt' ? '👑 Altın Av bitti: altın hediyeyi kimse bulamadı.' : null);
    }
  }

  // sonradan giren / yeniden bağlanan oyuncu süren etkinliği görsün (geri sayımdaki catchUp gibi)
  function catchUp(ws) {
    if (!cur) return;
    const left = cur.until - Date.now();
    if (left > 500) send(ws, { ...startMsg(left), text: `${def(cur.k).name} sürüyor!` });
  }
  const monsterK = () => {
    if (cur && REG[cur.k] && REG[cur.k].monsterK) { const v = guard(() => REG[cur.k].monsterK(ctx()), 1); return Number.isFinite(v) ? v : 1; }
    return cur && cur.k === 'storm' && S.feat.yard ? STORM_MONSTER : 1;
  };
  const api = { start, step, catchUp, monsterK, noHs, register, active: () => cur && cur.k };
  const games = require('./events-games'); // 🪑 Sandalye Kapmaca, 🥔 Sıcak Patates (aynı kayıt yolundan)
  for (const k of Object.keys(games)) register(k, games[k]);
  return api;
};
