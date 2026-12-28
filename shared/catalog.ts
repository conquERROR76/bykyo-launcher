import type {
  CatalogDocument,
  CatalogFilters,
  CatalogItem,
  DevicePlatform,
  DownloadSource,
  InstalledAppRecord,
  Locale,
  PlatformId,
  PlatformRelease,
  ResolvedAppAction,
  ValidationResult,
} from './types';

const VALID_CATEGORIES = new Set(['clawd', 'games', 'apps', 'ai']);
const VALID_PLATFORMS = new Set(['windows', 'android', 'esp32', 'web']);
const VALID_CHANNELS = new Set(['stable', 'beta', 'alpha', 'prototype']);
const VALID_LANGUAGES = new Set(['tr', 'en']);
const SHA256_REGEX = /^[a-f0-9]{64}$/;

/**
 * Normalizes version strings like "v1.2", "1.0.3", "0.2.0-alpha" and compares them.
 * Returns:
 *  -1 if a < b
 *   0 if a === b
 *   1 if a > b
 * Returns null if either version cannot be parsed.
 */
export function compareVersions(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;

  const parse = (raw: string) => {
    const cleaned = raw.trim().replace(/^v/i, '');
    const [corePart, prePart] = cleaned.split('-', 2);
    const nums = corePart.split('.').map((part) => Number(part));
    if (nums.length === 0 || nums.some((n) => !Number.isInteger(n) || n < 0)) {
      return null;
    }
    while (nums.length < 3) nums.push(0);
    return {
      major: nums[0],
      minor: nums[1],
      patch: nums[2],
      prerelease: prePart ? prePart.toLowerCase() : null,
    };
  };

  const va = parse(a);
  const vb = parse(b);
  if (!va || !vb) return null;

  if (va.major !== vb.major) return va.major > vb.major ? 1 : -1;
  if (va.minor !== vb.minor) return va.minor > vb.minor ? 1 : -1;
  if (va.patch !== vb.patch) return va.patch > vb.patch ? 1 : -1;

  if (va.prerelease === vb.prerelease) return 0;
  if (va.prerelease === null) return 1;
  if (vb.prerelease === null) return -1;
  return va.prerelease > vb.prerelease ? 1 : -1;
}

export function getPlatformRelease(
  item: CatalogItem,
  platform: PlatformId
): PlatformRelease | null {
  return item.platforms.find((p) => p.platform === platform) ?? null;
}

export function getPrimaryDownload(release: PlatformRelease | null): DownloadSource | null {
  if (!release) return null;
  const available = release.downloads.filter((d) => Boolean(d.url && d.url.trim().length > 0));
  if (available.length === 0) return null;

  const preferredOrder = ['installer', 'portable', 'apk', 'firmware', 'archive', 'extension'];
  for (const type of preferredOrder) {
    const match = available.find((d) => d.packageType === type);
    if (match) return match;
  }
  return available[0];
}

export function resolveAppAction(
  item: CatalogItem,
  devicePlatform: DevicePlatform,
  installedMap: Record<string, InstalledAppRecord | undefined>
): ResolvedAppAction {
  const supportedPlatforms = item.platforms.map((p) => p.platform);
  const release = getPlatformRelease(item, devicePlatform);
  const installed = installedMap[item.id];

  if (!release) {
    return {
      kind: 'unsupported_platform',
      targetPlatform: null,
      primaryDownload: null,
      supportedPlatforms,
      installedVersion: null,
      latestVersion: null,
    };
  }

  const primaryDownload = getPrimaryDownload(release);
  const installedVersion =
    installed && installed.platform === devicePlatform ? installed.installedVersion : null;

  if (installed && installed.platform === devicePlatform) {
    const cmp = compareVersions(installedVersion, release.version);
    if (cmp !== null && cmp < 0 && primaryDownload) {
      return {
        kind: 'update',
        targetPlatform: release,
        primaryDownload,
        supportedPlatforms,
        installedVersion,
        latestVersion: release.version,
      };
    }

    return {
      kind: 'open',
      targetPlatform: release,
      primaryDownload,
      supportedPlatforms,
      installedVersion,
      latestVersion: release.version,
    };
  }

  if (!primaryDownload) {
    return {
      kind: 'missing_link',
      targetPlatform: release,
      primaryDownload: null,
      supportedPlatforms,
      installedVersion: null,
      latestVersion: release.version,
    };
  }

  return {
    kind: 'download',
    targetPlatform: release,
    primaryDownload,
    supportedPlatforms,
    installedVersion: null,
    latestVersion: release.version,
  };
}

