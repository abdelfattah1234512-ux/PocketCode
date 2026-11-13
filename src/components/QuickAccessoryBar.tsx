import React, { useState, useEffect } from 'react';
import {
  Undo2,
  Redo2,
  MessageSquareCode,
  ArrowRightToLine,
  ArrowLeftToLine,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Hash,
  WifiOff,
  CheckCircle2,
  Download,
  RefreshCw,
  X,
} from 'lucide-react';
import { UILanguage } from '../types/editor';
import { AutocompleteSuggestion } from '../utils/autocompleteEngine';
import { useContextualValues } from '../utils/editorStores';
import { t } from '../utils/i18n';
import {
  subscribePwaUpdates,
  dismissOfflineReadyNotice,
  dismissPwaUpdateBanner,
  PwaUpdateState,
} from '../utils/pwaRegistration';

interface QuickAccessoryBarProps {
  showBar: boolean;
  hasEditableFile: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onInsertText: (text: string, cursorOffsetDelta?: number) => void;
  onApplyContextualValue?: (suggestion: AutocompleteSuggestion, replaceLength: number) => void;
  onTab: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleComment: () => void;
  onIndent: () => void;
  onOutdent: () => void;
  onTriggerAutocomplete: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  language?: UILanguage;
  isDark: boolean;
  // Unified top PWA status / install / update controls
  isInstallable: boolean;
  isInstalled: boolean;
  onInstallPwa: () => void;
}

