import React, { useEffect, useState, useRef } from 'react';
import { X, RotateCw, Terminal, Smartphone, Maximize2, Minimize2, CheckCircle2 } from 'lucide-react';
import { ProjectFile } from '../types/editor';

import { warmImageDataUrls, rewriteHtmlAssets, rewriteCssUrls } from '../utils/previewRewriter';

interface PreviewDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  files: ProjectFile[];
}

interface LogMessage {
  id: string;
  type: 'log' | 'error' | 'warn';
  text: string;
  time: string;
}

export const PreviewDrawer: React.FC<PreviewDrawerProps> = ({
  isOpen,
  onClose,
  files,
}) => {
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [showConsole, setShowConsole] = useState(false);
  const [isFullWidth, setIsFullWidth] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [renderedSrcDoc, setRenderedSrcDoc] = useState<string>('');

  // Bundle HTML, CSS, JS into a single offline document with image Data URLs
  useEffect(() => {
    let isCancelled = false;

    async function buildSrcDoc() {
      await warmImageDataUrls(files);
      if (isCancelled) return;

      const htmlFile =
        files.find((f) => f.language === 'html' || f.name.endsWith('.html')) ||
        files.find((f) => f.kind === 'text') ||
        files[0];
      const cssFiles = files.filter((f) => f.language === 'css' || f.name.endsWith('.css'));
      const jsFiles = files.filter((f) => f.language === 'js' || f.name.endsWith('.js'));

      let rawHtml = htmlFile && htmlFile.content ? htmlFile.content : '<h1>PocketCode Sandbox Preview</h1>';
      const htmlPath = htmlFile ? htmlFile.path || htmlFile.name : 'index.html';

      let baseHtml = rewriteHtmlAssets(rawHtml, htmlPath, files);

      // Injected console bridge to intercept iframe console logs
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
              window.parent.postMessage({ type: 'POCKETCODE_LOG', level: 'log', message: formatArgs(args) }, '*');
              originalLog.apply(console, args);
            };
            console.error = function(...args) {
              window.parent.postMessage({ type: 'POCKETCODE_LOG', level: 'error', message: formatArgs(args) }, '*');
              originalError.apply(console, args);
            };
            console.warn = function(...args) {
              window.parent.postMessage({ type: 'POCKETCODE_LOG', level: 'warn', message: formatArgs(args) }, '*');
              originalWarn.apply(console, args);
            };

            window.addEventListener('error', function(e) {
              window.parent.postMessage({ type: 'POCKETCODE_LOG', level: 'error', message: e.message + ' (' + e.filename + ':' + e.lineno + ')' }, '*');
            });
          })();
        </script>
      `;

      // Combine all workspace CSS with rewritten image urls
      const combinedCss = cssFiles
        .map((f) => {
          const rewritten = rewriteCssUrls(f.content || '', f.path || f.name, files);
          return `/* ${f.name} */\n${rewritten}`;
        })
        .join('\n\n');
      const cssTag = `<style id="pocketcode-injected-css">\n${combinedCss}\n</style>`;

      // Combine all workspace JS
      const combinedJs = jsFiles.map((f) => `// ${f.name}\n${f.content || ''}`).join('\n\n');
      const jsTag = `<script id="pocketcode-injected-js">\n${combinedJs}\n</script>`;

      // Clean up local relative link and script tags in user HTML to avoid 404 fetch attempts in sandbox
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

      // Replace external link tags or insert styles into <head>
      if (baseHtml.includes('</head>')) {
        baseHtml = baseHtml.replace('</head>', `${consoleBridge}\n${cssTag}\n</head>`);
      } else {
        baseHtml = `${consoleBridge}\n${cssTag}\n${baseHtml}`;
      }

      // Insert scripts before </body> or append
      if (baseHtml.includes('</body>')) {
        baseHtml = baseHtml.replace('</body>', `${jsTag}\n</body>`);
      } else {
        baseHtml = `${baseHtml}\n${jsTag}`;
      }

      setRenderedSrcDoc(baseHtml);
    }

    if (isOpen) {
      buildSrcDoc();
    }
    return () => {
      isCancelled = true;
    };
  }, [files, isOpen]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'POCKETCODE_LOG') {
        const now = new Date();
        const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
        setLogs((prev) => [
          ...prev.slice(-99),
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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-white animate-in slide-in-from-bottom duration-200">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-neutral-900 border-b border-neutral-800">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-neutral-800 text-xs text-neutral-300 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Sandbox Preview
          </div>
          <button
            onClick={() => setIsFullWidth(!isFullWidth)}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition text-xs flex items-center gap-1"
            title={isFullWidth ? 'Mobile View' : 'Full Screen'}
          >
            {isFullWidth ? <Smartphone className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowConsole(!showConsole)}
            className={`px-2.5 py-1 rounded-lg text-xs font-mono flex items-center gap-1.5 transition ${
              showConsole ? 'bg-sky-600 text-white' : 'bg-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Console
            {logs.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-sky-400 text-neutral-950 text-[10px] font-bold">
                {logs.length}
              </span>
            )}
          </button>
          <button
            onClick={() => {
              setLogs([]);
              setReloadKey((k) => k + 1);
            }}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition"
            title="Reload Preview"
            aria-label="Reload preview"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Preview Container */}
      <div className="flex-1 relative flex items-center justify-center bg-neutral-900/40 p-0 sm:p-4 overflow-hidden">
        <div
          className={`h-full bg-white transition-all duration-200 overflow-hidden shadow-2xl flex flex-col ${
            isFullWidth
              ? 'w-full rounded-none'
              : 'w-full sm:max-w-[420px] sm:rounded-2xl sm:border sm:border-neutral-700'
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

        {/* Console Drawer */}
        {showConsole && (
          <div className="absolute bottom-0 left-0 right-0 h-48 bg-neutral-900/95 border-t border-neutral-700 backdrop-blur-md flex flex-col shadow-2xl z-20">
            <div className="flex items-center justify-between px-3 py-1.5 bg-neutral-800/80 border-b border-neutral-700/60 text-xs">
              <span className="font-mono text-neutral-300 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-sky-400" />
                Preview Console Logs
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setLogs([])}
                  className="text-neutral-400 hover:text-white text-[11px]"
                >
                  Clear
                </button>
                <button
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
                  No console messages yet. Use <code className="text-sky-400">console.log(...)</code> in your JavaScript to inspect output.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start gap-2 py-0.5 px-1 rounded ${
                      log.type === 'error'
                        ? 'text-rose-400 bg-rose-950/30'
                        : log.type === 'warn'
                        ? 'text-amber-300 bg-amber-950/30'
                        : 'text-neutral-200'
                    }`}
                  >
                    <span className="text-[10px] text-neutral-500 shrink-0">{log.time}</span>
                    <span className="break-all whitespace-pre-wrap">{log.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
