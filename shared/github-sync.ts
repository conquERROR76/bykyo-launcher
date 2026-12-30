import { compareVersions } from './catalog';
import type {
  CatalogDocument,
  CatalogItem,
  Category,
  DownloadSource,
  PackageType,
  PlatformId,
  PlatformRelease,
  ReleaseChannel,
} from './types';

export const DEFAULT_GITHUB_OWNER = 'conquERROR76';

export interface GitHubRepoApi {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  private: boolean;
  fork: boolean;
  archived: boolean;
  topics?: string[];
  default_branch?: string;
}

export interface GitHubAssetApi {
  name: string;
  size: number;
  browser_download_url: string;
  digest?: string | null;
}

export interface GitHubReleaseApi {
  tag_name: string;
  name: string | null;
  html_url: string;
  published_at: string | null;
  prerelease: boolean;
  draft: boolean;
  body: string | null;
  assets: GitHubAssetApi[];
}

export interface GitHubSyncResult {
  catalog: CatalogDocument;
  source: 'github_live' | 'cache' | 'bundled';
  syncedAt: string;
  discoveredCount: number;
  updatedCount: number;
  error?: string;
}

const META_ASSET_PATTERNS = [
  /\.sha256$/i,
  /sha256sums/i,
  /checksums/i,
  /-update\.json$/i,
  /latest\.json$/i,
];

export function isMetaAsset(fileName: string): boolean {
  return META_ASSET_PATTERNS.some((re) => re.test(fileName));
}

export function extractSha256(digest?: string | null): string | null {
  if (!digest) return null;
  const cleaned = digest.trim().replace(/^sha256:/i, '').toLowerCase();
  return /^[a-f0-9]{64}$/.test(cleaned) ? cleaned : null;
}

export function normalizeVersionTag(tag: string): string {
  const cleaned = tag.trim().replace(/^v/i, '');
  if (/^\d+$/.test(cleaned)) return `${cleaned}.0.0`;
  if (/^\d+\.\d+$/.test(cleaned)) return `${cleaned}.0`;
  return cleaned;
}

export function detectChannel(tag: string, prerelease: boolean): ReleaseChannel {
  const lower = tag.toLowerCase();
  if (lower.includes('alpha')) return 'alpha';
  if (lower.includes('beta') || lower.includes('rc') || prerelease) return 'beta';
  return 'stable';
}

export function classifyAsset(asset: GitHubAssetApi): {
  platform: PlatformId;
  packageType: PackageType;
  labelTr: string;
  labelEn: string;
} | null {
  const name = asset.name;
  const lower = name.toLowerCase();

  if (isMetaAsset(name)) return null;

  if (lower.endsWith('.apk')) {
    return {
      platform: 'android',
      packageType: 'apk',
      labelTr: `Android APK (${name})`,
      labelEn: `Android APK (${name})`,
    };
  }

  if (lower.endsWith('.bin')) {
    return {
      platform: 'esp32',
      packageType: 'firmware',
      labelTr: `ESP32 Firmware (${name})`,
      labelEn: `ESP32 Firmware (${name})`,
    };
  }

  if (lower.endsWith('.exe') || lower.endsWith('.msi')) {
    const isInstaller =
      lower.includes('setup') || lower.includes('installer') || lower.endsWith('.msi');
    return {
      platform: 'windows',
      packageType: isInstaller ? 'installer' : 'portable',
      labelTr: isInstaller ? 'Windows Kurulum (.exe)' : 'Windows Taşınabilir (.exe)',
      labelEn: isInstaller ? 'Windows Installer (.exe)' : 'Windows Portable (.exe)',
    };
  }

  if (lower.endsWith('.zip')) {
    if (lower.includes('extension') || lower.includes('chrome') || lower.includes('browser')) {
      return {
        platform: 'windows',
        packageType: 'extension',
        labelTr: 'Tarayıcı Eklentisi (.zip)',
        labelEn: 'Browser Extension (.zip)',
      };
    }
    return {
      platform: 'windows',
      packageType: 'portable',
      labelTr: 'Windows Arşiv / Taşınabilir (.zip)',
      labelEn: 'Windows Archive / Portable (.zip)',
    };
  }

  return null;
}

export function extractAssetVersion(fileName: string, fallbackTag: string): string {
  const withoutExt = fileName.replace(/\.(exe|msi|apk|zip|bin)$/i, '');
  const match = withoutExt.match(
    /v?(\d+\.\d+(?:\.\d+)?(?:-(?:alpha|beta|rc|preview|dev)[a-z0-9.]*)?)/i
  );
  if (match?.[1]) {
    return normalizeVersionTag(match[1]);
  }
  return normalizeVersionTag(fallbackTag);
}

export function inferCategory(repo: GitHubRepoApi): Category {
  const haystack = [
    repo.name,
    repo.description ?? '',
    ...(repo.topics ?? []),
  ]
    .join(' ')
    .toLowerCase();

  if (haystack.includes('clawd')) return 'clawd';
  if (
    haystack.includes('game') ||
    haystack.includes('oyun') ||
    haystack.includes('godot') ||
    haystack.includes('unreal') ||
    haystack.includes('rally')
  ) {
    return 'games';
  }
  if (
    haystack.includes('ai ') ||
    haystack.includes('yapay zek') ||
    haystack.includes('llm') ||
    haystack.includes('mcp') ||
    haystack.includes('claude') ||
    haystack.includes('gemini')
  ) {
    return 'ai';
  }
  return 'apps';
}

