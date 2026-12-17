// 🔌 Yeniden bağlanan WebSocket (sunucu tarafı: server.js "Yeniden bağlanma" bölümü).
// game.js'teki `ws` ile aynı arayüz: send(), readyState, onopen/onmessage/onclose, addEventListener. Oyunun geri kalanı değişmeden çalışır.
//
// - Bağlantı koparsa sayfa yenilenmeden artan aralıklarla (0,5 → 1 → 2 → 4 → 8 → 10 sn) yeniden bağlanır, ekranın üstünde yazar.
// - Geri gelince sunucuya `resume` gönderir: aynı karakter, aynı yer, aynı puan.
//   * Aynı sunucu (kısa kopma): sunucu oyuncunun yerini 60 sn tutar, yeni bağlantı aynı oyuncuya geçer.
//   * Sunucu yeniden başladı (Render'da yeni sürüm): son bilinen durum (yer, puan, kılık, açık özellikler) gönderilir,
//     sunucu ilk 5 dk içinde makul sınırlarla kabul eder.
// - Sayfa yenilenirse lobiye düşmeden kaldığı yerden devam eder; sekme kapatılıp açılırsa lobide aynı karakter seçilince puanı geri gelir.
// - Sunucunun istemci dosyaları değiştiyse (server.js VER) sayfa kendini bir kez yeniler ve yenilemede-geri-dönme yoluyla kaldığı yerden sürer.
//   Aynı sürüm için ikinci kez (ya da 1 dk içinde yeniden) yenilemez: o zaman "Yeni sürüm var" şeridi çıkar, tıklayınca yeniler.
// - join / resume'da v: PROTO gönderir: sunucu bu bağlantıya yeni formları / fx'leri yollar (göndermeyen eski sayfaya süzülmüş hâli gider, server.js forOld).
const PROTO = 2;                      // server.js PROTO ile aynı
const VER_KEY = 'yh-verload';         // sessionStorage: { v, at } son kendiliğinden yenileme (döngü koruması)
const TAB_KEY = 'yh-char';            // sessionStorage: bu sekmede oynanan karakter
const recKey = c => `yh-c${c}`;       // localStorage: karakter başına { token, p, score, form, feat, at }
const FRESH_MS = 10 * 60000;          // bundan eski kayıttaki puan/yer sunucuya önerilmez
const store = (s, k, v) => { try { v == null ? s.removeItem(k) : s.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch {} };
const load = (s, k) => { try { return s.getItem(k); } catch { return null; } };
const loadRec = c => { try { return JSON.parse(load(localStorage, recKey(c))) || null; } catch { return null; } };

// ---- ekranın üstündeki küçük şerit ----
let bar = null, barTimer = 0, updateShown = false;
function banner(text, { click = null, color = '#0b1530ee', hideAfter = 0 } = {}) {
  if (updateShown && !click) return; // "yeni sürüm" uyarısı silinmesin
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'netbar';
    bar.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:100;padding:8px 16px;border-radius:12px;' +
      'font:600 15px "Segoe UI",system-ui,sans-serif;color:#fff;border:2px solid #ffd16699;box-shadow:0 4px 14px #0008;max-width:92vw;text-align:center';
    document.body.appendChild(bar);
  }
  clearTimeout(barTimer);
  bar.textContent = text; bar.style.background = color; bar.style.display = text ? 'block' : 'none';
  bar.style.cursor = click ? 'pointer' : 'default'; bar.onclick = click;
  if (hideAfter) barTimer = setTimeout(() => (bar.style.display = 'none'), hideAfter);
}
const reload = () => location.reload();

