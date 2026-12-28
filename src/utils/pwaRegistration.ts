import { useState, useEffect, useCallback } from 'react';
import { UILanguage, detectLanguageFromName } from '../types/editor';

export interface PwaUpdateState {
  offlineReady: boolean;
  needRefresh: boolean;
  updateServiceWorker: ((reloadPage?: boolean) => Promise<void>) | null;
}

type PwaListener = (state: PwaUpdateState) => void;

const listeners = new Set<PwaListener>();
let currentState: PwaUpdateState = {
  offlineReady: false,
  needRefresh: false,
  updateServiceWorker: null,
};

function emit() {
  for (const l of listeners) l(currentState);
}

export function subscribePwaUpdates(listener: PwaListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => listeners.delete(listener);
}

const OFFLINE_READY_SEEN_KEY = 'pocketcode_offline_ready_seen';
let offlineReadyTimer: ReturnType<typeof setTimeout> | null = null;

export function dismissOfflineReadyNotice(): void {
  if (offlineReadyTimer) {
    clearTimeout(offlineReadyTimer);
    offlineReadyTimer = null;
  }
  currentState = { ...currentState, offlineReady: false };
  emit();
}

export function dismissPwaUpdateBanner(): void {
  currentState = { ...currentState, needRefresh: false };
  emit();
}

/**
 * Unregisters any previously installed service worker scoped to /__preview__/
 * or backed by the legacy /preview-sw-handler.js script.
 */
export async function unregisterLegacyPreviewServiceWorkers(): Promise<number> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return 0;

  let unregistered = 0;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    for (const reg of regs) {
      let isLegacyPreview = false;
      try {
        const scopePath = new URL(reg.scope).pathname;
        if (scopePath.startsWith('/__preview__')) {
          isLegacyPreview = true;
        }
      } catch {
        if (reg.scope.includes('/__preview__/')) {
          isLegacyPreview = true;
        }
      }

      if (!isLegacyPreview) {
        const scriptUrls = [
          reg.active?.scriptURL,
          reg.waiting?.scriptURL,
          reg.installing?.scriptURL,
        ].filter((u): u is string => Boolean(u));
        if (scriptUrls.some((url) => url.includes('preview-sw-handler.js'))) {
          isLegacyPreview = true;
        }
      }

      if (isLegacyPreview) {
        try {
          const ok = await reg.unregister();
          if (ok) unregistered += 1;
        } catch {
          // Ignore unregister failure for an individual registration
        }
      }
    }
  } catch {
    // Ignore if getRegistrations is unsupported or blocked
  }
  return unregistered;
}

export async function initPwaRegistration(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  // Always clean up legacy /__preview__/ workers, in both dev and production
  void unregisterLegacyPreviewServiceWorkers();

  try {
    const { registerSW } = await import('virtual:pwa-register');
    const rawUpdateFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        currentState = {
          ...currentState,
          needRefresh: true,
          updateServiceWorker: wrappedUpdateFn,
        };
        emit();
      },
      onOfflineReady() {
        let alreadySeen = false;
        try {
          alreadySeen = localStorage.getItem(OFFLINE_READY_SEEN_KEY) === '1';
          if (!alreadySeen) {
            localStorage.setItem(OFFLINE_READY_SEEN_KEY, '1');
          }
        } catch {
          // Ignore storage errors
        }
        if (!alreadySeen) {
          currentState = {
            ...currentState,
            offlineReady: true,
            updateServiceWorker: wrappedUpdateFn,
          };
          emit();
          if (offlineReadyTimer) clearTimeout(offlineReadyTimer);
          offlineReadyTimer = setTimeout(() => {
            offlineReadyTimer = null;
            currentState = { ...currentState, offlineReady: false };
            emit();
          }, 10000);
        }
      },
    });

    const wrappedUpdateFn = async (reloadPage = true) => {
      let reloaded = false;
      const onControllerChange = () => {
        if (reloadPage && !reloaded) {
          reloaded = true;
          window.location.reload();
        }
      };
      if (reloadPage && navigator.serviceWorker) {
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, {
          once: true,
        });
      }
      await rawUpdateFn(reloadPage);
    };

    currentState = { ...currentState, updateServiceWorker: wrappedUpdateFn };
  } catch {
    // Dev mode without virtual:pwa-register active — nothing else to register
  }
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true
    );
  });

  const isIOS =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream;

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return choice.outcome === 'accepted';
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt) && !isInstalled,
    isInstalled,
    isIOS,
    install,
  };
}

export interface LaunchedDiskFile {
  name: string;
  content?: string;
  blob?: Blob;
  kind: 'text' | 'image';
  language: ReturnType<typeof detectLanguageFromName>;
}

/**
 * Registers OS File Handler API (window.launchQueue) so files opened with PocketCode
 * load straight into the editor.
 */
export function registerFileLaunchConsumer(onFiles: (files: LaunchedDiskFile[]) => void): void {
  if (typeof window === 'undefined') return;
  const launchQueue = (window as any).launchQueue;
  if (!launchQueue || typeof launchQueue.setConsumer !== 'function') return;

  launchQueue.setConsumer(async (launchParams: any) => {
    if (!launchParams?.files || launchParams.files.length === 0) return;
    const loaded: LaunchedDiskFile[] = [];

    for (const handle of launchParams.files) {
      try {
        const file: File = await handle.getFile();
        const isImg = file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.svg');
        if (isImg) {
          loaded.push({
            name: file.name,
            blob: file,
            kind: 'image',
            language: 'html',
          });
        } else {
          loaded.push({
            name: file.name,
            content: await file.text(),
            kind: 'text',
            language: detectLanguageFromName(file.name),
          });
        }
      } catch {
        // Skip unreadable handle
      }
    }

    if (loaded.length > 0) {
      onFiles(loaded);
    }
  });
}

export function getOnlineStatusMessage(isOnline: boolean, lang: UILanguage): string {
  if (isOnline) return '';
  return lang === 'ar'
    ? 'وضع بدون إنترنت — التغييرات محفوظة محلياً'
    : 'Offline mode — all edits saved on device';
}
