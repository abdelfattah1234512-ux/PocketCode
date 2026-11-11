import React from 'react';
import { Undo2, Redo2, MessageSquareCode, ArrowRightToLine, ArrowLeftToLine, ChevronDown } from 'lucide-react';

interface QuickAccessoryBarProps {
  onInsertText: (text: string, cursorOffsetDelta?: number) => void;
  onTab: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleComment: () => void;
  onIndent: () => void;
  onOutdent: () => void;
  onToggleHide?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  isDark: boolean;
}

export const QuickAccessoryBar: React.FC<QuickAccessoryBarProps> = ({
  onInsertText,
  onTab,
  onUndo,
  onRedo,
  onToggleComment,
  onIndent,
  onOutdent,
  onToggleHide,
  canUndo = true,
  canRedo = true,
  isDark,
}) => {
  // Quick keys specified in user prompt:
  // Tab, < > / { } ( ) [ ] " ' = ; : and undo/redo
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

  const handleKeyClick = (insert: string, delta?: number) => {
    // Mobile tactile feedback if supported
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore
      }
    }
    onInsertText(insert, delta);
  };

  return (
    <div
      className={`h-11 px-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar border-t select-none touch-manipulation z-20 ${
        isDark
          ? 'bg-neutral-900 border-neutral-800'
          : 'bg-neutral-100 border-neutral-300'
      }`}
    >
      {/* Hide Shortcuts Bar Button (More typing space) */}
      {onToggleHide && (
        <button
          onClick={onToggleHide}
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
            isDark
              ? 'bg-neutral-800/90 border-neutral-700 text-sky-400 hover:text-white hover:bg-neutral-700 active:scale-95'
              : 'bg-white border-neutral-300 text-sky-600 hover:text-black hover:bg-neutral-100 active:scale-95'
          }`}
          title="Hide shortcuts (more space to type)"
          aria-label="Hide shortcuts bar"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      )}

      {/* Undo / Redo */}
      <button
        onClick={onUndo}
        disabled={!canUndo}
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition disabled:opacity-30 ${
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
        onClick={onRedo}
        disabled={!canRedo}
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition disabled:opacity-30 ${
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
        onClick={onTab}
        className={`h-9 px-3 rounded-lg flex items-center justify-center shrink-0 border font-mono text-xs font-bold transition ${
          isDark
            ? 'bg-sky-500/20 border-sky-500/40 text-sky-300 hover:bg-sky-500/30 active:bg-sky-500/40'
            : 'bg-sky-100 border-sky-300 text-sky-800 hover:bg-sky-200 active:bg-sky-300'
        }`}
        title="Tab / Next Placeholder"
        aria-label="Tab / Next placeholder"
      >
        Tab ⇥
      </button>

      {/* Comment / Uncomment */}
      <button
        onClick={onToggleComment}
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
          isDark
            ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
            : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
        }`}
        title="Toggle Comment"
        aria-label="Toggle comment"
      >
        <MessageSquareCode className="w-4 h-4" />
      </button>

      {/* Indent & Outdent */}
      <button
        onClick={onOutdent}
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
          isDark
            ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
            : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
        }`}
        title="Outdent"
        aria-label="Outdent line"
      >
        <ArrowLeftToLine className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={onIndent}
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
          isDark
            ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white active:bg-neutral-700'
            : 'bg-white border-neutral-200 text-neutral-700 hover:text-black active:bg-neutral-200'
        }`}
        title="Indent"
        aria-label="Indent line"
      >
        <ArrowRightToLine className="w-3.5 h-3.5" />
      </button>

      <div className={`w-[1px] h-6 mx-0.5 shrink-0 ${isDark ? 'bg-neutral-800' : 'bg-neutral-300'}`} />

      {/* Symbol Keys */}
      {quickKeys.map((item) => (
        <button
          key={item.label}
          onClick={() => handleKeyClick(item.insert, item.delta)}
          className={`min-w-[36px] h-9 px-2 rounded-lg flex items-center justify-center shrink-0 border font-mono text-sm font-semibold transition active:scale-95 ${
            isDark
              ? 'bg-neutral-800/90 border-neutral-700 text-neutral-200 hover:bg-neutral-700 hover:text-white'
              : 'bg-white border-neutral-200 text-neutral-800 hover:bg-neutral-100 hover:text-black shadow-xs'
          }`}
          aria-label={`Insert ${item.label}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};
