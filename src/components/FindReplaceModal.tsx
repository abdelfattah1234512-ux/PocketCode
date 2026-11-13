import React, { useState, useMemo } from 'react';
import { Search, Replace, ChevronUp, ChevronDown, X, CaseSensitive, Regex } from 'lucide-react';
import { buildSearchRegex } from '../utils/projectSearch';
import { UILanguage } from '../types/editor';
import { t } from '../utils/i18n';

interface FindReplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFindNext: (query: string, matchCase: boolean, useRegex: boolean) => void;
  onFindPrev: (query: string, matchCase: boolean, useRegex: boolean) => void;
  onReplace: (query: string, replacement: string, matchCase: boolean, useRegex: boolean) => void;
  onReplaceAll: (query: string, replacement: string, matchCase: boolean, useRegex: boolean) => void;
  matchCount?: { current: number; total: number };
  language: UILanguage;
  isDark: boolean;
}

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({
  isOpen,
  onClose,
  onFindNext,
  onFindPrev,
  onReplace,
  onReplaceAll,
  matchCount,
  language,
  isDark,
}) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [useRegex, setUseRegex] = useState(false);

  const regexError = useMemo(() => {
    if (!query || !useRegex) return undefined;
    return buildSearchRegex({ query, matchCase, useRegex }).error;
  }, [query, matchCase, useRegex]);

  if (!isOpen) return null;
  const isAr = language === 'ar';

  return (
    <div
      className={`absolute top-12 left-2 right-2 z-40 rounded-xl p-3 shadow-2xl backdrop-blur-md border max-w-xl mx-auto ${
        isDark
          ? 'bg-slate-900/95 border-slate-700 text-slate-200'
          : 'bg-white/95 border-slate-300 text-slate-900'
      }`}
    >
      <div
        className={`flex items-center justify-between pb-2 mb-2 border-b ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <div
          className={`flex items-center gap-2 text-xs font-semibold ${
            isDark ? 'text-slate-300' : 'text-slate-800'
          }`}
        >
          <Search className="w-3.5 h-3.5 text-sky-500" />
          {t(language, 'findReplace')}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(language, 'close')}
          className={`p-1 rounded-md transition ${
            isDark
              ? 'text-slate-400 hover:text-white hover:bg-slate-800'
              : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-2">
        {/* Find Input Row */}
        <div
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 border focus-within:border-sky-500 ${
            isDark ? 'bg-slate-800/80 border-slate-700/60' : 'bg-slate-50 border-slate-300'
          }`}
        >
          <input
            type="text"
            dir="ltr"
            value={query}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              if (val) onFindNext(val, matchCase, useRegex);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query) {
                e.preventDefault();
                if (e.shiftKey) onFindPrev(query, matchCase, useRegex);
                else onFindNext(query, matchCase, useRegex);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder={isAr ? 'ابحث عن نص أو تعبير نمطي...' : 'Find text or regex...'}
            className={`flex-1 bg-transparent text-sm outline-none font-mono ${
              isDark ? 'text-white placeholder-slate-500' : 'text-slate-900 placeholder-slate-400'
            }`}
            autoFocus
          />
          {matchCount && query && !regexError && (
            <span className={`text-[11px] font-mono shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {matchCount.total > 0 ? `${matchCount.current}/${matchCount.total}` : '0/0'}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !matchCase;
              setMatchCase(next);
              if (query) onFindNext(query, next, useRegex);
            }}
            className={`p-1.5 rounded text-xs transition ${
              matchCase
                ? 'bg-sky-500/20 text-sky-500'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-slate-500 hover:text-slate-900'
            }`}
            title="Match Case"
            aria-label="Toggle case sensitive"
          >
            <CaseSensitive className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !useRegex;
              setUseRegex(next);
              if (query) onFindNext(query, matchCase, next);
            }}
            className={`p-1.5 rounded text-xs transition ${
              useRegex
                ? 'bg-sky-500/20 text-sky-500'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-slate-500 hover:text-slate-900'
            }`}
            title="Use Regular Expression"
            aria-label="Toggle regex search"
          >
            <Regex className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onFindPrev(query, matchCase, useRegex)}
            disabled={!query || Boolean(regexError)}
            className={`p-1 disabled:opacity-40 ${
              isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
            aria-label="Previous match"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onFindNext(query, matchCase, useRegex)}
            disabled={!query || Boolean(regexError)}
            className={`p-1 disabled:opacity-40 ${
              isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
            aria-label="Next match"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>

        {regexError && (
          <div className="text-[11px] text-rose-500 px-1 font-mono">
            Invalid regex: {regexError}
          </div>
        )}

        {/* Replace Input Row */}
        <div
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 border focus-within:border-sky-500 ${
            isDark ? 'bg-slate-800/80 border-slate-700/60' : 'bg-slate-50 border-slate-300'
          }`}
        >
          <Replace className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            dir="ltr"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            placeholder={isAr ? 'استبدال بـ...' : 'Replace with...'}
            className={`flex-1 bg-transparent text-sm outline-none font-mono ${
              isDark ? 'text-white placeholder-slate-500' : 'text-slate-900 placeholder-slate-400'
            }`}
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onReplace(query, replacement, matchCase, useRegex)}
              disabled={!query || Boolean(regexError)}
              className={`px-2.5 py-1 disabled:opacity-40 rounded text-[11px] font-medium transition ${
                isDark
                  ? 'bg-slate-700 hover:bg-slate-600 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-900'
              }`}
            >
              {isAr ? 'استبدال' : 'Replace'}
            </button>
            <button
              type="button"
              onClick={() => onReplaceAll(query, replacement, matchCase, useRegex)}
              disabled={!query || Boolean(regexError)}
              className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 rounded text-[11px] font-medium text-white transition"
            >
              {isAr ? 'الكل' : 'All'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
