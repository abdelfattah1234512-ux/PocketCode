import React, { useState } from 'react';
import {
  Play,
  Search,
  Sun,
  Moon,
  HelpCircle,
  Download,
  RotateCcw,
  MoreVertical,
  XCircle,
  CheckCircle2,
  WrapText,
  Undo2,
  Redo2,
  MessageSquareCode,
  ArrowRightToLine,
  ArrowLeftToLine,
  Columns,
  Sparkles,
  Maximize2,
  FolderUp,
  ExternalLink,
} from 'lucide-react';

interface HeaderProps {
  onToggleExplorer: () => void;
  showExplorer: boolean;
  onOpenPreview: () => void;
  onToggleFind: () => void;
  isFindOpen: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  fontSize: number;
  onChangeFontSize: (delta: number) => void;
  onOpenGuide: () => void;
  onExportProject: () => void;
  onResetProject: () => void;
  isOnline: boolean;
  errorCount: number;
  onOpenErrorFinder: () => void;
  wordWrap: boolean;
  onToggleWordWrap: () => void;
  // Shortcut keys callbacks placed in navbar
  onInsertText: (text: string, cursorOffsetDelta?: number) => void;
  onTab: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleComment: () => void;
  onIndent: () => void;
  onOutdent: () => void;
  // Side panel toggles
  showLivePreview: boolean;
  onToggleLivePreview: () => void;
  showLeftSuggestions: boolean;
  onToggleLeftSuggestions: () => void;
  onOpenImportExport: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleExplorer,
  showExplorer,
  onOpenPreview,
  onToggleFind,
  isFindOpen,
  theme,
  onToggleTheme,
  fontSize,
  onChangeFontSize,
  onOpenGuide,
  onExportProject,
  onResetProject,
  isOnline,
  errorCount,
  onOpenErrorFinder,
  wordWrap,
  onToggleWordWrap,
  onInsertText,
  onTab,
  onUndo,
  onRedo,
  onToggleComment,
  onIndent,
  onOutdent,
  showLivePreview,
  onToggleLivePreview,
  showLeftSuggestions,
  onToggleLeftSuggestions,
  onOpenImportExport,
}) => {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const isDark = theme === 'dark';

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
    <header
      className={`h-12 px-2 flex items-center justify-between border-b select-none z-20 shrink-0 gap-2 ${
        isDark ? 'bg-neutral-900 border-neutral-800 text-white' : 'bg-neutral-100 border-neutral-200 text-neutral-900'
      }`}
    >
      {/* Brand & Explorer Toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onToggleExplorer}
          className={`h-7 px-2 rounded-md flex items-center gap-1.5 text-xs font-semibold border transition active:scale-95 ${
            showExplorer
              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
              : isDark
              ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white'
              : 'bg-white border-neutral-300 text-neutral-700 hover:text-black'
          }`}
          title={showExplorer ? 'Hide Explorer (Files)' : 'Show Explorer (Files)'}
          aria-label="Toggle file explorer"
        >
          <div className="w-4 h-4 rounded bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-[8px] shadow-xs">
            &lt;/&gt;
          </div>
          <span className="font-bold text-xs tracking-tight hidden sm:inline">PocketCode</span>
        </button>
      </div>

      {/* Center Navbar: Quick Shortcut Keys Strip (Undo, Redo, Tab, Comment, Symbols) */}
      <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
        {/* Undo */}
        <button
          onClick={onUndo}
          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border transition active:scale-95 ${
            isDark
              ? 'bg-neutral-800/90 border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black hover:bg-neutral-50 shadow-2xs'
          }`}
          title="Undo"
          aria-label="Undo edit"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>

        {/* Redo */}
        <button
          onClick={onRedo}
          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border transition active:scale-95 ${
            isDark
              ? 'bg-neutral-800/90 border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black hover:bg-neutral-50 shadow-2xs'
          }`}
          title="Redo"
          aria-label="Redo edit"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        {/* Tab Key */}
        <button
          onClick={onTab}
          className={`h-7 px-2 rounded-md flex items-center justify-center shrink-0 border font-mono text-[11px] font-bold transition active:scale-95 ${
            isDark
              ? 'bg-sky-500/20 border-sky-500/40 text-sky-300 hover:bg-sky-500/30'
              : 'bg-sky-100 border-sky-300 text-sky-800 hover:bg-sky-200'
          }`}
          title="Tab / Next Placeholder"
          aria-label="Tab key"
        >
          Tab ⇥
        </button>

        {/* Comment */}
        <button
          onClick={onToggleComment}
          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border transition active:scale-95 ${
            isDark
              ? 'bg-neutral-800/90 border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black hover:bg-neutral-50 shadow-2xs'
          }`}
          title="Toggle Comment (//)"
          aria-label="Toggle comment"
        >
          <MessageSquareCode className="w-3.5 h-3.5" />
        </button>

        {/* Outdent & Indent */}
        <button
          onClick={onOutdent}
          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border transition active:scale-95 ${
            isDark
              ? 'bg-neutral-800/90 border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black hover:bg-neutral-50 shadow-2xs'
          }`}
          title="Outdent"
          aria-label="Outdent line"
        >
          <ArrowLeftToLine className="w-3 h-3" />
        </button>
        <button
          onClick={onIndent}
          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border transition active:scale-95 ${
            isDark
              ? 'bg-neutral-800/90 border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:text-black hover:bg-neutral-50 shadow-2xs'
          }`}
          title="Indent"
          aria-label="Indent line"
        >
          <ArrowRightToLine className="w-3 h-3" />
        </button>

        <div className={`w-[1px] h-5 mx-0.5 shrink-0 ${isDark ? 'bg-neutral-800' : 'bg-neutral-300'}`} />

        {/* Symbol Keys */}
        {quickKeys.map((item) => (
          <button
            key={item.label}
            onClick={() => handleKeyClick(item.insert, item.delta)}
            className={`min-w-[28px] h-7 px-1.5 rounded-md flex items-center justify-center shrink-0 border font-mono text-xs font-semibold transition active:scale-95 ${
              isDark
                ? 'bg-neutral-800/80 border-neutral-700 text-neutral-200 hover:bg-neutral-700 hover:text-white'
                : 'bg-white border-neutral-200 text-neutral-800 hover:bg-neutral-100 hover:text-black shadow-2xs'
            }`}
            aria-label={`Insert ${item.label}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Right Action Buttons */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Toggle Left Suggestions Panel */}
        <button
          onClick={onToggleLeftSuggestions}
          className={`h-7 px-1.5 rounded-md flex items-center gap-1 text-xs transition active:scale-95 shrink-0 ${
            showLeftSuggestions
              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
              : isDark
              ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              : 'text-neutral-600 hover:text-black hover:bg-neutral-200'
          }`}
          title={showLeftSuggestions ? 'Hide Left Suggestions Box' : 'Show Left Suggestions Box'}
          aria-label="Toggle suggestions column"
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>

        {/* Toggle Side Live Preview Panel (The Right Box) */}
        <button
          onClick={onToggleLivePreview}
          className={`h-7 px-2 rounded-md flex items-center gap-1 text-xs font-semibold transition active:scale-95 shrink-0 ${
            showLivePreview
              ? 'bg-emerald-600 text-white shadow-xs'
              : isDark
              ? 'text-neutral-300 bg-neutral-800 hover:text-white hover:bg-neutral-700 border border-neutral-700'
              : 'text-neutral-700 bg-neutral-200 hover:text-black hover:bg-neutral-300 border border-neutral-300'
          }`}
          title={showLivePreview ? 'Hide Side Live Preview' : 'Show Side Live Preview'}
          aria-label="Toggle side live preview"
        >
          <Columns className="w-3 h-3" />
          <span className="hidden sm:inline">Live</span>
        </button>

        {/* Fullscreen Preview Button */}
        <button
          onClick={onOpenPreview}
          className="h-7 px-2 rounded-md bg-emerald-700 hover:bg-emerald-600 active:scale-95 text-white font-semibold text-xs flex items-center gap-1 shadow-xs transition touch-manipulation shrink-0"
          title="Open Fullscreen Preview Modal"
          aria-label="Full preview"
        >
          <Play className="w-3 h-3 fill-current" />
          <span className="hidden md:inline">Full</span>
        </button>

        {/* Error Finder Indicator Button */}
        <button
          onClick={onOpenErrorFinder}
          className={`h-7 px-1.5 rounded-md flex items-center gap-1 font-mono text-xs transition active:scale-95 shrink-0 ${
            errorCount > 0
              ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/50 animate-pulse'
              : 'text-emerald-400 hover:bg-emerald-500/10'
          }`}
          title={errorCount > 0 ? `${errorCount} code errors found - click to inspect` : 'No syntax errors'}
          aria-label={errorCount > 0 ? `${errorCount} code errors` : 'No errors'}
        >
          {errorCount > 0 ? (
            <>
              <XCircle className="w-3.5 h-3.5 text-rose-400" />
              <span className="font-bold text-[11px]">{errorCount}</span>
            </>
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5" />
          )}
        </button>

        {/* Find & Replace */}
        <button
          onClick={onToggleFind}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition shrink-0 ${
            isFindOpen
              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
              : isDark
              ? 'text-neutral-300 hover:text-white hover:bg-neutral-800'
              : 'text-neutral-700 hover:text-black hover:bg-neutral-200'
          }`}
          title="Find & Replace"
          aria-label="Find and replace"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        {/* Word Wrap Toggle */}
        <button
          onClick={onToggleWordWrap}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition shrink-0 ${
            wordWrap
              ? 'text-sky-400 bg-sky-500/15 border border-sky-500/30'
              : isDark
              ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              : 'text-neutral-500 hover:text-black hover:bg-neutral-200'
          }`}
          title={wordWrap ? 'Word Wrap: ON' : 'Word Wrap: OFF'}
          aria-label={wordWrap ? 'Disable word wrap' : 'Enable word wrap'}
        >
          <WrapText className="w-3.5 h-3.5" />
        </button>

        {/* Font Size - and + */}
        <div
          className={`hidden sm:flex items-center rounded-md border text-xs font-mono px-0.5 h-7 shrink-0 ${
            isDark ? 'bg-neutral-800 border-neutral-700' : 'bg-white border-neutral-300'
          }`}
        >
          <button
            onClick={() => onChangeFontSize(-1)}
            disabled={fontSize <= 11}
            className="px-1 text-neutral-400 hover:text-white disabled:opacity-30 text-[11px]"
            title="Decrease font size"
            aria-label="Decrease font size"
          >
            -
          </button>
          <span className="px-0.5 text-[10px] font-semibold text-neutral-300">{fontSize}</span>
          <button
            onClick={() => onChangeFontSize(1)}
            disabled={fontSize >= 22}
            className="px-1 text-neutral-400 hover:text-white disabled:opacity-30 text-[11px]"
            title="Increase font size"
            aria-label="Increase font size"
          >
            +
          </button>
        </div>

        {/* Theme Toggle */}
        <button
          onClick={onToggleTheme}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition shrink-0 ${
            isDark ? 'text-neutral-300 hover:text-amber-300 hover:bg-neutral-800' : 'text-neutral-700 hover:text-neutral-950 hover:bg-neutral-200'
          }`}
          title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          aria-label="Toggle theme"
        >
          {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        {/* More Actions Menu */}
        <div className="relative shrink-0">
          <button
            onClick={() => setShowMoreMenu(!showMoreMenu)}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark ? 'text-neutral-300 hover:text-white hover:bg-neutral-800' : 'text-neutral-700 hover:text-black hover:bg-neutral-200'
            }`}
            aria-label="More options"
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>

          {showMoreMenu && (
            <div
              className={`absolute right-0 top-full mt-1 w-52 py-1.5 rounded-xl shadow-2xl border z-50 text-xs animate-in fade-in ${
                isDark ? 'bg-neutral-900 border-neutral-700 text-neutral-200' : 'bg-white border-neutral-200 text-neutral-800'
              }`}
            >
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onToggleLivePreview();
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-400"
              >
                <div className="flex items-center gap-2">
                  <Columns className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Side Live Preview</span>
                </div>
                <span className="text-[10px] text-neutral-400 font-mono">
                  {showLivePreview ? 'SHOW' : 'HIDE'}
                </span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onToggleLeftSuggestions();
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-400"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                  <span>Left Suggestions Box</span>
                </div>
                <span className="text-[10px] text-neutral-400 font-mono">
                  {showLeftSuggestions ? 'SHOW' : 'HIDE'}
                </span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenErrorFinder();
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-400"
              >
                <div className="flex items-center gap-2">
                  <XCircle className="w-3.5 h-3.5 text-rose-400" />
                  <span>Error Finder</span>
                </div>
                <span className={`text-[10px] px-1 rounded font-mono ${errorCount > 0 ? 'bg-rose-500/20 text-rose-300' : 'text-neutral-400'}`}>
                  {errorCount > 0 ? `${errorCount} err` : 'clean'}
                </span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onToggleWordWrap();
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-400"
              >
                <div className="flex items-center gap-2">
                  <WrapText className="w-3.5 h-3.5 text-sky-400" />
                  <span>Word Wrap</span>
                </div>
                <span className="text-[10px] text-neutral-400 font-mono">
                  {wordWrap ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenImportExport();
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-400"
              >
                <div className="flex items-center gap-2">
                  <FolderUp className="w-3.5 h-3.5 text-sky-400" />
                  <span>Import / Export Files</span>
                </div>
                <span className="text-[10px] text-sky-400 font-mono">NEW</span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenImportExport();
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-400"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                <span>Open in Chrome Browser</span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenGuide();
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-400"
              >
                <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
                <span>Help & Offline Guide</span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onExportProject();
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-400"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
                <span>Export / Save File</span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  if (confirm('Reset to initial starter project files? Unsaved edits will be replaced.')) {
                    onResetProject();
                  }
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-rose-500/10 hover:text-rose-400"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Reset Starter Files</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
