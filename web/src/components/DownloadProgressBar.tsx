import React from 'react';
import { formatBytes } from '@shared/catalog';
import type { Locale } from '@shared/types';
import type { DownloadProgressEvent } from '../runtime';

interface DownloadProgressBarProps {
  progress: DownloadProgressEvent;
  locale: Locale;
}

export const DownloadProgressBar: React.FC<DownloadProgressBarProps> = ({
  progress,
  locale,
}) => {
  const isDeterminate = progress.stage === 'downloading' && progress.percent >= 0;
  const isVerifying = progress.stage === 'verifying';
  const isInstalling = progress.stage === 'installing';

  const stageLabel = isInstalling
    ? locale === 'tr'
      ? 'Yükleyici açılıyor...'
      : 'Opening installer...'
    : isVerifying
      ? locale === 'tr'
        ? 'SHA-256 doğrulanıyor...'
        : 'Verifying SHA-256...'
      : locale === 'tr'
        ? 'İndiriliyor...'
        : 'Downloading...';

  const detailText = isDeterminate
    ? `%${progress.percent} · ${formatBytes(progress.downloadedBytes, locale)} / ${formatBytes(progress.totalBytes, locale)}`
    : progress.stage === 'downloading' && progress.downloadedBytes > 0
      ? formatBytes(progress.downloadedBytes, locale)
      : isVerifying || isInstalling
        ? '%100'
        : '';

  const fillWidth =
    isVerifying || isInstalling
      ? '100%'
      : isDeterminate
        ? `${Math.max(4, Math.min(100, progress.percent))}%`
        : undefined;

  return (
    <div
      className="download-progress-box"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={isDeterminate ? progress.percent : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="download-progress-header">
        <span className="download-progress-stage">{stageLabel}</span>
        {detailText && <span className="download-progress-meta">{detailText}</span>}
      </div>
      <div className="download-progress-track">
        <div
          className={`download-progress-fill ${!fillWidth ? 'indeterminate' : ''} ${
            isVerifying || isInstalling ? 'verifying' : ''
          }`}
          style={fillWidth ? { width: fillWidth } : undefined}
        />
      </div>
    </div>
  );
};
