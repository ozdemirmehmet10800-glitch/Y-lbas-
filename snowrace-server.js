// ⛄🏁 Kardan Adam Yarışı (anahtar: snowrace; yalnızca admin başlatır, en çok 180 sn). İstemci: public/snowrace.js + public/snowman.js.
// B4'ün kayıt yolundan eklenir (server.js: EV.register('snowrace', SR.def)); "tek etkinlik", admin denetimi, en az 2 oyuncu,
// süre ve duyurular events-server.js'te. server.js'e ayrıca iki kanca: snowMsg'de SR.add (takım yerine ekleme), smMelt'te SR.meltOk.
// - Bahçe açık olmalı. Oyuncular rastgele ve dengeli iki takıma bölünür:
//   🔴 Kırmızı her zamanki yapım yerinde (SM_POS, evin arkası), 🔵 Mavi ön bahçedeki ikinci yerde (POS_B, yolun sağı).
//   İkinci yer yalnızca yarışta görünür; etkinlik dışında kardan adam düzeneği eskisi gibi tek yerle çalışır.
//   Adalet: kırmızının en yakın yığını 14 m (13.5, -12.8), mavininki 14,8 m (-13, 12.5); ikisi ayrı yığın.
// - Başlarken iki yer ve herkesin elindeki kar sıfırlanır. Her takım yalnızca kendi yerine ekler (rakibinkine ekleyemez, bozamaz).
// - İlk bitiren takımdaki herkese +PRIZE. Süre dolarsa daha ileride olan kazanır, eşitse berabere (puan yok).
// - Sonradan giren (yeni sayfa) az kişili takıma katılır. Eski sayfalar (v yok) takıma alınmaz: ikinci yeri göremezler.
// - Bitince SHOW kadar sonuç görünür (eklenemez), sonra iki yer normal hâline döner (ilk yer boş, ikinci yer gizli).
// Mesajlar: 'sm' (ilk yer, eski biçim aynen), 'sm2' (ikinci yer; eski sayfaya süzgeçten geçmez), etkinlik mesajlarında pub: { teams, names }.
const PRIZE = 3, SHOW = 7000;
const POS_B = [1.8, 12.3];
const TEAM = { r: '🔴 Kırmızı', b: '🔵 Mavi' };
const WHERE = { r: 'evin arkasında', b: 'ön bahçede' };
const fresh = () => ({ st: 0, prog: 0, by: new Map(), doneAt: 0 });

