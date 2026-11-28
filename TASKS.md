# Geliştirme Görevleri

Bu listedeki görevler sırayla uygulanacaktır. Her görev tamamlandıktan sonra test edilecek ve ayrı bir commit olarak GitHub’a pushlanacaktır.

1. **[x] Şarkı kataloğunu büyüt ve JSON’a taşı**
   - Türkçe şarkı listesini mümkün olduğunca genişlet.
   - Şarkıları `Pop`, `Rock`, `Rap`, `Arabesk`, `Türk Halk Müziği` gibi türlere ayır.
   - Katalog verisini ayrı bir JSON dosyasında tut.

2. **[x] Aynı şarkının tekrar gelmesini engelle**
   - Aynı oyun içindeki beş şarkı birbirinden farklı olsun.
   - Yeni oyunlarda, katalog tükenene kadar daha önce oynanan şarkılar tekrar seçilmesin.

3. **[x] Zorluk seviyeleri ekle**
   - Şarkılara `kolay`, `orta` ve `zor` seviyeleri ekle.
   - Zorluk bilgisi katalogda ve gerektiğinde oyun arayüzünde kullanılabilir olsun.

4. **[x] Skor sistemi oluştur**
   - Doğru cevaba, tahmin edilen aşamaya göre puan ver.
   - İlk aşamada en yüksek, ikinci aşamada orta, üçüncü aşamada daha düşük puan kazanılsın.
   - Oyun toplam skorunu göster ve yeni oyunda sıfırla.

5. **[x] Deezer verilerini daha düzenli doğrula**
   - Sonuçta geçerli şarkı adı, sanatçı, albüm, görsel ve önizleme URL’si olup olmadığını kontrol et.
   - Önizlemesi olmayan, eksik veya yanlış eşleşen sonuçları oyun havuzuna alma.
   - Remix, canlı kayıt ve benzeri istenmeyen sürümleri filtrele.

6. **[x] Deezer başarısız olduğunda yedek şarkı havuzuna geç**
   - Deezer cevap vermezse veya geçerli sonuç dönmezse yerel katalogdan yedek seçim yap.
   - Daha önce başarıyla yüklenmiş geçerli şarkıları geçici yedek havuz olarak kullan.
   - Yedek havuz da kullanılamıyorsa kullanıcıya anlaşılır bir hata ve tekrar deneme seçeneği göster.

7. **[x] Tüm akışı test et ve yayınla**
   - Her görevin ardından production build, oyun başlangıcı, arama, ses önizlemesi, tekrar önleme ve skor akışını test et.
   - Son kontrollerden sonra değişiklikleri GitHub’a pushla.
