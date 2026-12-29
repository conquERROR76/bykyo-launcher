import type { CatalogItem, DevicePlatform, InstalledAppRecord } from '@shared/types';

export interface DownloadOutcome {
  appId: string;
  verifiedSha256: string;
  installedPath: string;
}

export interface DownloadProgressEvent {
  appId: string;
  stage: 'downloading' | 'verifying' | 'installing' | 'done';
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
}

interface BykyoAndroidBridge {
  getInstalledApps(rulesJson: string): string;
  launchApp(packageName: string): boolean;
  openExternalUrl(url: string): boolean;
  downloadAndInstallApk(
    requestId: string,
    appId: string,
    fileName: string,
    url: string,
    expectedSha256: string
  ): void;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
    BykyoAndroid?: BykyoAndroidBridge;
    __bykyoAndroidCallback?: (requestId: string, payloadJson: string) => void;
    __bykyoDownloadProgress?: (payloadJson: string) => void;
    __bykyoHandleBack?: () => boolean;
  }
}

const pendingAndroidCallbacks = new Map<
  string,
  { resolve: (value: DownloadOutcome) => void; reject: (err: Error) => void }
>();

const progressListeners = new Set<(ev: DownloadProgressEvent) => void>();

if (typeof window !== 'undefined') {
  window.__bykyoAndroidCallback = (requestId: string, payloadJson: string) => {
    const handler = pendingAndroidCallbacks.get(requestId);
    if (!handler) return;
    pendingAndroidCallbacks.delete(requestId);
    try {
      const data = JSON.parse(payloadJson) as {
        ok: boolean;
        appId: string;
        verifiedSha256?: string;
        installedPath?: string;
        error?: string;
      };
      if (data.ok) {
        handler.resolve({
          appId: data.appId,
          verifiedSha256: data.verifiedSha256 ?? '',
          installedPath: data.installedPath ?? '',
        });
      } else {
        handler.reject(new Error(data.error ?? 'Android APK install failed.'));
      }
    } catch (err) {
      handler.reject(err instanceof Error ? err : new Error(String(err)));
    }
  };

  window.__bykyoDownloadProgress = (payloadJson: string) => {
    try {
      const parsed = JSON.parse(payloadJson) as DownloadProgressEvent;
      for (const listener of progressListeners) {
        listener(parsed);
      }
    } catch {
      // Ignore malformed progress payload
    }
  };
}

export function subscribeDownloadProgress(
  listener: (ev: DownloadProgressEvent) => void
): () => void {
  progressListeners.add(listener);

  let unlistenTauri: (() => void) | null = null;
  let disposed = false;

  if (isTauriRuntime() && !isAndroidNativeRuntime()) {
    void import('@tauri-apps/api/event')
      .then(({ listen }) =>
        listen<DownloadProgressEvent>('download-progress', (event) => {
          if (!disposed) {
            listener(event.payload);
          }
        })
      )
      .then((unlisten) => {
        if (disposed) {
          unlisten();
        } else {
          unlistenTauri = unlisten;
        }
      })
      .catch(() => {
        // Ignore if event plugin unavailable
      });
  }

  return () => {
    disposed = true;
    progressListeners.delete(listener);
    if (unlistenTauri) {
      unlistenTauri();
    }
  };
}

export function isAndroidNativeRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.BykyoAndroid !== 'undefined';
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__ !== 'undefined';
}

export function isNativeRuntime(): boolean {
  return isTauriRuntime() || isAndroidNativeRuntime();
}

export function detectDefaultDevicePlatform(): DevicePlatform {
  if (isAndroidNativeRuntime()) return 'android';
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android') || ua.includes('mobile')) {
    return 'android';
  }
  return 'windows';
}

export async function scanInstalledApps(
  items: CatalogItem[]
): Promise<InstalledAppRecord[]> {
  if (isAndroidNativeRuntime()) {
    const androidRules = items
      .map((item) => {
        const android = item.platforms.find((p) => p.platform === 'android');
        if (!android?.androidPackageName) return null;
        return {
          appId: item.id,
          packageName: android.androidPackageName,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    try {
      const raw = window.BykyoAndroid!.getInstalledApps(JSON.stringify(androidRules));
      return JSON.parse(raw) as InstalledAppRecord[];
    } catch {
      return [];
    }
  }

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
  if (isAndroidNativeRuntime()) {
    const isApk =
      params.fileName.toLowerCase().endsWith('.apk') ||
      params.url.toLowerCase().endsWith('.apk');
    if (!isApk) {
      window.BykyoAndroid!.openExternalUrl(params.url);
      return {
        appId: params.appId,
        verifiedSha256: params.expectedSha256 ?? '',
        installedPath: params.url,
      };
    }

    return new Promise<DownloadOutcome>((resolve, reject) => {
      const requestId = `apk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      pendingAndroidCallbacks.set(requestId, { resolve, reject });
      window.BykyoAndroid!.downloadAndInstallApk(
        requestId,
        params.appId,
        params.fileName,
        params.url,
        params.expectedSha256 ?? ''
      );
    });
  }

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
  if (isAndroidNativeRuntime()) {
    const launched = window.BykyoAndroid!.launchApp(executablePath);
    if (!launched) {
      throw new Error(`Could not launch Android package: ${executablePath}`);
    }
    return;
  }

  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('launch_installed_app', { executablePath });
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isAndroidNativeRuntime()) {
    window.BykyoAndroid!.openExternalUrl(url);
    return;
  }
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_external_url', { url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