// H: server.js'e özgü erişimler { isNew(ws), getSm(), setSm(v), smState() (JSON metni), STAGES, POS, HOLD }
module.exports = function snowrace(H) {
  let R = null; // { c: etkinlik bağlamı (sürerken), team: Map id -> 'r'|'b', b: ikinci yerin durumu, over: bitti mi, next, timer }
  let S = null; // events-server.js'in S'si (ilk start'ta bağlamdan gelir: broadcast, sendTo, players(), displayName, feat)
  const say = (p, text) => S.sendTo(p.ws, { t: 'fx', kind: 'msg', text });
  const live = () => [...S.players().values()].filter(p => p.joined && !p.away && H.isNew(p.ws));
  const near = (p, q) => Math.hypot(p.p[0] - q[0], p.p[2] - q[1]);
  const needOf = s => H.STAGES[s.st]?.need ?? 0;
  const progress = s => s.st + (needOf(s) ? s.prog / needOf(s) : 0);
  const members = t => [...R.team].filter(([, v]) => v === t).map(([id]) => S.players().get(id)).filter(p => p && p.joined);
  const names = t => members(t).map(S.displayName);
  const sm2 = () => ({ t: 'sm2', on: !!R, st: R ? R.b.st : 0, prog: R ? R.b.prog : 0, need: R ? needOf(R.b) : 0,
    n: R ? H.STAGES[R.b.st]?.n || '' : '', done: !!R && R.b.st >= H.STAGES.length, pos: POS_B, hold: H.HOLD });
  const sendState = t => S.broadcast(t === 'r' ? JSON.parse(H.smState()) : sm2());
  const oldSay = text => { for (const p of S.players().values()) if (p.joined && !H.isNew(p.ws)) say(p, text); }; // eski sayfalar etkinlik mesajını görmez
  const pub = c => { c.pub.teams = Object.fromEntries(R.team); c.pub.names = { r: names('r'), b: names('b') }; c.pub.pos = { r: H.POS, b: POS_B }; };

  function reset() { // sonuçtan sonra: ilk yer boş, ikinci yer gizli
    if (!R) return;
    clearTimeout(R.timer);
    R = null;
    H.setSm(fresh());
    sendState('r');
    S.broadcast(sm2());
  }

  const def = {
    name: '⛄ Kardan Adam Yarışı', ms: 180000, min: 2, noHs: true, // saklambaçla aynı anda olmaz (saklanan kar taşıyamaz)
    start(c, { me, now }) {
      S = c.S;
      if (!S.feat.yard) return { error: '🌲 Önce bahçeyi aç: Kardan Adam Yarışı bahçede oynanır.' };
      reset(); // bir önceki yarışın sonucu hâlâ görünüyorsa
      const ps = live();
      if (ps.length < 2) return { error: '⛄ Kardan Adam Yarışı için en az 2 oyuncu lazım (yenilenmiş sayfada).' };
      for (let i = ps.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ps[i], ps[j]] = [ps[j], ps[i]]; }
      const first = Math.random() < 0.5 ? 'r' : 'b', second = first === 'r' ? 'b' : 'r'; // tek sayıda oyuncuda fazlalık rastgele takıma
      R = { c, team: new Map(ps.map((p, i) => [p.id, i % 2 ? second : first])), b: fresh(), over: false, next: now + 500 };
      H.setSm(fresh()); // ilk yer sıfırdan (eski "eriyecek" zamanlayıcısı smMelt bekçisinde boşa düşer)
      for (const p of S.players().values()) if (p.joined && p.snow) { p.snow = 0; S.sendTo(p.ws, { t: 'smc', n: 0 }); } // eller boş başlar
      sendState('r'); sendState('b');
      pub(c);
      oldSay('⛄ Kardan Adam Yarışı başladı! Katılmak için sayfanı yenile.');
      return `${TEAM.r} (${WHERE.r}): ${names('r').join(', ')} · ${TEAM.b} (${WHERE.b}): ${names('b').join(', ')}. Kar topla, kendi yerine götür; ilk bitiren takıma +${PRIZE}!`;
    },
    step(c, now) {
      if (!R || R.over || now < R.next) return;
      R.next = now + 500;
      if (!S.feat.yard) return c.finish('⛄ Bahçe kapandı, Kardan Adam Yarışı bitti (kazanan yok).');
      let text = '', changed = false; // ayrılanı çıkar, sonradan gireni az kişili takıma kat
      for (const id of [...R.team.keys()]) { const p = S.players().get(id); if (!p || !p.joined) { R.team.delete(id); changed = true; } }
      for (const p of live()) {
        if (R.team.has(p.id)) continue;
        const r = members('r').length, b = members('b').length, t = r < b ? 'r' : b < r ? 'b' : Math.random() < 0.5 ? 'r' : 'b';
        R.team.set(p.id, t); changed = true;
        text = `⛄ ${S.displayName(p)} ${TEAM[t]} takıma katıldı (yeri ${WHERE[t]}).`;
      }
      if (!changed) return;
      pub(c);
      c.emit({ pub: c.pub, ...(text && { text }) });
      if (!R.team.size) c.finish('⛄ Yarışta kimse kalmadı, Kardan Adam Yarışı bitti.');
    },
    timeout() { // süre doldu: daha ileride olan kazanır
      if (!R) return null;
      const a = progress(H.getSm()), b = progress(R.b), win = a > b ? 'r' : b > a ? 'b' : null;
      R.win = win;
      if (win) for (const p of members(win)) p.score += PRIZE;
      return win ? `⏰ Süre doldu! ${TEAM[win]} takım daha ilerideydi: ${names(win).join(', ')} +${PRIZE} 🎁` : '⏰ Süre doldu, berabere! Puan yok.';
    },
    end(c, text) {
      if (!R) return {};
      R.over = true; R.c = null;
      oldSay(text || '⛄ Kardan Adam Yarışı bitti.');
      R.timer = setTimeout(reset, SHOW);
      return { win: R.win || null };
    },
  };

  // server.js snowMsg, sm_add: yarışta (ve sonucu gösterirken) bütün eklemeler buradan; true dönerse eski yol çalışmaz
  function add(me, now) {
    if (!R) return false;
    try { return addIn(me, now); } catch (e) { console.error('⛄🏁 yarış hatası (add)', e); return true; } // sunucu düşmesin
  }
  function addIn(me, now) {
    const at = near(me, H.POS) <= 2 ? 'r' : near(me, POS_B) <= 2 ? 'b' : null;
    if (!at || R.over) return true;
    const t = R.team.get(me.id);
    if (t !== at) { // rakibin yerine ekleme yok (istemci zaten ipucu gösterir; bu, eski / hileli istemci için)
      if (now - (me.lastSrWarn || 0) > 3000) { me.lastSrWarn = now; say(me, t ? `⛄ Burası ${TEAM[at]} takımın yeri; seninki ${WHERE[t]}.` : '⛄ Yarışta takımın yok, bu turu izle.'); }
      return true;
    }
    const s = t === 'r' ? H.getSm() : R.b, stage = H.STAGES[s.st];
    if (!stage) return true;
    if (stage.need) {
      if (!me.snow) return true;
      const use = Math.min(me.snow, stage.need - s.prog);
      me.snow -= use; s.prog += use; S.sendTo(me.ws, { t: 'smc', n: me.snow });
      s.by.set(me.id, me.name);
      if (s.prog < stage.need) { sendState(t); return true; }
    }
    s.by.set(me.id, me.name); s.st++; s.prog = 0;
    sendState(t);
    if (s.st >= H.STAGES.length) { // ilk bitiren kazanır
      R.win = t;
      for (const p of members(t)) p.score += PRIZE;
      R.c.finish(`🏆 ${TEAM[t]} takım kardan adamını ilk bitirdi! ${names(t).join(', ')} +${PRIZE} 🎁`);
    } else R.c.emit({ text: `⛄ ${TEAM[t]}: ${stage.n} tamam! (${s.st}/${H.STAGES.length})` });
    return true;
  }

  // server.js catchUp: sonradan giren / yeniden bağlanan ikinci yeri görsün (takımlar etkinliğin pub'ıyla gider)
  function catchUp(ws) { if (R && S) S.sendTo(ws, sm2()); }
  // smMelt bekçisi: yarışta / sonrasında eski zamanlayıcı kardan adamı eritmesin (yalnızca kendi tamamlanışının zamanlayıcısı eritir)
  const meltOk = (sm, stay) => !R && !!sm.doneAt && Date.now() - sm.doneAt >= stay - 1000;
  return { def, add, catchUp, meltOk, active: () => !!R, POS_B };
};
