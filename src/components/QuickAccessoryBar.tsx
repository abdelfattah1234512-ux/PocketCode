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
} from 'lucide-react';
import { UILanguage } from '../types/editor';
import { AutocompleteSuggestion, ContextualValuesState } from '../utils/autocompleteEngine';

interface QuickAccessoryBarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onInsertText: (text: string, cursorOffsetDelta?: number) => void;
  onApplyContextualValue?: (suggestion: AutocompleteSuggestion, replaceLength: number) => void;
  contextualValues?: ContextualValuesState | null;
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
}

export const QuickAccessoryBar: React.FC<QuickAccessoryBarProps> = ({
  isCollapsed,
  onToggleCollapse,
  onInsertText,
  onApplyContextualValue,
  contextualValues,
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
}) => {
  const isAr = language === 'ar';
  const [showRawSymbols, setShowRawSymbols] = useState(false);

  const hasContextualValues = Boolean(
    contextualValues && contextualValues.isValuePosition && contextualValues.values.length > 0
  );

  useEffect(() => {
    if (!hasContextualValues) {
      setShowRawSymbols(false);
    }
  }, [hasContextualValues]);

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

  if (isCollapsed) {
    return (
      <div
        className={`h-8 px-2 flex items-center justify-between border-t select-none z-20 ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-300'
        }`}
      >
        <span className="text-[11px] font-mono text-slate-500">
          {isAr ? 'شريط الاختصارات مطوي' : 'Quick Keys Bar Collapsed'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTriggerAutocomplete}
            className={`h-6 px-2 rounded text-[11px] font-medium flex items-center gap-1 ${
              isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-800'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>{isAr ? 'اقتراحات' : 'Suggest'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`h-6 px-2 rounded flex items-center gap-1 text-[11px] ${
              isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
            }`}
            aria-label="Expand shortcuts bar"
          >
            <ChevronUp className="w-3.5 h-3.5" />
            <span>{isAr ? 'إظهار الأزرار' : 'Show Keys'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      dir="ltr"
      className={`min-h-[48px] px-1.5 py-1 flex items-center gap-1 overflow-x-auto no-scrollbar border-t select-none touch-manipulation z-20 ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-300'
      }`}
    >
      {/* Collapse Bar Button */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onToggleCollapse}
        className={`min-w-[44px] h-10 rounded-lg flex items-center justify-center shrink-0 border transition ${
          isDark
            ? 'bg-neutral-800/90 border-neutral-700 text-sky-400 hover:text-white hover:bg-neutral-700 active:scale-95'
            : 'bg-white border-neutral-300 text-sky-600 hover:text-black hover:bg-neutral-100 active:scale-95'
        }`}
        title="Collapse quick keys bar"
        aria-label="Collapse shortcuts bar"
      >
        <ChevronDown className="w-4 h-4" />
      </button>

      {/* Trigger Autocomplete Popup */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onTriggerAutocomplete}
        className={`min-w-[44px] h-10 px-2.5 rounded-lg flex items-center justify-center gap-1 shrink-0 border text-xs font-semibold transition ${
          isDark
            ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/30'
            : 'bg-cyan-100 border-cyan-300 text-cyan-800 hover:bg-cyan-200'
        }`}
        title="Trigger Autocomplete (Ctrl+Space)"
        aria-label="Trigger autocomplete suggestions"
      >
        <Sparkles className="w-3.5 h-3.5" />
      </button>

      {/* Undo / Redo */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onUndo}
        disabled={!canUndo}
        className={`min-w-[44px] h-10 rounded-lg flex items-center justify-center shrink-0 border transition disabled:opacity-30 ${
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
        className={`min-w-[44px] h-10 rounded-lg flex items-center justify-center shrink-0 border transition disabled:opacity-30 ${
          isDark
            ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
            : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
        }`}
        title="Redo"
        aria-label="Redo edit"
      >
        <Redo2 className="w-4 h-4" />
      </button>

      {/* Tab Key */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onTab}
        className={`min-w-[52px] h-10 px-3 rounded-lg flex items-center justify-center shrink-0 border font-mono text-xs font-bold transition ${
          isDark
            ? 'bg-sky-500/20 border-sky-500/40 text-sky-300 hover:bg-sky-500/30 active:bg-sky-500/40'
            : 'bg-sky-100 border-sky-300 text-sky-800 hover:bg-sky-200 active:bg-sky-300'
        }`}
        title="Tab / Accept Suggestion / Next Tab Stop"
        aria-label="Tab / Next placeholder"
      >
        Tab ⇥
      </button>

      {/* Comment */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onToggleComment}
        className={`min-w-[44px] h-10 rounded-lg flex items-center justify-center shrink-0 border transition ${
          isDark
            ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
            : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
        }`}
        title="Toggle Comment"
        aria-label="Toggle comment"
      >
        <MessageSquareCode className="w-4 h-4" />
      </button>

      {/* Outdent & Indent */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onOutdent}
        className={`min-w-[44px] h-10 rounded-lg flex items-center justify-center shrink-0 border transition ${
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
        className={`min-w-[44px] h-10 rounded-lg flex items-center justify-center shrink-0 border transition ${
          isDark
            ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
            : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
        }`}
        title="Indent"
        aria-label="Indent line"
      >
        <ArrowRightToLine className="w-4 h-4" />
      </button>

      <div className={`w-[1px] h-6 mx-0.5 shrink-0 ${isDark ? 'bg-neutral-800' : 'bg-neutral-300'}`} />

      {hasContextualValues && !showRawSymbols && contextualValues ? (
        <div
          className="flex items-center gap-1 shrink-0"
          role="region"
          aria-label="Compatible value suggestions"
        >
          {/* Toggle back to raw punctuation symbols */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowRawSymbols(true)}
            className={`min-w-[40px] h-10 px-2 rounded-lg flex items-center justify-center gap-1 shrink-0 border font-mono text-xs font-semibold transition ${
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
              className={`h-10 px-2.5 rounded-lg flex items-center shrink-0 border font-mono text-[11px] font-bold ${
                isDark
                  ? 'bg-sky-950/60 border-sky-500/30 text-sky-300'
                  : 'bg-sky-50 border-sky-300 text-sky-800'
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
              className={`min-w-[44px] h-10 px-3 rounded-lg flex items-center justify-center gap-1.5 shrink-0 border font-mono text-xs font-semibold transition active:scale-95 ${
                isDark
                  ? 'bg-slate-800 border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/20 hover:text-white'
                  : 'bg-white border-sky-300 text-sky-900 hover:bg-sky-50 shadow-xs'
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
        </div>
      ) : (
        <>
          {hasContextualValues && showRawSymbols && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowRawSymbols(false)}
              className={`h-10 px-2.5 rounded-lg flex items-center justify-center gap-1 shrink-0 border font-mono text-xs font-bold transition ${
                isDark
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/30'
                  : 'bg-cyan-100 border-cyan-300 text-cyan-900 hover:bg-cyan-200'
              }`}
              title={isAr ? 'إظهار القيم المقترحة' : 'Show compatible values'}
              aria-label={isAr ? 'إظهار القيم المقترحة' : 'Show compatible values'}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{contextualValues?.contextLabel || (isAr ? 'القيم' : 'Values')}</span>
            </button>
          )}

          {/* Symbol Keys */}
          {quickKeys.map((item) => (
            <button
              key={item.label}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleKeyClick(item.insert, item.delta)}
              className={`min-w-[42px] h-10 px-2 rounded-lg flex items-center justify-center shrink-0 border font-mono text-sm font-semibold transition active:scale-95 ${
                isDark
                  ? 'bg-neutral-800/90 border-neutral-700 text-neutral-200 hover:bg-neutral-700 hover:text-white'
                  : 'bg-white border-neutral-200 text-neutral-800 hover:bg-neutral-100 hover:text-black shadow-xs'
              }`}
              aria-label={`Insert ${item.label}`}
            >
              {item.label}
            </button>
          ))}
        </>
      )}
    </div>
  );
};
