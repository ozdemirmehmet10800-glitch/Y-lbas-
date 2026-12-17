// 🔊 Oyun sesleri — hepsi ElevenLabs ile üretildi, dosyalar public/sounds/ klasöründe.
// Ses efektleri (Sound Effects v3), Türkçe seslendirmeler (Eleven v4), şömine / rüzgâr döngüleri ve arka plan müziği (Music v2.5).
// Bir dosya yüklenemezse sfx() false döner; game.js o zaman eski bip sesini çalar.

const SFX = {
  pickup: ['pickup'], deliver: ['deliver'], jump: ['jump1', 'jump2', 'jump3'],
  snow_throw: ['snow_throw1', 'snow_throw2', 'snow_throw3'], snow_hit: ['snow_hit1', 'snow_hit2', 'snow_hit3'],
  special: ['special'], stun: ['stun'], transform: ['transform'],
  stare: ['stare'], chase: ['chase'], caught: ['caught'], trapdoor: ['trapdoor'],
  hs_start: ['hs_start'], found: ['found'], feat: ['feat'], chat: ['chat'],
  step_wood: ['step_wood'], step_snow: ['step_snow_s1', 'step_snow_s2', 'step_snow_s3', 'step_snow_s4'], // karda: yumuşak, 4 çeşit
  // seslendirmeler
  v_sobe: ['v_sobe'],       // ebe: "Önüm, arkam, sağım, solum... sobe! Saklanmayan ebe!"
  v_see: ['v_see'],         // Uzun Adam fısıltısı: "Seni... görüyorum..."
  v_chase: ['v_chase'],     // Uzun Adam fısıltısı: "Kaçamazsın..."
  v_hohoho: ['v_hohoho'],   // "Ho ho ho! Mutlu yıllar!" (altın / gizli hediye teslim edilince)
  // 🎆 havai fişek ve yılbaşı geri sayımı (fireworks.js), kafede yudum
  fw_launch: ['fw_launch'], fw_boom: ['fw_boom'], fw_crackle: ['fw_crackle'], crowd_cheer: ['crowd_cheer'], sip: ['sip'],
  v_countdown: ['v_countdown'], // "On! Dokuz! ... Bir! MUTLU YILLAR!" (sfxPart ile sayı sayı çalınır)
  // 🎡 lunapark, otobüs, yeme, kardan adam
  bus_go: ['bus_go'], bus_arrive: ['bus_arrive'], eat: ['eat1', 'eat2'], snow_pack: ['snow_pack1', 'snow_pack2'],
  // ⛄ kardan adam (snowman.js çağırır; konumlu: sfx('sm_add', { pos: [x, 0, z] }))
  sm_take: ['sm_take1', 'sm_take2'], sm_add: ['sm_add1', 'sm_add2'], sm_deco: ['sm_deco1', 'sm_deco2'], sm_done: ['sm_done'], sm_melt: ['sm_melt'],
  // 🎪 etkinlikler (events.js): başlangıç / bitiş, düşen hediye, altın bulundu; duyurular (Eleven v4, Ahmet Görgöz)
  ev_start: ['ev_start'], ev_end: ['ev_end'], gift_drop: ['gift_drop'], ev_gold: ['ev_gold'],
  v_ev_rain: ['v_ev_rain'], v_ev_storm: ['v_ev_storm'], v_ev_party: ['v_ev_party'], v_ev_hunt: ['v_ev_hunt'],
  // 🪑🥔 oyunlu etkinlikler (events-games.js): eleme düdüğü, patatesin tik takı ve patlaması
  ev_whistle: ['ev_whistle'], ev_tick: ['ev_tick'], ev_boom: ['ev_boom'],
};
const LOOPS = { fire: 'fire_loop', fire2: 'fire_loop', wind: 'wind_loop', music: 'music', luna: 'luna_loop', storm: 'storm_loop', party: 'party_music' }; // fire2: bahçedeki çardağın ateşi
const LOOP_END = { party: 26 }; // 🪩 parti müziği 120 BPM: 26. sn (13 ölçü) başa en iyi oturan nokta; son 2 sn sönüyor
const MUSIC_VOL = 0.2;
const url = f => `sounds/${f}.mp3`;

// Kısa efektler sayfa açılınca indirilmeye başlar (küçükler); müzik ve döngüler oyuna girince.
const pre = {};
for (const files of Object.values(SFX)) for (const f of files) pre[f] = fetch(url(f)).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null);