export function filterCatalogItems(
  items: CatalogItem[],
  filters: CatalogFilters,
  locale: Locale
): CatalogItem[] {
  const q = filters.query.trim().toLocaleLowerCase(locale === 'tr' ? 'tr-TR' : 'en-US');

  return items.filter((item) => {
    if (filters.category !== 'all' && item.category !== filters.category) {
      return false;
    }

    if (
      filters.platform !== 'all' &&
      !item.platforms.some((p) => p.platform === filters.platform)
    ) {
      return false;
    }

    if (filters.language !== 'all' && !item.languages.includes(filters.language)) {
      return false;
    }

    if (
      filters.channel !== 'all' &&
      !item.platforms.some((p) => p.channel === filters.channel)
    ) {
      return false;
    }

    if (q.length > 0) {
      const haystack = [
        item.id,
        item.name,
        item.summary.tr,
        item.summary.en,
        item.description.tr,
        item.description.en,
        ...item.platforms.map((p) => `${p.platform} ${p.version ?? ''}`),
      ]
        .join(' ')
        .toLocaleLowerCase(locale === 'tr' ? 'tr-TR' : 'en-US');

      if (!haystack.includes(q)) {
        return false;
      }
    }

    return true;
  });
}

export function validateCatalogDocument(doc: unknown): ValidationResult {
  const errors: string[] = [];

  if (!doc || typeof doc !== 'object') {
    return { valid: false, errors: ['Catalog document must be an object.'] };
  }

  const candidate = doc as Partial<CatalogDocument>;

  if (candidate.schemaVersion !== '1.0.0') {
    errors.push(`Unsupported schemaVersion: ${String(candidate.schemaVersion)}`);
  }

  if (!candidate.generatedAt || Number.isNaN(Date.parse(candidate.generatedAt))) {
    errors.push('generatedAt must be a valid ISO-8601 date string.');
  }

  if (!Array.isArray(candidate.items) || candidate.items.length === 0) {
    errors.push('items must be a non-empty array.');
    return { valid: false, errors };
  }

  const seenIds = new Set<string>();

  for (const item of candidate.items) {
    if (!item.id || !/^[a-z0-9-]+$/.test(item.id)) {
      errors.push(`Invalid item id: ${String(item.id)}`);
    } else if (seenIds.has(item.id)) {
      errors.push(`Duplicate item id: ${item.id}`);
    } else {
      seenIds.add(item.id);
    }

    if (!item.name || item.name.trim().length === 0) {
      errors.push(`Item ${item.id}: missing name.`);
    }

    if (!VALID_CATEGORIES.has(item.category)) {
      errors.push(`Item ${item.id}: invalid category ${String(item.category)}.`);
    }

    if (!item.summary?.tr || !item.summary?.en) {
      errors.push(`Item ${item.id}: summary must have both tr and en.`);
    }

    if (!item.description?.tr || !item.description?.en) {
      errors.push(`Item ${item.id}: description must have both tr and en.`);
    }

    if (
      !Array.isArray(item.languages) ||
      item.languages.length === 0 ||
      item.languages.some((l) => !VALID_LANGUAGES.has(l))
    ) {
      errors.push(`Item ${item.id}: invalid languages array.`);
    }

    if (!Array.isArray(item.platforms) || item.platforms.length === 0) {
      errors.push(`Item ${item.id}: must declare at least one platform.`);
      continue;
    }

    const seenPlatforms = new Set<string>();
    for (const p of item.platforms) {
      if (!VALID_PLATFORMS.has(p.platform)) {
        errors.push(`Item ${item.id}: invalid platform ${String(p.platform)}.`);
      } else if (seenPlatforms.has(p.platform)) {
        errors.push(`Item ${item.id}: duplicate platform ${p.platform}.`);
      } else {
        seenPlatforms.add(p.platform);
      }

      if (!VALID_CHANNELS.has(p.channel)) {
        errors.push(`Item ${item.id}/${p.platform}: invalid channel ${String(p.channel)}.`);
      }

      if (!Array.isArray(p.downloads)) {
        errors.push(`Item ${item.id}/${p.platform}: downloads must be an array.`);
        continue;
      }

      for (const dl of p.downloads) {
        if (dl.sha256 !== null && !SHA256_REGEX.test(dl.sha256)) {
          errors.push(`Item ${item.id}/${p.platform}/${dl.id}: invalid sha256 format.`);
        }
        if (dl.url !== null && !dl.url.startsWith('https://')) {
          errors.push(`Item ${item.id}/${p.platform}/${dl.id}: download url must use https.`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export interface DistributionBadge {
  key: string;
  label: string;
  kind: 'windows' | 'android' | 'web' | 'esp32' | 'other';
}

export function getDistributionBadges(
  item: CatalogItem,
  locale: Locale
): DistributionBadge[] {
  const badges: DistributionBadge[] = [];
  const seen = new Set<string>();

  const push = (key: string, label: string, kind: DistributionBadge['kind']) => {
    if (seen.has(key)) return;
    seen.add(key);
    badges.push({ key, label, kind });
  };

  for (const rel of item.platforms) {
    const verSuffix = rel.version ? ` v${rel.version}` : '';

    if (rel.platform === 'windows') {
      const hasSetup = rel.downloads.some((d) => d.packageType === 'installer' && d.url);
      const hasPortable = rel.downloads.some((d) => d.packageType === 'portable' && d.url);
      const hasExt = rel.downloads.some((d) => d.packageType === 'extension' && d.url);

      if (hasSetup) {
        push('win-setup', `Setup Windows${verSuffix}`, 'windows');
      }
      if (hasPortable) {
        push('win-portable', `Portable Windows${verSuffix}`, 'windows');
      }
      if (hasExt) {
        push(
          'win-ext',
          locale === 'tr' ? 'Tarayıcı Eklentisi' : 'Browser Extension',
          'other'
        );
      }
      if (!hasSetup && !hasPortable && !hasExt) {
        push(
          'win-pending',
          locale === 'tr' ? `Windows${verSuffix} (Yakında)` : `Windows${verSuffix} (Soon)`,
          'windows'
        );
      }
    } else if (rel.platform === 'android') {
      const hasApk = rel.downloads.some((d) => Boolean(d.url));
      push(
        'android',
        hasApk
          ? `Android${verSuffix}`
          : locale === 'tr'
            ? `Android${verSuffix} (Yakında)`
            : `Android${verSuffix} (Soon)`,
        'android'
      );
    } else if (rel.platform === 'web') {
      push('web', 'Website', 'web');
    } else if (rel.platform === 'esp32') {
      push('esp32', `ESP32${verSuffix}`, 'esp32');
    }
  }

  return badges;
}

export function formatBytes(bytes: number | null, locale: Locale): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) {
    return locale === 'tr' ? 'Belirtilmedi' : 'Not specified';
  }
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatReleaseDate(isoDate: string | null, locale: Locale): string {
  if (!isoDate) {
    return locale === 'tr' ? 'Henüz yayımlanmadı' : 'Not yet published';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return locale === 'tr' ? 'Bilinmiyor' : 'Unknown';
  }
  return new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
