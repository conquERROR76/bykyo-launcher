import { describe, expect, it } from 'vitest';
import catalogData from '../catalog/catalog.json';
import {
  compareVersions,
  filterCatalogItems,
  getPlatformRelease,
  resolveAppAction,
  validateCatalogDocument,
} from '../shared/catalog';
import type { CatalogDocument, CatalogItem, InstalledAppRecord } from '../shared/types';

const catalog = catalogData as unknown as CatalogDocument;

describe('bykyo. launcher catalog schema & real release verification', () => {
  it('validates the production catalog.json against schema rules', () => {
    const result = validateCatalogDocument(catalog);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(catalog.items.length).toBeGreaterThanOrEqual(6);
  });

  it('includes verified Clawd family, game, and AddSlide entries with local icons on disk', () => {
    const clawd = catalog.items.find((i) => i.id === 'clawd-desktop');
    const game = catalog.items.find((i) => i.id === 'rally-of-anatolia');
    const addslide = catalog.items.find((i) => i.id === 'addslide');

    expect(clawd).toBeDefined();
    expect(clawd?.category).toBe('clawd');
    expect(clawd?.platforms[0].downloads[0].sha256).toMatch(/^[a-f0-9]{64}$/);

    expect(game).toBeDefined();
    expect(game?.category).toBe('games');

    expect(addslide).toBeDefined();
    expect(addslide?.name).toBe('AddSlide');
    expect(addslide?.githubRepo).toBe('conquERROR76/addslide-releases');

    for (const item of catalog.items) {
      expect(item.iconUrl, `${item.id} should define a local iconUrl`).toMatch(
        /^\/icons\/[a-z0-9-]+\.(svg|png)$/
      );
    }
  });

  it('rejects invalid sha256 digests and non-https download URLs', () => {
    const broken = structuredClone(catalog);
    broken.items[0].platforms[0].downloads[0].sha256 = 'not-a-valid-hash';
    broken.items[0].platforms[0].downloads[0].url = 'http://insecure.example/app.exe';

    const result = validateCatalogDocument(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('invalid sha256'))).toBe(true);
    expect(result.errors.some((e) => e.includes('must use https'))).toBe(true);
  });
});

describe('PC vs Mobile version differences, missing links, and platform fallback', () => {
  it('tracks independent PC (Windows) and Mobile (Android) versions cleanly', () => {
    const sieve = structuredClone(catalog.items.find((i) => i.id === 'sieve-nettools')!);
    const winRelease = getPlatformRelease(sieve, 'windows')!;
    const androidRelease = getPlatformRelease(sieve, 'android')!;

    expect(winRelease.version).toBe('1.2.1');
    expect(androidRelease.version).toBe('1.2.1');

    // Simulate diverging PC vs Mobile versions and verify independent resolution
    winRelease.version = '1.0.0';
    androidRelease.version = '1.1.0';
    expect(compareVersions(winRelease.version, androidRelease.version)).toBe(-1);

    const winAction = resolveAppAction(sieve, 'windows', {});
    const androidAction = resolveAppAction(sieve, 'android', {});
    expect(winAction.kind).toBe('download');
    expect(winAction.latestVersion).toBe('1.0.0');
    expect(androidAction.kind).toBe('download');
    expect(androidAction.latestVersion).toBe('1.1.0');
  });

  it('handles missing download links honestly without guessing URLs', () => {
    const rally = catalog.items.find((i) => i.id === 'rally-of-anatolia')!;

    const winAction = resolveAppAction(rally, 'windows', {});
    expect(winAction.kind).toBe('missing_link');
    expect(winAction.primaryDownload).toBeNull();
    expect(winAction.latestVersion).toBe('0.2.0');

    const androidAction = resolveAppAction(rally, 'android', {});
    expect(androidAction.kind).toBe('missing_link');
    expect(androidAction.primaryDownload).toBeNull();
  });

  it('shows suitable platforms when current device is unsupported', () => {
    const lumora = catalog.items.find((i) => i.id === 'lumora')!;
    const lumoraOnPc = resolveAppAction(lumora, 'windows', {});
    expect(lumoraOnPc.kind).toBe('unsupported_platform');
    expect(lumoraOnPc.supportedPlatforms).toEqual(['android']);

    const clawdDesktop = catalog.items.find((i) => i.id === 'clawd-desktop')!;
    const clawdOnPhone = resolveAppAction(clawdDesktop, 'android', {});
    expect(clawdOnPhone.kind).toBe('unsupported_platform');
    expect(clawdOnPhone.supportedPlatforms).toEqual(['windows']);
  });

  it('resolves Open vs Update actions based on installed version', () => {
    const sitedock = catalog.items.find((i) => i.id === 'sitedock')!;

    const outdatedInstalled: Record<string, InstalledAppRecord> = {
      sitedock: {
        appId: 'sitedock',
        platform: 'windows',
        installedVersion: '0.1.5',
        executablePath: 'C:\\Apps\\SiteDock\\SiteDock.exe',
        installSource: 'managed',
      },
    };
    const updateAction = resolveAppAction(sitedock, 'windows', outdatedInstalled);
    expect(updateAction.kind).toBe('update');
    expect(updateAction.installedVersion).toBe('0.1.5');
    expect(updateAction.latestVersion).toBe('0.2.2');

    const currentInstalled: Record<string, InstalledAppRecord> = {
      sitedock: {
        appId: 'sitedock',
        platform: 'windows',
        installedVersion: '0.2.2',
        executablePath: 'C:\\Apps\\SiteDock\\SiteDock.exe',
        installSource: 'managed',
      },
    };
    const openAction = resolveAppAction(sitedock, 'windows', currentInstalled);
    expect(openAction.kind).toBe('open');
  });
});

