export type Locale = 'tr' | 'en';

export type Category = 'clawd' | 'games' | 'apps' | 'ai';

export type PlatformId = 'windows' | 'android' | 'esp32' | 'web';

export type DevicePlatform = 'windows' | 'android';

export type ReleaseChannel = 'stable' | 'beta' | 'alpha' | 'prototype';

export type PackageType =
  | 'installer'
  | 'portable'
  | 'apk'
  | 'firmware'
  | 'extension'
  | 'archive';

export interface LocalizedText {
  tr: string;
  en: string;
}

export interface LocalizedList {
  tr: string[];
  en: string[];
}

export interface DownloadSource {
  id: string;
  label: LocalizedText;
  packageType: PackageType;
  fileName: string | null;
  url: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  official: boolean;
}

export interface WindowsDetectionRule {
  executableNames: string[];
  registryDisplayNames: string[];
  installFolderNames: string[];
}

export interface PlatformRelease {
  platform: PlatformId;
  version: string | null;
  channel: ReleaseChannel;
  sizeBytes: number | null;
  publishedAt: string | null;
  releaseUrl: string | null;
  changelog: LocalizedList;
  requirements: LocalizedText | null;
  windowsDetection: WindowsDetectionRule | null;
  androidPackageName?: string | null;
  downloads: DownloadSource[];
}

export interface ScreenshotItem {
  url: string;
  caption: LocalizedText;
  platform: PlatformId | 'all';
}

export interface CatalogItem {
  id: string;
  name: string;
  category: Category;
  summary: LocalizedText;
  description: LocalizedText;
  languages: Locale[];
  repoUrl: string | null;
  githubRepo: string | null;
  iconUrl?: string | null;
  screenshots: ScreenshotItem[];
  platforms: PlatformRelease[];
}

export interface CatalogDocument {
  schemaVersion: string;
  generatedAt: string;
  items: CatalogItem[];
}

export interface InstalledAppRecord {
  appId: string;
  platform: DevicePlatform;
  installedVersion: string | null;
  executablePath: string | null;
  installSource: 'managed' | 'registry' | 'filesystem' | 'android_pm';
}

export type AppActionKind =
  | 'open'
  | 'update'
  | 'download'
  | 'missing_link'
  | 'unsupported_platform';

export interface ResolvedAppAction {
  kind: AppActionKind;
  targetPlatform: PlatformRelease | null;
  primaryDownload: DownloadSource | null;
  supportedPlatforms: PlatformId[];
  installedVersion: string | null;
  latestVersion: string | null;
}

export interface CatalogFilters {
  query: string;
  category: Category | 'all';
  platform: PlatformId | 'all';
  language: Locale | 'all';
  channel: ReleaseChannel | 'all';
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}
