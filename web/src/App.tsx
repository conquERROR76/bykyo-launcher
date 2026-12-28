import { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Bot,
  Gamepad2,
  LayoutGrid,
  Sparkles,
  Library,
  ArrowUpCircle,
  Info,
  Search,
  Monitor,
  Smartphone,
  RefreshCw,
  Download,
  Play,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import rawCatalog from '@catalog/catalog.json';
import {
  DEFAULT_GITHUB_OWNER,
  fetchLiveGitHubCatalog,
  type GitHubSyncResult,
} from '@shared/github-sync';
import {
  filterCatalogItems,
  formatBytes,
  formatReleaseDate,
  resolveAppAction,
  validateCatalogDocument,
} from '@shared/catalog';
import { TRANSLATIONS } from '@shared/i18n';
import type {
  CatalogDocument,
  CatalogFilters,
  CatalogItem,
  DevicePlatform,
  DownloadSource,
  InstalledAppRecord,
  Locale,
  PlatformId,
  ReleaseChannel,
} from '@shared/types';
import {
  detectDefaultDevicePlatform,
  downloadAndVerify,
  isTauriRuntime,
  launchApp,
  scanInstalledWindowsApps,
} from './runtime';
import { AppDetailView } from './components/AppDetailView';
import { AboutView } from './components/AboutView';

type Screen =
  | 'explore'
  | 'clawd'
  | 'games'
  | 'apps'
  | 'ai'
  | 'library'
  | 'updates'
  | 'about';

interface StatusNotice {
  tone: 'info' | 'success' | 'error';
  message: string;
}

const DEFAULT_FILTERS: CatalogFilters = {
  query: '',
  category: 'all',
  platform: 'all',
  language: 'all',
  channel: 'all',
};

const CACHE_KEY = 'bykyo_launcher_github_cache_v1';
const CACHE_TTL_MS = 15 * 60 * 1000;

export default function App() {
  const [locale, setLocale] = useState<Locale>('tr');
  const [screen, setScreen] = useState<Screen>('explore');
  const [devicePlatform, setDevicePlatform] = useState<DevicePlatform>(() =>
    detectDefaultDevicePlatform()
  );
  const [filters, setFilters] = useState<CatalogFilters>(DEFAULT_FILTERS);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<CatalogDocument | null>(null);
  const [syncSource, setSyncSource] = useState<GitHubSyncResult['source']>('bundled');
  const [syncingGithub, setSyncingGithub] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [installedMap, setInstalledMap] = useState<Record<string, InstalledAppRecord>>({});
  const [scanningInstalled, setScanningInstalled] = useState<boolean>(false);
  const [busyAppId, setBusyAppId] = useState<string | null>(null);
  const [notice, setNotice] = useState<StatusNotice | null>(null);

  const t = TRANSLATIONS[locale];

  const syncFromGitHub = async (baseDoc: CatalogDocument, forceRefresh: boolean) => {
    if (!forceRefresh && typeof window !== 'undefined') {
      try {
        const rawCache = window.localStorage.getItem(CACHE_KEY);
        if (rawCache) {
          const parsed = JSON.parse(rawCache) as {
            savedAt: number;
            catalog: CatalogDocument;
          };
          if (
            Date.now() - parsed.savedAt < CACHE_TTL_MS &&
            validateCatalogDocument(parsed.catalog).valid
          ) {
            setCatalog(parsed.catalog);
            setSyncSource('cache');
            return;
          }
        }
      } catch {
        // Ignore corrupt localStorage cache
      }
    }

    setSyncingGithub(true);
    try {
      const result = await fetchLiveGitHubCatalog(baseDoc, DEFAULT_GITHUB_OWNER);
      if (result.source === 'github_live') {
        setCatalog(result.catalog);
        setSyncSource('github_live');
        try {
          window.localStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ savedAt: Date.now(), catalog: result.catalog })
          );
        } catch {
          // Ignore storage quota errors
        }
        if (forceRefresh) {
          setNotice({
            tone: 'success',
            message:
              locale === 'tr'
                ? `GitHub senkronize edildi (${result.updatedCount} güncellendi, ${result.discoveredCount} yeni herkese açık uygulama).`
                : `Synced with GitHub (${result.updatedCount} updated, ${result.discoveredCount} newly discovered public apps).`,
          });
        }
      } else if (forceRefresh && result.error) {
        setNotice({
          tone: 'error',
          message: `GitHub: ${result.error}`,
        });
      }
    } finally {
      setSyncingGithub(false);
    }
  };

  const loadCatalog = () => {
    setLoading(true);
    setLoadError(null);
    try {
      const validation = validateCatalogDocument(rawCatalog);
      if (!validation.valid) {
        throw new Error(validation.errors.join(' '));
      }
      const baseDoc = rawCatalog as unknown as CatalogDocument;
      setCatalog(baseDoc);
      setSyncSource('bundled');
      void syncFromGitHub(baseDoc, false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
  }, []);

  const rescanInstalled = async (items: CatalogItem[]) => {
    if (!isTauriRuntime()) return;
    setScanningInstalled(true);
    try {
      const records = await scanInstalledWindowsApps(items);
      const next: Record<string, InstalledAppRecord> = {};
      for (const rec of records) {
        next[rec.appId] = rec;
      }
      setInstalledMap(next);
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setScanningInstalled(false);
    }
  };

  useEffect(() => {
    if (catalog) {
      void rescanInstalled(catalog.items);
    }
  }, [catalog]);

  const effectiveCategory = useMemo(() => {
    if (screen === 'clawd' || screen === 'games' || screen === 'apps' || screen === 'ai') {
      return screen;
    }
    return filters.category;
  }, [screen, filters.category]);

  const updatesCount = useMemo(() => {
    if (!catalog) return 0;
    return catalog.items.filter(
      (item) => resolveAppAction(item, devicePlatform, installedMap).kind === 'update'
    ).length;
  }, [catalog, devicePlatform, installedMap]);

  const visibleItems = useMemo(() => {
    if (!catalog) return [];

    let pool = catalog.items;
    if (screen === 'library') {
      pool = pool.filter((item) => {
        const rec = installedMap[item.id];
        return Boolean(rec && rec.platform === devicePlatform);
      });
    } else if (screen === 'updates') {
      pool = pool.filter(
        (item) => resolveAppAction(item, devicePlatform, installedMap).kind === 'update'
      );
    }

    return filterCatalogItems(
      pool,
      {
        ...filters,
        category: effectiveCategory,
      },
      locale
    );
  }, [catalog, screen, filters, effectiveCategory, locale, installedMap, devicePlatform]);

  const selectedItem = useMemo(
    () => catalog?.items.find((i) => i.id === selectedItemId) ?? null,
    [catalog, selectedItemId]
  );

  const handleDownload = async (
    item: CatalogItem,
    source: DownloadSource,
    version: string | null
  ) => {
    if (!source.url) return;
    setBusyAppId(item.id);
    setNotice({ tone: 'info', message: `${item.name}: ${t.states.downloading}` });

    try {
      const outcome = await downloadAndVerify({
        appId: item.id,
        version,
        fileName: source.fileName ?? `${item.id}.bin`,
        url: source.url,
        expectedSha256: source.sha256,
      });

      setNotice({
        tone: 'success',
        message: `${item.name} — ${t.states.verifiedReady} ${outcome.installedPath}`,
      });

      if (catalog && isTauriRuntime()) {
        await rescanInstalled(catalog.items);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setNotice({
        tone: 'error',
        message: msg.toLowerCase().includes('integrity')
          ? `${t.states.integrityFailed} (${msg})`
          : msg,
      });
    } finally {
      setBusyAppId(null);
    }
  };

  const handleLaunch = async (record: InstalledAppRecord) => {
    if (!record.executablePath) return;
    try {
      await launchApp(record.executablePath);
    } catch (err) {
      setNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleSelectScreen = (next: Screen) => {
    setScreen(next);
    setSelectedItemId(null);
  };

  const renderPrimaryButton = (item: CatalogItem) => {
    const action = resolveAppAction(item, devicePlatform, installedMap);
    const installedRecord = installedMap[item.id];
    const isBusy = busyAppId === item.id;

    if (action.kind === 'open' && installedRecord?.executablePath) {
      return (
        <button
          type="button"
          className="btn btn-primary"
          disabled={isBusy}
          onClick={(e) => {
            e.stopPropagation();
            void handleLaunch(installedRecord);
          }}
        >
          <Play size={14} />
          {t.actions.open}
        </button>
      );
    }

    if (action.kind === 'update' && action.primaryDownload) {
      return (
        <button
          type="button"
          className="btn btn-primary"
          disabled={isBusy}
          onClick={(e) => {
            e.stopPropagation();
            void handleDownload(item, action.primaryDownload!, action.latestVersion);
          }}
        >
          <RefreshCw size={14} />
          {t.actions.update}
        </button>
      );
    }

    if (action.kind === 'download' && action.primaryDownload) {
      return (
        <button
          type="button"
          className="btn btn-primary"
          disabled={isBusy}
          onClick={(e) => {
            e.stopPropagation();
            void handleDownload(item, action.primaryDownload!, action.latestVersion);
          }}
        >
          <Download size={14} />
          {t.actions.download}
        </button>
      );
    }

    if (action.kind === 'missing_link') {
      return (
        <button
          type="button"
          className="btn btn-secondary"
          disabled
          onClick={(e) => e.stopPropagation()}
        >
          {t.actions.missingLink}
        </button>
      );
    }

    return (
      <button
        type="button"
        className="btn btn-ghost"
        onClick={(e) => {
          e.stopPropagation();
          setSelectedItemId(item.id);
        }}
      >
        {action.supportedPlatforms.map((p) => t.platforms[p]).join(' / ')}
      </button>
    );
  };

  const screenTitle = t.nav[screen];

  return (
    <div className="app-shell">
      {/* Desktop Left Sidebar */}
      <aside className="sidebar" aria-label="Ana menü">
        <div className="brand-header">
          <img
            src="/brand/bykyo_launcher_icon.svg"
            alt="bykyo. launcher"
            style={{ width: 32, height: 32, borderRadius: 8, display: 'block' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
            <strong style={{ fontSize: 14, color: 'var(--text)' }}>bykyo.</strong>
            <span className="brand-suffix" style={{ fontSize: 11 }}>
              launcher
            </span>
          </div>
        </div>

        <nav className="nav-section">
          <button
            type="button"
            className={`nav-btn ${screen === 'explore' ? 'active' : ''}`}
            onClick={() => handleSelectScreen('explore')}
          >
            <span className="nav-btn-left">
              <Compass size={17} />
              {t.nav.explore}
            </span>
          </button>
          <button
            type="button"
            className={`nav-btn ${screen === 'clawd' ? 'active' : ''}`}
            onClick={() => handleSelectScreen('clawd')}
          >
            <span className="nav-btn-left">
              <Bot size={17} />
              {t.nav.clawd}
            </span>
          </button>
          <button
            type="button"
            className={`nav-btn ${screen === 'games' ? 'active' : ''}`}
            onClick={() => handleSelectScreen('games')}
          >
            <span className="nav-btn-left">
              <Gamepad2 size={17} />
              {t.nav.games}
            </span>
          </button>
          <button
            type="button"
            className={`nav-btn ${screen === 'apps' ? 'active' : ''}`}
            onClick={() => handleSelectScreen('apps')}
          >
            <span className="nav-btn-left">
              <LayoutGrid size={17} />
              {t.nav.apps}
            </span>
          </button>
          <button
            type="button"
            className={`nav-btn ${screen === 'ai' ? 'active' : ''}`}
            onClick={() => handleSelectScreen('ai')}
          >
            <span className="nav-btn-left">
              <Sparkles size={17} />
              {t.nav.ai}
            </span>
          </button>
        </nav>

        <div className="nav-divider" />

        <nav className="nav-section">
          <button
            type="button"
            className={`nav-btn ${screen === 'library' ? 'active' : ''}`}
            onClick={() => handleSelectScreen('library')}
          >
            <span className="nav-btn-left">
              <Library size={17} />
              {t.nav.library}
            </span>
          </button>
          <button
            type="button"
            className={`nav-btn ${screen === 'updates' ? 'active' : ''}`}
            onClick={() => handleSelectScreen('updates')}
          >
            <span className="nav-btn-left">
              <ArrowUpCircle size={17} />
              {t.nav.updates}
            </span>
            {updatesCount > 0 && <span className="nav-badge">{updatesCount}</span>}
          </button>
          <button
            type="button"
            className={`nav-btn ${screen === 'about' ? 'active' : ''}`}
            onClick={() => handleSelectScreen('about')}
          >
            <span className="nav-btn-left">
              <Info size={17} />
              {t.nav.about}
            </span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="segmented" aria-label={t.filters.deviceView}>
            <button
              type="button"
              className={devicePlatform === 'windows' ? 'active' : ''}
              onClick={() => setDevicePlatform('windows')}
            >
              <Monitor size={13} />
              PC
            </button>
            <button
              type="button"
              className={devicePlatform === 'android' ? 'active' : ''}
              onClick={() => setDevicePlatform('android')}
            >
              <Smartphone size={13} />
              Android
            </button>
          </div>

          <div className="segmented" aria-label="Language">
            <button
              type="button"
              className={locale === 'tr' ? 'active' : ''}
              onClick={() => setLocale('tr')}
            >
              TR
            </button>
            <button
              type="button"
              className={locale === 'en' ? 'active' : ''}
              onClick={() => setLocale('en')}
            >
              EN
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="main-area">
        {/* Mobile Header */}
        <header className="mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img
              src="/brand/bykyo_launcher_icon.svg"
              alt="bykyo. launcher"
              style={{ width: 28, height: 28, borderRadius: 7, display: 'block' }}
            />
            <strong style={{ fontSize: 14 }}>bykyo. launcher</strong>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '6px 10px' }}
              onClick={() =>
                setDevicePlatform((p) => (p === 'windows' ? 'android' : 'windows'))
              }
            >
              {devicePlatform === 'windows' ? <Monitor size={14} /> : <Smartphone size={14} />}
              {devicePlatform === 'windows' ? 'PC' : 'Android'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '6px 10px' }}
              onClick={() => setLocale((l) => (l === 'tr' ? 'en' : 'tr'))}
            >
              {locale.toUpperCase()}
            </button>
          </div>
        </header>

        {notice && (
          <div className={`status-banner ${notice.tone}`} role="status">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {notice.tone === 'error' ? (
                <AlertCircle size={16} />
              ) : (
                <CheckCircle2 size={16} />
              )}
              {notice.message}
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '4px 10px' }}
              onClick={() => setNotice(null)}
            >
              ×
            </button>
          </div>
        )}

        {screen === 'about' ? (
          <AboutView
            t={t}
            catalogGeneratedAt={catalog?.generatedAt ?? '2026-12-28'}
          />
        ) : selectedItem ? (
          <AppDetailView
            item={selectedItem}
            locale={locale}
            t={t}
            devicePlatform={devicePlatform}
            installedMap={installedMap}
            busyAppId={busyAppId}
            onBack={() => setSelectedItemId(null)}
            onDownload={handleDownload}
            onLaunch={handleLaunch}
          />
        ) : (
          <>
            <div className="page-header">
              <div>
                <div className="app-row-title-line">
                  <h1 className="page-title">{screenTitle}</h1>
                  <span className={`pill ${syncSource === 'github_live' || syncSource === 'cache' ? 'ok' : ''}`}>
                    {syncSource === 'github_live' || syncSource === 'cache'
                      ? `GitHub · ${DEFAULT_GITHUB_OWNER}`
                      : locale === 'tr'
                        ? 'Yerel Katalog'
                        : 'Bundled Catalog'}
                  </span>
                </div>
                <p className="page-subtitle">{t.tagline}</p>
              </div>
              <div className="app-row-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={syncingGithub}
                  onClick={() =>
                    void syncFromGitHub(rawCatalog as unknown as CatalogDocument, true)
                  }
                >
                  <RefreshCw size={14} />
                  {t.actions.refreshCatalog}
                </button>
                {isTauriRuntime() && catalog && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={scanningInstalled}
                    onClick={() => void rescanInstalled(catalog.items)}
                  >
                    <RefreshCw size={14} />
                    {t.actions.rescanInstalled}
                  </button>
                )}
              </div>
            </div>

            <div className="top-controls">
              <div className="search-wrap">
                <Search size={16} className="search-icon" />
                <input
                  type="search"
                  className="search-input"
                  placeholder={t.searchPlaceholder}
                  value={filters.query}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, query: e.target.value }))
                  }
                />
              </div>

              <select
                className="filter-select"
                aria-label={t.filters.allPlatforms}
                value={filters.platform}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    platform: e.target.value as PlatformId | 'all',
                  }))
                }
              >
                <option value="all">{t.filters.allPlatforms}</option>
                <option value="windows">{t.platforms.windows}</option>
                <option value="android">{t.platforms.android}</option>
                <option value="esp32">{t.platforms.esp32}</option>
              </select>

              <select
                className="filter-select"
                aria-label={t.filters.allLanguages}
                value={filters.language}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    language: e.target.value as Locale | 'all',
                  }))
                }
              >
                <option value="all">{t.filters.allLanguages}</option>
                <option value="tr">Türkçe (TR)</option>
                <option value="en">English (EN)</option>
              </select>

              <select
                className="filter-select"
                aria-label={t.filters.allChannels}
                value={filters.channel}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    channel: e.target.value as ReleaseChannel | 'all',
                  }))
                }
              >
                <option value="all">{t.filters.allChannels}</option>
                <option value="stable">{t.channels.stable}</option>
                <option value="beta">{t.channels.beta}</option>
                <option value="alpha">{t.channels.alpha}</option>
                <option value="prototype">{t.channels.prototype}</option>
              </select>

              {(filters.query ||
                filters.platform !== 'all' ||
                filters.language !== 'all' ||
                filters.channel !== 'all') && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                >
                  {t.filters.reset}
                </button>
              )}
            </div>

            {loading ? (
              <div className="state-card">
                <RefreshCw size={24} />
                <h3>{t.states.loading}</h3>
              </div>
            ) : loadError ? (
              <div className="state-card">
                <AlertCircle size={26} color="var(--danger)" />
                <h3>{t.states.errorTitle}</h3>
                <p>{loadError}</p>
                <button type="button" className="btn btn-primary" onClick={loadCatalog}>
                  {t.states.retry}
                </button>
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="state-card">
                <h3>
                  {screen === 'library'
                    ? t.states.emptyLibraryTitle
                    : screen === 'updates'
                      ? t.states.emptyUpdatesTitle
                      : t.states.emptyCatalogTitle}
                </h3>
                <p>
                  {screen === 'library'
                    ? t.states.emptyLibraryBody
                    : screen === 'updates'
                      ? t.states.emptyUpdatesBody
                      : t.states.emptyCatalogBody}
                </p>
              </div>
            ) : (
              <div className="catalog-list">
                {visibleItems.map((item) => {
                  const action = resolveAppAction(item, devicePlatform, installedMap);
                  const release = action.targetPlatform ?? item.platforms[0];

                  return (
                    <article
                      key={item.id}
                      className="app-row"
                      onClick={() => setSelectedItemId(item.id)}
                    >
                      <div className="app-row-main">
                        <div className="app-row-title-line">
                          <h2 className="app-name">{item.name}</h2>
                          <span className="pill accent">{t.categories[item.category]}</span>
                          {release.channel !== 'stable' && (
                            <span className="pill warn">{t.channels[release.channel]}</span>
                          )}
                        </div>
                        <p className="app-summary">{item.summary[locale]}</p>
                        <div className="platform-pills">
                          {item.platforms.map((p) => (
                            <span key={p.platform} className="pill">
                              {t.platforms[p.platform]}
                              {p.version ? ` v${p.version}` : ''}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="app-meta-col">
                        <div className="meta-version">
                          {action.targetPlatform ? (
                            <>
                              {t.platforms[action.targetPlatform.platform]} ·{' '}
                              {action.latestVersion ? `v${action.latestVersion}` : '—'}
                            </>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>
                              {t.actions.unsupported}
                            </span>
                          )}
                        </div>
                        <span>
                          {formatBytes(release.sizeBytes, locale)} ·{' '}
                          {formatReleaseDate(release.publishedAt, locale)}
                        </span>
                        <span>
                          {t.detail.languages}: {item.languages.join(' / ').toUpperCase()}
                        </span>
                      </div>

                      <div className="app-row-actions">{renderPrimaryButton(item)}</div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Mobil menü">
        <button
          type="button"
          className={screen === 'explore' ? 'active' : ''}
          onClick={() => handleSelectScreen('explore')}
        >
          <Compass size={18} />
          {t.nav.explore}
        </button>
        <button
          type="button"
          className={screen === 'clawd' ? 'active' : ''}
          onClick={() => handleSelectScreen('clawd')}
        >
          <Bot size={18} />
          Clawd
        </button>
        <button
          type="button"
          className={screen === 'library' ? 'active' : ''}
          onClick={() => handleSelectScreen('library')}
        >
          <Library size={18} />
          {t.nav.library}
        </button>
        <button
          type="button"
          className={screen === 'updates' ? 'active' : ''}
          onClick={() => handleSelectScreen('updates')}
        >
          <ArrowUpCircle size={18} />
          {t.nav.updates}
        </button>
        <button
          type="button"
          className={screen === 'about' ? 'active' : ''}
          onClick={() => handleSelectScreen('about')}
        >
          <Info size={18} />
          {t.nav.about}
        </button>
      </nav>
    </div>
  );
}
