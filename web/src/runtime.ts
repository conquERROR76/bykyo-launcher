import type { CatalogItem, DevicePlatform, InstalledAppRecord } from '@shared/types';

export interface DownloadOutcome {
  appId: string;
  verifiedSha256: string;
  installedPath: string;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__ !== 'undefined';
}

export function detectDefaultDevicePlatform(): DevicePlatform {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android') || ua.includes('mobile')) {
    return 'android';
  }
  return 'windows';
}

export async function scanInstalledWindowsApps(
  items: CatalogItem[]
): Promise<InstalledAppRecord[]> {
  if (!isTauriRuntime()) {
    return [];
  }

  const { invoke } = await import('@tauri-apps/api/core');
  const rules = items
    .map((item) => {
      const win = item.platforms.find((p) => p.platform === 'windows');
      if (!win?.windowsDetection) return null;
      return {
        appId: item.id,
        executableNames: win.windowsDetection.executableNames,
        registryDisplayNames: win.windowsDetection.registryDisplayNames,
        installFolderNames: win.windowsDetection.installFolderNames,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  return invoke<InstalledAppRecord[]>('detect_installed_apps', { rules });
}

export async function downloadAndVerify(params: {
  appId: string;
  version: string | null;
  fileName: string;
  url: string;
  expectedSha256: string | null;
  saveToDesktop?: boolean;
}): Promise<DownloadOutcome> {
  if (!isTauriRuntime()) {
    window.open(params.url, '_blank', 'noopener,noreferrer');
    return {
      appId: params.appId,
      verifiedSha256: params.expectedSha256 ?? '',
      installedPath: params.url,
    };
  }

  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<DownloadOutcome>('download_and_verify_package', {
    req: {
      appId: params.appId,
      version: params.version,
      fileName: params.fileName,
      url: params.url,
      expectedSha256: params.expectedSha256,
      saveToDesktop: Boolean(params.saveToDesktop),
    },
  });
}

export async function launchApp(executablePath: string): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('launch_installed_app', { executablePath });
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_external_url', { url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
