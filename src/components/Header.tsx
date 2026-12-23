import React, { useState, useEffect, useRef } from 'react';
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
  Columns,
  FolderUp,
  ExternalLink,
  Command,
  Sliders,
  Wand2,
  FileSearch,
  Globe,
  Sparkles,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { UILanguage } from '../types/editor';
import { t } from '../utils/i18n';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudAccountUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface HeaderProps {
  onToggleExplorer: () => void;
  showExplorer: boolean;
  onOpenPreview: () => void;
  onToggleFind: () => void;
  isFindOpen: boolean;
  onOpenProjectSearch: () => void;
  onOpenCommandPalette: () => void;
  onOpenQuickOpen: () => void;
  onOpenSettings: () => void;
  onFormatDocument: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  language: UILanguage;
  onToggleLanguage: () => void;
  fontSize: number;
  onChangeFontSize: (delta: number) => void;
  onOpenGuide: () => void;
  onExportProject: () => void;
  onRequestResetProject: () => void;
  errorCount: number;
  onOpenErrorFinder: () => void;
  wordWrap: boolean;
  onToggleWordWrap: () => void;
  showLivePreview: boolean;
  onToggleLivePreview: () => void;
  onOpenImportExport: () => void;
  onOpenLiveChrome: () => void;
  aiEnabled?: boolean;
  onOpenAiAssistant?: () => void;
  cloudUser?: CloudAccountUser | null;
  cloudSyncStatus?: CloudSyncStatus;
  isAuthBusy?: boolean;
  onSignInGoogle?: () => void;
  onSignOutGoogle?: () => void;
  onSyncCloudNow?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleExplorer,
  showExplorer,
  onOpenPreview,
  onToggleFind,
  isFindOpen,
  onOpenProjectSearch,
  onOpenCommandPalette,
  onOpenQuickOpen,
  onOpenSettings,
  onFormatDocument,
  theme,
  onToggleTheme,
  language,
  onToggleLanguage,
  fontSize,
  onChangeFontSize,
  onOpenGuide,
  onExportProject,
  onRequestResetProject,
  errorCount,
  onOpenErrorFinder,
  wordWrap,
  onToggleWordWrap,
  showLivePreview,
  onToggleLivePreview,
  onOpenImportExport,
  onOpenLiveChrome,
  aiEnabled,
  onOpenAiAssistant,
  cloudUser,
  cloudSyncStatus = 'idle',
  isAuthBusy = false,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncCloudNow,
}) => {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const accountContainerRef = useRef<HTMLDivElement>(null);
  const isDark = theme === 'dark';

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
      if (accountContainerRef.current && !accountContainerRef.current.contains(e.target as Node)) {
        setShowAccountMenu(false);
      }
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  useEffect(() => {
    if (!cloudUser) setShowAccountMenu(false);
  }, [cloudUser]);

  return (
    <header
      className={`h-12 px-2.5 flex items-center justify-between border-b select-none z-20 shrink-0 gap-2 ${
        isDark
          ? 'bg-neutral-900 border-neutral-800 text-white'
          : 'bg-white border-slate-200 text-slate-900 shadow-2xs'
      }`}
    >
      {/* Brand & Explorer Toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleExplorer}
          className={`min-h-[34px] h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-semibold border transition active:scale-95 ${
            showExplorer
              ? isDark
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                : 'bg-sky-100 border-sky-400 text-sky-900'
              : isDark
              ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white'
              : 'bg-slate-100 border-slate-300 text-slate-700 hover:text-black'
          }`}
          title={t(language, 'toggleExplorer')}
          aria-label={t(language, 'toggleExplorer')}
        >
          <div className="w-4 h-4 rounded bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-[8px] shadow-xs">
            &lt;/&gt;
          </div>
          <span className="font-bold text-xs tracking-tight hidden sm:inline">PocketCode</span>
        </button>
      </div>

      {/* Center Quick Open / Command Launcher */}
      <div className="flex-1 min-w-0 flex items-center justify-center">
        <button
          type="button"
          onClick={onOpenQuickOpen}
          className={`w-full max-w-md h-8 px-3 rounded-lg border flex items-center justify-between gap-2 text-xs transition ${
            isDark
              ? 'bg-neutral-950/70 border-neutral-800 text-neutral-400 hover:border-neutral-600 hover:text-neutral-200'
              : 'bg-slate-50 border-slate-300 text-slate-600 hover:border-slate-400 hover:text-slate-900'
          }`}
          title={t(language, 'quickOpenPlaceholder')}
          aria-label={t(language, 'quickOpen')}
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span className="truncate">{t(language, 'quickOpenPlaceholder')}</span>
          </span>
          <kbd
            className={`hidden md:inline-block px-1.5 py-0.5 rounded text-[10px] font-mono border shrink-0 ${
              isDark ? 'bg-neutral-900 border-neutral-700 text-neutral-400' : 'bg-white border-slate-300 text-slate-600'
            }`}
          >
            Ctrl+P
          </kbd>
        </button>
      </div>

      {/* Right Action Buttons */}
      <div className="flex items-center gap-1 shrink-0">
        {aiEnabled && onOpenAiAssistant && (
          <button
            type="button"
            onClick={onOpenAiAssistant}
            className="h-7 px-2 rounded-md bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-400 font-semibold text-xs flex items-center gap-1 shrink-0 transition"
            title={t(language, 'aiAssistant')}
            aria-label={t(language, 'aiAssistant')}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">AI</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleLivePreview}
          className={`h-7 px-2 rounded-md flex items-center gap-1 text-xs font-semibold transition active:scale-95 shrink-0 ${
            showLivePreview
              ? 'bg-emerald-600 text-white shadow-xs'
              : isDark
              ? 'text-neutral-300 bg-neutral-800 hover:text-white hover:bg-neutral-700 border border-neutral-700'
              : 'text-slate-700 bg-slate-100 hover:text-black hover:bg-slate-200 border border-slate-300'
          }`}
          title={t(language, 'sideLivePreview')}
          aria-label={t(language, 'sideLivePreview')}
        >
          <Columns className="w-3 h-3" />
          <span className="hidden sm:inline">{t(language, 'live')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenPreview}
          className="h-7 px-2 rounded-md bg-emerald-700 hover:bg-emerald-600 active:scale-95 text-white font-semibold text-xs flex items-center gap-1 shadow-xs transition touch-manipulation shrink-0"
          title={t(language, 'full')}
          aria-label={t(language, 'full')}
        >
          <Play className="w-3 h-3 fill-current" />
          <span className="hidden md:inline">{t(language, 'full')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenErrorFinder}
          className={`h-7 px-1.5 rounded-md flex items-center gap-1 font-mono text-xs transition active:scale-95 shrink-0 ${
            errorCount > 0
              ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-500 border border-rose-500/40'
              : 'text-emerald-500 hover:bg-emerald-500/10'
          }`}
          title={t(language, 'problemsLinter')}
          aria-label={t(language, 'problemsLinter')}
        >
          {errorCount > 0 ? (
            <>
              <XCircle className="w-3.5 h-3.5 text-rose-500" />
              <span className="font-bold text-[11px]">{errorCount}</span>
            </>
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleLanguage}
          className={`hidden sm:flex h-7 px-2 rounded-md items-center gap-1 text-[11px] font-bold transition shrink-0 ${
            isDark
              ? 'text-neutral-300 hover:text-white hover:bg-neutral-800'
              : 'text-slate-700 hover:text-black hover:bg-slate-100'
          }`}
          title={t(language, 'languageLabel')}
          aria-label={t(language, 'languageLabel')}
        >
          <Globe className="w-3.5 h-3.5 text-sky-500" />
          <span>{language === 'ar' ? 'EN' : 'AR'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          className={`hidden md:flex w-7 h-7 rounded-md items-center justify-center transition shrink-0 ${
            isDark
              ? 'text-neutral-300 hover:text-white hover:bg-neutral-800'
              : 'text-slate-700 hover:text-black hover:bg-slate-100'
          }`}
          title={t(language, 'commandPalette')}
          aria-label={t(language, 'commandPalette')}
        >
          <Command className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onFormatDocument}
          className={`hidden lg:flex w-7 h-7 rounded-md items-center justify-center transition shrink-0 ${
            isDark
              ? 'text-neutral-300 hover:text-white hover:bg-neutral-800'
              : 'text-slate-700 hover:text-black hover:bg-slate-100'
          }`}
          title={t(language, 'formatDocument')}
          aria-label={t(language, 'formatDocument')}
        >
          <Wand2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className={`hidden sm:flex w-7 h-7 rounded-md items-center justify-center transition shrink-0 ${
            isDark
              ? 'text-neutral-300 hover:text-white hover:bg-neutral-800'
              : 'text-slate-700 hover:text-black hover:bg-slate-100'
          }`}
          title={t(language, 'editorSettings')}
          aria-label={t(language, 'editorSettings')}
        >
          <Sliders className="w-3.5 h-3.5" />
        </button>

        {/* Google Account & Cloud Sync */}
        {onSignInGoogle && (
          <div ref={accountContainerRef} className="relative shrink-0">
            {cloudUser ? (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAccountMenu((v) => !v);
                    setShowMoreMenu(false);
                  }}
                  data-testid="google-account-button"
                  aria-label={cloudUser.displayName || cloudUser.email || 'Google Account'}
                  title={`${cloudUser.displayName || cloudUser.email || 'Google Account'} (${
                    cloudSyncStatus === 'syncing'
                      ? t(language, 'cloudSyncing')
                      : cloudSyncStatus === 'error'
                      ? t(language, 'cloudError')
                      : t(language, 'cloudSynced')
                  })`}
                  className={`h-7 px-1.5 rounded-full border flex items-center gap-1.5 transition shrink-0 ${
                    isDark
                      ? 'bg-neutral-800 border-neutral-700 hover:border-neutral-500 text-neutral-100'
                      : 'bg-slate-100 border-slate-300 hover:border-slate-400 text-slate-900'
                  }`}
                >
                  {cloudUser.photoURL ? (
                    <img
                      src={cloudUser.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-4 h-4 rounded-full bg-sky-600 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                      {(cloudUser.displayName || cloudUser.email || 'G')[0].toUpperCase()}
                    </span>
                  )}
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      cloudSyncStatus === 'syncing'
                        ? 'bg-sky-400 animate-pulse'
                        : cloudSyncStatus === 'error'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                  />
                </button>

                {showAccountMenu && (
                  <div
                    className={`absolute end-0 top-full mt-1.5 w-64 p-3 rounded-xl shadow-2xl border z-50 text-xs space-y-2.5 ${
                      isDark
                        ? 'bg-neutral-900 border-neutral-700 text-neutral-100'
                        : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {cloudUser.photoURL ? (
                        <img
                          src={cloudUser.photoURL}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-sky-600 text-white font-bold flex items-center justify-center shrink-0">
                          {(cloudUser.displayName || cloudUser.email || 'G')[0].toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          {cloudUser.displayName || 'PocketCode User'}
                        </div>
                        {cloudUser.email && (
                          <div className="text-[11px] opacity-70 truncate" dir="ltr">
                            {cloudUser.email}
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className={`px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-[11px] font-medium ${
                        cloudSyncStatus === 'error'
                          ? 'bg-amber-500/15 text-amber-400'
                          : cloudSyncStatus === 'syncing'
                          ? 'bg-sky-500/15 text-sky-400'
                          : isDark
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {cloudSyncStatus === 'error' ? (
                        <CloudOff className="w-3.5 h-3.5 shrink-0" />
                      ) : cloudSyncStatus === 'syncing' ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Cloud className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {cloudSyncStatus === 'syncing'
                          ? t(language, 'cloudSyncing')
                          : cloudSyncStatus === 'error'
                          ? t(language, 'cloudError')
                          : t(language, 'cloudSynced')}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1 pt-0.5">
                      {onSyncCloudNow && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAccountMenu(false);
                            onSyncCloudNow();
                          }}
                          className={`w-full px-2.5 py-2 rounded-lg text-start flex items-center gap-2 font-medium transition ${
                            isDark ? 'hover:bg-neutral-800 text-sky-300' : 'hover:bg-slate-100 text-sky-700'
                          }`}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{t(language, 'cloudSyncNow')}</span>
                        </button>
                      )}
                      {onSignOutGoogle && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAccountMenu(false);
                            onSignOutGoogle();
                          }}
                          className={`w-full px-2.5 py-2 rounded-lg text-start flex items-center gap-2 font-medium transition ${
                            isDark ? 'hover:bg-rose-500/15 text-rose-400' : 'hover:bg-rose-50 text-rose-600'
                          }`}
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{t(language, 'signOut')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                disabled={isAuthBusy}
                onClick={onSignInGoogle}
                data-testid="google-signin-button"
                aria-label={t(language, 'signInGoogle')}
                title={t(language, 'signInGoogle')}
                className={`h-7 px-2 rounded-md border flex items-center gap-1.5 text-[11px] font-semibold transition active:scale-95 disabled:opacity-50 shrink-0 ${
                  isDark
                    ? 'bg-neutral-800 border-neutral-700 text-neutral-100 hover:bg-neutral-700'
                    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100 shadow-2xs'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center text-[9px] font-extrabold text-sky-600 border border-slate-200 shrink-0">
                  G
                </span>
                <span className="hidden lg:inline">
                  {isAuthBusy ? t(language, 'signingIn') : t(language, 'signInGoogle')}
                </span>
              </button>
            )}
          </div>
        )}

        {/* More Actions Menu */}
        <div ref={menuContainerRef} className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowMoreMenu(!showMoreMenu);
            }}
            className={`w-7 h-7 rounded-md flex items-center justify-center transition ${
              isDark
                ? 'text-neutral-300 hover:text-white hover:bg-neutral-800'
                : 'text-slate-700 hover:text-black hover:bg-slate-100'
            }`}
            aria-label="More options"
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>

          {showMoreMenu && (
            <div
              className={`absolute end-0 top-full mt-1 w-64 py-1.5 rounded-xl shadow-2xl border z-50 text-xs max-h-[80vh] overflow-y-auto ${
                isDark
                  ? 'bg-neutral-900 border-neutral-700 text-neutral-200'
                  : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenCommandPalette();
                }}
                className="w-full px-3 py-2 text-start flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-500"
              >
                <div className="flex items-center gap-2">
                  <Command className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t(language, 'commandPalette')}</span>
                </div>
                <span className="text-[10px] opacity-60 font-mono">F1</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenQuickOpen();
                }}
                className="w-full px-3 py-2 text-start flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-500"
              >
                <div className="flex items-center gap-2">
                  <FileSearch className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{t(language, 'quickOpen')}</span>
                </div>
                <span className="text-[10px] opacity-60 font-mono">Ctrl+P</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenProjectSearch();
                }}
                className="w-full px-3 py-2 text-start flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-500"
              >
                <div className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t(language, 'searchProject')}</span>
                </div>
                <span className="text-[10px] opacity-60 font-mono">Ctrl+Shift+F</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onToggleFind();
                }}
                className="w-full px-3 py-2 text-start flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-500"
              >
                <div className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t(language, 'findReplace')}</span>
                </div>
                <span className="text-[10px] opacity-60 font-mono">Ctrl+F</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onFormatDocument();
                }}
                className="w-full px-3 py-2 text-start flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-500"
              >
                <div className="flex items-center gap-2">
                  <Wand2 className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{t(language, 'formatDocument')}</span>
                </div>
                <span className="text-[10px] opacity-60 font-mono">Shift+Alt+F</span>
              </button>

              <div className={`my-1 border-t ${isDark ? 'border-neutral-800' : 'border-slate-200'}`} />

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenSettings();
                }}
                className="w-full px-3 py-2 text-start flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-500"
              >
                <Sliders className="w-3.5 h-3.5 text-sky-500" />
                <span>{t(language, 'editorSettings')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onToggleLanguage();
                }}
                className="w-full px-3 py-2 text-start flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-500"
              >
                <div className="flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t(language, 'languageLabel')}</span>
                </div>
                <span className="text-[10px] opacity-70 font-mono uppercase">{language}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onToggleTheme();
                }}
                className="w-full px-3 py-2 text-start flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-500"
              >
                <div className="flex items-center gap-2">
                  {isDark ? (
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-indigo-500" />
                  )}
                  <span>{t(language, 'themeLabel')}</span>
                </div>
                <span className="text-[10px] opacity-70 font-mono uppercase">{theme}</span>
              </button>
              <div className="w-full px-3 py-2 flex items-center justify-between">
                <span className="opacity-75">{t(language, 'fontSize')}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeFontSize(-1)}
                    disabled={fontSize <= 11}
                    className={`w-6 h-6 rounded disabled:opacity-30 ${
                      isDark ? 'bg-neutral-800 hover:bg-neutral-700 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-900'
                    }`}
                  >
                    -
                  </button>
                  <span className="font-mono w-5 text-center">{fontSize}</span>
                  <button
                    type="button"
                    onClick={() => onChangeFontSize(1)}
                    disabled={fontSize >= 22}
                    className={`w-6 h-6 rounded disabled:opacity-30 ${
                      isDark ? 'bg-neutral-800 hover:bg-neutral-700 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-900'
                    }`}
                  >
                    +
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onToggleWordWrap();
                }}
                className="w-full px-3 py-2 text-start flex items-center justify-between hover:bg-sky-500/10 hover:text-sky-500"
              >
                <div className="flex items-center gap-2">
                  <WrapText className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t(language, 'wordWrap')}</span>
                </div>
                <span className="text-[10px] opacity-70 font-mono">{wordWrap ? 'ON' : 'OFF'}</span>
              </button>

              <div className={`my-1 border-t ${isDark ? 'border-neutral-800' : 'border-slate-200'}`} />

              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenImportExport();
                }}
                className="w-full px-3 py-2 text-start flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-500"
              >
                <FolderUp className="w-3.5 h-3.5 text-sky-500" />
                <span>{t(language, 'importExport')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenLiveChrome();
                }}
                className="w-full px-3 py-2 text-start flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-500"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-500" />
                <span>{t(language, 'openInChrome')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenGuide();
                }}
                className="w-full px-3 py-2 text-start flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-500"
              >
                <HelpCircle className="w-3.5 h-3.5 text-sky-500" />
                <span>{t(language, 'helpGuide')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onExportProject();
                }}
                className="w-full px-3 py-2 text-start flex items-center gap-2 hover:bg-sky-500/10 hover:text-sky-500"
              >
                <Download className="w-3.5 h-3.5 text-sky-500" />
                <span>{t(language, 'exportZip')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onRequestResetProject();
                }}
                className="w-full px-3 py-2 text-start flex items-center gap-2 hover:bg-rose-500/10 text-amber-500 hover:text-rose-500"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(language, 'resetStarterFiles')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
