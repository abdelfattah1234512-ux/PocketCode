import React, { useState, useEffect } from 'react';
import {
  X,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  FileCode,
  Sparkles,
} from 'lucide-react';
import { CodeDiagnostic } from '../utils/codeValidator';
import { UILanguage } from '../types/editor';
import { t } from '../utils/i18n';

export interface ProjectProblemItem {
  fileId: string;
  filePath: string;
  diagnostic: CodeDiagnostic;
}

interface ErrorFinderModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeFileId: string;
  fileName: string;
  errors: CodeDiagnostic[];
  allProblems: ProjectProblemItem[];
  onGoToLocation: (fileId: string, line: number, column?: number) => void;
  aiEnabled?: boolean;
  onFixWithAi?: (problemMessage: string, fileId: string) => void;
  language: UILanguage;
  isDark: boolean;
}

export const ErrorFinderModal: React.FC<ErrorFinderModalProps> = ({
  isOpen,
  onClose,
  activeFileId,
  fileName,
  errors,
  allProblems,
  onGoToLocation,
  aiEnabled,
  onFixWithAi,
  language,
  isDark,
}) => {
  const [scope, setScope] = useState<'current' | 'project'>('current');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayedProblems: ProjectProblemItem[] =
    scope === 'current'
      ? errors.map((d) => ({ fileId: activeFileId, filePath: fileName, diagnostic: d }))
      : allProblems;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl shadow-2xl border overflow-hidden ${
          isDark
            ? 'bg-neutral-900 border-neutral-700 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between px-4 py-3 border-b ${
            isDark ? 'bg-neutral-800/80 border-neutral-700' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {displayedProblems.length > 0 ? (
              <div className="w-7 h-7 rounded-lg bg-rose-500/20 text-rose-500 flex items-center justify-center">
                <XCircle className="w-4 h-4" />
              </div>
            ) : (
              <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            )}
            <div>
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                {t(language, 'problemsLinter')}
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-semibold ${
                    displayedProblems.length > 0
                      ? 'bg-rose-500/20 text-rose-500 border border-rose-500/30'
                      : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {displayedProblems.length}
                </span>
              </h2>
              <p className={`text-[11px] flex items-center gap-1 ${isDark ? 'text-neutral-400' : 'text-slate-600'}`}>
                <FileCode className="w-3 h-3" />
                <span className="pc-code-ltr">
                  {scope === 'current'
                    ? fileName
                    : language === 'ar'
                    ? 'جميع ملفات المشروع'
                    : 'All Project Files'}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg transition ${
              isDark ? 'text-neutral-400 hover:text-white hover:bg-neutral-700/50' : 'text-slate-500 hover:text-black hover:bg-slate-200'
            }`}
            aria-label={t(language, 'close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`flex border-b text-xs font-semibold ${
            isDark ? 'border-neutral-800 bg-neutral-950/50' : 'border-slate-200 bg-slate-100/70'
          }`}
        >
          <button
            type="button"
            onClick={() => setScope('current')}
            className={`flex-1 py-2 border-b-2 transition ${
              scope === 'current'
                ? 'border-sky-500 text-sky-500'
                : 'border-transparent opacity-70 hover:opacity-100'
            }`}
          >
            {language === 'ar' ? `الملف الحالي (${errors.length})` : `Current File (${errors.length})`}
          </button>
          <button
            type="button"
            onClick={() => setScope('project')}
            className={`flex-1 py-2 border-b-2 transition ${
              scope === 'project'
                ? 'border-sky-500 text-sky-500'
                : 'border-transparent opacity-70 hover:opacity-100'
            }`}
          >
            {language === 'ar' ? `كل الملفات (${allProblems.length})` : `All Files (${allProblems.length})`}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {displayedProblems.length === 0 ? (
            <div className="py-8 px-4 text-center flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-3">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold mb-1">
                {language === 'ar' ? 'لا توجد أخطاء مكتشفة' : 'No Problems Detected'}
              </h3>
              <p className={`text-xs max-w-xs leading-relaxed ${isDark ? 'text-neutral-400' : 'text-slate-600'}`}>
                {language === 'ar'
                  ? 'جميع فحوصات HTML و CSS و JS و JSON سليمة.'
                  : 'All HTML, CSS, JS, and JSON linter checks passed cleanly.'}
              </p>
            </div>
          ) : (
            displayedProblems.map((item, idx) => {
              const err = item.diagnostic;
              const isErr = err.severity === 'error';
              return (
                <div
                  key={`${item.fileId}-${err.line}-${idx}`}
                  onClick={() => {
                    onGoToLocation(item.fileId, err.line, err.column);
                    onClose();
                  }}
                  className={`min-h-[52px] p-3 rounded-xl border transition cursor-pointer flex items-start justify-between gap-2 ${
                    isDark
                      ? 'bg-neutral-800/60 hover:bg-neutral-800 border-neutral-700/80 hover:border-sky-500/50'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 hover:border-sky-400'
                  }`}
                >
                  <div className="flex items-start gap-2.5 overflow-hidden">
                    <div className="shrink-0 mt-0.5">
                      {isErr ? (
                        <XCircle className="w-4 h-4 text-rose-500" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {scope === 'project' && (
                          <span className="pc-code-ltr text-[10px] font-mono font-bold text-sky-500">
                            {item.filePath}
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                            isErr
                              ? 'bg-rose-500/20 text-rose-500 border-rose-500/30'
                              : 'bg-amber-500/20 text-amber-600 dark:text-amber-300 border-amber-500/30'
                          }`}
                        >
                          Ln {err.line}
                          {err.column ? `:${err.column}` : ''}
                        </span>
                        {err.ruleId && (
                          <span className="text-[10px] font-mono opacity-65">{err.ruleId}</span>
                        )}
                      </div>
                      <p className="pc-code-ltr text-xs font-mono break-words leading-relaxed">
                        {err.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {aiEnabled && onFixWithAi && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                          onFixWithAi(`${err.message} (Line ${err.line})`, item.fileId);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold flex items-center gap-1 transition"
                        title={t(language, 'aiFixProblem')}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{t(language, 'aiFixProblem')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className={`p-1.5 rounded-lg transition ${
                        isDark ? 'bg-neutral-700/60 hover:bg-sky-500 text-neutral-300' : 'bg-slate-200 hover:bg-sky-500 text-slate-700'
                      }`}
                      title="Jump to line"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div
          className={`px-4 py-2.5 border-t text-xs flex items-center justify-between ${
            isDark
              ? 'bg-neutral-800/40 border-neutral-800 text-neutral-400'
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          <span>
            {language === 'ar' ? 'انقر على أي مشكلة للانتقال للسطر مباشرة' : 'Tap any problem to jump directly to line'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`px-3 py-1 rounded-lg font-medium text-xs transition ${
              isDark ? 'bg-neutral-700 hover:bg-neutral-600 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-900'
            }`}
          >
            {t(language, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
};
