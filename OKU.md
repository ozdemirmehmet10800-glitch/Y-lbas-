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
- **F**: özel hareket (Enes: uçan tekme, Serenay: dans, Berkay: çekiç darbesi, Ahri: kuyruk savurma, Lee Sin: sıçrayış). Yakınındaki oyuncu sersemler ve taşıdığı hediyeyi düşürür.
- **WASD** yürü, **Shift** koş, **Boşluk** zıpla, **G** ya da **Enter** sohbet, fare ile kamera. Telefonda 💬 düğmesi sohbeti açar. Telefonda "Zıpla" düğmesi.
- **Eşyaların üstüne zıplanır:** yatak, kanepe, sehpa, sandalye, yemek masası, şifonyer, mutfak tezgâhı, fıçılar, sandıklar, bahçedeki kayalar ve çalılar. Sandalyeden masaya, tezgâhtan buzdolabına basamak basamak çıkılır. Duvarlar, pencereler, ağaç ve kardan adam aşılamaz; kenardan yürüyünce aşağı düşersin.

## Karakterler
Enes, Serenay ve Berkay. **T** tuşuyla (telefonda 🥋 / 🦊 butonu) istediğin zaman dönüşürsün, tekrar basınca geri dönersin:
- Enes → **Lee Sin** 🥋
- Serenay → **Ahri** 🦊

Ahri ve Lee Sin lobide ayrıca seçilmez. Modeller `public/models/` klasöründe (karakter1–karakter5; karakter5 = Lee Sin). Ahri'nin kuyruğunda Blender ile eklenmiş Tail_01–Tail_06 kemikleri var; kuyruk oyunda kodla sallanır.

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
- **Sunucu yeniden başlarsa** (her yeni sürümde olur): puanlar, kılıklar, oturma hâli ve elindeki kahve geri gelir; adminin açtığı özellikler, admin geri bağlanınca geri gelir. Saklambaç turu ve elde taşınan hediye geri gelmez.
- **Saklambaçta kopan:** saklanan turu bekletmez; ebe koparsa tur biter.
- **Karakter değiştirmek için** ses düğmelerinin yanındaki 🚪 düğmesine bas: karakterini bırakır, lobiye dönersin (puanın sıfırlanır).
- **Yeni sürüm çıkınca** üstte "Oyunun yeni sürümü var" yazar. Oyun bölünmez; uygun bir anda yazıya tıklayıp yenile.

Not: bu koruma eklendikten sonraki ilk güncellemede açık sekmelerde eski kod olduğu için herkes bir kez daha düşer; korumanın etkisi ondan sonraki güncellemeden itibaren başlar.

Kod `public/net.js` ve `server.js` içindeki "Yeniden bağlanma" bölümünde.

## ⛄ Kardan adam
Bahçe açıkken bahçenin köşelerindeki **kar yığınlarına** git, **E** (telefonda "Topla") ile kar topla; elinde en çok 5 avuç taşırsın (üstte "❄️ Elindeki kar" yazar). Arka bahçedeki mavi halkaya gel, **E** ("Ekle") ile kardan adama kar ekle: önce alt top (4 kar), sonra gövde (3), sonra baş (2). Ardından **E** ("Süsle") ile gözler ve havuç burun, atkı ve şapka takılır. Herkes aynı kardan adamı görür, birlikte yaparsınız. Bitince yapan herkes **+2 puan** alır; kardan adam 2 dakika durur, sonra erir ve yenisi yapılabilir. Kartopu atmak (Q) bundan ayrıdır, topladığın karı harcamaz. Sunucu yeniden başlarsa kardan adam ve eldeki kar sıfırlanır.

Kod `public/snowman.js` ve `server.js` içindeki "Kardan adam" bölümünde.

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

**Oyun özellikleri** herkes için geçerlidir ve oyun açılınca hepsi kapalıdır. Berkay panelden istediğini açar ya da kapatır, herkese "👑 Berkay: ... açıldı" yazar.
- 🌲 **Bahçe + Uzun Adam:** ön kapı açılır. Kapatınca kapı kapanır, bahçedekiler eve döner.
- ❄️ **Kartopu:** sadece bahçe de açıkken çalışır.
- 🙈 **Saklambaç:** kapatınca devam eden oyun biter.
- 🔦 **Gizli bodrum:** kapatınca bodrumdakiler mutfağa çıkar.

Sunucu uyuyup yeniden açılınca (Render'da 15 dakika kimse girmezse) ayarlar sıfırlanır, hepsi yine kapalı başlar.

**Admin güçleri** sadece Berkay'da çalışır:
- 🕊️ **Uçma:** Boşluk yükselir, C alçalır. Telefonda Zıpla'ya basılı tut ya da ⬇ butonunu kullan. Uçan oyuncuyu Uzun Adam yakalayamaz. Havadayken hediye alınmaz.
- 👻 **Duvardan geçme:** duvar ve eşyalardan geçersin. Bahçe kapalıyken de dışarı çıkabilirsin.
- ⚡ **Süper hız:** 2 kat daha hızlı gidersin.

### Özelliklerin ayrıntısı
- **Bahçe:** salonun güney duvarındaki ön kapıdan çıkılır. Bahçede Uzun Adam dolaşır; yakınındaki oyuncuyu kovalar. Yürüyerek kaçılmaz, koşman lazım! Yakalarsa hediyeni düşürürsün ve eve geri dönersin. Eve girersen peşini bırakır.
- **Kartopu (sadece bahçede):** **Q** ya da fare kilitliyken sol tık (telefonda ❄️). Kartopu yiyen 2 saniye yavaşlar ve taşıdığı hediyeyi düşürür.
- **Gizli oda:** mutfakta buzdolabının yanında yerde bir kapak var. Üstüne gelip **E** (telefonda "Aç") ile bodruma inilir, merdivenden **E** ile çıkılır. Aşağıda 5 puanlık mor gizli hediye 💎 var; alındıktan 45 sn sonra yenisi çıkar.
- **Saklambaç:** **H** ya da 🙈 Saklambaç düğmesi (en az 2 oyuncu). Rastgele biri ebe olur ve 15 saniye gözleri kapalı sayar, diğerleri saklanır. Yatağın altı, dolaplar, perde arkaları, kanepe, ağaç, kardan adam, çalılık ve bodrum saklanma yerleridir: yanına gidip **E** (telefonda "Saklan") ile saklanırsın, saklanınca görünmez olursun. Ebe yanına gelirse bulunursun. Herkes bulununca biter; ilk bulunan sonraki turda ebe olur. Düğmeye tekrar basan saklambacı bitirir. Saklambaç sırasında hediye toplanmaz.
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
