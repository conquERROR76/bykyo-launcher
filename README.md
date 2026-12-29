<div align="center">

<img src="assets/brand/bykyo_launcher_icon.svg" alt="bykyo Launcher" width="128" height="128" />

# bykyo Launcher

**Clawd, oyunlar, uygulamalar ve yapay zekâ araçlarını PC ve telefonda tek doğrulanmış katalogda toplar.**  
*One verified catalog for Clawd, games, apps, and AI tools across Windows, Android, and Web.*

[![Release](https://img.shields.io/badge/Release-v0.1.0-FFDD00?style=for-the-badge&labelColor=0D0D0F)](https://github.com/conquERROR76/bykyo-launcher/releases/tag/v0.1.0)
[![Brand](https://img.shields.io/badge/bykyo-Brand%20Theme-FFDD00?style=for-the-badge&labelColor=18181D)](assets/brand/BRAND.md)
[![Language](https://img.shields.io/badge/Language-TR%20%7C%20EN-F5F5F7?style=for-the-badge&labelColor=0D0D0F)](#ozellikler)
[![License](https://img.shields.io/badge/License-Private-18181D?style=for-the-badge&labelColor=0D0D0F)](PROJECT_SPEC.md)

[![Windows](https://img.shields.io/badge/Windows-Setup%20%2B%20Portable-0D0D0F?style=for-the-badge&logo=windows&logoColor=FFDD00)](https://github.com/conquERROR76/bykyo-launcher/releases/tag/v0.1.0)
[![Android](https://img.shields.io/badge/Android-APK%20%2B%20PWA-0D0D0F?style=for-the-badge&logo=android&logoColor=FFDD00)](https://github.com/conquERROR76/bykyo-launcher/releases/tag/v0.1.0)
[![Tauri](https://img.shields.io/badge/Tauri%20v2-Rust-18181D?style=for-the-badge&logo=tauri&logoColor=FFDD00)](desktop/src-tauri/Cargo.toml)
[![React](https://img.shields.io/badge/React%2019-Vite%20%2B%20TS-18181D?style=for-the-badge&logo=react&logoColor=FFDD00)](web/vite.config.ts)

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Destek%20Ol-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=0D0D0F)](https://buymeacoffee.com/bykyo)
[![GitHub Issues](https://img.shields.io/badge/GitHub-Öneri%20%2F%20Feedback-18181D?style=for-the-badge&logo=github&logoColor=FFDD00)](https://github.com/conquERROR76/bykyo-launcher/issues)

[Özellikler](#ozellikler) · [Mimari](#mimari) · [Kurulum & Geliştirme](#kurulum-ve-gelistirme) · [Yayın Paketleri (v0.1.0)](https://github.com/conquERROR76/bykyo-launcher/releases/tag/v0.1.0) · [Dokümanlar](PROJECT_SPEC.md)

</div>

---

## Özellikler {#ozellikler}

- **Tek Doğrulanmış Katalog:** Clawd ailesi, oyunlar, uygulamalar ve yapay zekâ araçlarını üyelik gerektirmeden Windows, Android ve Web'de tek merkezden listeler.
- **Canlı GitHub Otomatik Keşif:** `conquERROR76` hesabındaki herkese açık (public) repoları ve GitHub Releases yayınlarını otomatik tarar; yeni bir uygulama veya sürüm paylaşıldığında launcher'ı güncellemeden kataloğa ekler. Özel (`private`) repolar asla çekilmez.
- **SHA-256 Bütünlük Koruması ve Canlı İndirme Çubuğu:** İndirilen her paket canlı yüzde/MB ilerleme çubuğuyla takip edilir ve kurulumdan önce akış tabanlı SHA-256 ile doğrulanır; bozuk veya uyuşmayan paketlerde güncelleme anında durdurulur ve mevcut kurulum korunur.
- **Windows ve Android Kurulu Sürüm Algılama:** Windows'ta yönetilen manifest, Uninstall Kayıt Defteri ve yerel kurulum klasörlerini; Android'de yerel `PackageManager` ile kurulu uygulamaları otomatik tarayarak duruma göre **Aç**, **Güncelle** veya **İndir** gösterir.
- **Çift Windows Dağıtımı + Android APK:** Windows için hem kurulabilen **Setup (`.exe`)** hem de doğrudan Masaüstüne kaydedilebilen **Taşınabilir (`Portable.exe`)** sürüm; Android için gömülü logolu, safe-area ve geri tuşu destekli yerel **APK**.
- **Çift Dil (TR + EN):** Varsayılan Türkçe, eksiksiz İngilizce dil desteği.
- **Netlify + PWA Hazır:** `netlify.toml` ve `manifest.webmanifest` ile web kataloğu doğrudan yayına hazır.

---

## Mimari {#mimari}

```mermaid
flowchart LR
    GH["GitHub Public API\n(conquERROR76 Releases)"] --> SYNC["shared/github-sync.ts\nCanlı Keşif + 15dk Önbellek"]
    CAT["catalog/catalog.json\nDoğrulanmış Yerel Katalog"] --> SYNC
    SYNC --> CORE["shared/catalog.ts & i18n.ts\nFiltre · Sürüm · Aksiyon Çözümleyici"]
    CORE --> UI["web/ (React 19 + Vite)\nMasaüstü + Mobil + Netlify PWA"]
    UI --> TAURI["desktop/src-tauri/\nTauri v2 (Windows & Android)"]
    TAURI --> UPD["updater/ (Rust)\nSHA-256 Doğrulama + Win Algılama"]
```

- **Katalog Katmanı (`catalog/`, `shared/`):** JSON şeması, doğrulanmış başlangıç kataloğu, canlı GitHub public repo senkronizasyonu, sürüm karşılaştırma ve TR/EN çeviri motoru.
- **Arayüz Katmanı (`web/`):** Masaüstünde sol menü + sürüm bilgili liste, mobilde arama/filtreler + kompakt kartlar + alt menü; Netlify ve PWA uyumlu.
- **Masaüstü & Mobil Kabuk (`desktop/src-tauri/`):** Tauri v2 ile Windows (Setup + Portable `.exe`) ve Android (`.apk`) derlemeleri.
- **Güvenli Güncelleyici (`updater/`):** Rust tabanlı SHA-256 bütünlük doğrulayıcı ve Windows kurulu uygulama algılayıcı.

---

## Kurulum ve Geliştirme {#kurulum-ve-gelistirme}

```bash
# Bağımlılıkları kur
npm install

# Web / mobil geliştirme sunucusu
npm run dev

# Windows masaüstü (Tauri v2)
npm run tauri:dev

# Tüm TypeScript + Rust testlerini çalıştır
npm run test:all

# Web / Netlify üretim derlemesi (web/dist)
npm run build
```

---

## Dokümanlar

- [PROJECT_SPEC.md](PROJECT_SPEC.md) — Ürün kapsamı
- [UI_DESIGN_GUIDE.md](UI_DESIGN_GUIDE.md) — Arayüz rehberi
- [ROADMAP.md](ROADMAP.md) — Yol haritası
- [assets/brand/BRAND.md](assets/brand/BRAND.md) — bykyo marka ve logo rehberi

---

## Marka ve Logo Hakları

**`bykyo. launcher`** ve **`bykyo.`** marka adları, logoları, resmi uygulama ikonları ve görsel kimlik varlıkları yazılım lisanslarından bağımsızdır ve tüm hakları saklıdır (bykyo.). Değiştirilmiş dağıtımlarda resmi marka varlıkları kullanılmamalıdır. Ayrıntılar için [BRAND_NOTICE.md](BRAND_NOTICE.md) ve [TRADEMARKS.md](TRADEMARKS.md) dosyalarına bakın.


---

## Sorumluluk Reddi / Disclaimer

> [!WARNING]
> **TR — Sorumluluk Reddi:** Bu yazılım [MIT Lisansı](LICENSE) kapsamında **"OLDUĞU GİBİ" (AS IS)**, açık veya zımni herhangi bir garanti verilmeksizin sunulur. Kurulum, yapılandırma ve kullanım tamamen kullanıcının kendi sorumluluğundadır; geliştirici olası donanım/yazılım sorunları, sistem değişiklikleri, veri kaybı veya diğer zararlardan sorumlu tutulamaz.
>
> **EN — Disclaimer:** This software is provided **"AS IS"**, without warranty of any kind, express or implied, under the [MIT License](LICENSE). Use at your own risk; the author assumes no liability for any hardware/software issues, system changes, data loss, or damages arising from its use.
