# 🎄 Yılbaşı Hediye Avı

3D, çok oyunculu (3 kişi) yılbaşı oyunu. Bir evde geçer: salon (yılbaşı ağacı, şömine), mutfak, yatak odası; dışarıda kar yağar.

## Çalıştırma
1. `BASLAT.bat` dosyasına çift tıkla (Node.js kurulu olmalı).
2. Tarayıcıda http://localhost:3000 açılır.
3. Arkadaşların aynı Wi-Fi'deyse, sunucu penceresinde yazan `http://192.168.x.x:3000` adresini açsınlar.

## Oynanış
- Herkes bir karakter seçer (her karakter tek kişiye).
- Süre yok: evdeki hediyeleri topla, ağacın altına götür, istediğin kadar oyna.
- Normal hediye = 1 puan, altın hediye = 3 puan.
- **F**: özel hareket (Enes: uçan tekme, Serenay: dans, Berkay: çekiç darbesi, Ahri: kuyruk savurma, Lee Sin: sıçrayış). Yakınındaki oyuncu sersemler ve taşıdığı hediyeyi düşürür. Kızıl Kitsune, Buz Kurdu ve Altın Geyik'te F kendi yeteneğidir (aşağıda).
- **WASD** yürü, **Shift** koş, **Boşluk** zıpla, **G** ya da **Enter** sohbet, fare ile kamera. Telefonda 💬 düğmesi sohbeti açar. Telefonda "Zıpla" düğmesi.
- **Eşyaların üstüne zıplanır:** yatak, kanepe, sehpa, sandalye, yemek masası, şifonyer, mutfak tezgâhı, fıçılar, sandıklar, bahçedeki kayalar ve çalılar. Sandalyeden masaya, tezgâhtan buzdolabına basamak basamak çıkılır. Duvarlar, pencereler, ağaç ve kardan adam aşılamaz; kenardan yürüyünce aşağı düşersin.

## Karakterler
Enes, Serenay ve Berkay. **T** tuşuna (telefonda 🎭 butonu) basınca dönüşüm paneli açılır; herkes yalnızca kendi formlarını görür. Klavyede **1, 2...** ile seçilir, **0** kendi hâline döndürür, **T** ya da **Esc** paneli kapatır:
- Enes → **Lee Sin** 🥋 ya da **Buz Kurdu** 🐺
- Serenay → **Ahri** 🦊 ya da **Kızıl Kitsune** 🦊
- Berkay → **Kızıl Gölge** 🥷 ya da **Altın Geyik** 🦌 (liste `game.js` ve `server.js` içinde `BERKAY_FORMS` tek satırı; paneldeki sıra da bu)

Azrail (9) ve Gece Muhafızı (12) kaldırıldı; bu numaralar başka forma verilmez. Eski bir kayıtla 9 ya da 12 gelirse sunucu kabul etmez, oyuncu kendi hâlinde başlar.

Ahri ve Lee Sin eskisi gibi: aynı model, kuyruk, özel hareket ve ses; yalnızca artık panelden seçiliyor. Dönüşümler lobide ayrıca seçilmez. Modeller `public/models/` klasöründe (karakter1–karakter5; karakter5 = Lee Sin). Ahri'nin kuyruğunda Blender ile eklenmiş Tail_01–Tail_06 kemikleri var; kuyruk oyunda kodla sallanır.

### 🎭 Yeni formlar
- 🥷 **Kızıl Gölge** (Berkay): kapüşonlu, kırmızı ışıklı siyah zırhlı insan. Ahri ve Lee Sin gibi iskeletli insan; normal **F** özel hareketi (Gölge Darbesi). Dosya: `public/models/golge.glb`.
- 🦌 **Altın Geyik** (yalnızca Berkay): koşu ×1,25 ve en yüksek zıplayan form (~2 m). Zıplarken ve yüksekten inerken kendi klipleri oynar. **F dururken ya da yürürken: 🦌 Kükreme**: büyü toplar (0,8 sn), sonra şahlanıp kükrer. 12 m içindeki Uzun Adam 5 sn donar ve kovalamayı bırakır; oyunculara zarar vermez. Kükreme sırasında geyik yürüyemez (~2,1 sn). **F koşarken: Boynuz Hamlesi**: 0,3 sn'de ~3 m ileri; yolundaki oyuncu sersemler ve hediyesini düşürür. İkisinin beklemesi ortak: 25 sn. Dosya: `public/models/geyik.glb`. Üç hayvanın Uzun Adam'la ilişkisi farklı: Kitsune saklanır, Kurt kaçar, Geyik durdurur.
- 🦊 **Kızıl Kitsune** (Serenay): çevik; insanlardan biraz hızlı (×1,15) ve çok daha yüksek zıplar (~1,6 m, normali ~1,1 m). **F: 🔥 Tilki Ateşi**: önce normal F gibi yakındakileri (2,3 m) sersemletir ve hediyelerini düşürtür, sonra 12 saniye görünmez olur. Başkaları ne gövdesini ne adını ne taşıdığı hediyeyi görür, Uzun Adam da onu göremez (kovalıyorsa bırakır). Kendini yarı saydam görürsün. Bekleme 20 sn, yeteneğin başından sayılır (görünmezlik bitince 8 sn sonra hazır). Saklambaçta da aynen çalışır (saklambaç başlarken süren görünmezlik kesilmez); yalnızca saklandığı yerden kullanılamaz. Görünmezken de ebe dokunacak kadar yaklaşınca bulur, Kitsune ebeyse görünmezken de bulabilir.
- 🐺 **Buz Kurdu** (Enes): en hızlı koşan form (×1,35) ama alçak zıplar (~0,7 m). **F: 🐾 Pençe Atılışı**: baktığı yöne yarım saniyede ~6 m atılır; yolundaki oyuncu sersemler ve taşıdığı hediyeyi düşürür. Bekleme 8 sn.

