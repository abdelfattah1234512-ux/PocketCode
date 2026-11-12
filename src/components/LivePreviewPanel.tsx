import React, { useState, useEffect, useRef } from 'react';
import { RotateCw, Terminal, Maximize2, X, AlertCircle } from 'lucide-react';
import { ProjectFile } from '../types/editor';

import { warmImageDataUrls, rewriteHtmlAssets, rewriteCssUrls } from '../utils/previewRewriter';

interface LivePreviewPanelProps {
  files: ProjectFile[];
  onOpenFullPreview: () => void;
  onClose: () => void;
  isDark: boolean;
}

interface LogMessage {
  id: string;
  type: 'log' | 'error' | 'warn';
  text: string;
  time: string;
}

export const LivePreviewPanel: React.FC<LivePreviewPanelProps> = ({
  files,
  onOpenFullPreview,
  onClose,
  isDark,
}) => {
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [showConsole, setShowConsole] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [debouncedFiles, setDebouncedFiles] = useState(files);
  const [renderedSrcDoc, setRenderedSrcDoc] = useState<string>('');
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Debounce code changes by 300ms so typing isn't interrupted
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedFiles(files);
    }, 300);
    return () => clearTimeout(timer);
  }, [files]);

  // Combine HTML, CSS, JS into a sandboxed offline preview with warm image Data URLs
  useEffect(() => {
    let isCancelled = false;

    async function buildSrcDoc() {
      // Warm up image cache first
      await warmImageDataUrls(debouncedFiles);
      if (isCancelled) return;

      const htmlFile =
        debouncedFiles.find((f) => f.language === 'html' || f.name.endsWith('.html')) ||
        debouncedFiles.find((f) => f.kind === 'text') ||
        debouncedFiles[0];
      const cssFiles = debouncedFiles.filter((f) => f.language === 'css' || f.name.endsWith('.css'));
      const jsFiles = debouncedFiles.filter((f) => f.language === 'js' || f.name.endsWith('.js'));

      let rawHtml = htmlFile && htmlFile.content ? htmlFile.content : '<h1>PocketCode Preview</h1>';
      const htmlPath = htmlFile ? htmlFile.path || htmlFile.name : 'index.html';

      // Rewrite HTML image assets (img src, video poster, link icon, style attributes)
      let baseHtml = rewriteHtmlAssets(rawHtml, htmlPath, debouncedFiles);

      // Injected console bridge to capture console messages
      const consoleBridge = `
        <script>
          (function() {
            const originalLog = console.log;
            const originalError = console.error;
            const originalWarn = console.warn;
            
            function formatArgs(args) {
              return args.map(arg => {
                if (typeof arg === 'object') {
                  try { return JSON.stringify(arg); } catch(e) { return String(arg); }
                }
                return String(arg);
              }).join(' ');
            }

            console.log = function(...args) {
              window.parent.postMessage({ type: 'POCKETCODE_LIVE_LOG', level: 'log', message: formatArgs(args) }, '*');
              originalLog.apply(console, args);
            };
            console.error = function(...args) {
              window.parent.postMessage({ type: 'POCKETCODE_LIVE_LOG', level: 'error', message: formatArgs(args) }, '*');
              originalError.apply(console, args);
            };
            console.warn = function(...args) {
              window.parent.postMessage({ type: 'POCKETCODE_LIVE_LOG', level: 'warn', message: formatArgs(args) }, '*');
              originalWarn.apply(console, args);
            };

            window.addEventListener('error', function(e) {
              window.parent.postMessage({ type: 'POCKETCODE_LIVE_LOG', level: 'error', message: e.message + ' (' + e.filename + ':' + e.lineno + ')' }, '*');
            });
          })();
        </script>
      `;

      // Combine and rewrite CSS url(...) with image Data URLs
      const combinedCss = cssFiles
        .map((f) => {
          const rewritten = rewriteCssUrls(f.content || '', f.path || f.name, debouncedFiles);
          return `/* ${f.name} */\n${rewritten}`;
        })
        .join('\n\n');
      const cssTag = `<style id="pocketcode-live-css">\n${combinedCss}\n</style>`;

      // Combine JS
      const combinedJs = jsFiles.map((f) => `// ${f.name}\n${f.content || ''}`).join('\n\n');
      const jsTag = `<script id="pocketcode-live-js">\n${combinedJs}\n</script>`;

      // Remove local link and script tags to avoid 404s
      for (const cssFile of cssFiles) {
        const linkRegex = new RegExp(
          `<link[^>]+href=["'](?:\\./)?${cssFile.name}["'][^>]*>`,
          'gi'
        );
        baseHtml = baseHtml.replace(linkRegex, '');
      }
      for (const jsFile of jsFiles) {
        const scriptRegex = new RegExp(
          `<script[^>]+src=["'](?:\\./)?${jsFile.name}["'][^>]*>\\s*</script>`,
          'gi'
        );
        baseHtml = baseHtml.replace(scriptRegex, '');
      }

      if (baseHtml.includes('</head>')) {
        baseHtml = baseHtml.replace('</head>', `${consoleBridge}\n${cssTag}\n</head>`);
      } else {
        baseHtml = `${consoleBridge}\n${cssTag}\n${baseHtml}`;
      }

      if (baseHtml.includes('</body>')) {
        baseHtml = baseHtml.replace('</body>', `${jsTag}\n</body>`);
      } else {
        baseHtml = `${baseHtml}\n${jsTag}`;
      }

      setRenderedSrcDoc(baseHtml);
    }

    buildSrcDoc();
    return () => {
      isCancelled = true;
    };
  }, [debouncedFiles]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'POCKETCODE_LIVE_LOG') {
        const now = new Date();
        const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
        setLogs((prev) => [
          ...prev.slice(-49),
          {
            id: Math.random().toString(),
            type: event.data.level || 'log',
            text: event.data.message || '',
            time: timeStr,
          },
        ]);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  return (
    <aside
      className={`w-72 sm:w-80 md:w-96 lg:w-[420px] shrink-0 border-l flex flex-col z-10 transition-all select-none overflow-hidden ${
        isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-100 border-neutral-200'
      }`}
    >
      {/* Live Preview Header */}
      <div
        className={`h-10 px-2.5 flex items-center justify-between border-b shrink-0 ${
          isDark ? 'bg-neutral-900/90 border-neutral-800 text-neutral-200' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-semibold text-xs tracking-tight">Live Preview</span>
        </div>

        <div className="flex items-center gap-1">
          {/* Console Button */}
          <button
            onClick={() => setShowConsole(!showConsole)}
            className={`h-7 px-2 rounded-md text-[11px] font-mono flex items-center gap-1 transition ${
              showConsole
                ? 'bg-sky-600 text-white'
                : isDark
                ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                : 'text-neutral-600 hover:text-black hover:bg-neutral-200'
            }`}
            title="Toggle Console Logs"
          >
            <Terminal className="w-3 h-3" />
            <span>Logs</span>
            {logs.length > 0 && (
              <span className="px-1 rounded bg-sky-400 text-neutral-950 font-bold text-[9px]">
                {logs.length}
              </span>
            )}
          </button>

          {/* Reload Button */}
          <button
            onClick={() => {
              setLogs([]);
              setReloadKey((k) => k + 1);
            }}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark ? 'text-neutral-400 hover:text-white hover:bg-neutral-800' : 'text-neutral-600 hover:text-black hover:bg-neutral-200'
            }`}
            title="Reload Preview"
            aria-label="Reload live preview"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          {/* Fullscreen Modal Button */}
          <button
            onClick={onOpenFullPreview}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark ? 'text-neutral-400 hover:text-white hover:bg-neutral-800' : 'text-neutral-600 hover:text-black hover:bg-neutral-200'
            }`}
            title="Open in Full Screen / Separate Page"
            aria-label="Open preview full screen"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {/* Close / Hide Side Panel Button */}
          <button
            onClick={onClose}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark ? 'text-neutral-400 hover:text-white hover:bg-neutral-800' : 'text-neutral-600 hover:text-black hover:bg-neutral-200'
            }`}
            title="Hide Live Preview Panel"
            aria-label="Close live preview panel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Preview Iframe */}
      <div className="flex-1 relative bg-white overflow-hidden">
        <iframe
          key={reloadKey}
          ref={iframeRef}
          srcDoc={renderedSrcDoc}
          title="PocketCode Live Preview"
          sandbox="allow-scripts allow-modals"
          className="w-full h-full border-0 bg-white"
        />

        {/* Live Console Drawer */}
        {showConsole && (
          <div className="absolute bottom-0 left-0 right-0 h-40 bg-neutral-950/95 border-t border-neutral-800 text-white flex flex-col shadow-xl z-20 backdrop-blur-md">
            <div className="flex items-center justify-between px-2.5 py-1 bg-neutral-900 border-b border-neutral-800 text-[11px]">
              <span className="font-mono text-neutral-300 flex items-center gap-1">
                <Terminal className="w-3 h-3 text-sky-400" />
                Console
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setLogs([])}
                  className="text-neutral-400 hover:text-white text-[10px] px-1"
                >
                  Clear
                </button>
                <button
                  onClick={() => setShowConsole(false)}
                  className="text-neutral-400 hover:text-white p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 font-mono text-[11px] space-y-1 select-text">
              {logs.length === 0 ? (
                <div className="text-neutral-500 italic p-1 text-[10px]">
                  No console output yet. Call <code>console.log()</code> in your code.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start gap-1.5 py-0.5 px-1 rounded ${
                      log.type === 'error'
                        ? 'text-rose-400 bg-rose-950/40'
                        : log.type === 'warn'
                        ? 'text-amber-300 bg-amber-950/40'
                        : 'text-neutral-200'
                    }`}
                  >
                    <span className="text-[9px] text-neutral-500 shrink-0">{log.time}</span>
                    <span className="break-all whitespace-pre-wrap">{log.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
