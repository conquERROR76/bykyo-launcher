import React from 'react';
import { Coffee, MessageSquarePlus, ShieldCheck } from 'lucide-react';
import type { Translations } from '@shared/i18n';
import { isAndroidNativeRuntime, isTauriRuntime, openExternalUrl } from '../runtime';

interface AboutViewProps {
  t: Translations;
  catalogGeneratedAt: string;
}

const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/bykyo';
const GITHUB_ISSUES_URL = 'https://github.com/conquERROR76/bykyo-launcher/issues';

export const AboutView: React.FC<AboutViewProps> = ({ t, catalogGeneratedAt }) => {
  const desktopRuntime = isTauriRuntime();
  const androidRuntime = isAndroidNativeRuntime();

  return (
    <div className="detail-panel">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.about.title}</h1>
          <p className="page-subtitle">{t.about.subtitle}</p>
        </div>
      </div>

      <section className="detail-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img
            src="/brand/bykyo_launcher_icon.svg"
            alt="bykyo. launcher"
            style={{ height: 48, width: 48, borderRadius: 12 }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <strong style={{ fontSize: 18, color: 'var(--text)' }}>bykyo. launcher</strong>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              GitHub Live Sync · conquERROR76
            </span>
          </div>
        </div>

        <div className="detail-grid">
          <div className="metric-box">
            <div className="metric-label">{t.about.versionLabel}</div>
            <div className="metric-value">v0.2.0</div>
          </div>
          <div className="metric-box">
            <div className="metric-label">{t.about.runtimeLabel}</div>
            <div className="metric-value">
              {androidRuntime
                ? 'Android (Tauri v2 + Kotlin)'
                : desktopRuntime
                  ? t.about.runtimeDesktop
                  : t.about.runtimeWeb}
            </div>
          </div>
          <div className="metric-box">
            <div className="metric-label">{t.about.catalogSourceLabel}</div>
            <div className="metric-value">
              <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              {catalogGeneratedAt.slice(0, 10)}
            </div>
          </div>
        </div>
      </section>

      <section className="detail-card">
        <h3 style={{ margin: 0, fontSize: 16 }}>{t.about.supportTitle}</h3>
        <p className="app-summary">{t.about.supportBody}</p>
        <div className="support-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openExternalUrl(BUY_ME_A_COFFEE_URL)}
          >
            <Coffee size={16} />
            {t.actions.buyMeACoffee}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => openExternalUrl(GITHUB_ISSUES_URL)}
          >
            <MessageSquarePlus size={16} />
            {t.actions.githubIssues}
          </button>
        </div>
        <p className="app-summary" style={{ marginTop: 8 }}>
          {t.about.footerNote}
        </p>
      </section>
    </div>
  );
};