Kitsune, Buz Kurdu ve Altın Geyik'in yetenekleri yalnızca o formdayken çalışır, saklanırken çalışmaz; o formlarda ayrı bir normal özel hareket yoktur (Kitsune'nin sersemletmesi Tilki Ateşi'nin içinde, Kurt ve Geyik çarptığını sersemletir). Yetenek beklemesi form değiştirince sıfırlanmaz. Telefonda Özel düğmesi yeteneğin simgesini ve kalan saniyeyi gösterir. Sunucu her şeyi denetler: kimin neye dönüşebileceğini, formu, beklemeyi, atılışın / hamlenin uzunluğunu ve kükremenin Uzun Adam'a uzaklığını.

Uzun Adam 1,5 m'den yüksekte duranı ya da uçanı kovalamaz; ama bu yükseklikte 0,8 saniyeden kısa kalan (Kitsune ya da Geyik zıplaması) kurtulmuş sayılmaz.

### 🎬 Animasyonlar (yalnızca Berkay)
Berkay'ın **T** panelinde formların altında **Animasyonlar** bölümü var. O anki görünüşün klipleri düğme olarak listelenir; klavyede formlardan sonraki rakamlarla seçilir (Berkay'da 1–2 form, 3'ten sonrası animasyon):
- Berkay kendi hâlindeyken: 😤 Öfkeli Tepinme, 💁 Eli Belinde, 😎 Gururlu Yürüyüş (karakter3.glb'deki boşta duran klipler)
- Altın Geyik'ken: 🦌 Kükreme, ✨ Büyü Toplama, 💥 Boynuz Hamlesi, ⬆️ Zıplama (yalnızca görüntü: Uzun Adam donmaz, kimse sersemlemez, bekleme yok; onlar **F**'de)
- Kızıl Gölge'de fazladan klip yok, bölüm görünmez.

Herkes görür (sunucu yayar). Oyuncu kilitlenmez: yürüyünce, Geyik'te zıplayınca, F'ye basınca, sersemleyince ya da oturunca animasyon kesilir. Saklanırken ve otururken çalışmaz. Sunucu karakteri, görünüşü ve klip adını izinli listeden (`server.js` → `ANIMS`) denetler; saniyede en çok bir kez. Liste istemcide `CHARS[..].emotes` (ad, simge); ikisi aynı olmalı. Enes ve Serenay'ın panelinde bu bölüm yok. Test: **Aga1** Berkay kılığındayken ya da Geyik'ken görür (kendi hâli kodla çizildiği için klibi yok).

Model dosyası henüz yoksa (B1 hazırlarken) panelde o form soluk görünür ve seçilince "henüz hazır değil" yazar; oyun bozulmaz. Dosya gelince sayfayı yenilemeden de seçilebilir.