const prefs = { snd: localStorage.getItem('snd') !== '0', mus: localStorage.getItem('mus') !== '0' };
let ctx = null, master, sfxBus, musBus, fireGain, windGain, windLP, fire2Gain, lunaGain, stormGain, partyGain, stormOn = false, partyOn = false, lunaOn = false, fire2On = false, yardFire = null;
const bufs = {};           // ad -> [{ b, off, norm }]
const last = {};           // aynı varyasyon üst üste çalmasın
const listener = { x: 0, z: 0, on: false };
let duckUntil = 0;

// Kodlayıcının başa koyduğu sessizliği atla, ses seviyelerini eşitle
function prep(b) {
  const d = b.getChannelData(0);
  let peak = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
  let s = 0; const th = peak * 0.04; while (s < d.length && Math.abs(d[s]) < th) s++;
  return { b, off: Math.max(0, s / b.sampleRate - 0.004), norm: peak > 0 ? Math.min(6, Math.max(0.5, 0.85 / peak)) : 1 };
}
// Döngünün baş ve sonundaki dijital sessizliği kes ki dikiş yerinde boşluk olmasın
function loopBounds(b) {
  const d = b.getChannelData(0);
  let a = 0, z = d.length - 1;
  while (a < z && Math.abs(d[a]) < 1e-4) a++;
  while (z > a && Math.abs(d[z]) < 1e-4) z--;
  return [a / b.sampleRate, (z + 1) / b.sampleRate];
}
async function decode(ab) { if (!ab) return null; try { return await ctx.decodeAudioData(ab); } catch { return null; } }
function gain(v, to) { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }

async function startLoop(name, out) {
  const b = await decode(await fetch(url(LOOPS[name])).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  if (!b) return;
  const p = prep(b), [s, e0] = loopBounds(b), e = Math.min(e0, LOOP_END[name] ?? e0); // LOOP_END: sonu sönen parçada ritme denk gelen döngü sonu
  const src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = s; src.loopEnd = e;
  src.connect(gain(name === 'music' ? 1 : p.norm, out)); src.start(0, s);
}

// Kullanıcı bir şeye tıklayınca çağrılır (tarayıcılar sesi ancak o zaman açar)
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = gain(prefs.snd ? 1 : 0, ctx.destination);
  sfxBus = gain(0.9, master);
  musBus = gain(prefs.mus ? MUSIC_VOL : 0, master);
  fireGain = gain(0, master);
  windLP = ctx.createBiquadFilter(); windLP.type = 'lowpass'; windLP.frequency.value = 8000; windLP.connect(master);
  windGain = gain(0, windLP);
  fire2Gain = gain(0, master); lunaGain = gain(0, master); stormGain = gain(0, windLP); partyGain = gain(0, master); // döngüleri ilk gerektiğinde indirilir
  for (const files of Object.values(SFX)) for (const f of files) pre[f].then(decode).then(b => { if (b) (bufs[f] = prep(b)); });
  startLoop('fire', fireGain); startLoop('wind', windGain); startLoop('music', musBus);
  updateButtons();
  return ctx;
}
export const sfxOut = () => sfxBus || ctx?.destination; // game.js'teki bip sesleri de ses düğmesine uysun

