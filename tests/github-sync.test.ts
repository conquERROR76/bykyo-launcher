import { describe, expect, it } from 'vitest';
import catalogData from '../catalog/catalog.json';
import {
  mergeGitHubPublicReleases,
  type GitHubReleaseApi,
  type GitHubRepoApi,
} from '../shared/github-sync';
import type { CatalogDocument } from '../shared/types';

const baseCatalog = catalogData as unknown as CatalogDocument;

describe('Live GitHub public repository auto-discovery & sync', () => {
  it('automatically discovers brand-new public repos with releases without launcher updates', () => {
    const newRepo: GitHubRepoApi = {
      name: 'ClawdVoice',
      full_name: 'conquERROR76/ClawdVoice',
      html_url: 'https://github.com/conquERROR76/ClawdVoice',
      description: 'Clawd için sesli yapay zekâ eşlikçisi',
      private: false,
      fork: false,
      archived: false,
    };

    const newRelease: GitHubReleaseApi = {
      tag_name: 'v0.3.0',
      name: 'ClawdVoice v0.3.0',
      html_url: 'https://github.com/conquERROR76/ClawdVoice/releases/tag/v0.3.0',
      published_at: '2026-12-28T05:00:00Z',
      prerelease: false,
      draft: false,
      body: '- İlk herkese açık Windows ve Android sürümü\n- Gerçek zamanlı sesli komutlar',
      assets: [
        {
          name: 'ClawdVoice-Setup-0.3.0.exe',
          size: 12345678,
          browser_download_url:
            'https://github.com/conquERROR76/ClawdVoice/releases/download/v0.3.0/ClawdVoice-Setup-0.3.0.exe',
          digest:
            'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        },
        {
          name: 'ClawdVoice-0.3.0.apk',
          size: 9876543,
          browser_download_url:
            'https://github.com/conquERROR76/ClawdVoice/releases/download/v0.3.0/ClawdVoice-0.3.0.apk',
          digest:
            'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        },
      ],
    };

    const result = mergeGitHubPublicReleases(
      baseCatalog,
      [{ repo: newRepo, release: newRelease }],
      '2026-12-28T05:05:00Z'
    );

    expect(result.discoveredCount).toBe(1);
    const added = result.catalog.items.find((i) => i.id === 'clawdvoice');
    expect(added).toBeDefined();
    expect(added?.category).toBe('clawd');
    expect(added?.platforms.map((p) => p.platform).sort()).toEqual(['android', 'windows']);
    expect(added?.platforms[0].downloads[0].sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('updates an existing catalog app when a newer GitHub release is published', () => {
    const sitedockRepo: GitHubRepoApi = {
      name: 'SiteDock',
      full_name: 'conquERROR76/SiteDock',
      html_url: 'https://github.com/conquERROR76/SiteDock',
      description: 'PWA manager',
      private: false,
      fork: false,
      archived: false,
    };

    const newerRelease: GitHubReleaseApi = {
      tag_name: 'v0.3.0',
      name: 'SiteDock v0.3.0',
      html_url: 'https://github.com/conquERROR76/SiteDock/releases/tag/v0.3.0',
      published_at: '2026-12-29T10:00:00Z',
      prerelease: false,
      draft: false,
      body: '- Yeni sekme grupları eklendi',
      assets: [
        {
          name: 'SiteDock-Setup-0.3.0-x64.exe',
          size: 4100000,
          browser_download_url:
            'https://github.com/conquERROR76/SiteDock/releases/download/v0.3.0/SiteDock-Setup-0.3.0-x64.exe',
          digest:
            'sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
        },
      ],
    };

    const result = mergeGitHubPublicReleases(
      baseCatalog,
      [{ repo: sitedockRepo, release: newerRelease }],
      '2026-12-29T10:05:00Z'
    );

    expect(result.updatedCount).toBe(1);
    const updated = result.catalog.items.find((i) => i.id === 'sitedock')!;
    expect(updated.platforms[0].version).toBe('0.3.0');
    // Curated screenshots and Turkish summary remain preserved!
    expect(updated.screenshots.length).toBeGreaterThan(0);
  });

  it('ignores private repos, forks, and draft releases', () => {
    const privateRepo: GitHubRepoApi = {
      name: 'SecretApp',
      full_name: 'conquERROR76/SecretApp',
      html_url: 'https://github.com/conquERROR76/SecretApp',
      description: 'Private app',
      private: true,
      fork: false,
      archived: false,
    };

    const release: GitHubReleaseApi = {
      tag_name: 'v1.0.0',
      name: 'v1.0.0',
      html_url: 'https://github.com/conquERROR76/SecretApp/releases/tag/v1.0.0',
      published_at: '2026-12-28T05:00:00Z',
      prerelease: false,
      draft: false,
      body: null,
      assets: [
        {
          name: 'SecretApp.exe',
          size: 1000,
          browser_download_url: 'https://github.com/conquERROR76/SecretApp/releases/download/v1.0.0/SecretApp.exe',
        },
      ],
    };

    const result = mergeGitHubPublicReleases(
      baseCatalog,
      [{ repo: privateRepo, release }],
      '2026-12-28T05:05:00Z'
    );

    expect(result.discoveredCount).toBe(0);
    expect(result.catalog.items.some((i) => i.id === 'secretapp')).toBe(false);
  });

  it('prevents duplicates for Katvera, V-Control, and addslide-releases even when githubRepo is unset', () => {
    const legacyBase = structuredClone(baseCatalog);
    const vControl = legacyBase.items.find((i) => i.id === 'v-control')!;
    const katvera = legacyBase.items.find((i) => i.id === 'katvera')!;
    vControl.githubRepo = null;
    katvera.githubRepo = null;

    const result = mergeGitHubPublicReleases(
      legacyBase,
      [
        {
          repo: {
            name: 'V-Control',
            full_name: 'conquERROR76/V-Control',
            html_url: 'https://github.com/conquERROR76/V-Control',
            description: 'HP control panel',
            private: false,
            fork: false,
            archived: false,
          },
          release: {
            tag_name: 'v0.0.5',
            name: 'v0.0.5',
            html_url: 'https://github.com/conquERROR76/V-Control/releases/tag/v0.0.5',
            published_at: '2026-12-29T21:14:53Z',
            prerelease: false,
            draft: false,
            body: null,
            assets: [
              {
                name: 'V-Control-v0.0.5-windows-x64.zip',
                size: 1362107,
                browser_download_url:
                  'https://github.com/conquERROR76/V-Control/releases/download/v0.0.5/V-Control-v0.0.5-windows-x64.zip',
              },
            ],
          },
        },
        {
          repo: {
            name: 'Katvera',
            full_name: 'conquERROR76/Katvera',
            html_url: 'https://github.com/conquERROR76/Katvera',
            description: 'Sandbox manager',
            private: false,
            fork: false,
            archived: false,
          },
          release: {
            tag_name: 'v0.0.2',
            name: 'v0.0.2',
            html_url: 'https://github.com/conquERROR76/Katvera/releases/tag/v0.0.2',
            published_at: '2026-12-29T14:40:00Z',
            prerelease: false,
            draft: false,
            body: null,
            assets: [
              {
                name: 'Katvera-Setup-0.0.2.exe',
                size: 54063279,
                browser_download_url:
                  'https://github.com/conquERROR76/Katvera/releases/download/v0.0.2/Katvera-Setup-0.0.2.exe',
              },
            ],
          },
        },
        {
          repo: {
            name: 'addslide-releases',
            full_name: 'conquERROR76/addslide-releases',
            html_url: 'https://github.com/conquERROR76/addslide-releases',
            description: 'AddSlide public release binaries',
            private: false,
            fork: false,
            archived: false,
          },
          release: {
            tag_name: 'v1.0.0',
            name: 'v1.0.0',
            html_url: 'https://github.com/conquERROR76/addslide-releases/releases/tag/v1.0.0',
            published_at: '2026-12-30T01:59:36Z',
            prerelease: false,
            draft: false,
            body: null,
            assets: [
              {
                name: 'AddSlide-1.0.0-Setup.exe',
                size: 133138341,
                browser_download_url:
                  'https://github.com/conquERROR76/addslide-releases/releases/download/v1.0.0/AddSlide-1.0.0-Setup.exe',
              },
              {
                name: 'AddSlide-v1.0.0.apk',
                size: 74799509,
                browser_download_url:
                  'https://github.com/conquERROR76/addslide-releases/releases/download/v1.0.0/AddSlide-v1.0.0.apk',
              },
            ],
          },
        },
      ],
      '2026-12-30T11:30:00Z'
    );

    expect(result.discoveredCount).toBe(0);
    expect(result.updatedCount).toBe(3);
    expect(result.catalog.items.filter((i) => i.name === 'V-Control')).toHaveLength(1);
    expect(result.catalog.items.filter((i) => i.name === 'Katvera')).toHaveLength(1);
    expect(result.catalog.items.filter((i) => i.id === 'addslide')).toHaveLength(1);
    expect(result.catalog.items.some((i) => i.name === 'addslide-releases')).toBe(false);
    expect(result.catalog.items.find((i) => i.id === 'v-control')?.iconUrl).toBe('/icons/v-control.svg');
    expect(result.catalog.items.find((i) => i.id === 'addslide')?.iconUrl).toBe('/icons/addslide.svg');
  });

  it('prefers newer versioned installer over legacy unversioned installer in same release', () => {
    const result = mergeGitHubPublicReleases(
      baseCatalog,
      [
        {
          repo: {
            name: 'sieve',
            full_name: 'conquERROR76/sieve',
            html_url: 'https://github.com/conquERROR76/sieve',
            description: 'Sieve',
            private: false,
            fork: false,
            archived: false,
          },
          release: {
            tag_name: 'v1.1.0',
            name: 'v1.1.0',
            html_url: 'https://github.com/conquERROR76/sieve/releases/tag/v1.1.0',
            published_at: '2026-12-29T20:33:17Z',
            prerelease: false,
            draft: false,
            body: null,
            assets: [
              {
                name: 'SieveSetup-v1.exe',
                size: 6952157,
                browser_download_url:
                  'https://github.com/conquERROR76/sieve/releases/download/v1.1.0/SieveSetup-v1.exe',
              },
              {
                name: 'SieveSetup-v1.1.0.exe',
                size: 6957459,
                browser_download_url:
                  'https://github.com/conquERROR76/sieve/releases/download/v1.1.0/SieveSetup-v1.1.0.exe',
              },
            ],
          },
        },
      ],
      '2026-12-30T11:30:00Z'
    );

    const sieve = result.catalog.items.find((i) => i.id === 'sieve-nettools')!;
    const win = sieve.platforms.find((p) => p.platform === 'windows')!;
    expect(win.version).toBe('1.1.0');
    expect(win.downloads[0].fileName).toBe('SieveSetup-v1.1.0.exe');
  });
});
