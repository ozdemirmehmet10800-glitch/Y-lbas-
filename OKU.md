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
- **F**: özel hareket (Enes: uçan tekme, Serenay: dans, Berkay: çekiç darbesi, Ahri: kuyruk savurma). Yakınındaki oyuncu sersemler ve taşıdığı hediyeyi düşürür.
- **WASD** yürü, **Shift** koş, **Boşluk** zıpla, **Enter** sohbet, fare ile kamera. Telefonda 💬 düğmesi sohbeti açar. Telefonda "Zıpla" düğmesi.

## Karakterler
Enes, Serenay ve Berkay. Serenay **T** tuşuyla (telefonda 🦊 butonu) istediği zaman **Ahri**'ye dönüşür, tekrar basınca geri döner; Ahri lobide ayrıca seçilmez. Modeller `public/models/` klasöründe (karakter1–karakter4). Ahri'nin kuyruğunda Blender ile eklenmiş Tail_01–Tail_06 kemikleri var; kuyruk oyunda kodla sallanır.

## Telefonda oynama
Linki telefondan aç. Sol tarafa dokunup sürükle: yürü. Sağ tarafı kaydır: kamera. "Koş" düğmesi koşmayı açar/kapatır, "Özel" düğmesi özel hareketi yapar. Yan çevirmek (yatay) daha rahat.

## Kullanılan hazır modeller (hepsi CC0 / kamu malı)
- Ev eşyaları: Modular House Collection — Fertile Soil Productions
- Dış mekân ağaç, kaya, çalı: Stylized Nature MegaKit — Quaternius
PSX paketleri lisansları yapay zekâ ile kullanımı yasakladığı için oyuna konmadı.

## Canavar: Uzun Adam
Evin dışında dolaşır, ara sıra bir pencerenin önünde durup içeri bakar. Oyunculara saldırmaz, onunla dövüşülmez.
Model: `public/models/canavar.glb` (Karanlık projesi; temel model ve animasyonlar Quaternius CC0).
