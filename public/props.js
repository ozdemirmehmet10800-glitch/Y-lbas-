// 🎄 Yılbaşı dekoru: eve, kafeye ve bahçeye yeni eşyalar ve süsler.
// Hazır modeller (CC0): Modular House Collection (Fertile Soil Productions) → bar taburesi, uzun şifonyer;
//                       Stylized Nature MegaKit (Quaternius) → çıplak kış ağaçları, kaya.
// Kızak, sokak lambası, bank, şeker kamışı, fındıkkıran, Atatürk çiçeği, zencefilli kurabiye ev, odun yığını,
// kafedeki küçük çam, çelenk, basamak taşları ve ışık zincirleri kodla çizilir (dosya yok, lisans derdi yok).
// Çarpışma: her eşya colliders'a eklenir. Üstüne çıkılabilenler solidProps'a da girer; game.js'teki refineColliders
// onların gerçek üst yüzeyini ölçer (kızağın oturağı alçak, arkalığı yüksek gibi). Ağaç ve direklere tırmanılmaz.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Kalite ayarına göre gizlenebilen süsler (quality.js okur): lvl 1 → Orta ve Yüksekte, lvl 2 → yalnızca Yüksekte görünür
export const DECOR_EXTRA = [];
// Yalnızca bahçede görünen kök nesneler: kamera bodrum, kafe ya da lunaparktayken quality.js hepsini gizler
export const OUTDOOR = [];

