# 🎄 Yılbaşı Hediye Avı

3D, çok oyunculu (en fazla 3 kişi) yılbaşı oyunu. Bir evde geçer: salon (yılbaşı ağacı, şömine), mutfak, yatak odası; dışarıda kar yağar.

## Çalıştırma
1. `BASLAT.bat` dosyasına çift tıkla (Node.js kurulu olmalı).
2. Tarayıcıda http://localhost:3000 açılır.
3. Arkadaşların aynı Wi-Fi'deyse, sunucu penceresinde yazan `http://192.168.x.x:3000` adresini açsınlar.

## Oynanış
- Herkes adını yazar ve bir karakter seçer (her karakter tek kişiye).
- Süre yok: evdeki hediyeleri topla, ağacın altına götür, istediğin kadar oyna.
- Normal hediye = 1 puan, altın hediye = 3 puan.
- **F**: özel hareket (Enes: uçan tekme, Serenay: dans). Yakınındaki oyuncu sersemler ve taşıdığı hediyeyi düşürür.
- **WASD** yürü, **Shift** koş, fare ile kamera.

## 3. karakteri eklemek
Seçtiğin rigli GLB dosyasını `public/models/karakter3.glb` adıyla koy ve sayfayı yenile.
Meshy'den "Walking", "Running" ve bir özel animasyon içeren dosya en iyi sonucu verir.
Dosya yokken 3. karakter Enes modeliyle oynar.

## Telefonda oynama
Linki telefondan aç. Sol tarafa dokunup sürükle: yürü. Sağ tarafı kaydır: kamera. "Koş" düğmesi koşmayı açar/kapatır, "Özel" düğmesi özel hareketi yapar. Yan çevirmek (yatay) daha rahat.

## Kullanılan hazır modeller (hepsi CC0 / kamu malı)
- Ev eşyaları: Modular House Collection — Fertile Soil Productions
- Dış mekân ağaç, kaya, çalı: Stylized Nature MegaKit — Quaternius
PSX paketleri lisansları yapay zekâ ile kullanımı yasakladığı için oyuna konmadı.