export class ReconnectingSocket extends EventTarget {
  constructor(url) {
    super();
    this.url = url;
    this.onopen = this.onmessage = this.onclose = this.onerror = null;
    this.tries = 0; this.timer = 0; this.opened = false; this.closed = false;
    this.inGame = false;    // game.js bu sayfada 'joined' aldı mı
    this.resuming = false;  // resume yanıtı beklenirken oyunun mesajları gönderilmez
    this.mode = '';         // 'reconnect' (kopma), 'reload' (sayfa yenilendi), 'lobby' (lobiden aynı karakter)
    this.char = Number(load(sessionStorage, TAB_KEY)) || 0;
    this.rec = this.char ? loadRec(this.char) : null;
    if (!this.rec?.token) this.char = 0;
    this.ver = null; this.myId = null; this.heldHello = null; this.queuedJoin = null; this.lastMsg = 0; this.savedAt = 0;
    if (location.search.includes('debug')) window.net = this;
    addEventListener('online', () => this.wake());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
    setInterval(() => { // yarı açık kalan bağlantı: sunucu her 66 ms'de bir yollar, 10 sn sessizlik = kopmuş
      const s = this.sock;
      if (s && s.readyState === 1 && this.lastMsg && Date.now() - this.lastMsg > 10000) { this.sock = null; s.onclose = s.onmessage = null; try { s.close(); } catch {} this.retry(); }
    }, 2000);
    this.connect();
  }
  // Oyun her zaman gönderebilir: bağlantı yokken ya da geri dönülürken lobideki "Eve Gir" bekletilir, diğer mesajlar atılır.
  get readyState() { return this.closed ? 3 : 1; }
  send(data) {
    if (typeof data === 'string' && !this.inGame && data.includes('"join"')) {
      let m; try { m = JSON.parse(data); } catch {}
      if (m?.t === 'join') {
        data = JSON.stringify({ ...m, v: PROTO });
        if (!this.ready()) { this.queuedJoin = data; return; }
        const rec = loadRec(Number(m.char));
        if (rec?.token) { this.char = Number(m.char); this.rec = rec; this.begin('lobby', data); return; } // bu tarayıcıda bu karakterle oynanmıştı
      }
    }
    if (this.ready()) this.sock.send(data);
  }
  ready() { return this.sock?.readyState === 1 && !this.resuming; }
  close() { clearTimeout(this.timer); this.closed = true; this.sock?.close(); }
  wake() { // sekme geri gelince / internet dönünce beklemeden dene
    if (this.closed || (this.sock && this.sock.readyState <= 1)) return;
    clearTimeout(this.timer); this.tries = 0; this.connect();
  }
  connect() {
    const s = this.sock = new WebSocket(this.url);
    s.onopen = () => {
      if (this.sock !== s) return;
      this.tries = 0; this.lastMsg = Date.now();
      if (this.inGame && this.char) this.begin('reconnect');
      else if (this.char && !this.autoTried) { this.autoTried = true; this.begin('reload'); } // sayfa yenilendi: lobiyi atla
      else { banner(''); this.probe(); this.flushJoin(); }
      if (!this.opened) { this.opened = true; this.emit('open', new Event('open')); }
    };
    s.onmessage = e => { if (this.sock === s) { this.lastMsg = Date.now(); this.receive(e.data); } };
    s.onclose = () => { if (this.sock === s && !this.closed) this.retry(); };
  }
  retry() {
    this.resuming = false; this.sock = null; clearTimeout(this.resumeT);
    const wait = Math.min(10000, 500 * 2 ** this.tries++);
    banner(`🔌 Sunucu bağlantısı koptu. Yeniden bağlanılıyor… (${this.tries}. deneme)`, { color: '#7a1020ee' });
    clearTimeout(this.timer); this.timer = setTimeout(() => this.connect(), wait);
  }
  begin(mode, join = null) {
    this.mode = mode; this.pendingJoin = join; this.resuming = true; this.busyTries = 0;
    this.sendResume();
  }
  sendResume() {
    if (this.sock?.readyState !== 1) return;
    const r = this.rec || {}, fresh = Date.now() - (r.at || 0) < FRESH_MS;
    this.sock.send(JSON.stringify({ t: 'resume', v: PROTO, token: r.token, char: this.char, reload: this.mode !== 'reconnect',
      ...(fresh && { p: r.p, score: r.score, form: r.form, board: r.board, cup: r.cup, sips: r.sips }), ...(fresh && this.mode !== 'lobby' && { feat: r.feat }),
      ...(this.mode === 'reconnect' && { pose: r.pose }) })); // poz yalnızca aynı sayfada (sayfa yenilenince oyuncu ayakta başlar)
    clearTimeout(this.resumeT); // eski sunucu 'resume' bilmiyorsa sonsuza dek beklemeyelim
    this.resumeT = setTimeout(() => { if (this.resuming) this.resumeFailed({ msg: 'Sunucu yanıt vermedi.' }); }, 6000);
  }
  probe() { // lobide: sekme kapatılıp açıldıysa bu tarayıcının az önce kopan oyuncusu sunucuda tutuluyor mu
    const tokens = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i); if (!/^yh-c\d+$/.test(k)) continue;
        const r = JSON.parse(localStorage.getItem(k)); if (r?.token && Date.now() - (r.at || 0) < 90000) tokens.push(r.token);
      }
    } catch {}
    if (tokens.length && this.sock?.readyState === 1) this.sock.send(JSON.stringify({ t: 'held', tokens }));
  }
  flushJoin() { const j = this.queuedJoin; this.queuedJoin = null; if (j) this.send(j); }
  emit(type, ev) { this['on' + type]?.(ev); this.dispatchEvent(ev); }
  deliver(m) { this.emit('message', new MessageEvent('message', { data: typeof m === 'string' ? m : JSON.stringify(m) })); }
  save(force) { // son bilinen durum: sunucu yeniden başlarsa geri getirmek için
    if (!this.char || !this.rec) return;
    if (force || Date.now() - this.savedAt > 2000) { this.savedAt = this.rec.at = Date.now(); store(localStorage, recKey(this.char), this.rec); }
  }
  receive(raw) {
    if (this.reloading) return; // 🆕 sayfa yenileniyor: oyuna bir şey gitmesin
    let m; try { m = JSON.parse(raw); } catch { return this.deliver(raw); }
    if (m.t === 'hello') {
      if (m.ver) { if (this.ver && m.ver !== this.ver && !this.autoReload(m.ver)) this.showUpdate(); this.ver ||= m.ver; }
      if (this.reloading) return;
      if (this.resuming || this.inGame) { this.heldHello = m; return; } // yeniden bağlanırken verilen geçici kimlik oyuna gitmez
      this.myId = m.id;
    } else if (m.t === 'held') { this.heldIds = new Set(m.ids); return; }
    else if (m.t === 'resumed') return this.resumed(m);
    else if (m.t === 'resume_fail') return this.resumeFailed(m);
    else if (m.t === 'kicked') {
      this.closed = true; clearTimeout(this.timer); store(sessionStorage, TAB_KEY, null);
      return banner('Bu karakterle başka bir sekmede oynanıyor. Bu sekmeyi kapatabilirsin.', { click: reload, color: '#7a1020ee' });
    }
    if (this.resuming) return; // resume yanıtından önce gelen (geçici bağlantıya ait) anlık görüntüleri atla
    if (m.t === 'joined') {
      this.inGame = true; this.char = m.char; store(sessionStorage, TAB_KEY, String(m.char));
      this.rec = { token: m.token }; this.save(true); this.leaveButton();
    } else if (m.t === 'snap' && !this.inGame && this.heldIds?.size) { // lobide: bu tarayıcıda kopan kendi oyuncumuz "kullanımda" görünmesin
      m.players = m.players.filter(p => !this.heldIds.has(p.id)); raw = JSON.stringify(m);
    } else if (m.t === 'snap' && this.inGame && this.rec) {
      const mine = m.players?.find(p => p.id === this.myId);
      if (mine) Object.assign(this.rec, { p: mine.p, score: mine.score, form: mine.form || 0, pose: mine.pose || null, cup: mine.cup || null, sips: mine.sips || 0 });
      if (m.players) this.rec.board = Object.fromEntries(m.players.map(p => [p.char, p.score])); // tanık: sunucu yeniden başlarsa puanları karşılaştırır
      if (m.feat) this.rec.feat = m.feat;
      this.save();
    }
    this.deliver(raw);
  }
  resumed(m) {
    this.resuming = false; clearTimeout(this.resumeT);
    this.myId = m.id; this.heldHello = null; this.queuedJoin = null;
    this.char = m.char; this.rec = { ...(this.rec || {}), token: m.token }; this.save(true);
    store(sessionStorage, TAB_KEY, String(m.char));
    this.deliver({ t: 'hello', id: m.id, spots: m.spots });
    if (!this.inGame) { this.inGame = true; this.deliver({ t: 'joined', char: m.char, p: m.p, feat: m.feat }); this.leaveButton(); }
    const text = this.mode === 'reconnect' ? '✅ Yeniden bağlandı, oyun kaldığı yerden sürüyor.' : m.restored ? '✅ Kaldığın yerden devam ediyorsun.' : '';
    banner(text, { color: '#1b6e64ee', hideAfter: 2500 });
  }
  resumeFailed(m) {
    // yenilenen sekmenin eski bağlantısı sunucuda henüz kapanmamış olabilir: biraz bekleyip tekrar dene
    if (m.busy && this.mode === 'reload' && this.busyTries++ < 2) { clearTimeout(this.resumeT); this.resumeT = setTimeout(() => this.sendResume(), 1500); return; }
    this.resuming = false; clearTimeout(this.resumeT);
    if (this.mode === 'lobby') { this.char = 0; if (this.sock?.readyState === 1) this.sock.send(this.pendingJoin); return; } // normal katılış
    this.char = 0; store(sessionStorage, TAB_KEY, null);
    if (this.mode === 'reconnect') return banner(`⚠️ ${m.msg} Lobiye dönmek için tıkla.`, { click: reload, color: '#7a1020ee' });
    if (this.heldHello) { this.myId = this.heldHello.id; this.deliver(this.heldHello); this.heldHello = null; } // sayfa yenilenmişti: normal lobi
    banner(m.busy ? `ℹ️ ${m.msg}` : '', { hideAfter: 4000 });
    this.flushJoin();
  }
  leaveButton() { // 🚪 karakter değiştir: karakteri bırakıp lobiye döner (ses düğmelerinin yanında, telefonda da)
    if (document.getElementById('leaveBtn')) return;
    const box = document.getElementById('sndBox'), b = document.createElement('button');
    if (!box) return;
    b.id = 'leaveBtn'; b.textContent = '🚪'; b.title = 'Karakter değiştir / lobiye dön';
    b.onclick = () => {
      if (!confirm('Karakterini bırakıp lobiye dönmek istiyor musun? Puanın sıfırlanır.')) return;
      if (this.sock?.readyState === 1) this.sock.send(JSON.stringify({ t: 'leave' }));
      store(localStorage, recKey(this.char), null); store(sessionStorage, TAB_KEY, null);
      this.closed = true; setTimeout(reload, 150);
    };
    box.appendChild(b);
  }
  autoReload(v) { // 🆕 yeni sürüm: bir kez kendiliğinden yenile; kayıt (yer, puan, kılık) önce yazılır, yenilenen sayfa 'reload' yoluyla geri döner
    let last = null; try { last = JSON.parse(load(sessionStorage, VER_KEY)); } catch {}
    if (last && (last.v === v || Date.now() - (last.at || 0) < 60000)) return false; // aynı sürüm için bir kez; iki sunucu arasında gidip gelirse döngüye girmesin
    store(sessionStorage, VER_KEY, { v, at: Date.now() });
    this.save(true);
    this.reloading = this.closed = true; clearTimeout(this.timer); clearTimeout(this.resumeT); // oyun artık bir şey göndermesin
    banner('🆕 Oyunun yeni sürümü geldi, sayfa yenileniyor…', { color: '#1b6e64ee' });
    setTimeout(reload, 400);
    return true;
  }
  showUpdate() {
    banner('🆕 Oyunun yeni sürümü var. Uygun bir anda yenilemek için buraya tıkla.', { click: reload, color: '#1b6e64ee' });
    updateShown = true;
  }
}
