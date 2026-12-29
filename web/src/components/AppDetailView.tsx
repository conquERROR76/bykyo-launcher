import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Play,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { formatBytes, formatReleaseDate, resolveAppAction } from '@shared/catalog';
import type { Translations } from '@shared/i18n';
import type {
  CatalogItem,
  DevicePlatform,
  DownloadSource,
  InstalledAppRecord,
  Locale,
  PlatformId,
} from '@shared/types';
import { openExternalUrl, type DownloadProgressEvent } from '../runtime';
import { AppIcon } from './AppIcon';
import { DownloadProgressBar } from './DownloadProgressBar';

interface AppDetailViewProps {
  item: CatalogItem;
  locale: Locale;
  t: Translations;
  devicePlatform: DevicePlatform;
  installedMap: Record<string, InstalledAppRecord | undefined>;
  busyAppId: string | null;
  downloadProgress: DownloadProgressEvent | null;
  onBack: () => void;
  onDownload: (
    item: CatalogItem,
    source: DownloadSource,
    version: string | null,
    saveToDesktop?: boolean
  ) => void;
  onLaunch: (record: InstalledAppRecord) => void;
}

export const AppDetailView: React.FC<AppDetailViewProps> = ({
  item,
  locale,
  t,
  devicePlatform,
  installedMap,
  busyAppId,
  downloadProgress,
  onBack,
  onDownload,
  onLaunch,
}) => {
  const defaultTab: PlatformId =
    item.platforms.find((p) => p.platform === devicePlatform)?.platform ??
    item.platforms[0].platform;

  const [selectedPlatform, setSelectedPlatform] = useState<PlatformId>(defaultTab);
  const [copiedSha, setCopiedSha] = useState<string | null>(null);

  const activeRelease =
    item.platforms.find((p) => p.platform === selectedPlatform) ?? item.platforms[0];
  const action = resolveAppAction(item, devicePlatform, installedMap);
  const installedRecord = installedMap[item.id];
  const isBusy = busyAppId === item.id;

  const handleCopySha = async (sha: string) => {
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(sha);
      setTimeout(() => setCopiedSha(null), 1800);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  return (
    <div className="detail-panel">
      <div>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} />
          {t.actions.back}
        </button>
      </div>

      <section className="detail-card">
        <div className="detail-hero">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, maxWidth: 680, minWidth: 0, flex: '1 1 260px' }}>
            <AppIcon name={item.name} iconUrl={item.iconUrl} size={60} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, flex: 1 }}>
              <div className="app-row-title-line">
                <h1 className="page-title">{item.name}</h1>
                <span className="pill accent">{t.categories[item.category]}</span>
                <span className="pill">{t.channels[activeRelease.channel]}</span>
              </div>
              <p className="page-subtitle" style={{ lineHeight: 1.55 }}>
                {item.description[locale]}
              </p>
            </div>
          </div>

          <div className="app-row-actions">
            {action.kind === 'open' && installedRecord?.executablePath && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={isBusy}
                onClick={() => onLaunch(installedRecord)}
              >
                <Play size={15} />
                {t.actions.open}
              </button>
            )}
            {action.kind === 'update' && action.primaryDownload && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={isBusy}
                onClick={() => onDownload(item, action.primaryDownload!, action.latestVersion)}
              >
                <RefreshCw size={15} />
                {t.actions.update}
              </button>
            )}
            {action.kind === 'download' && action.primaryDownload && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={isBusy}
                onClick={() => onDownload(item, action.primaryDownload!, action.latestVersion)}
              >
                <Download size={15} />
                {t.actions.download}
              </button>
            )}
            {activeRelease.releaseUrl && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => openExternalUrl(activeRelease.releaseUrl!)}
              >
                <ExternalLink size={15} />
                {t.actions.openReleasePage}
              </button>
            )}
          </div>
        </div>

        {downloadProgress && (
          <DownloadProgressBar progress={downloadProgress} locale={locale} />
        )}

        {action.kind === 'unsupported_platform' && (
          <div className="notice-box">
            <strong>{t.detail.unsupportedNotice}</strong>{' '}
            {action.supportedPlatforms.map((p) => t.platforms[p]).join(', ')}
          </div>
        )}

        {action.kind === 'missing_link' && (
          <div className="notice-box">
            <AlertTriangle size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {t.detail.missingLinkNotice}
          </div>
        )}

        <div className="platform-tabs" role="tablist">
          {item.platforms.map((p) => (
            <button
              key={p.platform}
              type="button"
              role="tab"
              aria-selected={selectedPlatform === p.platform}
              className={`tab-btn ${selectedPlatform === p.platform ? 'active' : ''}`}
              onClick={() => setSelectedPlatform(p.platform)}
            >
              {t.platforms[p.platform]} {p.version ? `· v${p.version}` : ''}
            </button>
          ))}
        </div>

        <div className="detail-grid">
          <div className="metric-box">
            <div className="metric-label">{t.detail.version}</div>
            <div className="metric-value">
              {activeRelease.version ? `v${activeRelease.version}` : '—'}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">{t.detail.size}</div>
            <div className="metric-value">{formatBytes(activeRelease.sizeBytes, locale)}</div>
          </div>
          <div className="metric-box">
            <div className="metric-label">{t.detail.publishedAt}</div>
            <div className="metric-value">
              {formatReleaseDate(activeRelease.publishedAt, locale)}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">{t.detail.languages}</div>
            <div className="metric-value">
              {item.languages.map((l) => l.toUpperCase()).join(' · ')}
            </div>
          </div>
          {installedRecord && installedRecord.platform === activeRelease.platform && (
            <div className="metric-box">
              <div className="metric-label">{t.detail.installedVersion}</div>
              <div className="metric-value">
                {installedRecord.installedVersion ? `v${installedRecord.installedVersion}` : '—'}
              </div>
            </div>
          )}
        </div>

        {activeRelease.requirements && (
          <div>
            <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>{t.detail.requirements}</h3>
            <p className="app-summary">{activeRelease.requirements[locale]}</p>
          </div>
        )}

        {activeRelease.changelog[locale].length > 0 && (
          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>{t.detail.changelog}</h3>
            <ul className="changelog-list">
              {activeRelease.changelog[locale].map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="detail-card">
        <h3 style={{ margin: 0, fontSize: 15 }}>{t.detail.downloads}</h3>
        {downloadProgress && (
          <DownloadProgressBar progress={downloadProgress} locale={locale} />
        )}
        <div className="download-list">
          {activeRelease.downloads.map((dl) => {
            const hasUrl = Boolean(dl.url);
            const isOtherPlatformOnMobile =
              devicePlatform === 'android' && activeRelease.platform !== 'android';
            const dlButtonLabel = !hasUrl
              ? t.actions.missingLink
              : isOtherPlatformOnMobile
                ? locale === 'tr'
                  ? 'Tarayıcıda İndir'
                  : 'Download in Browser'
                : t.actions.verifyAndDownload;

            return (
              <div key={dl.id} className="download-item">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: '1 1 220px' }}>
                  <div className="app-row-title-line">
                    <strong className="download-title">{dl.label[locale]}</strong>
                    {dl.official && (
                      <span className="pill ok">
                        <ShieldCheck size={12} />
                        {t.detail.officialSource}
                      </span>
                    )}
                    <span className="pill">{formatBytes(dl.sizeBytes, locale)}</span>
                  </div>
                  {dl.fileName && <span className="app-summary">{dl.fileName}</span>}
                  {dl.sha256 && (
                    <span className="sha-code">
                      {t.detail.integrityLabel}: {dl.sha256}
                    </span>
                  )}
                </div>

                <div className="app-row-actions">
                  {dl.sha256 && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => handleCopySha(dl.sha256!)}
                    >
                      {copiedSha === dl.sha256 ? <Check size={14} /> : <Copy size={14} />}
                      {copiedSha === dl.sha256 ? t.actions.copied : t.actions.copySha}
                    </button>
                  )}
                  <button
                    type="button"
                    className={hasUrl ? 'btn btn-primary' : 'btn btn-secondary'}
                    disabled={!hasUrl || isBusy}
                    onClick={() =>
                      hasUrl &&
                      onDownload(
                        item,
                        dl,
                        activeRelease.version,
                        dl.packageType === 'portable'
                      )
                    }
                  >
                    <Download size={14} />
                    {dlButtonLabel}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="detail-card">
        <h3 style={{ margin: 0, fontSize: 15 }}>{t.detail.screenshots}</h3>
        {item.screenshots.length === 0 ? (
          <p className="app-summary">{t.detail.noScreenshots}</p>
        ) : (
          <div className="screenshot-grid">
            {item.screenshots.map((shot) => (
              <figure key={shot.url} className="screenshot-item" style={{ margin: 0 }}>
                <img src={shot.url} alt={shot.caption[locale]} loading="lazy" />
                <figcaption className="screenshot-caption">
                  {shot.caption[locale]}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