const vec = p => (Array.isArray(p) ? { x: p[0], z: p[2] } : p);
// sfx('jump', { vol, rate, vary: hız oynaması, at: gecikme (sn), pos: dünyadaki yeri (uzaklaştıkça kısılır), range })
export function sfx(name, o = {}) {
  if (!ctx) return false;
  const files = (SFX[name] || []).filter(f => bufs[f]);
  if (!files.length) return false;
  let vol = o.vol ?? 1;
  if (o.pos && listener.on) {
    const p = vec(o.pos), d = Math.hypot(p.x - listener.x, p.z - listener.z);
    vol *= Math.max(0, 1 - d / (o.range || 22)) ** 1.5;
    if (vol < 0.01) return true;
  }
  let f = files[Math.floor(Math.random() * files.length)];
  if (files.length > 1 && f === last[name]) f = files[(files.indexOf(f) + 1) % files.length];
  last[name] = f;
  const it = bufs[f], src = ctx.createBufferSource();
  src.buffer = it.b;
  src.playbackRate.value = (o.rate ?? 1) * (1 + (o.vary || 0) * (Math.random() * 2 - 1));
  src.connect(gain(vol * it.norm, lowpass(o.lp)));
  src.start(ctx.currentTime + (o.at || 0), it.off);
  return true;
}
// o.lp: boğuk duyulsun diye alçak geçiren süzgeç (Hz), örn. içeriden duyulan havai fişek
function lowpass(hz) {
  if (!hz) return sfxBus;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.connect(sfxBus); return f;
}
// Bir dosyanın sadece bir parçası (start..start+dur sn, dosyanın başından): geri sayımda her sayı ekrandaki rakamla çalar
export function sfxPart(name, start, dur, o = {}) {
  if (!ctx) return false;
  const f = (SFX[name] || []).find(n => bufs[n]);
  if (!f) return false;
  const it = bufs[f], src = ctx.createBufferSource(), g = gain(0, sfxBus), t = ctx.currentTime + (o.at || 0), v = (o.vol ?? 1) * it.norm;
  src.buffer = it.b; src.connect(g);
  g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + Math.max(0, dur - 0.05)); g.gain.linearRampToValueAtTime(0, t + dur); // sonu tıkırdamasın
  src.start(t, start, dur);
  return true;
}
// Korkulu anlarda müzik birkaç saniye kısılır
export function duck(sec = 4) { duckUntil = Math.max(duckUntil, performance.now() + sec * 1000); }

// Her karede: dinleyicinin yeri, şömine çıtırtısı (salonda yaklaştıkça artar), rüzgâr (bahçede açık, içeride boğuk), müzik kısma
// zone: 'lobby' | 'house' | 'yard' | 'cellar'
export function updateAudio(dt, pos, zone, firePos) {
  if (pos) { listener.x = pos.x; listener.z = pos.z; listener.on = true; } else listener.on = false;
  if (!ctx) return;
  const t = ctx.currentTime;
  let fire = 0;
  if (pos && zone === 'house' && firePos) fire = Math.max(0, 1 - Math.hypot(pos.x - firePos.x, pos.z - firePos.z) / 9) ** 1.3 * 0.6;
  const wind = { yard: 0.5, house: 0.16, cellar: 0.05, lobby: 0.25, luna: 0.22 }[zone] ?? 0.2;
  const lp = { yard: 9000, house: 700, cellar: 350, lobby: 2500, luna: 5000 }[zone] ?? 2500;
  // 🔥 bahçedeki çardak ateşi (yeri setYardFire ile gelir): yaklaştıkça çıtırtı, evin içinden boğuk ve kısık
  let fire2 = 0;
  if (pos && yardFire && (zone === 'yard' || zone === 'house')) fire2 = Math.max(0, 1 - Math.hypot(pos.x - yardFire.x, pos.z - yardFire.z) / 10) ** 1.3 * (zone === 'yard' ? 0.55 : 0.15);
  if (fire2 > 0 && !fire2On) { fire2On = true; startLoop('fire2', fire2Gain); }
  glide('fire2', fire2Gain.gain, fire2, t, 0.4);
  // 🎡 lunapark: kalabalık, dönme dolap ve atlıkarınca müziği; oyunun kendi müziği kısılır
  const luna = zone === 'luna' ? 0.5 : 0;
  if (luna && !lunaOn) { lunaOn = true; startLoop('luna', lunaGain); }
  if (lunaOn) glide('luna', lunaGain.gain, luna, t, 0.8);
  // 🎪 etkinlik döngüleri (events.js setEventAudio): 🌨️ tipi rüzgârı (evden boğuk), 🪩 parti müziği (salonda tam, bahçede kısık)
  const storm = evAudio.storm * ({ yard: 0.75, house: 0.35, lobby: 0.2 }[zone] ?? 0);
  if (storm && !stormOn) { stormOn = true; startLoop('storm', stormGain); }
  if (stormOn) glide('storm', stormGain.gain, storm, t, 1.2);
  // 🪑 sandalye kapmacada (game) müzik oyunun işaretidir: bahçede de duyulur, 🎵 kapalı olsa da 🔊 açıksa çalar, durunca hemen kesilir
  const party = (evAudio.game ? prefs.mus || prefs.snd : prefs.mus) ? evAudio.party * ((evAudio.game ? { house: 0.6, yard: 0.5, lobby: 0.3 } : { house: 0.6, yard: 0.18 })[zone] ?? 0) : 0; // müzik kapalıysa parti müziği de çalmaz
  if (party && !partyOn) { partyOn = true; startLoop('party', partyGain); }
  if (partyOn) glide('party', partyGain.gain, party, t, evAudio.game && !party ? 0.04 : evAudio.game ? 0.15 : 0.6);
  glide('fire', fireGain.gain, fire, t, 0.4);
  glide('wind', windGain.gain, wind, t, 0.6);
  glide('lp', windLP.frequency, lp, t, 0.4);
  const ducked = performance.now() < duckUntil;
  glide('mus', musBus.gain, prefs.mus ? MUSIC_VOL * (ducked ? 0.25 : zone === 'luna' ? 0.35 : 1) * (party ? 0.15 : 1) : 0, t, ducked ? 0.08 : 0.8);
}
// 🎪 etkinlik sesleri: setEventAudio('storm' | 'party' | 'game', 0..1)  (game: parti müziği oyun işareti olarak çalar)
const evAudio = { storm: 0, party: 0, game: 0 };
export function setEventAudio(k, v) { if (k in evAudio) evAudio[k] = v; }
// Bahçedeki ateşin yeri (B2'nin çardağı): { x, z } ya da null
export function setYardFire(p) { yardFire = p ? { x: p.x ?? p[0], z: p.z ?? p[2] } : null; }
// Hedef değişmediyse her karede yeni otomasyon olayı ekleme (telefonda ses iş parçacığını boşuna yorar)
const glided = {};
function glide(key, param, v, t, tc) {
  if (glided[key] !== undefined && Math.abs(glided[key] - v) < 0.002) return;
  glided[key] = v; param.setTargetAtTime(v, t, tc);
}

