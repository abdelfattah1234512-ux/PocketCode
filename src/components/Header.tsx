import React, { useState } from 'react';
import {
  Play,
  Search,
  Sun,
  Moon,
  HelpCircle,
  Download,
  RotateCcw,
  Sparkles,
  Wifi,
  WifiOff,
  MoreVertical,
  Keyboard,
  XCircle,
  CheckCircle2,
  WrapText,
} from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

interface HeaderProps {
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
  showShortcuts: boolean;
  onToggleShortcuts: () => void;
  errorCount: number;
  onOpenErrorFinder: () => void;
  wordWrap: boolean;
  onToggleWordWrap: () => void;
}

export const Header: React.FC<HeaderProps> = ({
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
  showShortcuts,
  onToggleShortcuts,
  errorCount,
  onOpenErrorFinder,
  wordWrap,
  onToggleWordWrap,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const isDark = theme === 'dark';

  return (
    <header
      className={`h-12 px-2 flex items-center justify-between border-b select-none z-20 shrink-0 ${
        isDark ? 'bg-neutral-900 border-neutral-800 text-white' : 'bg-neutral-100 border-neutral-200 text-neutral-900'
      }`}
    >
      {/* Brand & Status */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="w-6 h-6 rounded-md bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-[10px] shadow-xs">
          &lt;/&gt;
        </div>
        <div className="flex flex-col">
          <div className="flex items-center gap-1">
            <span className="font-bold text-xs tracking-tight leading-none">PocketCode</span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOnline ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
              title={isOnline ? 'Online / Cached' : 'Airplane Mode Offline'}
            />
          </div>
        </div>
      </div>

      {/* Center / Action Buttons */}
      <div className="flex items-center gap-1">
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
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
            </>
          )}
        </button>

        {/* Run / Preview Button */}
        <button
          onClick={onOpenPreview}
          className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-semibold text-xs flex items-center gap-1 shadow-xs transition touch-manipulation shrink-0"
          title="Run Code in Sandbox Preview"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Preview</span>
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
          title={wordWrap ? 'Word Wrap: ON (click to disable)' : 'Word Wrap: OFF (click to enable)'}
          aria-label={wordWrap ? 'Disable word wrap' : 'Enable word wrap'}
        >
          <WrapText className="w-3.5 h-3.5" />
        </button>

        {/* Font Size - and + */}
        <div
          className={`flex items-center rounded-md border text-xs font-mono px-0.5 h-7 shrink-0 ${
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

        {/* Toggle Shortcuts Bar Button */}
        <button
          onClick={onToggleShortcuts}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition shrink-0 ${
            showShortcuts
              ? 'text-sky-400 bg-sky-500/15 border border-sky-500/30'
              : isDark
              ? 'text-neutral-500 hover:text-white hover:bg-neutral-800'
              : 'text-neutral-400 hover:text-black hover:bg-neutral-200'
          }`}
          title={showShortcuts ? 'Hide shortcuts (more space to type)' : 'Show shortcuts bar'}
          aria-label={showShortcuts ? 'Hide shortcuts' : 'Show shortcuts'}
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        {/* Help / Guide Button */}
        <button
          onClick={onOpenGuide}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition shrink-0 ${
            isDark ? 'text-neutral-300 hover:text-white hover:bg-neutral-800' : 'text-neutral-700 hover:text-black hover:bg-neutral-200'
          }`}
          title="Offline & Install Instructions"
          aria-label="Help and guide"
        >
          <HelpCircle className="w-3.5 h-3.5" />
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
              className={`absolute right-0 top-full mt-1 w-48 py-1.5 rounded-xl shadow-2xl border z-50 text-xs animate-in fade-in ${
                isDark ? 'bg-neutral-900 border-neutral-700 text-neutral-200' : 'bg-white border-neutral-200 text-neutral-800'
              }`}
            >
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
                  onToggleShortcuts();
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-400"
              >
                <Keyboard className="w-3.5 h-3.5 text-sky-400" />
                <span>{showShortcuts ? 'Hide Shortcuts Bar' : 'Show Shortcuts Bar'}</span>
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false);
                  onExportProject();
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-400"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
                Export / Save Project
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
                Reset Starter Files
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
