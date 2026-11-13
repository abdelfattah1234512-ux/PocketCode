import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  X,
  RotateCw,
  Terminal,
  Smartphone,
  Tablet,
  Monitor,
  Maximize2,
  ExternalLink,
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

interface PreviewDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  files: ProjectFile[];
  entryHtmlPath?: string;
  onChangeEntryHtml?: (path: string) => void;
  onOpenLiveChrome: () => void;
  onShareHtml?: () => void;
  language: UILanguage;
}

interface ConsoleEntry {
  id: string;
  type: 'log' | 'error' | 'warn' | 'eval-input' | 'eval-result';
  text: string;
  time: string;
  location?: string;
}

type ViewportPreset = 'full' | 'phone' | 'tablet' | 'desktop';

const PRESET_DIMS: Record<Exclude<ViewportPreset, 'full'>, { w: number; h: number }> = {
  phone: { w: 375, h: 667 },
  tablet: { w: 768, h: 1024 },
  desktop: { w: 1280, h: 800 },
};

export const PreviewDrawer: React.FC<PreviewDrawerProps> = ({
  isOpen,
  onClose,
  files,
  entryHtmlPath,
  onChangeEntryHtml,
  onOpenLiveChrome,
  onShareHtml,
  language,
}) => {
  const htmlEntries = useMemo(() => getHtmlEntryFiles(files), [files]);
  const [internalEntry, setInternalEntry] = useState('index.html');
  const activeEntry = entryHtmlPath || internalEntry;
  const setActiveEntry = (path: string) => {
    setInternalEntry(path);
    onChangeEntryHtml?.(path);
  };

  const [preset, setPreset] = useState<ViewportPreset>('full');
  const [rotated, setRotated] = useState(false);

  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [showConsole, setShowConsole] = useState(false);
  const [replInput, setReplInput] = useState('');
  const [replHistory, setReplHistory] = useState<string[]>([]);
  const [replHistoryIdx, setReplHistoryIdx] = useState(-1);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [renderedSrcDoc, setRenderedSrcDoc] = useState<string>('');
  const bridgeTokenRef = useRef<string>(
    `pc-full-${Math.random().toString(36).slice(2)}-${Date.now()}`
  );
  const filesRef = useRef(files);
  filesRef.current = files;
  const activeEntryRef = useRef(activeEntry);
  activeEntryRef.current = activeEntry;

  useEffect(() => {
    if (htmlEntries.length > 0) {
      const exists = htmlEntries.some((f) => (f.path || f.name) === activeEntry);
      if (!exists) {
        setActiveEntry(htmlEntries[0].path || htmlEntries[0].name);
      }
    }
  }, [htmlEntries, activeEntry]);

  useEffect(() => {
    if (!isOpen) return;
    let isCancelled = false;
    async function build() {
      const result = await buildVirtualPreviewDocument({
        files,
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
  }, [files, isOpen, activeEntry, reloadKey]);

  const formatTime = () => {
    const now = new Date();
    return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
  };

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

  if (!isOpen) return null;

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

  const frameStyle = (() => {
    if (preset === 'full') return { width: '100%', height: '100%' };
    const dims = PRESET_DIMS[preset];
    const w = rotated ? dims.h : dims.w;
    const h = rotated ? dims.w : dims.h;
    return {
      width: `${w}px`,
      height: `${h}px`,
      maxWidth: '100%',
      maxHeight: '100%',
    };
  })();

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white animate-in slide-in-from-bottom duration-200">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-2">
          {htmlEntries.length > 0 && (
            <select
              value={activeEntry}
              onChange={(e) => setActiveEntry(e.target.value)}
              aria-label="Entry HTML file"
              dir="ltr"
              className="h-8 px-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200 font-mono outline-none"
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
          )}

          {/* Device Presets */}
          <div className="flex items-center gap-1 bg-slate-800/80 p-1 rounded-lg border border-slate-700/70">
            {(
              [
                { id: 'full', label: t(language, 'full'), icon: Maximize2 },
                { id: 'phone', label: language === 'ar' ? 'هاتف' : 'Phone', icon: Smartphone },
                { id: 'tablet', label: language === 'ar' ? 'تابلت' : 'Tablet', icon: Tablet },
                { id: 'desktop', label: language === 'ar' ? 'شاشة' : 'Desktop', icon: Monitor },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPreset(id)}
                className={`px-2 py-1 rounded text-xs flex items-center gap-1 transition ${
                  preset === id ? 'bg-sky-600 text-white font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
            {preset !== 'full' && (
              <button
                type="button"
                onClick={() => setRotated((r) => !r)}
                className="px-2 py-1 rounded text-[11px] font-mono text-sky-300 hover:bg-slate-700"
                title="Rotate orientation"
              >
                {rotated ? 'L' : 'P'} ↻
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowConsole(!showConsole)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition ${
              showConsole ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>{t(language, 'console')}</span>
            {logs.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-sky-400 text-slate-950 text-[10px] font-bold">
                {logs.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenLiveChrome}
            className="p-2 rounded-lg text-emerald-300 hover:text-white hover:bg-slate-800 transition"
            title={t(language, 'openLiveChromeTitle')}
            aria-label={t(language, 'openInChrome')}
          >
            <ExternalLink className="w-4 h-4" />
          </button>
          {onShareHtml && (
            <button
              type="button"
              onClick={onShareHtml}
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
              title={t(language, 'shareStandalone')}
              aria-label={t(language, 'shareStandalone')}
            >
              <Share2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setLogs([]);
              setReloadKey((k) => k + 1);
            }}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
            title={t(language, 'reload')}
            aria-label={t(language, 'reload')}
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
            aria-label={t(language, 'close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Preview Container */}
      <div className="flex-1 relative flex items-center justify-center bg-slate-900/50 p-0 sm:p-4 overflow-auto">
        <div
          style={frameStyle}
          className={`bg-white transition-all duration-200 overflow-hidden shadow-2xl flex flex-col ${
            preset === 'full' ? 'w-full h-full rounded-none' : 'sm:rounded-2xl sm:border sm:border-slate-700'
          }`}
        >
          <iframe
            key={reloadKey}
            ref={iframeRef}
            srcDoc={renderedSrcDoc}
            title="PocketCode Sandbox Preview"
            sandbox="allow-scripts allow-modals"
            className="w-full h-full border-0 bg-white"
          />
        </div>

        {/* Console & REPL Drawer */}
        {showConsole && (
          <div className="absolute bottom-0 left-0 right-0 h-56 bg-neutral-900/95 border-t border-neutral-700 backdrop-blur-md flex flex-col shadow-2xl z-20">
            <div className="flex items-center justify-between px-3 py-1.5 bg-neutral-800/80 border-b border-neutral-700/60 text-xs">
              <span className="font-mono text-neutral-300 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-sky-400" />
                Preview Console & REPL
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  className="text-neutral-400 hover:text-white text-[11px] flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowConsole(false)}
                  className="p-0.5 text-neutral-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 font-mono text-xs space-y-1 select-text">
              {logs.length === 0 ? (
                <div className="text-neutral-500 italic p-2">
                  No console messages yet. Use <code className="text-sky-400">console.log(...)</code> or evaluate JavaScript below.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start justify-between gap-2 py-0.5 px-1.5 rounded ${
                      log.type === 'error'
                        ? 'text-rose-400 bg-rose-950/30'
                        : log.type === 'warn'
                        ? 'text-amber-300 bg-amber-950/30'
                        : log.type === 'eval-input'
                        ? 'text-sky-300 bg-sky-950/30'
                        : log.type === 'eval-result'
                        ? 'text-emerald-300'
                        : 'text-neutral-200'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="text-[10px] text-neutral-500 shrink-0">{log.time}</span>
                      <span className="break-all whitespace-pre-wrap">{log.text}</span>
                    </div>
                    {log.location && (
                      <span className="text-[10px] text-neutral-400 shrink-0 font-mono">
                        {log.location}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={handleRunRepl}
              className="flex items-center gap-2 px-3 py-2 border-t border-neutral-800 bg-neutral-950/80"
            >
              <ChevronRight className="w-4 h-4 text-sky-400 shrink-0" />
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
                placeholder="Run JavaScript expression inside preview..."
                aria-label="Full preview console JavaScript input"
                className="flex-1 bg-transparent font-mono text-xs text-white placeholder-neutral-500 outline-none"
              />
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
