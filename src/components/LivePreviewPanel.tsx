import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  RotateCw,
  Terminal,
  Maximize2,
  X,
  ExternalLink,
  Smartphone,
  Tablet,
  Monitor,
  Play,
  Pause,
  ChevronRight,
  Trash2,
  Share2,
} from 'lucide-react';
import { ProjectFile, UILanguage } from '../types/editor';
import {
  buildVirtualPreviewDocument,
  getHtmlEntryFiles,
  resolveHtmlNavigationTarget,
} from '../utils/previewRewriter';
import { t } from '../utils/i18n';

interface LivePreviewPanelProps {
  projectId: string;
  files: ProjectFile[];
  entryHtmlPath?: string;
  onChangeEntryHtml?: (path: string) => void;
  onOpenFullPreview: () => void;
  onOpenLiveChrome: () => void;
  onShareHtml?: () => void;
  onClose: () => void;
  language: UILanguage;
  isDark: boolean;
}

interface ConsoleEntry {
  id: string;
  type: 'log' | 'error' | 'warn' | 'eval-input' | 'eval-result';
  text: string;
  time: string;
  location?: string;
}

type ViewportPreset = 'responsive' | 'phone' | 'tablet' | 'desktop';

const PRESET_DIMS: Record<Exclude<ViewportPreset, 'responsive'>, { w: number; h: number }> = {
  phone: { w: 375, h: 667 },
  tablet: { w: 768, h: 1024 },
  desktop: { w: 1280, h: 800 },
};

