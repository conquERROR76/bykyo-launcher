import type { Category, Locale, PlatformId, ReleaseChannel } from './types';

export interface Translations {
  appTitle: string;
  tagline: string;
  nav: {
    explore: string;
    clawd: string;
    games: string;
    apps: string;
    ai: string;
    library: string;
    updates: string;
    about: string;
  };
  searchPlaceholder: string;
  filters: {
    allPlatforms: string;
    allLanguages: string;
    allChannels: string;
    deviceView: string;
    pcDevice: string;
    mobileDevice: string;
    reset: string;
  };
  categories: Record<Category, string>;
  platforms: Record<PlatformId, string>;
  channels: Record<ReleaseChannel, string>;
  actions: {
    open: string;
    update: string;
    download: string;
    missingLink: string;
    unsupported: string;
    details: string;
    back: string;
    refreshCatalog: string;
    rescanInstalled: string;
    verifyAndDownload: string;
    openReleasePage: string;
    copySha: string;
    copied: string;
    buyMeACoffee: string;
    githubIssues: string;
  };
  detail: {
    version: string;
    channel: string;
    size: string;
    publishedAt: string;
    languages: string;
    requirements: string;
    changelog: string;
    downloads: string;
    screenshots: string;
    noScreenshots: string;
    officialSource: string;
    integrityLabel: string;
    missingLinkNotice: string;
    unsupportedNotice: string;
    installedVersion: string;
    availablePlatforms: string;
  };
  states: {
    loading: string;
    emptyCatalogTitle: string;
    emptyCatalogBody: string;
    emptyLibraryTitle: string;
    emptyLibraryBody: string;
    emptyUpdatesTitle: string;
    emptyUpdatesBody: string;
    errorTitle: string;
    retry: string;
    downloading: string;
    verifying: string;
    verifiedReady: string;
    integrityFailed: string;
  };
  about: {
    title: string;
    subtitle: string;
    versionLabel: string;
    runtimeLabel: string;
    runtimeDesktop: string;
    runtimeWeb: string;
    catalogSourceLabel: string;
    supportTitle: string;
    supportBody: string;
    footerNote: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  tr: {
    appTitle: 'bykyo. launcher',
    tagline: 'Clawd, oyunlar, uygulamalar ve yapay zekâ araçları için tek doğrulanmış katalog.',
    nav: {
      explore: 'Keşfet',
      clawd: 'Clawd Ailesi',
      games: 'Oyunlar',
      apps: 'Uygulamalar',
      ai: 'Yapay Zekâ',
      library: 'Kütüphane',
      updates: 'Güncellemeler',
      about: 'Hakkında',
    },
    searchPlaceholder: 'Uygulama, sürüm veya platform ara...',
    filters: {
      allPlatforms: 'Tüm platformlar',
      allLanguages: 'Tüm diller',
      allChannels: 'Tüm kanallar',
      deviceView: 'Cihaz',
      pcDevice: 'PC (Windows)',
      mobileDevice: 'Telefon (Android)',
      reset: 'Sıfırla',
    },
    categories: {
      clawd: 'Clawd',
      games: 'Oyunlar',
      apps: 'Uygulamalar',
      ai: 'Yapay Zekâ',
    },
    platforms: {
      windows: 'Windows',
      android: 'Android',
      esp32: 'ESP32',
      web: 'Web',
    },
    channels: {
      stable: 'Kararlı',
      beta: 'Beta',
      alpha: 'Alfa',
      prototype: 'Prototip',
    },
    actions: {
      open: 'Aç',
      update: 'Güncelle',
      download: 'İndir',
      missingLink: 'İndirme Bağlantısı Yok',
      unsupported: 'Bu Cihazda Yok',
      details: 'Ayrıntılar',
      back: 'Geri',
      refreshCatalog: 'Sürümleri Yenile',
      rescanInstalled: 'Kurulu Uygulamaları Tara',
      verifyAndDownload: 'Doğrula ve İndir',
      openReleasePage: 'Yayın Sayfası',
      copySha: 'SHA-256 Kopyala',
      copied: 'Kopyalandı',
      buyMeACoffee: 'Buy Me a Coffee',
      githubIssues: 'GitHub Öneri / Geri Bildirim',
    },
    detail: {
      version: 'Sürüm',
      channel: 'Kanal',
      size: 'Boyut',
      publishedAt: 'Yayın Tarihi',
      languages: 'Diller',
      requirements: 'Sistem Gereksinimleri',
      changelog: 'Değişiklik Notları',
      downloads: 'Resmî İndirme Kaynakları',
      screenshots: 'Gerçek Ekran Görüntüleri',
      noScreenshots: 'Bu kayıt için henüz doğrulanmış ekran görüntüsü eklenmedi.',
      officialSource: 'Resmî Kaynak',
      integrityLabel: 'SHA-256 Bütünlük Özeti',
      missingLinkNotice:
        'Bu platform için henüz herkese açık çevrimiçi indirme bağlantısı yayımlanmadı. Eksik bağlantı tahmin edilmez.',
      unsupportedNotice: 'Bu uygulama seçili cihaz platformunu desteklemiyor. Uygun platformlar:',
      installedVersion: 'Kurulu Sürüm',
      availablePlatforms: 'Uygun Platformlar',
    },
    states: {
      loading: 'Katalog yükleniyor...',
      emptyCatalogTitle: 'Eşleşen uygulama bulunamadı',
      emptyCatalogBody: 'Arama metnini veya platform, dil ve kanal filtrelerini gevşetmeyi deneyin.',
      emptyLibraryTitle: 'Kütüphanede kurulu uygulama algılanmadı',
      emptyLibraryBody:
        'Windows üzerinde kurulu bykyo uygulamaları otomatik taranır. Keşfet ekranından uygulama indirip doğrulayabilirsiniz.',
      emptyUpdatesTitle: 'Tüm kurulu uygulamalar güncel',
      emptyUpdatesBody: 'Yeni bir sürüm yayımlandığında burada listelenir ve SHA-256 doğrulamasıyla güncellenir.',
      errorTitle: 'Katalog yüklenirken bir sorun oluştu',
      retry: 'Tekrar Dene',
      downloading: 'İndiriliyor...',
      verifying: 'SHA-256 bütünlüğü doğrulanıyor...',
      verifiedReady: 'Doğrulandı ve hazır:',
      integrityFailed: 'Bütünlük doğrulaması başarısız! Kurulum güvenlik nedeniyle durduruldu.',
    },
    about: {
      title: 'bykyo. launcher Hakkında',
      subtitle: 'Üyelik gerektirmeden, doğrulanmış sürüm ve SHA-256 bütünlük kontrolüyle tek katalog.',
      versionLabel: 'Uygulama Sürümü',
      runtimeLabel: 'Çalışma Ortamı',
      runtimeDesktop: 'Windows Masaüstü (Tauri v2 + Rust)',
      runtimeWeb: 'Web / Mobil Önizleme',
      catalogSourceLabel: 'Katalog Kaynağı',
      supportTitle: 'Destek ve Geri Bildirim',
      supportBody:
        'Yeni özellik önerisi, hata bildirimi veya katalog talepleri için GitHub Issues üzerinden yazabilir; projeyi desteklemek için Buy Me a Coffee bağlantısını kullanabilirsiniz.',
      footerNote: 'bykyo.',
    },
  },
  en: {
    appTitle: 'bykyo. launcher',
    tagline: 'One verified catalog for Clawd, games, apps, and AI tools across PC and mobile.',
    nav: {
      explore: 'Explore',
      clawd: 'Clawd Family',
      games: 'Games',
      apps: 'Apps',
      ai: 'AI Tools',
      library: 'Library',
      updates: 'Updates',
      about: 'About',
    },
    searchPlaceholder: 'Search apps, versions, or platforms...',
    filters: {
      allPlatforms: 'All platforms',
      allLanguages: 'All languages',
      allChannels: 'All channels',
      deviceView: 'Device',
      pcDevice: 'PC (Windows)',
      mobileDevice: 'Phone (Android)',
      reset: 'Reset',
    },
    categories: {
      clawd: 'Clawd',
      games: 'Games',
      apps: 'Apps',
      ai: 'AI Tools',
    },
    platforms: {
      windows: 'Windows',
      android: 'Android',
      esp32: 'ESP32',
      web: 'Web',
    },
    channels: {
      stable: 'Stable',
      beta: 'Beta',
      alpha: 'Alpha',
      prototype: 'Prototype',
    },
    actions: {
      open: 'Open',
      update: 'Update',
      download: 'Download',
      missingLink: 'No Download Link',
      unsupported: 'Not on This Device',
      details: 'Details',
      back: 'Back',
      refreshCatalog: 'Refresh Releases',
      rescanInstalled: 'Rescan Installed',
      verifyAndDownload: 'Verify & Download',
      openReleasePage: 'Release Page',
      copySha: 'Copy SHA-256',
      copied: 'Copied',
      buyMeACoffee: 'Buy Me a Coffee',
      githubIssues: 'GitHub Suggestions / Feedback',
    },
    detail: {
      version: 'Version',
      channel: 'Channel',
      size: 'Size',
      publishedAt: 'Published',
      languages: 'Languages',
      requirements: 'System Requirements',
      changelog: 'Release Notes',
      downloads: 'Official Download Sources',
      screenshots: 'Real Screenshots',
      noScreenshots: 'No verified screenshots have been added for this entry yet.',
      officialSource: 'Official Source',
      integrityLabel: 'SHA-256 Integrity Digest',
      missingLinkNotice:
        'No public online download link has been published for this platform yet. Missing links are never guessed.',
      unsupportedNotice: 'This app does not support the selected device platform. Available on:',
      installedVersion: 'Installed Version',
      availablePlatforms: 'Available Platforms',
    },
    states: {
      loading: 'Loading catalog...',
      emptyCatalogTitle: 'No matching apps found',
      emptyCatalogBody: 'Try adjusting your search query or platform, language, and channel filters.',
      emptyLibraryTitle: 'No installed apps detected',
      emptyLibraryBody:
        'Installed bykyo apps on Windows are detected automatically. Download and verify an app from Explore to get started.',
      emptyUpdatesTitle: 'All installed apps are up to date',
      emptyUpdatesBody: 'When a newer release is published, it will appear here with SHA-256 verified updates.',
      errorTitle: 'Could not load catalog',
      retry: 'Retry',
      downloading: 'Downloading...',
      verifying: 'Verifying SHA-256 integrity...',
      verifiedReady: 'Verified and ready:',
      integrityFailed: 'Integrity verification failed! Installation was halted for security.',
    },
    about: {
      title: 'About bykyo. launcher',
      subtitle: 'Account-free unified catalog with verified releases and SHA-256 integrity checks.',
      versionLabel: 'App Version',
      runtimeLabel: 'Runtime',
      runtimeDesktop: 'Windows Desktop (Tauri v2 + Rust)',
      runtimeWeb: 'Web / Mobile Preview',
      catalogSourceLabel: 'Catalog Source',
      supportTitle: 'Support & Feedback',
      supportBody:
        'Report bugs, request catalog entries, or share suggestions via GitHub Issues, or support development via Buy Me a Coffee.',
      footerNote: 'bykyo.',
    },
  },
};
