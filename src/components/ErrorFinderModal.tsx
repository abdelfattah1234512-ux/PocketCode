import React from 'react';
import { X, XCircle, CheckCircle2, AlertTriangle, ArrowRight, RefreshCw, FileCode } from 'lucide-react';
import { CodeDiagnostic } from '../utils/codeValidator';

interface ErrorFinderModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  errors: CodeDiagnostic[];
  onGoToLine: (line: number) => void;
  onRecheck?: () => void;
  isDark: boolean;
}

export const ErrorFinderModal: React.FC<ErrorFinderModalProps> = ({
  isOpen,
  onClose,
  fileName,
  errors,
  onGoToLine,
  onRecheck,
  isDark,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className={`w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl shadow-2xl border overflow-hidden ${
          isDark
            ? 'bg-neutral-900 border-neutral-700 text-white'
            : 'bg-white border-neutral-200 text-neutral-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 border-b ${
            isDark ? 'bg-neutral-800/80 border-neutral-700' : 'bg-neutral-100 border-neutral-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {errors.length > 0 ? (
              <div className="w-7 h-7 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center">
                <XCircle className="w-4 h-4" />
              </div>
            ) : (
              <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            )}
            <div>
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                Error Finder
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-semibold ${
                    errors.length > 0
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {errors.length} {errors.length === 1 ? 'issue' : 'issues'}
                </span>
              </h2>
              <p className="text-[11px] text-neutral-400 flex items-center gap-1">
                <FileCode className="w-3 h-3" />
                {fileName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {onRecheck && (
              <button
                onClick={onRecheck}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-700/50 transition"
                title="Re-check syntax"
                aria-label="Re-check syntax"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-700/50 transition"
              aria-label="Close error finder"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Error List Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {errors.length === 0 ? (
            <div className="py-8 px-4 text-center flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-3">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-neutral-200 mb-1">No Syntax Errors Found</h3>
              <p className="text-xs text-neutral-400 max-w-xs leading-relaxed">
                Your code syntax and tag structure in <span className="font-mono text-sky-400">{fileName}</span> are valid and clean.
              </p>
            </div>
          ) : (
            errors.map((err, idx) => (
              <div
                key={`err-${idx}-${err.line}`}
                onClick={() => {
                  onGoToLine(err.line);
                  onClose();
                }}
                className={`p-3 rounded-xl border transition cursor-pointer flex items-start justify-between gap-3 ${
                  isDark
                    ? 'bg-neutral-800/60 hover:bg-neutral-800 border-neutral-700/80 hover:border-rose-500/50'
                    : 'bg-neutral-50 hover:bg-neutral-100 border-neutral-200 hover:border-rose-400'
                }`}
              >
                <div className="flex items-start gap-2.5 overflow-hidden">
                  <div className="shrink-0 mt-0.5">
                    {err.severity === 'error' ? (
                      <XCircle className="w-4 h-4 text-rose-400" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        Line {err.line}
                      </span>
                      <span className="text-[10px] uppercase font-bold text-neutral-400">
                        {err.severity}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-neutral-200 break-words leading-relaxed">
                      {err.message}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="shrink-0 p-1.5 rounded-lg bg-neutral-700/60 hover:bg-rose-500 hover:text-neutral-950 text-neutral-300 text-xs font-medium flex items-center gap-1 transition"
                  title="Jump to line in editor"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-4 py-2.5 border-t text-xs flex items-center justify-between ${
            isDark ? 'bg-neutral-800/40 border-neutral-800 text-neutral-400' : 'bg-neutral-50 border-neutral-200 text-neutral-500'
          }`}
        >
          <span>Tap any error to jump directly to that line</span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-neutral-700 hover:bg-neutral-600 text-white font-medium text-xs transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
