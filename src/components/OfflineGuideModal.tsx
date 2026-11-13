import React from 'react';
import { X, Smartphone, WifiOff, Download, Sparkles } from 'lucide-react';
import { UILanguage } from '../types/editor';
import { t } from '../utils/i18n';

interface OfflineGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInstall?: () => void;
  isInstallable?: boolean;
  isIOS?: boolean;
  language: UILanguage;
  isDark: boolean;
}

export const OfflineGuideModal: React.FC<OfflineGuideModalProps> = ({
  isOpen,
  onClose,
  onInstall,
  isInstallable,
  language,
  isDark,
}) => {
  if (!isOpen) return null;
  const isAr = language === 'ar';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={`relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border p-6 shadow-2xl ${
          isDark
            ? 'bg-slate-900 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t(language, 'close')}
          className={`absolute top-4 end-4 p-2 rounded-xl transition ${
            isDark
              ? 'text-slate-400 hover:text-white hover:bg-slate-800'
              : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-500">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">
              {isAr ? 'التثبيت والعمل بدون إنترنت' : 'How to Install & Use Offline'}
            </h2>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {isAr ? 'دليل PocketCode للأجهزة اللوحية والهواتف' : 'PocketCode Tablet & Mobile Guide'}
            </p>
          </div>
        </div>

        {isInstallable && (
          <div
            className={`mb-6 p-4 rounded-xl border flex flex-col gap-2 ${
              isDark ? 'bg-sky-950/40 border-sky-500/30' : 'bg-sky-50 border-sky-200'
            }`}
          >
            <div className={`flex items-center gap-2 font-semibold text-sm ${isDark ? 'text-sky-300' : 'text-sky-800'}`}>
              <Download className="w-4 h-4" />
              {isAr ? 'تثبيت فوري بضغطة واحدة' : 'One-Tap Installation Available'}
            </div>
            <p className={`text-xs ${isDark ? 'text-sky-200/80' : 'text-sky-700'}`}>
              {isAr
                ? 'ثبّت PocketCode مباشرة كتطبيق مستقل على شاشتك الرئيسية.'
                : 'Install PocketCode directly to your home screen now.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (onInstall) onInstall();
                onClose();
              }}
              className="mt-2 w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm shadow-md transition"
            >
              {t(language, 'installApp')}
            </button>
          </div>
        )}

        <div className={`space-y-4 text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
          <div
            className={`p-3.5 rounded-xl border ${
              isDark ? 'bg-slate-800/70 border-slate-700/50' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="font-semibold flex items-center gap-2 mb-1.5 text-sm">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-xs text-sky-500 ${
                  isDark ? 'bg-slate-700' : 'bg-sky-100'
                }`}
              >
                1
              </span>
              {isAr ? 'على Android (Chrome / Brave)' : 'On Android (Chrome / Brave)'}
            </div>
            <p className="leading-relaxed ps-7">
              {isAr ? (
                <>
                  ثبّت التطبيق من قائمة Chrome <strong>(⋮)</strong> ← <strong>"تثبيت التطبيق"</strong> أو{' '}
                  <strong>"إضافة إلى الشاشة الرئيسية"</strong> أثناء الاتصال بالإنترنت، وافتحه مرة واحدة ليعمل بعدها بدون إنترنت. وعند صدور نسخة جديدة، افتحه مرة واحدة متصلاً بالإنترنت للتحديث.
                </>
              ) : (
                <>
                  Install from Chrome menu <strong>(⋮)</strong> &gt; <strong>"Install app"</strong> (or{' '}
                  <strong>"Add to Home screen"</strong>) while online, open it once, then it works offline. After a new version is published, open it once online to update.
                </>
              )}
            </p>
          </div>

          <div
            className={`p-3.5 rounded-xl border ${
              isDark ? 'bg-slate-800/70 border-slate-700/50' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="font-semibold flex items-center gap-2 mb-1.5 text-sm">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-xs text-sky-500 ${
                  isDark ? 'bg-slate-700' : 'bg-sky-100'
                }`}
              >
                2
              </span>
              {isAr ? 'على iPad / iPhone (Safari)' : 'On iPhone / iPad (Safari)'}
            </div>
            <p className="leading-relaxed ps-7">
              {isAr ? (
                <>
                  اضغط زر <strong>المشاركة (Share)</strong> ثم اختر <strong>"إضافة إلى الشاشة الرئيسية" (Add to Home Screen)</strong>.
                </>
              ) : (
                <>
                  Tap the <strong>Share</strong> button at the toolbar, scroll down and tap{' '}
                  <strong>"Add to Home Screen"</strong>.
                </>
              )}
            </p>
          </div>

          <div
            className={`p-3.5 rounded-xl border ${
              isDark ? 'bg-slate-800/70 border-slate-700/50' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="font-semibold flex items-center gap-2 mb-1.5 text-sm">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-xs text-emerald-500 ${
                  isDark ? 'bg-slate-700' : 'bg-emerald-100'
                }`}
              >
                <WifiOff className="w-3.5 h-3.5" />
              </span>
              {isAr ? 'يعمل 100% في وضع الطيران' : '100% Airplane Mode Verified'}
            </div>
            <p className="leading-relaxed ps-7">
              {isAr
                ? 'كل المشاريع، المحرر، الفحص، الدروس التفاعلية، ورابط المعاينة الحي في Chrome يعملون محلياً من IndexedDB بدون أي اتصال.'
                : 'Projects, CodeMirror, Emmet, autocomplete, Learning Mode, and live Chrome preview run completely locally via IndexedDB and Service Workers.'}
            </p>
          </div>

          <div
            className={`p-3.5 rounded-xl border ${
              isDark ? 'bg-slate-800/70 border-slate-700/50' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="font-semibold flex items-center gap-2 mb-1.5 text-sm">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-xs text-amber-500 ${
                  isDark ? 'bg-slate-700' : 'bg-amber-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              {isAr ? 'الإكمال التلقائي و Emmet وفتح Chrome' : 'Smart Autocomplete, Emmet & Live Chrome'}
            </div>
            <ul className="list-disc ps-11 space-y-1">
              <li>
                {isAr ? (
                  <>اكتب <code dir="ltr" className="text-sky-500">ul&gt;li*3</code> أو <code dir="ltr" className="text-sky-500">div.card</code> واضغط Tab/Enter.</>
                ) : (
                  <>Type <code className="text-sky-500">ul&gt;li*3</code> or <code className="text-sky-500">div.card</code> and press Tab/Enter.</>
                )}
              </li>
              <li>
                {isAr
                  ? 'استخدم زر "فتح رابط حي في Chrome" لعرض موقعك في متصفح خارجي وتحديثه بضغطة Refresh.'
                  : 'Use "Open Live in Chrome" to preview your site in an external tab that refreshes directly from IndexedDB.'}
              </li>
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className={`mt-6 w-full py-3 rounded-xl font-medium text-sm transition ${
            isDark
              ? 'bg-slate-800 hover:bg-slate-700 text-white'
              : 'bg-slate-900 hover:bg-slate-800 text-white'
          }`}
        >
          {t(language, 'done')}
        </button>
      </div>
    </div>
  );
};