export const LivePreviewPanel: React.FC<LivePreviewPanelProps> = ({
  files,
  entryHtmlPath,
  onChangeEntryHtml,
  onOpenFullPreview,
  onOpenLiveChrome,
  onShareHtml,
  onClose,
  language,
  isDark,
}) => {
  const htmlEntries = useMemo(() => getHtmlEntryFiles(files), [files]);
  const [internalEntry, setInternalEntry] = useState<string>('index.html');
  const activeEntry = entryHtmlPath || internalEntry;
  const setActiveEntry = (path: string) => {
    setInternalEntry(path);
    onChangeEntryHtml?.(path);
  };

  const [autoReload, setAutoReload] = useState(true);
  const [preset, setPreset] = useState<ViewportPreset>('responsive');
  const [rotated, setRotated] = useState(false);

  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [showConsole, setShowConsole] = useState(false);
  const [replInput, setReplInput] = useState('');
  const [replHistory, setReplHistory] = useState<string[]>([]);
  const [replHistoryIdx, setReplHistoryIdx] = useState(-1);

  const [reloadKey, setReloadKey] = useState(0);
  const [debouncedFiles, setDebouncedFiles] = useState(files);
  const [renderedSrcDoc, setRenderedSrcDoc] = useState<string>('');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const bridgeTokenRef = useRef<string>(
    `pc-${Math.random().toString(36).slice(2)}-${Date.now()}`
  );
  const filesRef = useRef(files);
  filesRef.current = files;
  const activeEntryRef = useRef(activeEntry);
  activeEntryRef.current = activeEntry;

  // Ensure activeEntry stays valid when files switch
  useEffect(() => {
    if (htmlEntries.length > 0) {
      const exists = htmlEntries.some((f) => (f.path || f.name) === activeEntry);
      if (!exists) {
        setActiveEntry(htmlEntries[0].path || htmlEntries[0].name);
      }
    }
  }, [htmlEntries, activeEntry]);

  // Debounced auto-reload
  useEffect(() => {
    if (!autoReload) return;
    const timer = setTimeout(() => {
      setDebouncedFiles(files);
    }, 320);
    return () => clearTimeout(timer);
  }, [files, autoReload]);

  const forceReload = () => {
    setDebouncedFiles(files);
    setLogs([]);
    setReloadKey((k) => k + 1);
  };

  // Build virtual document
  useEffect(() => {
    let isCancelled = false;
    async function build() {
      const result = await buildVirtualPreviewDocument({
        files: debouncedFiles,
        entryHtmlPath: activeEntry,
        bridgeToken: bridgeTokenRef.current,
        includeBridge: true,
      });
      if (!isCancelled) {
        setRenderedSrcDoc(result.html);
      }
    }
    build();
    return () => {
      isCancelled = true;
    };
  }, [debouncedFiles, activeEntry, reloadKey]);

  const formatTime = () => {
    const now = new Date();
    return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
  };

  // Authenticated postMessage listener
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const win = iframeRef.current?.contentWindow;
      if (!win || event.source !== win) return;
      const data = event.data;
      if (!data || data.token !== bridgeTokenRef.current) return;

      if (data.type === 'POCKETCODE_PREVIEW_LOG') {
        const loc = data.line
          ? `${data.source || activeEntryRef.current}:${data.line}${data.column ? `:${data.column}` : ''}`
          : undefined;
        setLogs((prev) => [
          ...prev.slice(-99),
          {
            id: `${Date.now()}-${Math.random()}`,
            type: data.level || 'log',
            text: data.message || '',
            time: formatTime(),
            location: loc,
          },
        ]);
      } else if (data.type === 'POCKETCODE_PREVIEW_CLEAR') {
        setLogs([]);
      } else if (data.type === 'POCKETCODE_PREVIEW_NAVIGATE') {
        const target = resolveHtmlNavigationTarget(
          filesRef.current,
          data.href,
          data.fromPath || activeEntryRef.current
        );
        if (target) {
          setActiveEntry(target.path || target.name);
        } else {
          setLogs((prev) => [
            ...prev.slice(-99),
            {
              id: `${Date.now()}-${Math.random()}`,
              type: 'warn',
              text: `Link target "${data.href}" was not found in this project.`,
              time: formatTime(),
            },
          ]);
        }
      } else if (data.type === 'POCKETCODE_EVAL_RESULT') {
        setLogs((prev) => [
          ...prev.slice(-99),
          {
            id: `${Date.now()}-${Math.random()}`,
            type: data.isError ? 'error' : 'eval-result',
            text: data.result ?? 'undefined',
            time: formatTime(),
          },
        ]);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleRunRepl = (e: React.FormEvent) => {
    e.preventDefault();
    const code = replInput.trim();
    if (!code) return;
    setReplHistory((prev) => [code, ...prev.slice(0, 30)]);
    setReplHistoryIdx(-1);
    setReplInput('');
    setLogs((prev) => [
      ...prev.slice(-99),
      {
        id: `${Date.now()}-${Math.random()}`,
        type: 'eval-input',
        text: `> ${code}`,
        time: formatTime(),
      },
    ]);
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'POCKETCODE_EVAL',
        token: bridgeTokenRef.current,
        id: `${Date.now()}`,
        code,
      },
      '*'
    );
  };

  const errorBadgeCount = logs.filter((l) => l.type === 'error').length;

  const frameStyle = useMemo(() => {
    if (preset === 'responsive') return { width: '100%', height: '100%' };
    const dims = PRESET_DIMS[preset];
    const w = rotated ? dims.h : dims.w;
    const h = rotated ? dims.w : dims.h;
    return {
      width: `${w}px`,
      height: `${h}px`,
      maxWidth: '100%',
      maxHeight: '100%',
    };
  }, [preset, rotated]);

  return (
    <aside
      className={`fixed inset-x-0 bottom-0 top-12 z-30 w-full sm:start-auto sm:w-96 md:static md:inset-auto md:z-10 md:w-96 lg:w-[430px] shrink-0 border-s flex flex-col select-none overflow-hidden ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-300'
      }`}
    >
      {/* Top Toolbar */}
      <div
        className={`h-10 px-2 flex items-center justify-between border-b shrink-0 gap-1 ${
          isDark
            ? 'bg-slate-900/95 border-slate-800 text-slate-200'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
          {htmlEntries.length > 0 ? (
            <select
              value={activeEntry}
              onChange={(e) => setActiveEntry(e.target.value)}
              aria-label="Preview entry HTML file"
              dir="ltr"
              className={`min-w-0 max-w-[110px] h-7 px-1.5 rounded-md border text-[11px] font-mono outline-none truncate ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-200'
                  : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              {htmlEntries.map((f) => {
                const p = f.path || f.name;
                return (
                  <option key={f.id} value={p}>
                    {p}
                  </option>
                );
              })}
            </select>
          ) : (
            <span className="font-semibold text-xs px-1 truncate">{t(language, 'preview')}</span>
          )}

          <button
            type="button"
            onClick={() => setAutoReload((v) => !v)}
            title={autoReload ? 'Live auto-reload ON' : 'Live auto-reload PAUSED'}
            aria-label={autoReload ? 'Pause auto-reload' : 'Resume auto-reload'}
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition ${
              autoReload
                ? isDark
                  ? 'text-emerald-400 bg-emerald-500/15'
                  : 'text-emerald-700 bg-emerald-100'
                : isDark
                ? 'text-slate-400 hover:bg-slate-800'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            {autoReload ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowConsole(!showConsole)}
            className={`h-7 px-2 rounded-md text-[11px] font-mono flex items-center gap-1 transition ${
              showConsole
                ? 'bg-sky-600 text-white'
                : isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
            }`}
            title={t(language, 'console')}
          >
            <Terminal className="w-3 h-3" />
            <span className="hidden lg:inline">{t(language, 'console')}</span>
            {(logs.length > 0 || errorBadgeCount > 0) && (
              <span
                className={`px-1 rounded font-bold text-[9px] ${
                  errorBadgeCount > 0
                    ? 'bg-rose-500 text-white'
                    : 'bg-sky-400 text-slate-950'
                }`}
              >
                {logs.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={forceReload}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
            }`}
            title={t(language, 'reload')}
            aria-label={t(language, 'reload')}
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenLiveChrome}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark
                ? 'text-emerald-400 hover:text-emerald-300 hover:bg-slate-800'
                : 'text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50'
            }`}
            title={t(language, 'openLiveChromeTitle')}
            aria-label={t(language, 'openInChrome')}
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          {onShareHtml && (
            <button
              type="button"
              onClick={onShareHtml}
              className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
                isDark
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
              title={t(language, 'shareStandalone')}
              aria-label={t(language, 'shareStandalone')}
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenFullPreview}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
            }`}
            title={t(language, 'full')}
            aria-label={t(language, 'full')}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
            }`}
            title={t(language, 'close')}
            aria-label={t(language, 'close')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Device Presets Bar */}
      <div
        className={`h-8 px-2 flex items-center justify-between border-b text-[11px] shrink-0 ${
          isDark
            ? 'bg-slate-950/50 border-slate-800 text-slate-400'
            : 'bg-slate-50 border-slate-200 text-slate-600'
        }`}
      >
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'responsive', label: language === 'ar' ? 'تلقائي' : 'Fit', icon: null },
              { id: 'phone', label: language === 'ar' ? 'هاتف' : 'Phone', icon: Smartphone },
              { id: 'tablet', label: language === 'ar' ? 'تابلت' : 'Tablet', icon: Tablet },
              { id: 'desktop', label: language === 'ar' ? 'شاشة' : 'Desktop', icon: Monitor },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={`px-2 py-0.5 rounded flex items-center gap-1 transition ${
                preset === id
                  ? isDark
                    ? 'bg-sky-500/20 text-sky-300 font-semibold'
                    : 'bg-sky-100 text-sky-900 font-semibold'
                  : isDark
                  ? 'hover:bg-slate-800/70'
                  : 'hover:bg-slate-200/70'
              }`}
            >
              {Icon && <Icon className="w-3 h-3" />}
              <span>{label}</span>
            </button>
          ))}
        </div>

        {preset !== 'responsive' && (
          <button
            type="button"
            onClick={() => setRotated((r) => !r)}
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
              isDark ? 'hover:bg-slate-800/70' : 'hover:bg-slate-200'
            }`}
            title="Rotate viewport"
          >
            {rotated ? 'Landscape' : 'Portrait'} ↻
          </button>
        )}
      </div>

      {/* Main Iframe + Console Container */}
      <div
        className={`flex-1 relative overflow-auto flex items-center justify-center ${
          isDark ? 'bg-slate-950/60' : 'bg-slate-200/70'
        }`}
      >
        <div
          style={frameStyle}
          className={`bg-white overflow-hidden transition-all duration-150 ${
            preset === 'responsive'
              ? 'w-full h-full'
              : 'shadow-2xl border border-slate-700/40 rounded-lg'
          }`}
        >
          <iframe
            key={reloadKey}
            ref={iframeRef}
            srcDoc={renderedSrcDoc}
            title="PocketCode Live Preview"
            sandbox="allow-scripts allow-modals"
            className="w-full h-full border-0 bg-white"
          />
        </div>

        {/* Interactive Console & REPL Drawer */}
        {showConsole && (
          <div
            dir="ltr"
            className="absolute bottom-0 left-0 right-0 h-52 bg-slate-950/95 border-t border-slate-800 text-white flex flex-col shadow-xl z-20 backdrop-blur-md"
          >
            <div className="flex items-center justify-between px-2.5 py-1 bg-slate-900 border-b border-slate-800 text-[11px]">
              <span className="font-mono text-slate-300 flex items-center gap-1">
                <Terminal className="w-3 h-3 text-sky-400" />
                Console & REPL
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  className="text-slate-400 hover:text-white text-[10px] px-1.5 py-0.5 rounded hover:bg-slate-800 flex items-center gap-1"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowConsole(false)}
                  aria-label="Close console"
                  title="Close console"
                  className="text-slate-400 hover:text-white p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-1.5 font-mono text-[11px] space-y-1 select-text">
              {logs.length === 0 ? (
                <div className="text-slate-500 italic p-1 text-[10px]">
                  No console output yet. Call <code>console.log()</code> or run JS below.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start justify-between gap-2 py-0.5 px-1.5 rounded ${
                      log.type === 'error'
                        ? 'text-rose-400 bg-rose-950/40'
                        : log.type === 'warn'
                        ? 'text-amber-300 bg-amber-950/40'
                        : log.type === 'eval-input'
                        ? 'text-sky-300 bg-sky-950/30'
                        : log.type === 'eval-result'
                        ? 'text-emerald-300'
                        : 'text-slate-200'
                    }`}
                  >
                    <div className="flex items-start gap-1.5 min-w-0">
                      <span className="text-[9px] text-slate-500 shrink-0 mt-0.5">
                        {log.time}
                      </span>
                      <span className="break-all whitespace-pre-wrap">{log.text}</span>
                    </div>
                    {log.location && (
                      <span className="text-[9px] text-slate-400 shrink-0 font-mono">
                        {log.location}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Interactive REPL Input */}
            <form
              onSubmit={handleRunRepl}
              className="flex items-center gap-1.5 px-2 py-1.5 border-t border-slate-800 bg-slate-900/90"
            >
              <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <input
                type="text"
                value={replInput}
                onChange={(e) => setReplInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' && replHistory.length > 0) {
                    e.preventDefault();
                    const nextIdx = Math.min(replHistoryIdx + 1, replHistory.length - 1);
                    setReplHistoryIdx(nextIdx);
                    setReplInput(replHistory[nextIdx]);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (replHistoryIdx <= 0) {
                      setReplHistoryIdx(-1);
                      setReplInput('');
                    } else {
                      const nextIdx = replHistoryIdx - 1;
                      setReplHistoryIdx(nextIdx);
                      setReplInput(replHistory[nextIdx]);
                    }
                  }
                }}
                placeholder="Evaluate JS in preview (Enter to run)..."
                aria-label="Preview console JavaScript input"
                className="flex-1 bg-transparent font-mono text-xs text-white placeholder-slate-500 outline-none"
              />
            </form>
          </div>
        )}
      </div>
    </aside>
  );
};
