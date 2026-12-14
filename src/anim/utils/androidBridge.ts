// @ts-nocheck
/**
 * AnimStudio Native Android System Bridge & Hardware Accelerator
 * Connects the web animation studio directly to Android OS native capabilities.
 */

declare global {
  interface Window {
    AndroidBridge?: {
      showToast?: (message: string) => void;
      vibrate?: (milliseconds: number) => void;
      saveVideoToGallery?: (base64Data: string, mimeTypeOrFileName: string, fileName?: string) => void;
      shareText?: (text: string, title: string) => void;
      saveMediaToGallery?: (base64Data: string, fileName: string) => void;
      setSystemBarColors?: (statusBarColor: string, navBarColor: string) => void;
    };
    onNetworkReconnected?: () => void;
    onNetworkDisconnected?: () => void;
    wakeLockSentinel?: any;
  }
}

export function isAndroidNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.AndroidBridge !== undefined ||
    navigator.userAgent.includes('AnimStudio') ||
    navigator.userAgent.includes('AndroidBridge')
  );
}

export function nativeHaptic(durationMs: number = 20): void {
  try {
    if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.vibrate === 'function') {
      window.AndroidBridge.vibrate(durationMs);
      return;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Ignore unsupported haptic calls
  }
}

export function nativeToast(message: string): void {
  try {
    if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.showToast === 'function') {
      window.AndroidBridge.showToast(message);
      return;
    }
  } catch {
    // Ignore fallback
  }
}

export async function nativeShare(text: string, title: string = 'AnimStudio Animation'): Promise<boolean> {
  try {
    if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.shareText === 'function') {
      window.AndroidBridge.shareText(text, title);
      return true;
    }
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      await navigator.share({ title, text, url: window.location.href });
      return true;
    }
  } catch {
    // Share cancelled
  }
  return false;
}

export async function nativeSaveToGallery(base64Data: string, fileName: string): Promise<boolean> {
  try {
    if (typeof window !== 'undefined' && window.AndroidBridge) {
      if (typeof window.AndroidBridge.saveVideoToGallery === 'function') {
        window.AndroidBridge.saveVideoToGallery(base64Data, 'video/webm', fileName);
        return true;
      }
      if (typeof window.AndroidBridge.saveMediaToGallery === 'function') {
        window.AndroidBridge.saveMediaToGallery(base64Data, fileName);
        return true;
      }
    }
  } catch (err) {
    console.error('Native gallery export error:', err);
  }
  return false;
}

export async function requestScreenWakeLock(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      const lock = await (navigator as any).wakeLock.request('screen');
      window.wakeLockSentinel = lock;
      return true;
    }
  } catch {
    // Unsupported
  }
  return false;
}

export function releaseScreenWakeLock(): void {
  try {
    if (window.wakeLockSentinel && typeof window.wakeLockSentinel.release === 'function') {
      window.wakeLockSentinel.release();
      window.wakeLockSentinel = null;
    }
  } catch {
    // Ignore
  }
}

export function getPerformanceProfile() {
  const concurrency = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  const memory = typeof (navigator as any) !== 'undefined' && (navigator as any).deviceMemory ? (navigator as any).deviceMemory * 1024 : 4096;
  return {
    isLowEnd: concurrency <= 2 || memory < 2048,
    concurrency,
    memoryLimitMB: memory,
    hardwareAccelerated: true,
  };
}