export function addDecor({ scene, prop, nature, mat, colliders, solidProps, propLoads, WALL_TOP, LCOL, CAFE, snowmanMesh, giftMesh }) {
  const PI = Math.PI;
  // ---- ortak malzemeler
  const M = {};
  const m = (k, color, o) => (M[k] ||= mat(color, o));
  const glow = (color, i = 2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i });
  const iron = m('iron', 0x1f2a30, { roughness: 0.5, metalness: 0.6 }), snow = m('snow', 0xf4f8ff, { roughness: 1 });
  const red = m('red', 0xc81d25, { roughness: 0.5 }), gold = m('gold', 0xe8b84a, { roughness: 0.3, metalness: 0.8 });
  const wood = m('wood', 0x8a5a33), darkWood = m('darkWood', 0x5b3a1e), green = m('green', 0x1d6b3a, { roughness: 0.9 });
  const white = m('white', 0xffffff, { roughness: 0.6 }), black = m('black', 0x151515, { roughness: 0.5 }), skin = m('skin', 0xf1c7a1);

  // ---- parçaları malzemeye göre birleştir: her eşya birkaç çizim çağrısı olsun (telefonda hız)
  const _o = new THREE.Object3D();
  function build(parts, { shadow = true } = {}) {
    const byMat = new Map();
    for (const [geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1] of parts) {
      _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz);
      if (Array.isArray(s)) _o.scale.set(...s); else _o.scale.setScalar(s);
      _o.updateMatrix();
      let g = geo.index ? geo.toNonIndexed() : geo.clone(); // birleştirme için hepsi aynı biçimde
      g.applyMatrix4(_o.matrix);
      if (!byMat.has(material)) byMat.set(material, []);
      byMat.get(material).push(g);
    }
    const group = new THREE.Group();
    for (const [material, geos] of byMat) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), material);
      mesh.castShadow = shadow; mesh.receiveShadow = true; group.add(mesh);
      geos.forEach(g => g.dispose());
    }
    return group;
  }
  const place = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); o.updateMatrixWorld(true); return o; };
  // üstüne çıkılabilir eşya: kaba kutu şimdi, gerçek üst yüzey refineColliders'ta
  function solid(o, pad = 0.03) {
    const b = new THREE.Box3().setFromObject(o), col = [b.min.x + pad, b.min.z + pad, b.max.x - pad, b.max.z - pad, b.max.y];
    colliders.push(col); solidProps.push({ o, box: b, col }); return o;
  }
  // başka bir eşyanın üstünde duran süs: altındaki eşyanın üst yüzeyine katılır (kendi kutusu yok)
  const onTop = o => (solidProps.push({ o, box: new THREE.Box3().setFromObject(o), col: null }), o);
  const block = (x, z, r) => colliders.push([x - r, z - r, x + r, z + r, WALL_TOP]); // tırmanılmaz

  // ---- yumuşak ışık: lamba başında hale, yerde ışık havuzu (gerçek ışık yok: telefonda pahalı)
  const radial = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
  })();
  const haloMat = new THREE.SpriteMaterial({ map: radial, color: 0xffc66e, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 });
  const poolMat = new THREE.MeshBasicMaterial({ map: radial, color: 0xffb04a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 });
  const poolGeo = new THREE.PlaneGeometry(1, 1);

  // ===================== Kodla çizilen eşyalar =====================
  // Sokak lambası (~3.6 m)
  const lampProto = (() => {
    const bars = [];
    for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) bars.push([new THREE.BoxGeometry(0.03, 0.44, 0.03), iron, x, 3.07, z]);
    return build([
      [new THREE.CylinderGeometry(0.17, 0.22, 0.3, 12), iron, 0, 0.15, 0],
      [new THREE.CylinderGeometry(0.055, 0.075, 2.5, 10), iron, 0, 1.55, 0],
      [new THREE.CylinderGeometry(0.12, 0.06, 0.12, 10), iron, 0, 2.84, 0],
      [new THREE.BoxGeometry(0.27, 0.4, 0.27), glow(0xffe2a0, 2.2), 0, 3.07, 0],
      ...bars,
      [new THREE.ConeGeometry(0.3, 0.25, 4), iron, 0, 3.42, 0, 0, PI / 4],
      [new THREE.ConeGeometry(0.24, 0.1, 4), snow, 0, 3.52, 0, 0, PI / 4],
      [new THREE.SphereGeometry(0.045, 8, 6), iron, 0, 3.6, 0],
      [new THREE.TorusGeometry(0.07, 0.022, 6, 12), red, -0.07, 2.3, 0.07, 0, PI / 4],
      [new THREE.TorusGeometry(0.07, 0.022, 6, 12), red, 0.07, 2.3, 0.07, 0, PI / 4],
      [new THREE.BoxGeometry(0.035, 0.2, 0.02), red, 0, 2.17, 0.075, 0, PI / 4, 0.25],
    ]);
  })();
  function lamp(x, z) {
    const o = place(lampProto.clone(), x, 0, z); block(x, z, 0.22);
    const h = new THREE.Sprite(haloMat); h.scale.set(1.5, 1.5, 1); h.position.set(x, 3.07, z); scene.add(h);
    const p = new THREE.Mesh(poolGeo, poolMat); p.rotation.x = -PI / 2; p.scale.set(4.2, 4.2, 1); p.position.set(x, 0.03, z); scene.add(p);
    DECOR_EXTRA.push({ o: h, lvl: 1 }, { o: p, lvl: 1 });
    return o;
  }

  // Noel Baba kızağı (hediyeli). Boyu z yönünde, ön ucu +z.
  function sled(x, z, ry) {
    const parts = [];
    for (const sx of [-0.4, 0.4]) {
      parts.push([new THREE.BoxGeometry(0.06, 0.05, 1.55), gold, sx, 0.03, -0.05]);
      parts.push([new THREE.TorusGeometry(0.2, 0.03, 6, 14, PI), gold, sx, 0.23, 0.72, 0, -PI / 2, -PI / 2]); // öne kıvrılan uç
      for (const sz of [-0.55, 0, 0.45]) parts.push([new THREE.BoxGeometry(0.04, 0.28, 0.04), gold, sx, 0.18, sz]);
    }
    parts.push(
      [new THREE.BoxGeometry(0.86, 0.12, 1.3), red, 0, 0.38, -0.05],                    // taban
      [new THREE.BoxGeometry(0.06, 0.3, 1.3), red, -0.43, 0.56, -0.05],                // yan duvarlar
      [new THREE.BoxGeometry(0.06, 0.3, 1.3), red, 0.43, 0.56, -0.05],
      [new THREE.BoxGeometry(0.92, 0.75, 0.08), red, 0, 0.8, -0.68],                   // yüksek arkalık
      [new THREE.CylinderGeometry(0.46, 0.46, 0.08, 18, 1, false, 0, PI), red, 0, 1.17, -0.68, PI / 2, PI / 2, 0], // yuvarlak tepe
      [new THREE.BoxGeometry(0.92, 0.3, 0.08), red, 0, 0.53, 0.6, -0.35],             // eğik ön
      [new THREE.BoxGeometry(0.96, 0.04, 0.04), gold, 0, 0.72, 0.62],
      [new THREE.BoxGeometry(0.04, 0.04, 1.32), gold, -0.45, 0.72, -0.05],
      [new THREE.BoxGeometry(0.04, 0.04, 1.32), gold, 0.45, 0.72, -0.05],
      [new THREE.BoxGeometry(0.74, 0.1, 0.5), m('seat', 0x6b1218, { roughness: 0.9 }), 0, 0.49, -0.35], // oturak minderi
      [new THREE.SphereGeometry(0.36, 14, 10), m('sack', 0x8a6a40, { roughness: 1 }), 0, 0.82, -0.42, 0, 0, 0, [0.95, 1.05, 0.75]], // çuval
      [new THREE.TorusGeometry(0.1, 0.03, 6, 12), red, 0, 1.17, -0.42, PI / 2],
      [new THREE.ConeGeometry(0.12, 0.18, 10), m('sack', 0x8a6a40), 0, 1.27, -0.42],
      [new THREE.BoxGeometry(0.7, 0.05, 0.5), snow, 0, 0.6, 0.25, 0, 0, 0, [1, 1, 1]], // ön tarafta kar
    );
    const o = build(parts);
    [[0xd62828, false, -0.18, 0.57, 0.12, 0.6], [0x2a9d8f, true, 0.2, 0.57, 0.1, 0.7], [0x3a86ff, false, 0.02, 0.88, 0.05, 0.45]].forEach(([c, gl, gx, gy, gz, s]) => {
      const g = giftMesh(c, gl); g.position.set(gx, gy, gz); g.scale.setScalar(s); g.rotation.y = gx * 3; o.add(g);
    });
    return solid(place(o, x, 0, z, ry));
  }

  // Ahşap bank (oturma yeri). Önü +z.
  function bench(x, z, ry) {
    const parts = [];
    for (const sx of [-0.7, 0.7]) {
      parts.push([new THREE.BoxGeometry(0.06, 0.45, 0.06), iron, sx, 0.225, 0.18], [new THREE.BoxGeometry(0.06, 0.9, 0.06), iron, sx, 0.45, -0.2, -0.12]);
      parts.push([new THREE.BoxGeometry(0.06, 0.05, 0.46), iron, sx, 0.42, 0], [new THREE.BoxGeometry(0.06, 0.05, 0.36), iron, sx, 0.66, 0.02]); // kolçak
    }
    for (let i = 0; i < 4; i++) parts.push([new THREE.BoxGeometry(1.6, 0.04, 0.09), wood, 0, 0.46, -0.15 + i * 0.105]);
    for (let i = 0; i < 3; i++) parts.push([new THREE.BoxGeometry(1.6, 0.09, 0.035), wood, 0, 0.62 + i * 0.12, -0.21 - i * 0.015, -0.12]);
    parts.push([new THREE.BoxGeometry(1.6, 0.04, 0.06), snow, 0, 0.88, -0.25, -0.12]);
    const o = place(build(parts), x, 0, z, ry);
    o.name = 'Bench_Wood'; o.userData.box = new THREE.Box3().setFromObject(o); // anim.js oturma yeri yapar
    return solid(o);
  }

  // Şeker kamışı (~0.8 m)
  const caneMat = (() => {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 16; const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#d62828';
    for (let i = -16; i < 64; i += 16) { g.beginPath(); g.moveTo(i, 16); g.lineTo(i + 8, 16); g.lineTo(i + 16, 0); g.lineTo(i + 8, 0); g.fill(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 1); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 });
  })();
  const caneProto = (() => {
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.4, 0), new THREE.Vector3(0, 0.7, 0)];
    for (let i = 1; i <= 8; i++) { const a = PI * i / 8; pts.push(new THREE.Vector3(0.12 - Math.cos(a) * 0.12, 0.7 + Math.sin(a) * 0.12, 0)); }
    pts.push(new THREE.Vector3(0.24, 0.6, 0));
    return build([[new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.035, 8), caneMat]]);
  })();
  const cane = (x, z, ry) => { // ince: üstüne çıkılmaz
    const o = place(caneProto.clone(), x, 0, z, ry), b = new THREE.Box3().setFromObject(o);
    colliders.push([b.min.x, b.min.z, b.max.x, b.max.z, WALL_TOP]); return o;
  };

  // Fındıkkıran asker (~1.25 m)
  const nutProto = (() => {
    const p = [
      [new THREE.CylinderGeometry(0.19, 0.21, 0.08, 16), m('plinth', 0x1d5c3a), 0, 0.04, 0],
      [new THREE.CylinderGeometry(0.058, 0.062, 0.2, 10), black, -0.075, 0.18, 0], [new THREE.CylinderGeometry(0.058, 0.062, 0.2, 10), black, 0.075, 0.18, 0],
      [new THREE.CylinderGeometry(0.052, 0.052, 0.2, 10), white, -0.075, 0.38, 0], [new THREE.CylinderGeometry(0.052, 0.052, 0.2, 10), white, 0.075, 0.38, 0],
      [new THREE.CylinderGeometry(0.13, 0.14, 0.34, 14), red, 0, 0.64, 0],
      [new THREE.CylinderGeometry(0.142, 0.142, 0.05, 14), black, 0, 0.5, 0], [new THREE.BoxGeometry(0.06, 0.05, 0.02), gold, 0, 0.5, 0.14],
      [new THREE.SphereGeometry(0.05, 10, 8), gold, -0.16, 0.78, 0, 0, 0, 0, [1, 0.5, 1]], [new THREE.SphereGeometry(0.05, 10, 8), gold, 0.16, 0.78, 0, 0, 0, 0, [1, 0.5, 1]],
      [new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), red, -0.17, 0.63, 0, 0, 0, 0.12], [new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), red, 0.17, 0.63, 0, 0, 0, -0.12],
      [new THREE.SphereGeometry(0.04, 8, 6), skin, -0.19, 0.47, 0], [new THREE.SphereGeometry(0.04, 8, 6), skin, 0.19, 0.47, 0],
      [new THREE.SphereGeometry(0.105, 14, 10), skin, 0, 0.9, 0],
      [new THREE.BoxGeometry(0.17, 0.1, 0.05), white, 0, 0.83, 0.08],                    // sakal
      [new THREE.SphereGeometry(0.016, 6, 4), black, -0.04, 0.93, 0.095], [new THREE.SphereGeometry(0.016, 6, 4), black, 0.04, 0.93, 0.095],
      [new THREE.SphereGeometry(0.018, 6, 4), red, 0, 0.9, 0.105],
      [new THREE.CylinderGeometry(0.1, 0.105, 0.26, 14), black, 0, 1.1, 0], [new THREE.CylinderGeometry(0.107, 0.107, 0.04, 14), gold, 0, 1.0, 0],
      [new THREE.SphereGeometry(0.045, 8, 6), red, 0, 1.25, 0],
    ];
    for (let i = 0; i < 3; i++) p.push([new THREE.SphereGeometry(0.014, 6, 4), gold, 0, 0.58 + i * 0.07, 0.135]);
    return build(p);
  })();
  const nutcracker = (x, z, ry) => { // ince ve uzun: kafasına çıkılmasın
    const o = place(nutProto.clone(), x, 0, z, ry), bb = new THREE.Box3().setFromObject(o);
    colliders.push([bb.min.x + 0.03, bb.min.z + 0.03, bb.max.x - 0.03, bb.max.z - 0.03, WALL_TOP]); return o;
  };

  // Atatürk çiçeği (yılbaşı çiçeği) saksıda (~0.55 m)
  const poinProto = (() => {
    const p = [[new THREE.CylinderGeometry(0.16, 0.12, 0.26, 14), gold, 0, 0.13, 0], [new THREE.CylinderGeometry(0.145, 0.145, 0.02, 14), m('soil', 0x3a2416), 0, 0.25, 0]];
    for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; p.push([new THREE.SphereGeometry(0.1, 8, 6), green, Math.cos(a) * 0.13, 0.33, Math.sin(a) * 0.13, 0, -a, 0.35, [1.3, 0.18, 0.5]]); }
    for (const [n, y, r, t] of [[8, 0.43, 0.12, 0.45], [6, 0.5, 0.06, 0.6]]) for (let i = 0; i < n; i++) {
      const a = (i + (y > 0.45 ? 0.5 : 0)) / n * PI * 2;
      p.push([new THREE.SphereGeometry(0.09, 8, 6), m('poin', 0xc0101e, { roughness: 0.6 }), Math.cos(a) * r, y, Math.sin(a) * r, 0, -a, t, [1.25, 0.16, 0.45]]);
    }
    for (let i = 0; i < 5; i++) p.push([new THREE.SphereGeometry(0.014, 6, 4), m('poinC', 0xf5d13b), Math.cos(i * 1.3) * 0.025, 0.53, Math.sin(i * 1.3) * 0.025]);
    return build(p);
  })();
  const poinsettia = (x, z) => solid(place(poinProto.clone(), x, 0, z, (x * 7 + z * 3) % 6));

  // Zencefilli kurabiye ev (tezgâhın üstünde, ~0.3 m)
  function gingerHouse(x, y, z, ry) {
    const gb = m('ginger', 0xa0612c, { roughness: 0.9 }), icing = white, p = [
      [new THREE.BoxGeometry(0.3, 0.17, 0.24), gb, 0, 0.085, 0],
      [new THREE.BoxGeometry(0.34, 0.02, 0.19), icing, 0, 0.23, -0.06, -0.72], [new THREE.BoxGeometry(0.34, 0.02, 0.19), icing, 0, 0.23, 0.06, 0.72],
      [new THREE.BoxGeometry(0.06, 0.1, 0.01), m('choco', 0x4a2a14), 0, 0.05, 0.121],
      [new THREE.BoxGeometry(0.05, 0.08, 0.05), gb, 0.09, 0.29, -0.04],
      [new THREE.BoxGeometry(0.31, 0.015, 0.25), icing, 0, 0.17, 0],
    ];
    for (let i = 0; i < 6; i++) p.push([new THREE.SphereGeometry(0.014, 6, 4), i % 2 ? red : m('mint', 0x3fbf6a), -0.12 + i * 0.048, 0.175, 0.125]);
    return onTop(place(build(p), x, y, z, ry));
  }

  // Odun yığını (karlı). Boyu x yönünde.
  function woodpile(x, z, ry) {
    const bark = m('bark', 0x6b4426, { roughness: 1 }), cut = m('cut', 0xc79a66), p = [];
    let row = 0;
    for (const n of [4, 3, 2]) {
      for (let i = 0; i < n; i++) {
        const lx = (i - (n - 1) / 2) * 0.23, ly = 0.115 + row * 0.2;
        p.push([new THREE.CylinderGeometry(0.11, 0.11, 0.85, 9), bark, lx, ly, 0, PI / 2]);
        p.push([new THREE.CircleGeometry(0.1, 9), cut, lx, ly, 0.426], [new THREE.CircleGeometry(0.1, 9), cut, lx, ly, -0.426, 0, PI]);
      }
      row++;
    }
    p.push([new THREE.SphereGeometry(0.3, 12, 6, 0, PI * 2, 0, PI / 2), snow, 0, 0.6, 0, 0, 0, 0, [1.05, 0.28, 1.5]]);
    return solid(place(build(p), x, 0, z, ry));
  }

  // Küçük süslü çam (kafe) + altında hediyeler
  function miniTree(x, z, h = 2.0) {
    const s = h / 3.4, p = [[new THREE.CylinderGeometry(0.3, 0.24, 0.32, 14), red, 0, 0.16, 0], [new THREE.CylinderGeometry(0.1, 0.12, 0.4, 8), darkWood, 0, 0.4, 0]];
    [[1.15, 1.15, 0.95], [0.92, 1.05, 1.6], [0.68, 0.95, 2.2], [0.4, 0.75, 2.75]].forEach(([r, hh, y]) => p.push([new THREE.ConeGeometry(r * s * 1.5, hh * s * 1.3, 16), green, 0, y * s + 0.2, 0]));
    const bulbs = LCOL.map(c => glow(c, 1.8));
    for (let i = 0; i < 40; i++) {
      const y = 0.75 + (i / 40) * (h - 0.95), r = 1.15 * s * 1.5 * (1 - (y - 0.55) / (h - 0.2)) + 0.03, a = i * 2.39;
      p.push([new THREE.SphereGeometry(0.035, 6, 5), bulbs[i % bulbs.length], Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    p.push([new THREE.OctahedronGeometry(0.13), glow(0xffd700, 2), 0, h + 0.05, 0]);
    const o = build(p);
    [[0xd62828, 0.55, 0.25], [0x3a86ff, -0.45, 0.4], [0xffd166, 0.15, 0.6], [0x8338ec, -0.55, -0.3]].forEach(([c, gx, gz], i) => {
      const g = giftMesh(c, i === 2); g.position.set(gx, 0, gz); g.scale.setScalar(0.75 + (i % 2) * 0.2); g.rotation.y = i; o.add(g);
    });
    place(o, x, 0, z); block(x, z, 0.8); // ağaca tırmanılmaz; hediyeler de bu alanın içinde
    return o;
  }

  // Çelenk (duvara asılı). Önü +z.
  const wreathProto = (() => {
    const p = [[new THREE.TorusGeometry(0.3, 0.1, 10, 22), green, 0, 0, 0]];
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; p.push([new THREE.SphereGeometry(0.03, 6, 4), red, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.09]); }
    p.push([new THREE.TorusGeometry(0.06, 0.025, 6, 10), red, -0.07, -0.3, 0.1, 0, 0.5], [new THREE.TorusGeometry(0.06, 0.025, 6, 10), red, 0.07, -0.3, 0.1, 0, -0.5]);
    p.push([new THREE.BoxGeometry(0.04, 0.2, 0.02), red, -0.04, -0.42, 0.1, 0, 0, 0.2], [new THREE.BoxGeometry(0.04, 0.2, 0.02), red, 0.04, -0.42, 0.1, 0, 0, -0.2]);
    return build(p, { shadow: false });
  })();
  const wreath = (x, y, z, ry) => place(wreathProto.clone(), x, y, z, ry); // duvarda, oyuncunun başının üstünde: çarpışma yok

  // Basamak taşları (kapıdan banka giden patika; yere yapışık, engel değil)
  function stones(list) {
    const p = list.map(([x, z], i) => [new THREE.DodecahedronGeometry(0.3, 0), m('stone', 0x8d8f94, { roughness: 1 }), x, 0.02, z, 0, i * 1.1, 0, [1.2, 0.12, 0.95]]);
    scene.add(build(p, { shadow: false }));
  }

  // Işık zincirleri: çitin üst rayı ve evin dış duvarlarının tepesi (tek çizim, yanıp söner)
  function stringLights() {
    const pts = [];
    const line = (x1, z1, x2, z2, y, step, sag) => {
      const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / step);
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x1 + (x2 - x1) * t, y - Math.sin((t * n % 4) / 4 * PI) * sag, z1 + (z2 - z1) * t]); }
    };
    const FX = 29.93, FZ = 14.93; // çit rayının hemen içi (bahçe yard2.js ile x ±30'a genişledi)
    line(-FX, -FZ, FX, -FZ, 1.02, 0.5, 0.06); line(-FX, FZ, FX, FZ, 1.02, 0.5, 0.06);
    line(-FX, -FZ + 0.5, -FX, FZ - 0.5, 1.02, 0.5, 0.06); line(FX, -FZ + 0.5, FX, FZ - 0.5, 1.02, 0.5, 0.06);
    const HX = 10.16, HZ = 7.16; // evin dış yüzü, duvarın tepesine yakın
    line(-HX, -HZ, HX, -HZ, 2.72, 0.45, 0.08); line(-HX, HZ, HX, HZ, 2.72, 0.45, 0.08);
    line(-HX, -HZ + 0.45, -HX, HZ - 0.45, 2.72, 0.45, 0.08); line(HX, -HZ + 0.45, HX, HZ - 0.45, 2.72, 0.45, 0.08);
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), pts.length); // 20 üçgen (küre 48): ışıyan renkte fark görünmez
    const mx = new THREE.Matrix4(), base = pts.map((_, i) => new THREE.Color(LCOL[i % LCOL.length]));
    pts.forEach((p, i) => { im.setMatrixAt(i, mx.makeTranslation(...p)); im.setColorAt(i, base[i]); });
    im.computeBoundingSphere(); const fence = new THREE.Group(); fence.add(im); scene.add(fence); OUTDOOR.push(fence); DECOR_EXTRA.push({ o: im, lvl: 1 });
    const dim = new THREE.Color();
    return step => { // her adımda üçte biri söner
      for (let i = 0; i < pts.length; i++) im.setColorAt(i, (i + step) % 3 === 0 ? dim.copy(base[i]).multiplyScalar(0.18) : base[i]);
      im.instanceColor.needsUpdate = true;
    };
  }

  // ===================== Yerleşim =====================
  // Hepsi kapılardan, geçişlerden, saklanma yerlerinden, hediye noktalarından, bodrum kapağından,
  // ağacın teslim halkasından ve Uzun Adam'ın yürüdüğü yoldan (x=±12.5, z=±9.5) uzakta.
  // --- Salon
  nutcracker(-4.3, -6.55, 0);          // şöminenin iki yanında fındıkkıranlar
  nutcracker(-1.72, -6.55, 0);
  poinsettia(-2.05, 6.6);              // ön kapının iki yanında çiçek
  poinsettia(1.55, 6.6);
  // --- Mutfak: tezgâhta zencefilli ev
  gingerHouse(8.5, 1.15, -6.6, 0.25);
  // --- Yatak odası: kuzey duvarında (mutfak duvarı) uzun şifonyer
  prop('Prop_Bedroom_Dresser_Single_Tall', 3.6, 0.6, { minZ: 0.1 });
  // --- Kafe
  const { x1, x2, z1, z2 } = CAFE;
  miniTree(x2 - 1.4, z2 - 2.5);                                  // sağ ön köşede süslü çam
  for (const sx of [-3.05, 3.05]) prop('Prop_Kitchen_Bar_Stool', sx, z1 + 1.25, { r: PI }); // tezgâhın iki ucunda bar taburesi (oturulur)
  wreath(x1 + 0.1, 1.9, z2 - 2.8, PI / 2);                     // kanepenin üstünde çelenk
  poinsettia(-1.35, z2 - 0.4); poinsettia(1.35, z2 - 0.4);      // çıkış kapısının iki yanı
  // --- Ön bahçe: kapıdan banka taş patika, iki lamba, bank, şeker kamışları, kapıda çelenkler
  wreath(-1.7, 1.75, 7.2, 0); wreath(1.7, 1.75, 7.2, 0);
  stones([[0.05, 8.55], [-0.1, 9.4], [0.08, 10.25], [-0.05, 11.1], [0.06, 11.95]]);
  lamp(-2.3, 11.0); lamp(2.3, 11.0);
  bench(0, 12.95, PI);                                           // eve bakan bank (oturulur)
  for (const [cx, cz] of [[-0.85, 10.6], [0.85, 10.6], [-0.85, 11.9], [0.85, 11.9]]) cane(cx, cz, cx < 0 ? 0 : PI);
  // --- Bahçenin geri kalanı
  sled(-10, 12.6, 0.5);                                          // güneybatıda hediyeli kızak
  lamp(-10.5, -11.2); lamp(10.5, -11.2);                         // arka bahçede iki lamba
  woodpile(10.75, 0.2, PI / 2);                                  // doğu duvarının dibinde odun yığını
  { const s = place(snowmanMesh(), 14.2, 0, 4.6, -PI / 2); s.scale.setScalar(0.62); colliders.push([13.88, 4.28, 14.52, 4.92, 1.4]); } // doğuda küçük kardan adam
  // --- Kış ağaçları (çıplak) ve kayalar
  for (const [n, x, z, h, r] of [['DeadTree_3', 16.7, -13.5, 5.5, 1], ['DeadTree_1', -16.7, 13.4, 5, 2.5], ['DeadTree_1', 16.8, 8.8, 4.5, 4]]) {
    nature(n, x, z, h, r).then(o => OUTDOOR.push(o)); block(x, z, 0.3);
  }
  const outside = new THREE.Group(), outRoot = new THREE.Group(); outRoot.add(outside); scene.add(outRoot); OUTDOOR.push(outRoot); DECOR_EXTRA.push({ o: outside, lvl: 2 }); // çitin dışı: yalnızca Yüksekte
  for (const [n, x, z, h, r] of [['DeadTree_1', -33, -6, 6, 0], ['DeadTree_3', 33, 4, 6.5, 1.5], ['DeadTree_1', -8, -20.5, 5.5, 3], ['DeadTree_3', 10, -20.5, 6, 4.5], ['DeadTree_3', 20, -16.5, 5.5, 2], ['DeadTree_1', -33.5, 12, 6, 5.5]])
    nature(n, x, z, h, r).then(o => { o.traverse(c => (c.castShadow = false)); outside.add(o); }); // sadece manzara (gölgesiz: hız)
  for (const [x, z, h] of [[-5, -13.6, 0.9], [13.9, 13.6, 1.0]])
    propLoads.push(nature('Rock_Medium_3', x, z, h, x).then(o => { o.updateMatrixWorld(true); solid(o, 0.1); }));

  // ---- yanıp sönen ışıklar (kendi döngüsü: game.js'in tick'ine dokunmaz)
  const twinkle = stringLights();
  let last = 0, step = 0;
  (function loop(t) { requestAnimationFrame(loop); if (t - last > 450) { last = t; twinkle(++step); } })(0);
}
