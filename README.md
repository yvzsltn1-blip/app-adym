# Nöbet Çizelgesi — Afetlere Müdahale Şube Müdürlüğü

24/72 esaslı nöbet çizelgesi hazırlayan web uygulaması. Firebase (Authentication + Firestore) kullanır, derleme gerektirmez.

## Ne yapar?

- **24/72 kuralı:** Herkes 24 saat nöbetten sonra en az 72 saat dinlenir. Önceki ayın son günleri de hesaba katılır.
- **Adil dağılım ve devir:** Her gün, o gün nöbet beklenen kişiler arasında eşit pay olarak bölünür. Bir kişi hakkından fazla nöbet tutarsa (+), sonraki çizelgelerde ona daha az, eksik tutana (−) daha çok nöbet yazılır. Bakiye *Denge* sayfasında görülür.
- **İzinler:** İzinli günlere nöbet yazılmaz. *Telafi edilir* işaretli izin türlerinde (yıllık izin, rapor, mazeret) kişi izindeyken de hakkı işler; yerine tutanların fazlası sonraki aylarda düşer. *Görevlendirme* gibi telafi gerektirmeyen türlerde pay diğerlerine geçer. Yıllık izin hakkı ve kalan gün izlenir; kalan izin sonraki yıla devreder, yeni yılın iznini (20 / 30 gün) yönetici İzinler → *Yıllık izin yükle* ile elle girer: hafta sonları sayılır, resmi tatiller düşmez, yarım gün tatil 0,5 gün düşer.
- **Aylık mesai hedefi (varsayılan 160 saat):** Herkes ayda en az hedef kadar saat nöbet tutar (24 saatlik nöbetle en az 7 nöbet). Yetmezse 2. nöbetçi gibi her gün olmayan görevlere ek gün açılır; ek günler normal nöbet gibi sayılır. Görevler arasında fark yoktur: denge ve bakiye kişi başına tüm görevlerin toplamıyla hesaplanır. İzinli iş günleri mesaiden sayılır. *Ayarlar → Dağıtım kuralları*'ndan değiştirilir ya da kapatılır.
- **Yasal çalışma süresi ve fazla mesai:** Personel her iş günü 8 saat çalışmakla yükümlüdür (hafta sonu ve resmi tatiller hariç, yarım gün arifeler 4 saat). Çizelge başlığında ayın iş günü ve saati görünür (ör. *23 iş günü · 184 saat*). Çizelge yine aylık hedef (varsayılan 168 saat, *Ayarlar → Dağıtım kuralları*'ndan yönetici değiştirir) üzerinden hazırlanır; kesinleşen her ayda tutulan saatin yasal süreden farkı fazla mesai bakiyesine yazılır (184 − 168 = 16 saat düşer, bakiye eksiye inebilir).
- **Acil çağrı:** Nöbet dışında çağrılan personel Çizelge'de o güne (bugün veya geçmiş) dokunup *Acil çağrı* ile çalıştığı saat aralığını onaysız kaydeder. Kayıt çizelgede görünmez; *Fazla mesai / Bakiyem → Acil çağrılmalar*'da listelenir, saatleri bakiyeye eklenir. *Belgeler → Fazla çalışma / mesai bildirim formu*'nda en son 5 kayıt listelenir (*Devam et* 5 kayıt daha açar, *Tümünü seç* görünen kayıtları seçer); seçilenler forma satır olarak girer.
- **Vekalet (şube müdürü yerine):** Yönetici Çizelge'de **Vekalet** düğmesine basıp takvimden başlangıç ve bitiş gününü işaretler, vekil personeli seçer (İzinler → *Vekaletler*'den de eklenir/silinir). Vekil bu günlerde 08:00–17:00 çalışır; vekalet aralığında, aralığın 3 gün öncesinde ve 1 gün sonrasında ona nöbet yazılmaz. Çizelge henüz yoksa oluşturma buna göre yapılır. Çizelge varsa bu günlerdeki nöbetleri iptal edilir ve her biri için yerine tutacak kişi zorunlu olarak seçtirilir (adaylar nöbet sırasına göre en uygundan sıralanır; kurala uyan kimse yoksa ayın kalanı yeniden düzenlenebilir). Vekalet edilen her iş günü kişinin çalışma saatine +8 saat eklenir (yarım gün arifede 4).
- **İcapçı personel:** Yönetici takvimde bir güne tıklayıp *İcapçı personel* bölümünden bir ya da birkaç kişi seçer. İcapçı 08:00–17:00 çalışır ve öğle arası hariç 8 saat mesai sayılır (seçilen gün hafta sonu ya da tatil olsa da). O gün icapçıya nöbet yazılmaz, bir önceki güne de mümkün oldukça yazılmaz. 8 saat; aylık hedefe, ay özetine, fazla mesai farkına ve bakiye aktarımına girer. İcapçılar sitede ve çıktılarda (PDF, PNG, Excel, yazdırma) yeşil görünür; WhatsApp metnine ve takvim dosyasına (.ics) da eklenir.
- **Fazla mesai bakiyesi girişi:** Yönetici bakiyeyi saat ya da gün olarak girer (*72*, *72 saat*, *+3 gün*, *-1 gün*; 1 gün = 24 saat). Bakiyeye ekleme/çıkarma ya da toplamı belirleme seçilebilir; ekranda saat ve gün karşılığı birlikte görünür.
- **İzinde yerine tutma:** İzin onaylanırken ya da girilirken boşalan her nöbet için adaylar en uygundan başlayarak listelenir (kurala uyanlar, bakiyesi en eksik olan önce; uymayanların nedeni yazılır). Yönetici seçer; uygun kimse yoksa ayın kalanı yeniden düzenlenir. Yerine tutana +24, izinliye (telafi gerektiren izinde) −24 saat yansır ve kayda geçer.
- **Saat bazlı denge:** Denge sayfası çalışılan saat, hak ve bakiyeyi saat olarak gösterir; her kişinin ayrıntısı (ay ay döküm, yerine tutmalar, elle düzeltmeler) yöneticiye ve personelin kendisine açıktır.
- **Hafta içi / hafta sonu dengesi:** Hafta içi, Cuma, Cumartesi, Pazar ve bayram/tatil nöbetleri birikimli olarak ayrı ayrı dengelenir; aynı kişiye hep aynı gün düşmez.
- **İki tür görev:** *Günlük* görev (ör. Enformasyon Memuru) her gün dolar. *Döngü* görevinde (ör. 2. nöbetçi, İsmail ŞİRİN) kişi kendi 24/72 döngüsünü sürdürür.
- **Özel kurallar:** "şu tarihlerde nöbet tutamaz / mutlaka tutar", "iki kişi aynı gün tutamaz", ayda en fazla hafta sonu/tatil nöbeti, art arda iki hafta sonu yazmama, kişiye özel nöbet payı (ör. %50).
- **Nöbet takası:** Personel kendi nöbetini bir başkasının nöbetiyle değiştirmeyi ya da karşılıksız devretmeyi önerir (Çizelge'de nöbet gününe dokunup *Takas öner*). Karşı taraf kabul eder, yönetici onaylar; onayda çizelgeye işlenir ve gün sabitlenir. Takasın yol açacağı 24/72 ve diğer kural ihlalleri her adımda gösterilir.
- **Takvime ekle (.ics):** Personel yayınlanmış nöbetlerini telefon/bilgisayar takvimine aktarır. Her nöbetten önceki akşam 20:00'de takvim hatırlatması gelir (sunucu gerekmez). Dosya yeniden içe aktarılırsa aynı etkinlikler güncellenir.
- **Bildirim merkezi (zil):** Çizelge yayınlandı/güncellendi, talep onaylandı/reddedildi, takas önerildi/kabul edildi, bugün/yarın nöbet hatırlatması; yöneticide bekleyen talep ve takas onayları. Bildirimler veriden türetilir, okundu bilgisi kullanıcı kaydında (`seenAt`) tutulur. İzin verilirse uygulama arka plandayken sistem bildirimi gösterilir. Uygulama tamamen kapalıyken push için Blaze planı ve Cloud Functions gerekir; şu an kullanılmıyor.
- **Benim ayım:** Personelin Çizelge sayfasında ayın nöbet/saat/hedef, hafta sonu-tatil sayısı, fazla mesai bakiyesi, yıllık izin ve sıradaki nöbetleri tek kartta.
- Takvim / Liste / Tablo görünümleri, "Bugün" kartı, toplam nöbet/saat göstergeleri, "Hedefler neden tam tutmuyor?" açıklaması, yardım ekranı, açık/koyu tema.
- Elle düzenleme, sabitleme (ve tümünü kaldırma), boş çizelgeyle elle doldurma, kural denetimi, taslak → kesinleştirme.
- Çıktılar: **PDF** (A4 yatay), **PNG**, **Excel**, yazdırma (hepsi kurumun mevcut çizelge düzeninde) ve WhatsApp için metin paylaşımı. JSON yedeği ve tüm verileri sıfırlama.
- **Kullanıcılar (kayıt ekranı yok):**
  - **Baş yönetici** (ilk kurulumda açılır, ör. `admin@afad.trabzon`): her şeye yetkilidir, yönetici hesaplarını açar ve şifrelerini belirler.
  - **Yönetici** (ör. `recep@afad.trabzon`): e-postasıyla girer. Çizelge, personel, izin, izin talebi onayı ve personel hesaplarını yönetir. Baş yöneticiye ve diğer yöneticilere dokunamaz.
  - **Personel:** **isim + yöneticinin belirlediği şifre** ile girer (ör. `Gülden Genç` ya da `gulden.genc`). Kesinleşmiş çizelgeyi görür, yazdırır/Excel alır, izin talebi gönderir ve talebinin durumunu izler.

## Kurulum (bir kez)

1. [Firebase konsolu](https://console.firebase.google.com/project/afetlere) → **Authentication** → *Get started* → *Sign-in method* → **E-posta/Şifre**'yi etkinleştirin.
2. **Firestore Database** → *Create database* (Production mode, bölge: `europe-west3` gibi yakın bir bölge).
3. Güvenlik kurallarını ve siteyi yayınlayın:
   ```
   firebase login
   firebase deploy
   ```
   (Yalnızca kurallar için: `firebase deploy --only firestore:rules`.) Yayından sonra adres: https://afetlere.web.app
4. Siteyi ilk açtığınızda **İlk kurulum** formu gelir: yönetici adı, e-postası ve şifresi. İsterseniz 6 personel ve PDF'teki Kasım 2026 çizelgesi başlangıç verisi olarak yüklenir; Aralık bakiyesi buradan hesaplanır.

> Kurulum formu yalnızca bir kez, yönetici oluşana kadar görünür. Siteyi yayınladıktan hemen sonra kurulumu kendiniz yapın.

## Denemek (Firebase olmadan)

```
py -m http.server 8765 --directory public
```
Sonra http://127.0.0.1:8765/?demo adresini açın (canlıda: https://afetlere.web.app/?demo). Aynı tarayıcıda gerçek
sürüme yönetici olarak giriş yapılmışsa deneme modu canlı verinin **salt okunur kopyasıyla** açılır: işlemler gerçek sürüme
yazılmaz, sekme kapanınca silinir, yeniden açınca canlının son hali alınır (*Hesabım → Deneme modunda aç*). Gerçek oturum yoksa
örnek veri kullanılır; bu veriler yalnızca o tarayıcıda tutulur ve son değişiklikten 6 saat sonra silinir. Örnek verinin hazır hesapları
(hepsinin şifresi `deneme`): `yonetici@deneme.local` (baş yönetici) ve altı personelin her biri için bir hesap
(`gulden.genc`, `mehmet.ali.tomar`, `kutay.zengin`, `omer.faruk.tuncer`, `zeynep.elfatkuyu`, `ismail.sirin`).
Giriş ekranında isme tıklamak doğrudan o hesapla giriş yapar. Örnek veride iki sekmede biri yönetici biri personel olarak deneyebilirsiniz; canlı kopyada her sekme ayrıdır.

Motor testi: `node test/engine.test.mjs`

Gün seçimleri testi: `node test/day-plan.test.mjs`

Çizelge oluşturmadan önce takvimde bir güne tıklayabilirsiniz. Görev altında kişi
seçmek o atamayı sabitler; **Bu gün nöbet tutamaz** bölümünde birden fazla kişiyi
hariç tutabilirsiniz. **Kaydet** ile seçimleri saklayın, diğer günleri de düzenleyip
**Çizelge oluştur / Yeniden oluştur** düğmesine basın. Gün kısıtları yeniden
oluşturmada korunur; aynı pencereyi açıp işaretlerini kaldırarak silebilirsiniz.
Seçimler çelişirse veya kurallara uygun dağıtım bulunamazsa nedenleri gösterilir ve
mevcut çizelgenin üzerine yazılmaz.

## Bilinmesi gerekenler

- Firebase, istemci tarafında başka bir kullanıcının şifresini değiştirmeye izin vermez. Bu yüzden yöneticinin belirlediği şifreler, yalnızca yöneticinin okuyabildiği `secrets` koleksiyonunda saklanır. Yönetici şifre değiştirme ve silme işlemlerini bu kayıtla yapar.
- Dini bayram tarihleri 2026–2027 için girilidir. Sonraki yıllar için *Ayarlar → Resmi tatiller* bölümünden ekleyin.

## Dosyalar

| Dosya | İçerik |
|---|---|
| `public/js/engine.js` | Kurallar, bakiye hesabı, otomatik dağıtım (tavlama benzetimi), denetim |
| `public/js/store.js` | Firebase ve deneme modu veri/oturum katmanı |
| `public/js/app.js` | Arayüz |
| `public/js/xlsx.js` | Excel çıktısı |
| `firestore.rules` | Güvenlik kuralları |

## GitHub'a yükleme

Depo: <https://github.com/yvzsltn1-blip/app-adym>

Klasördeki **`yukle.bat`** dosyasına çift tıklayın. Betik sırayla:

1. Git'in kurulu olup olmadığını denetler (değilse uyarır).
2. Depo yoksa `git init` yapar, `origin` adresini ayarlar.
3. Tüm değişiklikleri ekler ve tarih/saat mesajıyla commit eder.
4. `main` dalını GitHub'a gönderir.

Yükleme sonunda pencere açık kalır; sonucu okuyup bir tuşa basarak kapatabilirsiniz.

> İlk gönderimde GitHub kullanıcı adı ve şifre (ya da kişisel erişim anahtarı) sorulabilir.
> Kimlik bilgileri Windows Kimlik Yöneticisi'nde saklanır, sonraki çalıştırmalarda tekrar sorulmaz.
> Uzak depoda sizde olmayan commit varsa betik uyarır: önce `git pull --rebase origin main` çalıştırın.
