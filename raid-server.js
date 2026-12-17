// 👹 Uzun Adam Baskını (yalnızca admin başlatır, 60 sn): ışıklar söner, 3 sn sonra Uzun Adam ön kapıdan evin İÇİNE girer
// ve oyuncuları kovalar. Bahçe kapalı olsa da gelir; bitince ön kapıdan çıkıp bahçedeki yoluna döner (bahçe ayarına dokunmaz).
// B4'ün etkinlik çatısına EV.register('raid', RAID.def) ile bağlanır. server.js'te ayrıca kanca satırları: monsterStep'te drive, 'hide' mesajı.
//
// Kararlar:
// - Yol bulma: evin duvarları (kapı boşluklarıyla) çizgi parçası olarak burada. Uzun Adam hedefi doğrudan görüyorsa (duvar kesmiyorsa)
//   düz yürür, görmüyorsa kapı / oda yol noktaları üzerinden en kısa yolu (Dijkstra) izler. Duvardan hiç geçmez; eşyaların içinden geçer.
// - Görme: 9 m içinde ve arada duvar yoksa görür (kapıdan, aynı odadan). Görmediğini 3 sn sonra bırakır, son gördüğü yere bakıp devriyeye döner.
// - Üst kat yok. Bodrum, kafe ve lunapark evden uzak ayrı alanlar: Uzun Adam oraya gitmez, ama oraya kaçan "baskından kaçmış" sayılır
//   ve +3'ü kaybeder (yakalanmış sayılmaz). Bahçe açıksa bahçeye kaçanı da kovalar (bahçe kapalıyken ön kapı kapalı, kaçış yok).
// - Saklanma: baskında saklambaç açık olmasa da evdeki saklanma yerleri (bahçe açıksa bahçedekiler de) kullanılır; bodrumdaki fıçılar hariç.
//   Uzun Adam 9-13 sn'de bir rastgele bir saklanma yerine gidip 1,5 sn bakar; orada saklanan yakalanır. Dolu yerin seçilme ağırlığı 2
//   (10 yerde tek saklanan için bir bakışta ~%18, baskın boyunca ~%45 bulunma): saklanmak işe yarar ama 60 sn güvenli değil.
// - Yakalanma: bugünkü sonuç (hediyesini düşürür, evin Uzun Adam'a en uzak köşesine ışınlanır, 'caught' duyurusu) + etkinlik puanı yok.
//   Yakalanan 5 sn dokunulmaz (ışınlandığı yerde hemen yeniden yakalanmasın).
// - +3: baskın başladığında evde / bahçede olup sonuna kadar hiç yakalanmayan ve kaçmayan herkese. Sonradan girene yok (kovalanır ama).
// - Yetenekler aynı kurallarla: görünmez (🔥 Tilki Ateşi, 🌫️ admin) görülmez, yüksekte duran (aloft) / uçan yakalanmaz, güvenli bölge sayılır,
//   🦌 kükreme dondurur (dondurma monsterStep'in ilk satırında; drive ondan sonra çağrılır), 🐾 Kurt atılışıyla kaçar.
// - Baskın bildirimleri çatının 'event' mesajıyla gider (eski sayfalara gitmez). 'chase' / 'caught' eskilere de gider. Eski sayfa Uzun Adam'ı evin içinde görür, çökmez.

