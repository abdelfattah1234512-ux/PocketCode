import React, { useEffect, useState } from 'react';
import { WifiOff, CheckCircle2, Download, RefreshCw, X } from 'lucide-react';
import { UILanguage } from '../types/editor';
import { t } from '../utils/i18n';
import {
  subscribePwaUpdates,
  dismissOfflineReadyNotice,
  dismissPwaUpdateBanner,
  PwaUpdateState,
} from '../utils/pwaRegistration';

interface PWAStatusBannerProps {
  language: UILanguage;
  isDark: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  onInstall: () => void;
}

export const PWAStatusBanner: React.FC<PWAStatusBannerProps> = ({
  language,
  isDark,
  isInstallable,
  isInstalled,
  onInstall,
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pwaState, setPwaState] = useState<PwaUpdateState>({
    offlineReady: false,
    needRefresh: false,
    updateServiceWorker: null,
  });
  const [dismissInstall, setDismissInstall] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const unsub = subscribePwaUpdates(setPwaState);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      unsub();
    };
  }, []);

  const showInstallBanner = isInstallable && !isInstalled && !dismissInstall;
  if (isOnline && !pwaState.offlineReady && !pwaState.needRefresh && !showInstallBanner) return null;

  return (
    <div
      className={`px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 ${
        isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-sky-50 border-sky-200 text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center gap-3">
        {!isOnline && (
          <div className="flex items-center gap-1.5 text-amber-500 font-medium">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>{t(language, 'offlineModeBadge')}</span>
          </div>
        )}

        {pwaState.offlineReady && (
          <div role="status" className="flex items-center gap-1.5 text-emerald-500 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t(language, 'offlineReady')}</span>
            <button
              type="button"
              onClick={dismissOfflineReadyNotice}
              aria-label={t(language, 'dismiss')}
              className="p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {pwaState.needRefresh && (
          <div role="status" className="flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="font-semibold">{t(language, 'updateReady')}</span>
            <button
              type="button"
              onClick={() => pwaState.updateServiceWorker?.(true)}
              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition"
            >
              {t(language, 'reloadUpdate')}
            </button>
            <button
              type="button"
              onClick={dismissPwaUpdateBanner}
              aria-label={t(language, 'dismiss')}
              className="p-1 opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {showInstallBanner && (
        <div className="flex items-center gap-1.5 ms-auto">
          <button
            type="button"
            onClick={onInstall}
            className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] flex items-center gap-1 transition"
          >
            <Download className="w-3 h-3" />
            <span>{t(language, 'installApp')}</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissInstall(true)}
            aria-label={t(language, 'dismiss')}
            className="p-1 opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