// Ayak sesleri: yerdeyken yürürken / koşarken adım adım; havadan yere inince tok bir adım
let stepT = 0, wasGrounded = true;
export function stepSounds(dt, grounded, moving, running, surface) {
  const snow = surface === 'snow', name = snow ? 'step_snow' : 'step_wood';
  const k = snow ? 0.5 : 1, lp = snow ? 4200 : 0; // karda: daha kısık ve yumuşak (tiz çıtırtı süzülür)
  if (grounded && !wasGrounded) { sfx(name, { vol: 0.9 * k, rate: 0.85, vary: 0.05, lp }); stepT = 0.2; }
  wasGrounded = grounded;
  if (!grounded || !moving) { stepT = Math.min(stepT, 0.08); return; }
  stepT -= dt;
  if (stepT <= 0) { stepT = running ? 0.29 : 0.44; sfx(name, { vol: (running ? 0.55 : 0.4) * k, vary: 0.12, lp }); }
}

// 🎵 müzik / 🔊 ses düğmeleri (M tuşu müziği açar/kapatır), tercih tarayıcıda saklanır
function updateButtons() {
  const m = document.getElementById('musBtn'), s = document.getElementById('sndBtn');
  if (m) { m.classList.toggle('off', !prefs.mus); m.title = prefs.mus ? 'Müziği kapat (M)' : 'Müziği aç (M)'; }
  if (s) { s.textContent = prefs.snd ? '🔊' : '🔇'; s.classList.toggle('off', !prefs.snd); s.title = prefs.snd ? 'Sesi kapat' : 'Sesi aç'; }
}
export function toggleMusic() {
  prefs.mus = !prefs.mus; localStorage.setItem('mus', prefs.mus ? '1' : '0'); updateButtons();
  if (ctx) musBus.gain.setTargetAtTime(prefs.mus ? MUSIC_VOL : 0, ctx.currentTime, 0.2);
}
export function toggleSound() {
  prefs.snd = !prefs.snd; localStorage.setItem('snd', prefs.snd ? '1' : '0'); updateButtons();
  if (ctx) master.gain.setTargetAtTime(prefs.snd ? 1 : 0, ctx.currentTime, 0.05);
}
document.getElementById('musBtn')?.addEventListener('click', e => { e.stopPropagation(); initAudio(); toggleMusic(); });
document.getElementById('sndBtn')?.addEventListener('click', e => { e.stopPropagation(); initAudio(); toggleSound(); });
addEventListener('keydown', e => {
  if (e.code !== 'KeyM' || e.repeat || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
  toggleMusic();
});
updateButtons();