export const QuickAccessoryBar: React.FC<QuickAccessoryBarProps> = ({
  showBar,
  hasEditableFile,
  isCollapsed,
  onToggleCollapse,
  onInsertText,
  onApplyContextualValue,
  onTab,
  onUndo,
  onRedo,
  onToggleComment,
  onIndent,
  onOutdent,
  onTriggerAutocomplete,
  canUndo = true,
  canRedo = true,
  language = 'en',
  isDark,
  isInstallable,
  isInstalled,
  onInstallPwa,
}) => {
  const contextualValues = useContextualValues();
  const isAr = language === 'ar';
  const [showRawSymbols, setShowRawSymbols] = useState(false);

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

  const hasContextualValues = Boolean(
    contextualValues && contextualValues.isValuePosition && contextualValues.values.length > 0
  );

  useEffect(() => {
    if (!hasContextualValues) {
      setShowRawSymbols(false);
    }
  }, [hasContextualValues]);

  const showInstallBanner = isInstallable && !isInstalled && !dismissInstall;
  const hasPwaNotice = !isOnline || pwaState.offlineReady || pwaState.needRefresh || showInstallBanner;

  const quickKeys = [
    { label: '<', insert: '<' },
    { label: '>', insert: '>' },
    { label: '/', insert: '/' },
    { label: '{', insert: '{}', delta: -1 },
    { label: '}', insert: '}' },
    { label: '(', insert: '()', delta: -1 },
    { label: ')', insert: ')' },
    { label: '[', insert: '[]', delta: -1 },
    { label: ']', insert: ']' },
    { label: '"', insert: '""', delta: -1 },
    { label: "'", insert: "''", delta: -1 },
    { label: '=', insert: '=' },
    { label: ';', insert: ';' },
    { label: ':', insert: ':' },
    { label: '!', insert: '!' },
    { label: '$', insert: '$' },
    { label: '.', insert: '.' },
    { label: '#', insert: '#' },
    { label: '-', insert: '-' },
  ];

  const triggerHaptic = () => {
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore
      }
    }
  };

  const handleKeyClick = (insert: string, delta?: number) => {
    triggerHaptic();
    onInsertText(insert, delta);
  };

  const handleContextualClick = (suggestion: AutocompleteSuggestion) => {
    triggerHaptic();
    if (onApplyContextualValue && contextualValues) {
      onApplyContextualValue(suggestion, contextualValues.replaceLength);
    } else {
      onInsertText(suggestion.label);
    }
  };

  const renderPwaBadges = () => {
    if (!hasPwaNotice) return null;
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        {!isOnline && (
          <div
            className={`h-8 px-2 rounded-lg border flex items-center gap-1.5 text-[11px] font-semibold shrink-0 ${
              isDark
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-amber-50 border-amber-300 text-amber-800'
            }`}
            title={t(language, 'offlineModeBadge')}
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t(language, 'offlineShort')}</span>
          </div>
        )}

        {pwaState.offlineReady && (
          <div
            role="status"
            className={`h-8 px-2 rounded-lg border flex items-center gap-1.5 text-[11px] font-semibold shrink-0 ${
              isDark
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-emerald-50 border-emerald-300 text-emerald-800'
            }`}
          >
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
          <div role="status" className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-semibold text-emerald-400 hidden sm:inline">
              {t(language, 'updateReady')}
            </span>
            <button
              type="button"
              onClick={() => pwaState.updateServiceWorker?.(true)}
              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1 transition shrink-0"
              title={t(language, 'updateReady')}
            >
              <RefreshCw className="w-3 h-3 shrink-0" />
              <span>{t(language, 'reloadUpdate')}</span>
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

        {showInstallBanner && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onInstallPwa}
              className="h-8 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] flex items-center gap-1 transition shrink-0"
              title={t(language, 'installAppTitle')}
            >
              <Download className="w-3 h-3 shrink-0" />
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

  // If the accessory bar setting is off or no text file is open, only show compact PWA banner if needed
  if (!showBar || !hasEditableFile) {
    if (!hasPwaNotice) return null;
    return (
      <div
        className={`px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 z-20 ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-sky-50 border-sky-200 text-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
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
              <span className="font-semibold text-emerald-500">{t(language, 'updateReady')}</span>
              <button
                type="button"
                onClick={() => pwaState.updateServiceWorker?.(true)}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1 transition"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{t(language, 'reloadUpdate')}</span>
              </button>
              <button
                type="button"
                onClick={dismissPwaUpdateBanner}
                aria-label={t(language, 'dismiss')}
                className="p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
        {showInstallBanner && (
          <div className="flex items-center gap-1.5 ms-auto">
            <button
              type="button"
              onClick={onInstallPwa}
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
  }

  if (isCollapsed) {
    return (
      <div
        data-testid="top-accessory-bar"
        className={`min-h-[34px] px-2.5 py-1 flex items-center justify-between gap-2 border-b select-none shrink-0 z-20 ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-300'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {renderPwaBadges()}
          <span className="text-[11px] font-mono text-slate-500 truncate">
            {isAr ? 'شريط الاختصارات والاقتراحات مطوي' : 'Quick Keys & Suggestions Collapsed'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onTriggerAutocomplete}
            className={`h-7 px-2 rounded-md text-[11px] font-medium flex items-center gap-1 ${
              isDark ? 'bg-sky-500/20 text-sky-300 hover:bg-sky-500/30' : 'bg-sky-100 text-sky-800 hover:bg-sky-200'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>{isAr ? 'اقتراحات' : 'Suggest'}</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onToggleCollapse}
            className={`h-7 px-2 rounded-md flex items-center gap-1 text-[11px] font-medium ${
              isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
            }`}
            aria-label="Expand top shortcuts bar"
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span>{isAr ? 'إظهار' : 'Show Bar'}</span>
          </button>
        </div>
      </div>
    );
  }

  const showingContextualZone = Boolean(hasContextualValues && !showRawSymbols && contextualValues);

  return (
    <div
      data-testid="top-accessory-bar"
      dir="ltr"
      className={`min-h-[46px] px-2 py-1 flex items-center gap-1.5 overflow-x-auto md:overflow-visible no-scrollbar border-b select-none touch-manipulation shrink-0 z-20 ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-300'
      }`}
    >
      {/* Zone 1 (Start): Status Pill + Quick Editing Controls */}
      <div className="flex items-center gap-1 shrink-0">
        {renderPwaBadges()}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggleCollapse}
          className={`min-w-[36px] h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
            isDark
              ? 'bg-neutral-800/90 border-neutral-700 text-sky-400 hover:text-white hover:bg-neutral-700 active:scale-95'
              : 'bg-white border-neutral-300 text-sky-600 hover:text-black hover:bg-neutral-100 active:scale-95'
          }`}
          title={isAr ? 'طي الشريط العلوي' : 'Collapse top shortcuts bar'}
          aria-label="Collapse top shortcuts bar"
        >
          <ChevronUp className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onTriggerAutocomplete}
          className={`min-w-[38px] h-9 px-2 rounded-lg flex items-center justify-center gap-1 shrink-0 border text-xs font-semibold transition ${
            isDark
              ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/30'
              : 'bg-cyan-100 border-cyan-300 text-cyan-800 hover:bg-cyan-200'
          }`}
          title="Trigger Autocomplete (Ctrl+Space)"
          aria-label="Trigger autocomplete suggestions"
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onUndo}
          disabled={!canUndo}
          className={`min-w-[36px] h-9 rounded-lg flex items-center justify-center shrink-0 border transition disabled:opacity-30 ${
            isDark
              ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
          }`}
          title="Undo"
          aria-label="Undo edit"
        >
          <Undo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onRedo}
          disabled={!canRedo}
          className={`min-w-[36px] h-9 rounded-lg flex items-center justify-center shrink-0 border transition disabled:opacity-30 ${
            isDark
              ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
          }`}
          title="Redo"
          aria-label="Redo edit"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onTab}
          className={`min-w-[48px] h-9 px-2.5 rounded-lg flex items-center justify-center shrink-0 border font-mono text-xs font-bold transition ${
            isDark
              ? 'bg-sky-500/20 border-sky-500/40 text-sky-300 hover:bg-sky-500/30 active:bg-sky-500/40'
              : 'bg-sky-100 border-sky-300 text-sky-800 hover:bg-sky-200 active:bg-sky-300'
          }`}
          title="Tab / Accept Suggestion / Next Tab Stop"
          aria-label="Tab / Next placeholder"
        >
          Tab ⇥
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggleComment}
          className={`min-w-[36px] h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
            isDark
              ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
          }`}
          title="Toggle Comment"
          aria-label="Toggle comment"
        >
          <MessageSquareCode className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onOutdent}
          className={`min-w-[36px] h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
            isDark
              ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
          }`}
          title="Outdent"
          aria-label="Outdent line"
        >
          <ArrowLeftToLine className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onIndent}
          className={`min-w-[36px] h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
            isDark
              ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
          }`}
          title="Indent"
          aria-label="Indent line"
        >
          <ArrowRightToLine className="w-4 h-4" />
        </button>
      </div>

      {/* Zone 2 (Extended Area Across Top): Contextual Value Suggestions & Symbol Strip */}
      <div
        data-testid="top-suggestions-strip"
        role="region"
        aria-label={
          showingContextualZone
            ? isAr
              ? 'القيم المتوافقة المقترحة'
              : 'Compatible value suggestions'
            : isAr
            ? 'شريط الرموز والاقتراحات'
            : 'Quick symbols and suggestions bar'
        }
        className={`flex items-center gap-1 shrink-0 md:shrink md:flex-1 md:min-w-0 md:overflow-x-auto no-scrollbar rounded-xl px-1.5 py-0.5 border transition-colors ${
          showingContextualZone
            ? isDark
              ? 'bg-amber-500/10 border-amber-400/40'
              : 'bg-amber-50 border-amber-300'
            : isDark
            ? 'bg-slate-950/60 border-slate-800'
            : 'bg-slate-200/60 border-slate-300/80'
        }`}
      >
        {showingContextualZone && contextualValues ? (
          <>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowRawSymbols(true)}
              className={`min-w-[36px] h-8 px-2 rounded-lg flex items-center justify-center gap-1 shrink-0 border font-mono text-xs font-semibold transition ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700'
                  : 'bg-white border-slate-300 text-slate-700 hover:text-black hover:bg-slate-200'
              }`}
              title={isAr ? 'إظهار الرموز' : 'Show symbol keys'}
              aria-label={isAr ? 'إظهار الرموز' : 'Show symbol keys'}
            >
              <Hash className="w-3.5 h-3.5" />
            </button>

            {contextualValues.contextLabel && (
              <span
                className={`h-8 px-2.5 rounded-lg flex items-center shrink-0 border font-mono text-[11px] font-bold ${
                  isDark
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                    : 'bg-amber-100 border-amber-300 text-amber-900'
                }`}
              >
                {contextualValues.contextLabel}:
              </span>
            )}

            {contextualValues.values.map((val) => (
              <button
                key={val.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleContextualClick(val)}
                title={val.detail || val.label}
                aria-label={`Insert value ${val.label}`}
                className={`min-w-[40px] h-8 px-2.5 rounded-lg flex items-center justify-center gap-1.5 shrink-0 border font-mono text-xs font-semibold transition active:scale-95 ${
                  isDark
                    ? 'bg-slate-800 border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/25 hover:text-white'
                    : 'bg-white border-sky-300 text-sky-900 hover:bg-sky-50 shadow-2xs'
                }`}
              >
                {val.type === 'color' && val.colorValue && (
                  <span
                    className="w-3 h-3 rounded-sm border border-black/20 dark:border-white/30 shrink-0"
                    style={{ backgroundColor: val.colorValue }}
                    aria-hidden="true"
                  />
                )}
                <span>{val.label}</span>
              </button>
            ))}
          </>
        ) : (
          <>
            {hasContextualValues && showRawSymbols && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowRawSymbols(false)}
                className={`h-8 px-2.5 rounded-lg flex items-center justify-center gap-1 shrink-0 border font-mono text-xs font-bold transition ${
                  isDark
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200 hover:bg-amber-500/30'
                    : 'bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200'
                }`}
                title={isAr ? 'إظهار القيم المقترحة' : 'Show compatible values'}
                aria-label={isAr ? 'إظهار القيم المقترحة' : 'Show compatible values'}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{contextualValues?.contextLabel || (isAr ? 'القيم' : 'Values')}</span>
              </button>
            )}

            {quickKeys.map((item) => (
              <button
                key={item.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleKeyClick(item.insert, item.delta)}
                className={`min-w-[36px] h-8 px-2 rounded-lg flex items-center justify-center shrink-0 border font-mono text-sm font-semibold transition active:scale-95 ${
                  isDark
                    ? 'bg-neutral-800/90 border-neutral-700 text-neutral-200 hover:bg-neutral-700 hover:text-white'
                    : 'bg-white border-neutral-200 text-neutral-800 hover:bg-neutral-100 hover:text-black shadow-2xs'
                }`}
                aria-label={`Insert ${item.label}`}
              >
                {item.label}
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
};