const WARN_MS = 3000, HUNT_MS = 60000, LEAVE_MAX = 20000, SURVIVE = 3;
const WALK = 1.7, CHASE = 3.4, SEE_R = 9, LOSE_MS = 3000, CATCH_R = 0.9, SAFE_MS = 5000;
const LOOK_EVERY = [9000, 13000], LOOK_MS = 1500, BUSY_W = 2;
const DOOR_OUT = [0, 9.5], DOOR_IN = [0, 5.8];
const RESPAWNS = [[-1.5, -2.5], [6.5, -3.5], [6.5, 3.8], [-7, 3.5], [-6.5, -2]]; // yakalanan bunlardan Uzun Adam'a en uzağına
// Duvarlar [x1, z1, x2, z2] (public/game.js wallX / wallZ ile aynı; pencere de geçilmez, kapı boşlukları açık)
const WALLS = [
  [-10, -7, 10, -7],                                         // kuzey
  [-10, 7, -1, 7], [1, 7, 10, 7],                            // güney, ortada ön kapı
  [-10, -7, -10, 7], [10, -7, 10, 7],                        // batı, doğu
  [2, -7, 2, -4.6], [2, -3, 2, 2.4], [2, 4, 2, 7],           // salon | mutfak + yatak odası (iki kapı)
  [2, 0, 5, 0], [6.6, 0, 10, 0],                             // mutfak | yatak odası (kapı x 5..6,6)
];
// Yol noktaları: odalar, kapıların iki yanı, ön kapı, evin çevresi
const NODES = [
  [-6.5, -3], [-6.5, 3.5], [-2, -3.5], [-2, 3], [-0.5, 0],   // salon
  [1.1, -3.8], [2.9, -3.8], [1.1, 3.2], [2.9, 3.2],          // salon kapıları
  [6, -3.5], [8.5, -2],                                      // mutfak
  [5.8, -1], [5.8, 1],                                       // mutfak | yatak odası kapısı
  [6, 3.6], [8.5, 4.2],                                      // yatak odası
  [0, 5.8], [0, 8.3],                                        // ön kapı (iç, dış)
  [0, 10], [-6, 9.5], [6, 9.5], [-12.5, 9.5], [12.5, 9.5], [-12.5, 0], [12.5, 0], [-12.5, -9.5], [12.5, -9.5], [0, -9.5],
];

