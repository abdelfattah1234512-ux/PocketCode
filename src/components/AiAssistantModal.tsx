import React, { useState, useEffect } from 'react';
import { Sparkles, X, Wand2, BookOpen, Wrench, Check, Loader2, WifiOff } from 'lucide-react';
import { AiModelOption, LanguageMode, ProjectFile, UILanguage } from '../types/editor';
import { AiTaskMode, runGeminiAssistant, extractFirstCodeBlock } from '../utils/aiAssistant';
import { t } from '../utils/i18n';
import { MarkdownPreview } from './MarkdownPreview';

interface AiAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  model: AiModelOption;
  languageMode: LanguageMode;
  uiLanguage: UILanguage;
  codeContext: string;
  initialMode?: AiTaskMode;
  initialProblem?: string;
  onInsertAtCursor: (code: string) => void;
  onReplaceDocument: (code: string) => void;
  isDark: boolean;
}

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  isOpen,
  onClose,
  model,
  languageMode,
  uiLanguage,
  codeContext,
  initialMode = 'explain',
  initialProblem,
  onInsertAtCursor,
  onReplaceDocument,
  isDark,
}) => {
  const [mode, setMode] = useState<AiTaskMode>(initialMode);
  const [prompt, setPrompt] = useState('');
  const [problem, setProblem] = useState(initialProblem || '');
  const [output, setOutput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const requestIdRef = React.useRef(0);

  useEffect(() => {
    if (!isOpen) {
      requestIdRef.current++;
      return;
    }
    setMode(initialMode);
    setProblem(initialProblem || '');
    setOutput('');
    setError(null);

    if (initialMode === 'fix' && initialProblem && isOnline) {
      handleRun('fix', '', initialProblem);
    }
    return () => {
      requestIdRef.current++;
    };
  }, [isOpen, initialMode, initialProblem]);

  if (!isOpen) return null;

  const handleRun = async (runMode = mode, runPrompt = prompt, runProblem = problem) => {
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);
    setOutput('');
    try {
      const res = await runGeminiAssistant({
        model,
        mode: runMode,
        languageMode,
        uiLanguage,
        codeContext,
        prompt: runPrompt,
        problemMessage: runProblem || undefined,
        onChunk: (partial) => {
          if (reqId === requestIdRef.current) {
            setOutput(partial);
          }
        },
      });
      if (reqId === requestIdRef.current) {
        setOutput(res);
      }
    } catch (err: any) {
      if (reqId === requestIdRef.current) {
        setError(err?.message || 'AI request failed');
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  const extractedCode = output ? extractFirstCodeBlock(output) : '';

  const aiOutputFile: ProjectFile = {
    id: '__ai_output__',
    path: 'ai-response.md',
    name: 'ai-response.md',
    kind: 'text',
    language: 'markdown',
    size: output.length,
    updatedAt: 0,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        dir={uiLanguage === 'ar' ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 border-b shrink-0 ${
            isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold">{t(uiLanguage, 'aiAssistant')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(uiLanguage, 'close')}
            className="p-1.5 rounded-lg opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          className={`flex border-b text-xs font-semibold shrink-0 ${
            isDark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50'
          }`}
        >
          {[
            { id: 'explain' as const, label: t(uiLanguage, 'aiExplain'), icon: BookOpen },
            { id: 'fix' as const, label: t(uiLanguage, 'aiFixProblem'), icon: Wrench },
            { id: 'generate' as const, label: t(uiLanguage, 'aiGenerate'), icon: Wand2 },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`flex-1 min-h-[40px] py-2 px-2 flex items-center justify-center gap-1.5 border-b-2 transition ${
                mode === id
                  ? 'border-sky-500 text-sky-500'
                  : 'border-transparent opacity-70 hover:opacity-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {mode === 'fix' && (
            <input
              type="text"
              dir="auto"
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
              placeholder={uiLanguage === 'ar' ? 'وصف الخطأ المطلوب إصلاحه...' : 'Describe problem to fix...'}
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                isDark
                  ? 'bg-slate-950 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-300 text-slate-900'
              }`}
            />
          )}

          {mode !== 'fix' && (
            <textarea
              rows={2}
              dir="auto"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === 'generate'
                  ? uiLanguage === 'ar'
                    ? 'اكتب وصفاً لما تريد إنشاءه (مثلاً: بطاقة سعر متجاوبة بـ Flexbox)...'
                    : 'Describe code snippet to generate (e.g. responsive card with flexbox)...'
                  : uiLanguage === 'ar'
                  ? 'سؤال اختياري حول الكود الحالي...'
                  : 'Optional question about the current code...'
              }
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none resize-none ${
                isDark
                  ? 'bg-slate-950 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-300 text-slate-900'
              }`}
            />
          )}

          {!isOnline && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 text-xs flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>{t(uiLanguage, 'aiNeedsInternet')}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isLoading || !isOnline}
            onClick={() => handleRun()}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>
              {mode === 'explain'
                ? t(uiLanguage, 'aiExplain')
                : mode === 'fix'
                ? t(uiLanguage, 'aiFixProblem')
                : t(uiLanguage, 'aiGenerate')}
            </span>
          </button>

          {error && (
            <div dir="auto" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs">
              {error}
            </div>
          )}

          {output && (
            <div className="space-y-2">
              <div
                className={`rounded-xl border max-h-72 overflow-y-auto ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 text-slate-200'
                    : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              >
                <MarkdownPreview
                  file={aiOutputFile}
                  content={output}
                  allFiles={[]}
                  language={uiLanguage}
                  isDark={isDark}
                />
              </div>

              {mode !== 'explain' && !isLoading && extractedCode && (
                <div className="flex items-center gap-2">
                  {mode === 'generate' && (
                    <button
                      type="button"
                      onClick={() => {
                        onInsertAtCursor(extractedCode);
                        onClose();
                      }}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t(uiLanguage, 'aiInsertCursor')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onReplaceDocument(extractedCode);
                      onClose();
                    }}
                    className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 ${
                      mode === 'generate'
                        ? 'bg-sky-600 hover:bg-sky-500 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{t(uiLanguage, 'aiReplaceSelection')}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