export function parseChangelogBullets(body: string | null): string[] {
  if (!body) return [];
  return body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- ') || line.startsWith('* '))
    .map((line) => line.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').trim())
    .filter((line) => line.length > 0)
    .slice(0, 6);
}

function normalizeIdentityKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function stripRepoReleaseSuffix(repoName: string): string {
  return repoName.replace(/[-_.]?(releases|release|binaries|dist)$/i, '').trim();
}

export function formatDiscoveredAppName(repoName: string): string {
  const stripped = stripRepoReleaseSuffix(repoName);
  return stripped.length > 0 ? stripped : repoName;
}

export function buildPlatformsFromRelease(
  repo: GitHubRepoApi,
  release: GitHubReleaseApi,
  existingPlatforms?: PlatformRelease[]
): PlatformRelease[] {
  const grouped = new Map<PlatformId, { downloads: DownloadSource[]; versions: string[] }>();

  for (const asset of release.assets ?? []) {
    const info = classifyAsset(asset);
    if (!info) continue;

    const bucket = grouped.get(info.platform) ?? { downloads: [], versions: [] };
    bucket.downloads.push({
      id: `${repo.name.toLowerCase()}-${asset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      label: { tr: info.labelTr, en: info.labelEn },
      packageType: info.packageType,
      fileName: asset.name,
      url: asset.browser_download_url,
      sizeBytes: asset.size,
      sha256: extractSha256(asset.digest),
      official: true,
    });
    bucket.versions.push(extractAssetVersion(asset.name, release.tag_name));
    grouped.set(info.platform, bucket);
  }

  const bullets = parseChangelogBullets(release.body);
  const channel = detectChannel(release.tag_name, release.prerelease);
  const platforms: PlatformRelease[] = [];

  const preferredOrder: Record<PackageType, number> = {
    installer: 0,
    portable: 1,
    apk: 2,
    firmware: 3,
    archive: 4,
    extension: 5,
  };

  for (const [platformId, bucket] of grouped.entries()) {
    bucket.downloads.sort((a, b) => {
      const orderDiff = preferredOrder[a.packageType] - preferredOrder[b.packageType];
      if (orderDiff !== 0) return orderDiff;
      const verA = a.fileName ? extractAssetVersion(a.fileName, release.tag_name) : null;
      const verB = b.fileName ? extractAssetVersion(b.fileName, release.tag_name) : null;
      const verDiff = compareVersions(verB, verA);
      if (verDiff !== null && verDiff !== 0) return verDiff;
      return (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0);
    });
    const existing = existingPlatforms?.find((p) => p.platform === platformId);
    const primaryDownload = bucket.downloads[0];
    const primarySize = primaryDownload?.sizeBytes ?? null;
    const version = primaryDownload?.fileName
      ? extractAssetVersion(primaryDownload.fileName, release.tag_name)
      : normalizeVersionTag(release.tag_name);

    platforms.push({
      platform: platformId,
      version,
      channel,
      sizeBytes: primarySize,
      publishedAt: release.published_at,
      releaseUrl: release.html_url,
      changelog:
        bullets.length > 0
          ? { tr: bullets, en: existing?.changelog.en.length ? existing.changelog.en : bullets }
          : existing?.changelog ?? { tr: [], en: [] },
      requirements: existing?.requirements ?? null,
      windowsDetection: existing?.windowsDetection ?? null,
      androidPackageName: existing?.androidPackageName ?? null,
      downloads: bucket.downloads,
    });
  }

  return platforms;
}

export function mergeGitHubPublicReleases(
  baseCatalog: CatalogDocument,
  discovered: Array<{ repo: GitHubRepoApi; release: GitHubReleaseApi }>,
  syncedAt: string
): { catalog: CatalogDocument; discoveredCount: number; updatedCount: number } {
  const itemsByRepo = new Map<string, CatalogItem>();
  const itemsByKey = new Map<string, CatalogItem>();

  const registerItem = (item: CatalogItem) => {
    if (item.githubRepo) {
      itemsByRepo.set(item.githubRepo.toLowerCase(), item);
      const repoPart = item.githubRepo.split('/').pop() ?? item.githubRepo;
      itemsByKey.set(normalizeIdentityKey(repoPart), item);
      const strippedRepoPart = stripRepoReleaseSuffix(repoPart);
      if (strippedRepoPart) {
        itemsByKey.set(normalizeIdentityKey(strippedRepoPart), item);
      }
    }
    itemsByKey.set(normalizeIdentityKey(item.id), item);
    itemsByKey.set(normalizeIdentityKey(item.name), item);
  };

  const mergedItems: CatalogItem[] = baseCatalog.items.map((item) => {
    const copy = structuredClone(item);
    registerItem(copy);
    return copy;
  });

  let updatedCount = 0;
  let discoveredCount = 0;

  for (const { repo, release } of discovered) {
    if (repo.private || repo.fork || repo.archived || release.draft) {
      continue;
    }

    const repoKey = repo.full_name.toLowerCase();
    const repoNameKey = normalizeIdentityKey(repo.name);
    const strippedNameKey = normalizeIdentityKey(stripRepoReleaseSuffix(repo.name));
    const existing =
      itemsByRepo.get(repoKey) ??
      itemsByKey.get(repoNameKey) ??
      (strippedNameKey ? itemsByKey.get(strippedNameKey) : undefined);

    if (existing) {
      if (!existing.githubRepo) {
        existing.githubRepo = repo.full_name;
      }
      if (!existing.repoUrl) {
        existing.repoUrl = repo.html_url;
      }
      const livePlatforms = buildPlatformsFromRelease(repo, release, existing.platforms);
      if (livePlatforms.length > 0) {
        const liveById = new Map(livePlatforms.map((p) => [p.platform, p]));
        const nextPlatforms: PlatformRelease[] = [];
        for (const p of existing.platforms) {
          const replacement = liveById.get(p.platform);
          if (replacement) {
            nextPlatforms.push(replacement);
            liveById.delete(p.platform);
          } else {
            nextPlatforms.push(p);
          }
        }
        for (const extra of liveById.values()) {
          nextPlatforms.push(extra);
        }
        existing.platforms = nextPlatforms;
        updatedCount += 1;
      }
      registerItem(existing);
      continue;
    }

    const livePlatforms = buildPlatformsFromRelease(repo, release);
    if (livePlatforms.length === 0) {
      continue;
    }

    const displayName = formatDiscoveredAppName(repo.name);
    const desc =
      repo.description?.trim() ||
      `${displayName} — GitHub Releases üzerinden otomatik algılanan herkese açık yayın.`;

    const newItem: CatalogItem = {
      id: displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      name: displayName,
      category: inferCategory(repo),
      summary: { tr: desc, en: desc },
      description: { tr: desc, en: desc },
      languages: ['tr', 'en'],
      repoUrl: repo.html_url,
      githubRepo: repo.full_name,
      iconUrl: `https://raw.githubusercontent.com/${repo.full_name}/${repo.default_branch ?? 'main'}/docs/images/logo.png`,
      screenshots: [],
      platforms: livePlatforms,
    };

    mergedItems.push(newItem);
    registerItem(newItem);
    discoveredCount += 1;
  }

  return {
    catalog: {
      schemaVersion: baseCatalog.schemaVersion,
      generatedAt: syncedAt,
      items: mergedItems,
    },
    discoveredCount,
    updatedCount,
  };
}

export async function fetchLiveGitHubCatalog(
  baseCatalog: CatalogDocument,
  owner: string = DEFAULT_GITHUB_OWNER,
  fetchImpl: typeof fetch = fetch
): Promise<GitHubSyncResult> {
  const syncedAt = new Date().toISOString();

  try {
    const reposRes = await fetchImpl(
      `https://api.github.com/users/${encodeURIComponent(owner)}/repos?type=owner&per_page=100&sort=updated`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
        },
      }
    );

    if (!reposRes.ok) {
      throw new Error(`GitHub API HTTP ${reposRes.status}`);
    }

    const repos = (await reposRes.json()) as GitHubRepoApi[];
    const publicRepos = repos.filter(
      (r) => !r.private && !r.fork && !r.archived && r.name.toLowerCase() !== 'bykyo-launcher'
    );

    const releaseResults = await Promise.all(
      publicRepos.map(async (repo) => {
        try {
          const relRes = await fetchImpl(
            `https://api.github.com/repos/${repo.full_name}/releases/latest`,
            {
              headers: {
                Accept: 'application/vnd.github+json',
              },
            }
          );
          if (relRes.ok) {
            const release = (await relRes.json()) as GitHubReleaseApi;
            return { repo, release };
          }
          if (relRes.status === 404) {
            const listRes = await fetchImpl(
              `https://api.github.com/repos/${repo.full_name}/releases?per_page=1`,
              {
                headers: {
                  Accept: 'application/vnd.github+json',
                },
              }
            );
            if (!listRes.ok) return null;
            const list = (await listRes.json()) as GitHubReleaseApi[];
            const first = list.find((r) => !r.draft);
            return first ? { repo, release: first } : null;
          }
          return null;
        } catch {
          return null;
        }
      })
    );

    const discovered = releaseResults.filter(
      (entry): entry is { repo: GitHubRepoApi; release: GitHubReleaseApi } => entry !== null
    );

    const merged = mergeGitHubPublicReleases(baseCatalog, discovered, syncedAt);
    return {
      catalog: merged.catalog,
      source: 'github_live',
      syncedAt,
      discoveredCount: merged.discoveredCount,
      updatedCount: merged.updatedCount,
    };
  } catch (err) {
    return {
      catalog: baseCatalog,
      source: 'bundled',
      syncedAt,
      discoveredCount: 0,
      updatedCount: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