// ---------- geometri ----------
function segDist(ax, az, bx, bz, cx, cz, dx, dz) { // iki parça arası en kısa uzaklık
  const cross = (ux, uz, vx, vz) => ux * vz - uz * vx;
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = cross(rx, rz, sx, sz);
  if (den !== 0) {
    const t = cross(cx - ax, cz - az, sx, sz) / den, u = cross(cx - ax, cz - az, rx, rz) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return 0;
  }
  const pd = (px, pz, x1, z1, x2, z2) => {
    const vx = x2 - x1, vz = z2 - z1, l = vx * vx + vz * vz;
    const k = l ? Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / l)) : 0;
    return Math.hypot(px - x1 - k * vx, pz - z1 - k * vz);
  };
  return Math.min(pd(ax, az, cx, cz, dx, dz), pd(bx, bz, cx, cz, dx, dz), pd(cx, cz, ax, az, bx, bz), pd(dx, dz, ax, az, bx, bz));
}
const clear = (ax, az, bx, bz, r = 0) => WALLS.every(w => segDist(ax, az, bx, bz, ...w) > r);
// yol noktaları arası kenarlar (bir kez): arada duvar yoksa (0,3 m pay)
const EDGES = NODES.map((a, i) => NODES.map((b, j) => (i !== j && clear(a[0], a[1], b[0], b[1], 0.3) ? [j, Math.hypot(a[0] - b[0], a[1] - b[1])] : null)).filter(Boolean));
function route(fx, fz, tx, tz) { // ilk gidilecek nokta (doğrudan görüyorsa hedefin kendisi)
  if (clear(fx, fz, tx, tz, 0.15)) return [tx, tz];
  const near = (x, z) => NODES.map((n, i) => [i, Math.hypot(n[0] - x, n[1] - z)]).filter(([i]) => clear(x, z, NODES[i][0], NODES[i][1], 0.05));
  const from = near(fx, fz), to = new Map(near(tx, tz).map(([i, d]) => [i, d]));
  if (!from.length || !to.size) { // duvara sürtünmüş: en yakın noktaya dön
    const n = NODES.reduce((b, n) => (Math.hypot(n[0] - fx, n[1] - fz) < Math.hypot(b[0] - fx, b[1] - fz) ? n : b));
    return [n[0], n[1]];
  }
  const dist = new Array(NODES.length).fill(Infinity), first = new Array(NODES.length).fill(-1), done = new Set();
  for (const [i, d] of from) { dist[i] = d; first[i] = d < 0.25 ? -1 : i; } // -1: zaten o noktada (ilk adım bir sonraki nokta olur)
  let best = Infinity, bestFirst = -1;
  while (done.size < NODES.length) {
    let u = -1;
    for (let i = 0; i < NODES.length; i++) if (!done.has(i) && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || dist[u] >= best) break;
    done.add(u);
    if (to.has(u) && dist[u] + to.get(u) < best) { best = dist[u] + to.get(u); bestFirst = first[u] < 0 ? -2 : first[u]; }
    for (const [v, w] of EDGES[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; first[v] = first[u] < 0 ? v : first[u]; }
  }
  if (bestFirst === -2) return [tx, tz]; // bulunduğu noktadan hedef görünüyor
  const n = NODES[bestFirst >= 0 ? bestFirst : from[0][0]];
  return [n[0], n[1]];
}

// S: server.js'ten { broadcast, sendTo, feat, displayName, players(), monster (getter), backToPath, HIDE_SPOTS, invisible, aloft, inSafe,
//    inHouse, inYard, dropGift, tp, hsActive() }
// Dönen { def, drive, hide, canHide, on }: def → EV.register('raid', RAID.def) (çatı: admin denetimi, tek etkinlik, saklambaçla çakışma,
// sayaç, başlangıç / bitiş duyurusu ve sesi, sonradan girene bildirme). drive / hide server.js'teki kanca satırlarından.
module.exports = function raid(S) {
  let R = null; // { st: 'warn'|'hunt'|'leave', until, eligible:Set, caught:Set, fled:Set, chase, seenAt, last:[x,z], look, nextLook, wp, wpAt, goal, c }
  const send = (ws, o) => { if (S.sendTo) S.sendTo(ws, o); else if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const live = p => p && p.joined && !p.away;
  const inPlay = p => S.inHouse(p.p) || (S.feat.yard && S.inYard(p.p)); // Uzun Adam'ın gidebildiği yer
  const spotOk = s => !s.a || (s.a === 'yard' && S.feat.yard);         // bodrumdaki fıçılar baskında yok
  let M = null;

  const def = {
    name: '👹 Uzun Adam Baskını', ms: WARN_MS + HUNT_MS, noHs: true,
    start(c, { now }) {
      M = S.monster;
      R = { st: 'warn', until: now + WARN_MS, caught: new Set(), fled: new Set(), eligible: new Set(), c, cst: c.st }; // c her çağrıda yeni nesne; c.st aynı kalır
      M.chase = null; c.pub.st = 'warn';
      return `Işıklar sönüyor... ${WARN_MS / 1000} sn içinde saklanın ya da kaçın!`;
    },
    step(c, now) {
      if (!R || R.cst !== c.st) return;
      R.c = c;
      if (R.st === 'warn' && now >= R.until) return hunt(c, now);
      if (R.st !== 'hunt') return;
      for (const id of R.eligible) { // kafe / lunapark / bodruma giden ya da oyundan çıkan +3'ü kaybeder (yakalanmış sayılmaz)
        if (R.fled.has(id) || R.caught.has(id)) continue;
        const p = S.players().get(id);
        if (!p || !p.joined) { R.fled.add(id); continue; }
        if (!p.away && !S.inHouse(p.p) && !S.inYard(p.p)) {
          R.fled.add(id); send(p.ws, { t: 'fx', kind: 'msg', text: `🚪 Baskından kaçtın: hayatta kalma puanı (+${SURVIVE}) yok.` });
        }
      }
    },
    timeout() { // süre doldu: sağ çıkanlara +3
      if (!R) return null;
      const surv = [];
      for (const id of R.eligible) {
        const p = S.players().get(id);
        if (!live(p) || R.caught.has(id) || R.fled.has(id)) continue;
        p.score += SURVIVE; surv.push(S.displayName(p));
      }
      return surv.length ? `👹 Baskın bitti! Baskından sağ çıkanlar: ${surv.join(', ')} (+${SURVIVE} 🏆)` : '👹 Baskın bitti. Baskından sağ çıkan olmadı!';
    },
    end() { // her bitişte (süre, hata): Uzun Adam ön kapıdan çıkar, saklananlar çıkar
      if (!R) return {};
      if (!S.hsActive()) for (const p of S.players().values()) if (p.hidden >= 0) p.hidden = -1;
      R.st = 'leave'; R.until = Date.now() + LEAVE_MAX; R.chase = null; R.look = null; R.last = null; R.wp = null; R.c = null; M.chase = null;
      return {};
    },
  };

  function hunt(c, now) {
    R.st = 'hunt'; R.until = now + HUNT_MS; R.nextLook = now + 6000; R.chase = null; R.look = null; R.wp = null;
    M.x = DOOR_OUT[0]; M.z = DOOR_OUT[1]; M.r = Math.PI; M.anim = 'walk'; M.chase = null; M.wait = 0; M.cool = 0; R.froze = M.frozen || 0; // ön kapının önünde belirir
    for (const p of S.players().values()) if (live(p) && inPlay(p)) R.eligible.add(p.id);
    c.pub.st = 'hunt'; c.setLeft(HUNT_MS);
    c.emit({ st: 'hunt', ms: HUNT_MS, p: [M.x, 0, M.z] });
  }

  // Uzun Adam'ın hedefe yürümesi (duvardan geçmez). Vardıysa true
  function walk(tx, tz, speed, dt, now) {
    const d = Math.hypot(tx - M.x, tz - M.z);
    if (d < 0.1) return true;
    if (!R.wp || now - R.wpAt > 350 || R.goal[0] !== tx || R.goal[1] !== tz || Math.hypot(R.wp[0] - M.x, R.wp[1] - M.z) < 0.15) {
      R.wp = route(M.x, M.z, tx, tz); R.wpAt = now; R.goal = [tx, tz];
    }
    const [wx, wz] = R.wp, dx = wx - M.x, dz = wz - M.z, dd = Math.hypot(dx, dz);
    if (dd < 0.01) { R.wp = null; return false; }
    const s = Math.min(dd, speed * dt), nx = M.x + dx / dd * s, nz = M.z + dz / dd * s;
    if (!clear(M.x, M.z, nx, nz)) { R.wp = null; return false; } // güvenlik: asla duvarı kesmez
    M.x = nx; M.z = nz; M.r = Math.atan2(dx, dz);
    return false;
  }

  const target = (p, now) => live(p) && p.hidden < 0 && inPlay(p) && !S.aloft(p, now) && !S.inSafe(p.p) && !S.invisible(p, now) && now > (p.raidSafe || 0);
  const sees = p => Math.hypot(p.p[0] - M.x, p.p[2] - M.z) < SEE_R && clear(M.x, M.z, p.p[0], p.p[2]);

  function catchP(p, now, how) {
    R.caught.add(p.id); R.chase = null; R.look = null;
    M.r = Math.atan2(p.p[0] - M.x, p.p[2] - M.z);
    S.dropGift(p); p.hidden = -1; p.raidSafe = now + SAFE_MS;
    const far = RESPAWNS.reduce((b, s) => (Math.hypot(s[0] - M.x, s[1] - M.z) > Math.hypot(b[0] - M.x, b[1] - M.z) ? s : b));
    S.tp(p, [far[0], 0, far[1]], true);
    S.broadcast({ t: 'fx', kind: 'caught', id: p.id, name: S.displayName(p), ...(how && { how }) });
    M.wait = 2; M.anim = 'idle';
  }

  // monsterStep'ten (donma denetiminden sonra) çağrılır: baskında Uzun Adam'ı bu sürer, true döner
  function drive(dt, now) {
    if (!R) return false;
    if (R.st !== 'leave' && !R.c) { R = null; return false; } // çatı etkinliği bitirdiyse (hata vb.)
    if (R.st === 'warn') { M.anim = 'idle'; return true; } // uyarıda olduğu yerde bekler (hunt başında kapıya gelir)
    if (R.st === 'leave') {
      if (walk(DOOR_OUT[0], DOOR_OUT[1] + 0.5, WALK * 1.3, dt, now) || now > R.until) { R = null; M.wait = 1; S.backToPath(); return false; }
      M.anim = 'walk'; return true;
    }
    if ((M.frozen || 0) > (R.froze || 0)) { R.froze = M.frozen; R.chase = null; R.last = null; R.look = null; } // 🦌 kükreme: kovalamayı bırakır
    if (M.wait > 0) { M.wait -= dt; M.anim = 'idle'; return true; }
    const calm = now < (M.cool || 0); // kükremeden sonra kısa süre kimseye saldırmaz (roarHit m.cool)
    // kovalama
    if (R.chase) {
      const p = S.players().get(R.chase);
      if (!target(p, now)) { R.chase = null; R.last = null; }
      else {
        if (sees(p)) { R.seenAt = now; R.last = [p.p[0], p.p[2]]; }
        if (now - R.seenAt > LOSE_MS) R.chase = null; // izini kaybetti: son gördüğü yere bakar
        else {
          if (Math.hypot(p.p[0] - M.x, p.p[2] - M.z) < CATCH_R) { catchP(p, now); return true; }
          walk(R.last[0], R.last[1], CHASE, dt, now); M.anim = 'run'; return true;
        }
      }
    }
    // gören var mı
    let best = null, bd = Infinity;
    for (const p of calm ? [] : S.players().values()) {
      if (!target(p, now) || !sees(p)) continue;
      const d = Math.hypot(p.p[0] - M.x, p.p[2] - M.z); if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      R.chase = best.id; R.seenAt = now; R.last = [best.p[0], best.p[2]]; R.look = null;
      S.broadcast({ t: 'fx', kind: 'chase', id: best.id, name: S.displayName(best) });
      M.anim = 'run'; return true;
    }
    if (R.last) { // son gördüğü yer
      if (walk(R.last[0], R.last[1], WALK, dt, now)) { R.last = null; M.wait = 1; }
      M.anim = 'walk'; return true;
    }
    // saklanma yerine bakma
    if (!R.look && now > R.nextLook) {
      const spots = S.HIDE_SPOTS.map((s, i) => ({ s, i })).filter(o => spotOk(o.s));
      const busy = new Set([...S.players().values()].filter(p => live(p) && p.hidden >= 0).map(p => p.hidden));
      const w = spots.map(o => (busy.has(o.i) ? BUSY_W : 1)); let r = Math.random() * w.reduce((a, b) => a + b, 0);
      const pick = spots.find((o, k) => (r -= w[k]) < 0) || spots[0];
      R.look = { i: pick.i, x: pick.s.x, z: pick.s.z, at: 0 };
    }
    if (R.look) {
      const L = R.look;
      if (!L.at) {
        const d = Math.hypot(L.x - M.x, L.z - M.z);
        if (d > 1.1) { walk(L.x, L.z, WALK, dt, now); M.anim = 'walk'; return true; }
        L.at = now; M.r = Math.atan2(L.x - M.x, L.z - M.z);
        if (R.c) R.c.emit({ st: 'look', p: [L.x, 0, L.z], n: S.HIDE_SPOTS[L.i].n });
      }
      M.anim = 'idle';
      if (now - L.at < LOOK_MS) return true;
      const found = [...S.players().values()].filter(p => live(p) && p.hidden === L.i && !S.invisible(p, now) && now > (p.raidSafe || 0));
      for (const p of found) catchP(p, now, 'look');
      R.look = null; R.nextLook = now + LOOK_EVERY[0] + Math.random() * (LOOK_EVERY[1] - LOOK_EVERY[0]);
      if (found.length) M.wait = 2;
      return true;
    }
    // devriye: rastgele bir oda noktası (evin içi)
    if (!R.patrol || walk(R.patrol[0], R.patrol[1], WALK, dt, now)) R.patrol = NODES[Math.floor(Math.random() * 15)];
    M.anim = 'walk';
    return true;
  }

  // baskın sırasında saklambaç olmadan saklanma (server.js 'hide' dalı: hs yoksa buraya)
  function hide(me, i) {
    const s = S.HIDE_SPOTS[i];
    if (!R || R.st === 'leave' || !s || !spotOk(s) || me.hidden >= 0 || Math.hypot(me.p[0] - s.x, me.p[2] - s.z) > 2.2) return;
    if ([...S.players().values()].some(p => p !== me && p.hidden === i)) return send(me.ws, { t: 'fx', kind: 'msg', text: 'Orada biri saklanıyor.' });
    const seen = R.st === 'hunt' && R.chase === me.id && sees(me); // gözünün önünde saklandı: gidip oraya bakar
    S.dropGift(me); me.hidden = i; S.tp(me, [s.x, 0, s.z]);
    if (seen) { R.chase = null; R.last = null; R.look = { i, x: s.x, z: s.z, at: 0 }; }
  }

  return {
    def, drive, hide,
    canHide: () => !!R && R.st !== 'leave', // server.js 'hide' dalı: saklambaç yokken de saklanılır
    on: () => !!R,                          // Uzun Adam baskın kipinde (çıkış dahil)
    _dbg: { route, clear, NODES, EDGES, get R() { return R; } },
  };
};
