import React from 'react';
import { X, Smartphone, WifiOff, Download, Sparkles, CheckCircle2 } from 'lucide-react';

interface OfflineGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInstall?: () => void;
  isInstallable?: boolean;
}

export const OfflineGuideModal: React.FC<OfflineGuideModalProps> = ({
  isOpen,
  onClose,
  onInstall,
  isInstallable,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-neutral-900 border border-neutral-800 text-neutral-100 p-6 shadow-2xl">
        <button
          onClick={onClose}
          aria-label="Close guide"
          className="absolute top-4 right-4 p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">How to Install & Use Offline</h2>
            <p className="text-xs text-neutral-400">PocketCode Mobile Guide</p>
          </div>
        </div>

        {isInstallable && (
          <div className="mb-6 p-4 rounded-xl bg-sky-950/40 border border-sky-500/30 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sky-300 font-semibold text-sm">
              <Download className="w-4 h-4" />
              One-Tap Installation Available
            </div>
            <p className="text-xs text-sky-200/80">
              Install PocketCode directly to your home screen now.
            </p>
            <button
              onClick={() => {
                if (onInstall) onInstall();
                onClose();
              }}
              className="mt-2 w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-neutral-950 font-bold text-sm shadow-md transition"
            >
              Install App Now
            </button>
          </div>
        )}

        <div className="space-y-4 text-xs text-neutral-300">
          <div className="p-3.5 rounded-xl bg-neutral-800/70 border border-neutral-700/50">
            <div className="font-semibold text-neutral-100 flex items-center gap-2 mb-1.5 text-sm">
              <span className="w-5 h-5 rounded-full bg-neutral-700 flex items-center justify-center text-xs text-sky-400">1</span>
              On Android (Chrome / Brave)
            </div>
            <p className="leading-relaxed text-neutral-300 pl-7">
              Tap the browser menu <strong className="text-white">(⋮)</strong> and tap <strong className="text-sky-300">"Install app"</strong> or <strong className="text-sky-300">"Add to Home Screen"</strong>. PocketCode will install as a standalone full-screen app.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-800/70 border border-neutral-700/50">
            <div className="font-semibold text-neutral-100 flex items-center gap-2 mb-1.5 text-sm">
              <span className="w-5 h-5 rounded-full bg-neutral-700 flex items-center justify-center text-xs text-sky-400">2</span>
              On iPhone / iPad (Safari)
            </div>
            <p className="leading-relaxed text-neutral-300 pl-7">
              Tap the <strong className="text-white">Share</strong> button (box with upward arrow) at the bottom toolbar, scroll down and tap <strong className="text-sky-300">"Add to Home Screen"</strong>.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-800/70 border border-neutral-700/50">
            <div className="font-semibold text-neutral-100 flex items-center gap-2 mb-1.5 text-sm">
              <span className="w-5 h-5 rounded-full bg-neutral-700 flex items-center justify-center text-xs text-emerald-400">
                <WifiOff className="w-3.5 h-3.5" />
              </span>
              100% Airplane Mode Verified
            </div>
            <p className="leading-relaxed text-neutral-300 pl-7">
              Once loaded or installed, you can turn on <strong>Airplane Mode</strong>. The app, CodeMirror engine, Emmet parser, smart autocomplete dictionaries, and the live preview iframe run completely on your local device without sending any data over the internet.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-neutral-800/70 border border-neutral-700/50">
            <div className="font-semibold text-neutral-100 flex items-center gap-2 mb-1.5 text-sm">
              <span className="w-5 h-5 rounded-full bg-neutral-700 flex items-center justify-center text-xs text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              Smart Autocomplete & Emmet
            </div>
            <ul className="list-disc pl-11 space-y-1 text-neutral-300">
              <li>Type <code className="text-sky-300">ul&gt;li*3</code> or <code className="text-sky-300">div.card</code> and tap the suggestion chip.</li>
              <li>Type <code className="text-sky-300">&lt;/</code> to instantly close the current open tag.</li>
              <li>Use the quick accessory bar above your keyboard for instant symbol access.</li>
            </ul>
          </div>
        </div>

        <button
          onClick={onClose}
          className="mt-6 w-full py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-sm transition"
        >
          Got it
        </button>
      </div>
    </div>
  );
};
