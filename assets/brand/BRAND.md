# bykyo — Marka ve Logo Rehberi

Bu klasör, **bykyo** ana logosunun (`kyo.`) yüksek çözünürlüklü PNG ve sonsuz ölçeklenebilir vektör (SVG) sürümlerini içerir.

## Renk Paleti

| Kullanım | Hex Kodu | RGB |
|---|---|---|
| Koyu Zemin (Arka plan / Açık zemin yazısı) | `#0D0D0F` | `13, 13, 15` |
| Ana Yazı (`kyo` — kırık beyaz) | `#F5F5F7` | `245, 245, 247` |
| Vurgu Nokta (`.` — sarı) | `#FFDD00` | `255, 221, 0` |

## Tipografi

- **Yazı tipi ailesi:** `Alte Haas Grotesk` (tasarımcı: Yann Le Coroller, freeware — kişisel ve ticari kullanıma açık)
- **Klasör:** `..\fonts\` — ailenin tüm resmi ağırlıkları:
  - `AlteHaasGroteskRegular.ttf` (400 / Regular)
  - `AlteHaasGroteskBold.ttf` (700 / Bold — logoda kullanılan ağırlık)
- **Biçim:** Tamamı küçük harf `kyo.` (sıkı harf aralığı, nokta hafif ayrık sarı vurgu)
- **Türkçe karakter notu:** `ğ, Ğ, İ, ş, Ş` glifleri fontta yer almıyor (`ç, Ç, ı, ö, Ö, ü, Ü` mevcut). Logo (`kyo.`) ve İngilizce başlıklar için doğrudan kullanılabilir; Türkçe uzun metin veya arayüz yazılarında yanında Türkçe destekli bir neo-grotesk font (ör. `Inter`) kullanılması önerilir.
- SVG dosyalarında harfler doğrudan vektör eğrilerine (`<path>`) çevrilmiştir; herhangi bir font kurulumu olmadan her ortamda aynı görünür.

## Dosya Listesi

### Vektör (SVG — sonsuz çözünürlük)
- **`bykyo_logo_dark.svg`** — `1024×1024` kare oranında, `#0D0D0F` koyu zeminli ana logo.
- **`bykyo_logo_transparent.svg`** — Şeffaf zeminli, sıkı kırpılmış beyaz `kyo` + sarı `.` (koyu zemin üstü kullanım, video watermark, site başlığı vb.).
- **`bykyo_logo_light_transparent.svg`** — Şeffaf zeminli, sıkı kırpılmış koyu `#0D0D0F` `kyo` + sarı `.` (açık/beyaz zemin üstü kullanım).

### Raster (PNG)
- **`bykyo_logo_dark_4096.png`** — `4096×4096` (4K) koyu zeminli ultra yüksek çözünürlük sürüm (baskı, kapak, video intro).
- **`bykyo_logo_transparent_4096.png`** — `4096×4096` (4K) gerçek RGBA şeffaf zeminli sürüm (overlay, kurgu, tasarım).
- **`bykyo_logo_dark_1024.png`** — `1024×1024` profil fotoğrafı ve avatar kullanımı için hazır sürüm.