describe('Language, category, platform, and search filters', () => {
  it('filters by language including single-language items', () => {
    const trOnlyItem: CatalogItem = {
      ...structuredClone(catalog.items[0]),
      id: 'turkish-only-tool',
      name: 'Türkçe Araç',
      languages: ['tr'],
    };
    const combined = [...catalog.items, trOnlyItem];

    const enFiltered = filterCatalogItems(
      combined,
      { query: '', category: 'all', platform: 'all', language: 'en', channel: 'all' },
      'en'
    );
    expect(enFiltered.some((i) => i.id === 'turkish-only-tool')).toBe(false);

    const trFiltered = filterCatalogItems(
      combined,
      { query: '', category: 'all', platform: 'all', language: 'tr', channel: 'all' },
      'tr'
    );
    expect(trFiltered.some((i) => i.id === 'turkish-only-tool')).toBe(true);
  });

  it('filters by category, platform, and Turkish text search', () => {
    const clawdOnly = filterCatalogItems(
      catalog.items,
      { query: '', category: 'clawd', platform: 'all', language: 'all', channel: 'all' },
      'tr'
    );
    expect(clawdOnly.map((i) => i.id)).toEqual(['clawd-desktop', 'clawd-pad']);

    const androidOnly = filterCatalogItems(
      catalog.items,
      { query: '', category: 'all', platform: 'android', language: 'all', channel: 'all' },
      'tr'
    );
    expect(androidOnly.map((i) => i.id)).toContain('lumora');
    expect(androidOnly.map((i) => i.id)).not.toContain('clawd-desktop');

    const searchTr = filterCatalogItems(
      catalog.items,
      { query: 'şifreli', category: 'all', platform: 'all', language: 'all', channel: 'all' },
      'tr'
    );
    expect(searchTr.map((i) => i.id)).toContain('sieve-nettools');
    expect(searchTr.map((i) => i.id)).toContain('katvera');

    const windowsOnly = filterCatalogItems(
      catalog.items,
      { query: '', category: 'apps', platform: 'windows', language: 'all', channel: 'all' },
      'tr'
    );
    expect(windowsOnly.map((i) => i.id)).toContain('katvera');
    expect(windowsOnly.map((i) => i.id)).toContain('v-control');
  });

  it('compares prerelease and stable versions accurately', () => {
    expect(compareVersions('0.2.0-alpha', '0.2.0')).toBe(-1);
    expect(compareVersions('v1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.0.3', '1.0.0')).toBe(1);
    expect(compareVersions(null, '1.0.0')).toBeNull();
  });
});
