# Harcama

Her ay neye ne kadar harcadığını kategori kategori gösteren kişisel harcama defteri.
Telefona ana ekran uygulaması olarak eklenir, çevrimdışı çalışır.

Kayıtlar yalnızca cihazın tarayıcı depolamasında (localStorage) tutulur; hiçbir sunucuya gönderilmez.
Yedek, Ayarlar > Yedek bölümünden JSON dosyası olarak telefona kaydedilir.

## iPhone'a kurulum

1. Siteyi Safari'de aç.
2. Paylaş düğmesine dokun, **Ana Ekrana Ekle**'yi seç.
3. Kayıtları ana ekrandaki uygulamaya gir (Safari sekmesiyle verileri ayrıdır).

## Geliştirme

```
python -m http.server 8743
node --test tests/
```