Başkaları dönüşeni dönüştüğü adla görür ("Altın Geyik" gibi). Panelde olmayan forma sunucu izin vermez. Test: **Aga1** Berkay gibi ikisine, **Aga2** Serenay yerine yalnızca Kitsune'ye, **Aga3** Enes yerine yalnızca Buz Kurdu'na dönüşür. Dosyalar: `public/models/kitsune.glb`, `kurt.glb`, `geyik.glb`, `golge.glb`; dördü de B1'in iskeletli ve klipli dosyaları (walk / run / idle + özel klipler). Forma özel ayarlar `CHARS` içinde veri: `clipTS` klip hızları, `oneShots` bir kez oynayan klipler, `clipSpan` klibin kullanılan parçası, `specialClip`. Dört ayaklılar (`move: 'quad'`) insan iskeleti olmadığı için otururken (sandalye, kanepe, yer) dosyadaki `sit`, uzanırken `lie` klibini oynar (B1; `Avatar.poseClips`). Ad etiketi ve taşınan hediye modelin tepesi kadar iner; bu yükseklik model yüklenirken bir kez ölçülür (`measurePoses`). Dosyada bu klipler yoksa model karnının üstüne çöker (`Avatar.poseMover`). Dört ayaklıda kahve ve tatlı elde görünmez. Kızıl Gölge insan iskeletli: oturma, uzanma, kahve kolu Ahri / Lee Sin'deki gibi. (Eskiden iskeletsiz Meshy modelleri için gövdeyi kodla sallayan yol vardı; Azrail ve Muhafız'la birlikte kaldırıldı.)

### 🧪 Test karakterleri: Aga1, Aga2, Aga3
Claude'un eklediği test karakterleri. Lobide alttaki küçük satırda durur. **Güncellemeler test edilirken Enes, Serenay ve Berkay değil bu üçü kullanılır.** Model dosyaları yok, kodla çizilirler (Aga1 turuncu 🟠, Aga2 yeşil 🟢, Aga3 mor 🟣). Özel hareketleri (**F**) dönerek zıplamak. **Aga1 admindir** (aşağıya bak). Aga2 ve Aga3 admin değil.

**🎭 Karakter testi (sadece Aga1):** admin panelinin en altından Enes, Serenay, Berkay, Ahri ya da Lee Sin kılığına girer; 🟠 Aga1 düğmesi kendi hâline döndürür. Karakter güncellemeleri (model, animasyon, özel hareket) böyle denenir. Lobide gerçek karakterin yeri boş kalır, herkes onu "Aga1 (Enes)" gibi görür.

## Telefonda oynama
Linki telefondan aç. Sol tarafa dokunup sürükle: yürü. Sağ tarafı kaydır: kamera. "Koş" düğmesi koşmayı açar/kapatır, "Özel" düğmesi özel hareketi yapar. Yan çevirmek (yatay) daha rahat.

## 🔌 Bağlantı koparsa
Sayfayı yenilemene gerek yok: oyun kendiliğinden yeniden bağlanır, üstte "Yeniden bağlanılıyor…" yazar. Aynı karakterle, aynı yerde, aynı puanla devam edersin.
- **Kısa kopma:** sunucu yerini 60 sn tutar, bu sürede karakterini kimse alamaz.
- **Sayfayı yenilersen:** lobiye düşmeden kaldığın yerden devam edersin.
- **Sekmeyi kapatıp açarsan:** lobide aynı karakteri seç, puanın geri gelir (30 dk içinde).
- **Sunucu yeniden başlarsa** (her yeni sürümde olur): puanlar, kılıklar, oturma hâli ve elindeki kahve geri gelir; açık olan özellikler geri bağlanan oyuncuyla geri gelir (bahçe ve bodrum herkesle, etkinlikler yalnızca adminle). Saklambaç turu ve elde taşınan hediye geri gelmez.
- **Saklambaçta kopan:** saklanan turu bekletmez; ebe koparsa tur biter.
- **Karakter değiştirmek için** ses düğmelerinin yanındaki 🚪 düğmesine bas: karakterini bırakır, lobiye dönersin (puanın sıfırlanır).
- **Yeni sürüm çıkınca** sayfa kendini bir kez yeniler ("Oyunun yeni sürümü geldi, sayfa yenileniyor…") ve kaldığın yerden, aynı kılıkla, aynı puanla sürersin. Aynı sürüm için ikinci kez (ya da 1 dk içinde yeniden) yenilemez; o zaman yalnızca "Oyunun yeni sürümü var" yazar, tıklayınca yenilenir.
- **Yenilenmemiş eski sekme** (bu özellikten önce açılmış sayfa) çökmez: sunucu ona tanımadığı formları kendi hâlinde gösterir, tanımadığı yeni bildirimleri (yetenekler, animasyonlar, etkinlikler) hiç göndermez, görünmez oyuncuyu saklanmış olarak yollar. Üstte "Oyunun yeni sürümü var" yazar; tıklayınca yeni sürüme geçer.

Kod `public/net.js` ve `server.js` içindeki "Yeniden bağlanma" ile "🧓 Eski sayfa koruması" bölümlerinde. Yeni istemci join / resume'da `v: 2` gönderir; göndermeyen bağlantı eski sayılır ve ona giden her mesaj `forOld()` süzgecinden geçer. Sunucuda istemciye mesaj yalnızca `broadcast()` ya da `sendTo(ws, msg)` ile gider (ikisi de süzer). Eski sayfanın zaten tanıdığı bir mesaja yeni anlamlı bir değer eklenirse (yeni form numarası gibi) `forOld()` güncellenmeli.

## ⛄ Kardan adam
Bahçe açıkken bahçenin köşelerindeki **kar yığınlarına** git, **E** (telefonda "Topla") ile kar topla; elinde en çok 5 avuç taşırsın (üstte "❄️ Elindeki kar" yazar). Arka bahçedeki mavi halkaya gel, **E** ("Ekle") ile kardan adama kar ekle: önce alt top (4 kar), sonra gövde (3), sonra baş (2). Ardından **E** ("Süsle") ile gözler ve havuç burun, atkı ve şapka takılır. Herkes aynı kardan adamı görür, birlikte yaparsınız. Bitince yapan herkes **+2 puan** alır; kardan adam 2 dakika durur, sonra erir ve yenisi yapılabilir. Kartopu atmak (Q) bundan ayrıdır, topladığın karı harcamaz. Sunucu yeniden başlarsa kardan adam ve eldeki kar sıfırlanır.

Kod `public/snowman.js` ve `server.js` içindeki "Kardan adam" bölümünde.

### ⛄🏁 Kardan Adam Yarışı (etkinlik)
Admin panelindeki **⛄ Kardan adam** düğmesiyle yalnızca admin başlatır. Bahçe açık olmalı, en az 2 oyuncu gerekir. Yarış en çok 3 dakika sürer.
- **Takımlar:** Oyuncular rastgele ve dengeli iki takıma bölünür. Takımlar duyuruda yazar, herkesin başında 🔴 / 🔵 rozet çıkar, üstteki yazıda da "Sen: 🔴 Kırmızı" görünür.
- **Yapım yerleri:**
  - 🔴 Kırmızı: her zamanki yer, evin arkasında.
  - 🔵 Mavi: ikinci yer, ön bahçede yolun sağında. Bu yer yalnızca yarışta görünür.
  - Her yerde takım renginde halka ve bayrak var.
  - İki takımın en yakın kar yığınına uzaklığı hemen hemen aynı: kırmızı için 14 m, mavi için 15 m. İki takım ayrı yığınlardan toplar.
- **Başlangıç:** İki yer ve herkesin elindeki kar sıfırlanır. Her takım yalnızca kendi yerine ekler; rakibin kardan adamına ekleme yapılamaz, bozulamaz. Kartopu ve sersemletme serbest.
- **Kazanma:** Kardan adamını ilk bitiren takımdaki herkes **+3 puan** alır. Süre dolarsa daha ileride olan takım kazanır; eşitse berabere biter, kimse puan almaz.
- **Sonradan giren:** Az kişili takıma katılır. Yenilenmemiş eski sayfalar takıma alınmaz; onlara "sayfanı yenile" yazar.
- **Bitince:** Sonuç 7 saniye görünür. Sonra ilk yer boşalır, ikinci yer kalkar ve kardan adam eskisi gibi tek yerde, birlikte yapılır.

Kod: `snowrace-server.js` (sunucu, B4'ün etkinlik kayıt yolundan eklenir), `public/snowrace.js` (işaretler, rozetler, sayaç), `public/snowman.js` (iki yer, takım ipuçları).

### 👹 Uzun Adam Baskını (etkinlik, 60 sn)
Admin panelindeki etkinlik düğmelerinden "👹 Baskın" ile başlar (yalnızca admin). Saklambaçla ya da başka bir etkinlikle aynı anda olmaz.
- **Başlangıç:** Işıklar söner. 3 saniye içinde saklanmak ya da kaçmak gerekir. Sonra Uzun Adam ön kapıdan **evin içine** girer ve 60 saniye kovalar. Bahçe kapalı olsa da gelir. Bitince ön kapıdan çıkıp bahçedeki yoluna döner; bahçe ayarı değişmez.
- **Görme ve kovalama:** 9 m içinde, arada duvar yoksa görür (aynı odada ya da kapı boşluğundan). Görmediği oyuncuyu 3 saniye sonra bırakır ve son gördüğü yere bakar. Duvarlardan geçmez, kapılardan dolaşır. Yürürken yavaştır, kovalarken koşan oyuncudan yavaş, yürüyenden hızlıdır.
- **Saklanma:** Baskında saklambaç açık olmasa da evdeki saklanma yerlerinde **E** ("Saklan") ile saklanılır. Bahçe açıksa bahçedeki yerler de kullanılır; bodrumdaki fıçılar kullanılmaz. Bir yerde tek kişi saklanır. Uzun Adam 9–13 saniyede bir rastgele bir saklanma yerine gidip 1,5 saniye bakar. Orada saklanan yakalanır. Dolu yerlere bakma olasılığı iki kat. Gözünün önünde saklanırsan gidip oraya bakar.
- **Yakalanma:** Hediyeni düşürürsün ve evin Uzun Adam'a en uzak köşesine ışınlanırsın. 5 saniye boyunca yeniden yakalanmazsın. Baskın puanını kaybedersin.
- **+3 puan:** Baskın başlarken evde (bahçe açıksa bahçede de) olup sonuna kadar hiç yakalanmayan herkes +3 alır. Bitişte "Baskından sağ çıkanlar: …" duyurulur. Baskın sırasında kafeye, lunaparka ya da bodruma giden "kaçtın" mesajı alır ve +3 almaz (yakalanmış sayılmaz). Sonradan giren kovalanabilir ama +3 almaz. Bitince saklananlar saklandıkları yerden çıkar.
- **Yetenekler aynen işler:** Görünmez olanı (🔥 Tilki Ateşi, 🌫️ admin görünmezliği) görmez. Yüksekte duranı ya da uçanı yakalamaz. 🦌 Geyik'in Kükreme'si onu evin içinde de dondurur ve kovalamayı bıraktırır. 🐾 Kurt atılışıyla kaçar.
- **Işıklar:** Kamera evde ya da bahçedeyken ev ve bahçe ışıkları ve ekran pozlaması kısılır. Ekran her kalitede normal parlaklığının yaklaşık üçte birine iner; oyuncular ve Uzun Adam seçilir. Kafede, lunaparkta ve bodrumda kararma olmaz. Düşük kalitede lambalar titremez. Yeni ışık eklenmez. Bitince ışıklar birebir eski hâline döner.
- **Sonradan giren / sayfayı yenileyen** baskını kalan süresiyle görür. Saklanıyorsa saklandığı yerde kalır.
- **Yenilenmemiş eski sayfa:** baskın bildirimleri gitmez ama Uzun Adam'ı evin içinde görür, kovalanma ve yakalanma uyarılarını alır; çökme olmaz.

Kod: `raid-server.js` (yol bulma, kovalama, saklanma yerine bakma, puan; B4'ün kayıt yolundan eklenir), `public/raid.js` (ışıklar, uyarılar, saklanma düğmesi).

## ☕ Kafe
Salonun batı duvarında "☕ KAFE" yazan bir kapı var. Yanına gidip **E** (telefonda "Gir") ile kafeye geçersin. İçeride tezgâh, masalar ve bir kanepe köşesi var. Tezgâhta üç kahve var: **Türk kahvesi**, **Latte** ve **Americano**. Önüne gidip **E** ("Al") ile kahveni alırsın. Sonra her yerde **E** ("İç") ile bir yudum içersin; 3 yudumda kahve biter. Herkes senin içtiğini görür. Kapıdaki "🚪 EVE DÖN" ile salona dönersin.

İçme hareketi her karaktere ayrı animasyon olarak yüklenmedi, kodla yapılıyor. Bütün karakterler (Enes, Serenay, Berkay, Ahri, Lee Sin) aynı iskelete sahip: RightArm, RightForeArm, RightHand, Head. Oyun sağ kolu bu kemiklerle ağza kaldırıyor (iki kemikli IK) ve bardağı ele koyuyor. Bu yüzden yeni bir karakter eklenince içme hareketi onda da kendiliğinden çalışır. Aga test karakterlerinde kol parçası döndürülür.

## 🪑 Oturma, uzanma, el sallama
- Sandalye, kanepe ya da kafe koltuğunun yanına gidip **E** (telefonda "Otur") ile oturursun. Yatağın yanında **E** ("Uzan") ile yatağa uzanırsın; yatağa iki kişi sığar. Başkasının oturduğu yere oturulmaz.
- Kalkmak için **E** ("Kalk") bas, yürü ya da zıpla.
- **X** (telefonda 🧘) ile olduğun yerde yere oturursun, tekrar basınca kalkarsın. **V** (telefonda 👋) ile el sallarsın.
- Elinde kahve varken oturup **E** ile içebilirsin. Kahveyle yatağa uzanılmaz.
- Oturanı, uzananı ve el sallayanı herkes görür.

Bu hareketler animasyon dosyası değil, kodla yapılır (`public/anim.js`). Beş karakter de aynı iskelete sahip olduğu için oyun onların bacak ve kol kemiklerini büker; Aga'larda kol ve bacak parçaları döner. Oturma yerleri eşyaların şekline bakılarak kendiliğinden bulunur: adında Chair, Couch, Sofa, Stool, Bench, Toilet ya da Bed geçen yeni bir eşya eklenirse ona da oturulur (klozette "🚽 Otur"). 1,2 metreden uzun banklara iki kişi yan yana oturur. Dönme dolap kabini gibi hareket eden oturma yerleri `attachSeat(nesne, { id, offset, exit })` ile eklenir; binen kişi kabinle birlikte gider, herkes onu kabinde görür. Yukarıdayken inen ya da kabinde sayfayı yenileyen kişi iniş yerinde (platformda) olur.
- İsimler ve konuşma balonları duvarın, eşyanın ardından görünmez: saklanan oyuncunun yeri ele verilmez.

## 🍰 Tatlılar ve içecekler
- Kafedeki cam vitrinden (doğu duvarı) **E** ile salep, sıcak çikolata, baklava, lokum, zencefilli kurabiye ya da yılbaşı pastası alırsın; kahveler tezgâhta.
- Elindeki tatlıyı **E** ile ısırık ısırık yersin (3 ısırık, her ısırıkta küçülür, karakter çiğner); içecekler 3 yudum. Otururken de olur, herkes görür.
- Ürünler `public/food.js`'te. Yeni bir stant `registerFoodSpot({ x, z, y, items, zone })` ile eklenir; sunucu, alımı `server.js`'teki `SHOP_ZONES` bölgesine göre doğrular.

## 🎄 Yılbaşı dekoru
Ev, kafe ve bahçe yeni eşyalarla süslendi:
- **Ev:** Şöminenin iki yanında fındıkkıran askerler, ön kapının iki yanında Atatürk çiçekleri, mutfak tezgâhında zencefilli kurabiye ev, yatak odasında uzun şifonyer.
- **Kafe:** Sağ köşede süslü küçük çam ve altında hediyeler, tezgâhın iki ucunda bar tabureleri, kanepenin üstünde çelenk, çıkış kapısının iki yanında çiçekler.
- **Bahçe:** Ön kapıda çelenkler, kapıdan banka uzanan taş patika, iki yanında şeker kamışları ve sokak lambaları, eve bakan bir bank. Ayrıca hediyeli Noel Baba kızağı, arka bahçede iki lamba, doğu duvarında karlı odun yığını, küçük bir kardan adam, çıplak kış ağaçları ve kayalar var. Çitin ve evin dış duvarlarının tepesinde yanıp sönen ışık zincirleri dolaşıyor.

Her eşyaya çarpılır. Kızağın, bankın, taburelerin, odun yığınının, kayaların ve çiçek saksılarının üstüne zıplanır. Lambalara, ağaçlara, şeker kamışlarına, fındıkkıranlara ve kardan adama çıkılmaz. Bar taburelerine ve banka oturulur. Kod `public/props.js` içinde; çoğu eşya dosyasız, kodla çizilir.

## 🏡 Genişleyen bahçe: çatı, ağaç ev, çardak, otobüs durağı, köy
Bahçe doğuya ve batıya genişledi: çit artık x ±30, z ±15.
- **Çatı:** Kiremitli, karlı, çatı pencereli, bacalı, ampullü ve tepesinde yıldız var. Evin içindeyken gizlenir, gökyüzü ve havai fişekler görünür.
- **Ağaç ev** (doğu): Güneydeki merdivenden yürüyerek çıkılır (zıplamak gerekmez). Balkonun korkulukları zıplasan da düşürmez. Balkonun doğu ucunda bir klozet var. Arkada süslü büyük bir çam duruyor.
- **Çardak** (batı): Üstü karlı ve yeşillikli. Ortada yanan bir ateş var, içine girilmez. İki bank ve iki koltukta oturulur. Batı kenarında "Sıcak Kahve · Tatlılar" standı var.
- **Otobüs durağı** (güneydoğu köşe): Bankında oturulur. Çitteki "LUNAPARK" kemerinin önünde otobüse binilir. Otobüs çitin dışında, yolda bekler.
- **Köy:** Yolun karşısında ışıklı pencereli, karlı çatılı evler var. Yalnızca manzaradır, gidilemez.

Her şey kodla çizildi ve az çizim çağrısıyla çalışıyor. Ampuller kalite ayarına bağlı: Düşük'te gizlenir. Kod `public/yard2.js` içinde. Dışa aktarılanlar:
- `SPOTS`: stand ürün noktaları, klozet, durak, otobüs
- `ZONES`: Uzun Adam'ın giremeyeceği bölgeler
- `makeBus()`: lunaparkta da kullanılan otobüs modeli

## ⚙️ Görüntü kalitesi ve FPS
Sol üstteki ⚙️ düğmesi (telefonda alt sırada) kalite panelini açar: **Otomatik**, **Yüksek**, **Orta**, **Düşük**. Seçim tarayıcıda kalır. Panelden **FPS göstergesi** açılırsa ekranın üst ortasında kare hızı ve geçerli seviye görünür.
- **Yüksek:** keskin görüntü (piksel oranı 2'ye kadar), yumuşak ve büyük gölgeler, bütün kar, bütün süsler, kenar yumuşatma.
- **Orta:** piksel oranı en fazla 1.25, basit gölge (1024, iki karede bir yenilenir), karın %60'ı, çit dışındaki ağaçlar yok, görüş biraz kısa.
- **Düşük:** daha düşük çözünürlük, gölge yok, karın %30'u, ışık zincirleri, lamba haleleri, köy ve çatı/çardak/ağaç ev süsleri (sarmalar, sarmaşık, buzlar, toplar) yok, görüş kısa. Zayıf bilgisayar ve telefonlar için.
- **Otomatik** (varsayılan): bilgisayarda Yüksek'ten, telefonda Orta'dan başlar. Kare hızı 4 saniye boyunca 40'ın altında kalırsa bir kademe düşer. Hızlıysa oturum başına bir kez bir kademe yükselmeyi dener. Bir kez düştüyse o oturumda bir daha yükselmez. Düştüğü seviye bir sonraki açılışta hatırlanır.
- Kenar yumuşatma yalnızca sayfa yenilenince değişir.

Her seviyede çalışan hızlandırmalar (görüntü aynı kalır):
- Hazır eşyalar bölge başına tek parçada çizilir.
- Yüzlerce yılbaşı ampulü tek çizimde çizilir.
- Yalnızca bulunduğun bölgenin (ev, kafe ya da bodrum) lambaları açıktır.
- Küçük süsler gölge düşürmez.
- Kafede, bodrumda ve lunaparkta ay gölgesi yenilenmez.
- Bahçe dışındayken (bodrum, kafe, lunapark) bahçenin nesneleri, çamlar ve başka odaların eşyaları çizilmez. Lunaparkta görüş 60 m'dir.
- Uzak çamlar (Yüksek'te 40 m, Orta'da 26 m, Düşük'te 12 m ötesi) birkaç koniden oluşan basit bir gövdeyle, hepsi tek çizimde çizilir.
- Yalnızca bahçede görünen yeni bir kök nesne `props.js` içindeki `OUTDOOR` listesine eklenebilir. Kalite ayarına bağlı bir süs ise `DECOR_EXTRA` listesine eklenir. Ayrıntı için `quality.js` dosyasının başına bakın.

Bunlarla çizim çağrısı evde 1524'ten 454'e, bahçede 2057'den 555'e, kafede 1024'ten 58'e indi. Kod `public/quality.js` içinde. Diğer kodlar geçerli seviyeyi `document.body.dataset.quality` alanından okur, değişimleri `yh-quality` olayıyla duyar.

## Kullanılan hazır modeller (hepsi CC0 / kamu malı)
- Ev eşyaları: Modular House Collection — Fertile Soil Productions (yılbaşı dekorunda: bar taburesi, uzun şifonyer)
- Dış mekân ağaç, kaya, çalı: Stylized Nature MegaKit — Quaternius (yılbaşı dekorunda: DeadTree_1 ve DeadTree_3 çıplak kış ağaçları, Rock_Medium_3; ağaç kabuğu dokusu 512 piksele küçültüldü)
PSX paketleri lisansları yapay zekâ ile kullanımı yasakladığı için oyuna konmadı.

## Canavar: Uzun Adam
Evin dışında dolaşır, ara sıra bir pencerenin önünde durup içeri bakar. Oyunculara saldırmaz, onunla dövüşülmez.
Model: `public/models/canavar.glb` (Karanlık projesi; temel model ve animasyonlar Quaternius CC0).

## 👑 Admin: Berkay (ve test için Aga1)
Berkay'ı seçen kişi admindir. Claude'un test karakteri Aga1 de admindir. **P** tuşu (telefonda 👑 butonu) admin panelini açar. Aşağıda "Berkay" yazan her şeyi Aga1 de yapabilir.

**Oyun özellikleri** herkes için geçerlidir ve oyun açılınca hepsi kapalıdır. Açan ya da kapatanın adı herkese yazılır ("👑 Berkay: ... açıldı", "🌍 Aga2: ... açıldı").

**🌍 Oyun alanlarını herkes açıp kapatabilir:** ⚙️ düğmesine bas (telefonda alttaki 🎵🔊⚙️ sırasında), "Oyun alanları" bölümünden 🌲 Bahçe ya da 🔦 Bodrum. Admin panelinde de durur. Aç-kapa savaşı olmasın diye aynı alan 5 saniyede bir değişebilir (adminler bu sınıra takılmaz).
- 🌲 **Bahçe + Uzun Adam:** ön kapı açılır. Kapatınca kapı kapanır, bahçedekiler eve döner.
- 🔦 **Gizli bodrum:** kapatınca bodrumdakiler mutfağa çıkar.

**🎉 Etkinlikler yalnızca admin panelinden** (Berkay, Aga1):
- ❄️ **Kartopu:** sadece bahçe de açıkken çalışır.
- 🙈 **Saklambaç:** kapatınca devam eden oyun biter.

Sunucu uyuyup yeniden açılınca (Render'da 15 dakika kimse girmezse) ayarlar sıfırlanır, hepsi yine kapalı başlar.

**Admin güçleri** sadece Berkay'da çalışır:
- 🕊️ **Uçma:** Boşluk yükselir, C alçalır. Telefonda Zıpla'ya basılı tut ya da ⬇ butonunu kullan. Uçan oyuncuyu Uzun Adam yakalayamaz. Havadayken hediye alınmaz.
- 👻 **Duvardan geçme:** duvar ve eşyalardan geçersin. Bahçe kapalıyken de dışarı çıkabilirsin.
- ⚡ **Süper hız:** 2 kat daha hızlı gidersin.
- 🩻 **Röntgen:** diğer oyuncular (mavi), hediyeler (sarı) ve Uzun Adam (kırmızı) duvarların ardından siluet ve ad etiketiyle görünür. Saklambaçta saklananlar (mor, etikette "saklanıyor"), görünmez olanlar (beyaz tel kafes, "görünmez") ve saklambaçta gizlenen hediyeler (turuncu) de görünür. Düşük kalitede yalnızca etiketler çıkar.
- 🌫️ **Görünmezlik:** başkaları seni göremez, Uzun Adam kovalamaz; sen kendini yarı saydam görürsün. Sen kapatana kadar sürer: saklambaçta da açılır, saklambaç başlayınca ya da form değiştirince kapanmaz.
- 🧲 **Işınlan:** paneldeki listeden bir oyuncu seç, yanına ışınlanırsın (kafe, bodrum, lunapark dahil). Saklanan oyuncuya da ışınlanılır (listede "saklanıyor" yazar), tam saklandığı yere gidersin.

### Özelliklerin ayrıntısı
- **Bahçe:** salonun güney duvarındaki ön kapıdan çıkılır. Bahçede Uzun Adam dolaşır; yakınındaki oyuncuyu kovalar. Yürüyerek kaçılmaz, koşman lazım! Yakalarsa hediyeni düşürürsün ve eve geri dönersin. Eve girersen peşini bırakır.
- **Kartopu (sadece bahçede):** **Q** ya da fare kilitliyken sol tık (telefonda ❄️). Kartopu yiyen 2 saniye yavaşlar ve taşıdığı hediyeyi düşürür.
- **Gizli oda:** mutfakta buzdolabının yanında yerde bir kapak var. Üstüne gelip **E** (telefonda "Aç") ile bodruma inilir, merdivenden **E** ile çıkılır. Aşağıda 5 puanlık mor gizli hediye 💎 var; alındıktan 45 sn sonra yenisi çıkar.
- **Saklambaç:** **H** ya da 🙈 Saklambaç düğmesi (en az 2 oyuncu). Rastgele biri ebe olur ve 15 saniye gözleri kapalı sayar (bu sırada kıpırdayamaz, F de çalışmaz), diğerleri saklanır. Yatağın altı, dolaplar, perde arkaları, kanepe, ağaç, kardan adam, çalılık ve bodrum saklanma yerleridir: yanına gidip **E** (telefonda "Saklan") ile saklanırsın, saklanınca görünmez olursun. Ebe yanına gelirse bulunursun. Herkes bulununca biter; ilk bulunan sonraki turda ebe olur. Düğmeye tekrar basan saklambacı bitirir. Saklambaç sırasında hediye toplanmaz.
- **Uzun Adam (bahçe açıkken):** bahçede dolaşır, eve giremez. Bahçedeki oyuncuları kovalar ve yakalar; saklanmış oyuncuları görmez.

## 🎆 Havai fişek ve yılbaşı geri sayımı
Admin panelinde (Berkay, Aga1) iki düğme var:
- 🎆 **Havai fişek:** diğer özellikler gibi herkes için açılır ve kapanır. Açıkken evin çevresinden roketler kalkar ve gökyüzünde renkli fişekler patlar. Ev çatısız olduğu için içeriden de görünürler. Kalkış, patlama ve çıtırtı sesleri (ElevenLabs) var; içerideyken boğuk, bodrumda ve kafede çok kısık duyulurlar. Fişekler her oyuncunun ekranında bakılan yöne, ufka yakın patlar.
- 🎉 **Yılbaşı geri sayımı (10 sn):** herkesin ekranında aynı anda 10'dan geriye sayar. Her sayıyı bir ses yüksek sesle söyler ("On! Dokuz! … Bir!"). Sıfırda "MUTLU YILLAR!" diye bağırır, kalabalık sevinç çığlığı atar, yazı çıkar ve büyük bir fişek gösterisi başlar. Havai fişek kapalıyken de çalışır. Gösteri bitene kadar (yaklaşık 21 sn) yeni geri sayım başlatılamaz.

Kod `public/fireworks.js` dosyasında. Telefonu yormamak için aynı anda görünen kıvılcım sayısı ⚙️ kalite seviyesine bağlı: Düşük'te en çok 400, Orta'da 800, Yüksek'te 1600. Kalite bilgisi yoksa telefonda 700, bilgisayarda 1600.

## 🎡 Lunapark ve otobüs
Bahçe açıkken bahçedeki otobüs durağına gidip **E** (telefonda "Bin") ile otobüse binilir. Ekran kararır, otobüs sesi duyulur ve lunaparkta inilir. Lunaparktaki otobüsün kapısında yine **E** ile eve dönülür. Bahçe o sırada kapalıysa evin içine inilir. Beklerken Uzun Adam yakalarsa yolculuk iptal olur.
- **Dönme dolap:** kabin en alttan geçerken biniş platformunda **E** ("Bin") ile kabine oturulur, kabinle birlikte dönülür, **E** ("İn") ile platforma inilir. Bir tur 48 saniye.
- **Stantlar:** 🍪 Tatlılar (kurabiye, elma şekeri, pamuk şeker) ve 🥤 İçecekler (sıcak çikolata, salep, limonata). Tezgâhın önünde **E** ile alınır, kafedeki gibi yenir ya da içilir.
- Atlıkarınca, ışıklı giriş kemeri, ışıklı çam ağaçları ve yol lambaları var. Kendi müziği ve kalabalık sesi çalar; oyunun müziği orada kısılır.
- Uzun Adam lunaparka gelmez, kartopu ve hediyeler bahçeye özel kalır. Saklambaç ve kafe kuralları lunaparkta da aynıdır.

Kod `public/lunapark.js` dosyasında. Bütün lunapark yaklaşık 13 çizim çağrısıdır (otobüs dahil): sabit parçalar tek parça, kabinler, atlar ve ampuller tekrarlanan tek nesne (InstancedMesh). Işık kaynağı yoktur, ampuller kendiliğinden parlar. Kamera lunaparkta değilken hiç çizilmez ve güncellenmez. Düşük kalitede ampullerin bir kısmı kapanır, atlar inip çıkmaz. Sunucuda bölge `x > 60`.

## 🎪 Etkinlikler: hediye yağmuru, kar fırtınası, parti, altın av
Admin panelinin (Berkay, Aga1) "🎉 Etkinlikler" bölümünde, geri sayım düğmesinin altında dört düğme var. Aynı anda tek etkinlik çalışır (yılbaşı geri sayımı ayrıdır, onunla birlikte olabilir). Başlarken herkese duyuru, kısa bir fanfar ve sesli anons gelir; ekranın üstünde kalan süre yazar (telefonda skor tablosunun altında). Sonradan giren ya da sayfayı yenileyen oyuncu süren etkinliği kalan süresiyle görür.
- 🎁 **Hediye Yağmuru (45 sn):** gökten hediye yağar (evde tavanın altından, bahçe açıksa bahçede yukarıdan). Yerde en çok 30 hediye olur, aralarında altınlar da var. Bitince yerde kalan yağmur hediyeleri söner, sayı yine 9 olur.
- 🌨️ **Kar Fırtınası (60 sn):** yoğun, yan esen kar, gri sis ve tipi sesi. Görüş azalır (bahçede çok, evde biraz). Bahçe açıksa Uzun Adam %30 hızlanır. Bahçe kapalıyken yalnızca pencerelerden görülür.
- 🪩 **Yılbaşı Partisi (45 sn):** salonun ortasında dönen disko topu ve renkli ışık huzmeleri; evin lambaları renk değiştirir, parti müziği çalar (oyunun müziği kısılır). Oynanışı değiştirmez, V ile el sallanır, F ile özel hareket yapılır.
- 👑 **Altın Av (en çok 2 dk):** evde ya da bahçede (bahçe açıksa) bir yerde büyük bir altın hediye çıkar, üstünde gökyüzüne uzanan altın ışık sütunu durur. Bulan herkese duyurulur; ağaca götürene +10 puan. Elinde taşırken süre dolarsa götürmesi beklenir.

- 🪑 **Sandalye Kapmaca (en az 2 kişi):** o anda oyunda olan herkes katılır (lunaparktakiler hariç), sonradan gelen izleyicidir. Parti müziği 8–15 sn çalar; çalarken oturulmaz. Müzik durunca kişi sayısından bir eksik oturak yeşil halka ve ışıkla parlar, 6–8 sn içinde **E** ile oturmak gerekir. Oturamayan elenir. Açık oturaklar her tur oyuncuların yakınından yeniden seçilir (evde; bahçe açıksa bahçede de). Son kalan +5 puan alır. Oyundan çıkan elenmiş sayılır; üç tur üst üste kimse oturmazsa oyun biter. Müzik bu oyunda işaret olduğu için 🎵 kapalı olsa da 🔊 açıksa çalar.
- 🥔 **Sıcak Patates (en az 2 kişi):** rastgele birinin başının üstünde tik tak eden, parlayan bir patates belirir. Taşıyan başka birine 1,2 m yaklaşınca patates ona geçer (1,5 sn geri verilemez). Gizli süre 30–45 sn; tik tak sona doğru hızlanır. Patladığında elinde kalan 3 sn sersemler ve 2 puan kaybeder (0'ın altına inmez). Taşıyan oturamaz; görünmez olsa bile patates görünür. Taşıyan oyundan çıkarsa patates rastgele birine geçer.
- Sandalye Kapmaca ve Sıcak Patates sürerken saklambaç başlamaz.
- ⛄ Kardan Adam Yarışı ve 👹 Uzun Adam Baskını da aynı düğme ızgarasındadır (B2 ve B3'ün dosyalarında, aynı kayıt yolundan eklenir).

Kod `public/events.js` (istemci) ve `events-server.js` (sunucu) dosyalarında; `server.js` ve `game.js`'e yalnızca birkaç kanca satırı eklendi. Efektler yalnızca kamera evde ya da bahçedeyken çizilir (lunaparkta, kafede, bodrumda değil). Fırtınadaki kar tanesi sayısı ⚙️ kaliteye bağlı: Düşük 900, Orta 1800, Yüksek 3200 (telefonda %60'ı). Parti Düşük'te 5, Orta'da 8, Yüksek'te 10 huzme. Sesler ElevenLabs ile üretildi (efektler Sound Effects v3, anonslar Eleven v4, parti müziği Music v2.5).

**Yeni etkinlik eklemek (geliştiriciler için):** sunucuda `EV.register('anahtar', tanım)`, istemcide `registerEvent('anahtar', tanım)`. Tanımın biçimi `events-server.js` ve `public/events.js` dosyalarının başında yazılı; örnek olarak `events-games.js` ile `public/events-games.js` dosyalarına bakın. Düğme, sayaç, duyuru, aynı anda tek etkinlik kuralı ve admin denetimi hazır gelir.
