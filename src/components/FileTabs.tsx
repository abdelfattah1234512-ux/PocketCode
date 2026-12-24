import React, { useState, useEffect } from 'react';
import {
  X,
  FileCode2,
  Atom,
  Braces,
  FileImage,
  FileText,
  Check,
  Circle,
  Loader2,
  Music,
  Film,
  Pin,
  Columns2,
} from 'lucide-react';
import { ProjectFile, UILanguage } from '../types/editor';
import { useCursorStatus } from '../utils/editorStores';
import { t } from '../utils/i18n';

const CursorPositionBadge: React.FC<{ isDark: boolean }> = React.memo(({ isDark }) => {
  const cursor = useCursorStatus();
  return (
    <span
      data-testid="cursor-status"
      dir="ltr"
      className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
        isDark ? 'text-slate-400 bg-slate-900/80' : 'text-slate-600 bg-slate-100'
      }`}
    >
      Ln {cursor.line}, Col {cursor.column}
      {cursor.selectionLength > 0 ? ` (${cursor.selectionLength})` : ''}
    </span>
  );
});
CursorPositionBadge.displayName = 'CursorPositionBadge';

interface FileTabsProps {
  files: ProjectFile[];
  openFileIds: string[];
  activeFileId: string | null;
  unsavedFileIds: Set<string>;
  isSaving: boolean;
  onSelectFile: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCloseOtherTabs: (id: string) => void;
  onCloseAllTabs: () => void;
  pinnedFileIds?: Set<string>;
  onTogglePinTab?: (id: string) => void;
  onOpenInSplit?: (id: string) => void;
  language: UILanguage;
  isDark: boolean;
}

export const FileTabs: React.FC<FileTabsProps> = ({
  files,
  openFileIds,
  activeFileId,
  unsavedFileIds,
  isSaving,
  onSelectFile,
  onCloseTab,
  onCloseOtherTabs,
  onCloseAllTabs,
  pinnedFileIds,
  onTogglePinTab,
  onOpenInSplit,
  language,
  isDark,
}) => {
  const [tabContextMenu, setTabContextMenu] = useState<{
    x: number;
    y: number;
    fileId: string;
  } | null>(null);

  useEffect(() => {
    const handleOutside = () => setTabContextMenu(null);
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, []);

  const getLanguageIcon = (file: ProjectFile) => {
    if (file.kind === 'image') {
      return <FileImage className="w-3.5 h-3.5 shrink-0 text-emerald-500" />;
    }
    if (file.kind === 'audio') {
      return <Music className="w-3.5 h-3.5 shrink-0 text-pink-500" />;
    }
    if (file.kind === 'video') {
      return <Film className="w-3.5 h-3.5 shrink-0 text-violet-500" />;
    }
    switch (file.language) {
      case 'jsx':
      case 'tsx':
        return <Atom className="w-3.5 h-3.5 shrink-0 text-cyan-500" />;
      case 'json':
        return <Braces className="w-3.5 h-3.5 shrink-0 text-amber-500" />;
      case 'html':
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-orange-500" />;
      case 'css':
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-sky-500" />;
      case 'js':
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-amber-500" />;
      case 'markdown':
        return <FileText className="w-3.5 h-3.5 shrink-0 text-cyan-400" />;
      default:
        return <FileText className="w-3.5 h-3.5 shrink-0 text-slate-400" />;
    }
  };

  // Only render tabs that correspond to valid files (excluding .keep markers)
  const openFiles = openFileIds
    .map((id) => files.find((f) => f.id === id))
    .filter((f): f is ProjectFile => Boolean(f))
    .filter((f) => f.name !== '.keep');

  const closeLabel = t(language, 'close');
  const pinLabel = language === 'ar' ? 'تثبيت التبويب' : 'Pin Tab';
  const unpinLabel = language === 'ar' ? 'إلغاء التثبيت' : 'Unpin Tab';
  const openSplitLabel = language === 'ar' ? 'فتح في عرض منقسم' : 'Open to Side';
  const closeOthersLabel = language === 'ar' ? 'إغلاق التبويبات الأخرى' : 'Close Others';
  const closeAllLabel =
    pinnedFileIds && pinnedFileIds.size > 0
      ? language === 'ar'
        ? 'إغلاق غير المثبّتة'
        : 'Close Unpinned'
      : language === 'ar'
      ? 'إغلاق الكل'
      : 'Close All';

  const contextFile = tabContextMenu
    ? files.find((f) => f.id === tabContextMenu.fileId) ?? null
    : null;
  const isContextPinned = tabContextMenu
    ? Boolean(pinnedFileIds?.has(tabContextMenu.fileId))
    : false;

  return (
    <div
      className={`h-9 px-1 flex items-center justify-between border-b select-none overflow-x-auto no-scrollbar z-10 ${
        isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-200 border-slate-300'
      }`}
    >
      <div className="flex items-center gap-1 shrink-0 overflow-x-auto no-scrollbar" dir="ltr">
        {openFiles.map((file) => {
          const isActive = file.id === activeFileId;
          const isUnsaved = unsavedFileIds.has(file.id);
          const isPinned = Boolean(pinnedFileIds?.has(file.id));

          return (
            <div
              key={file.id}
              onClick={() => onSelectFile(file.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                setTabContextMenu({
                  x: Math.min(e.clientX, window.innerWidth - 190),
                  y: e.clientY + 10,
                  fileId: file.id,
                });
              }}
              className={`group relative h-7 px-2.5 rounded-t-md flex items-center gap-1.5 text-xs font-mono transition shrink-0 cursor-pointer ${
                isActive
                  ? isDark
                    ? 'bg-slate-900 text-white font-semibold border-t-2 border-cyan-400 shadow-xs'
                    : 'bg-white text-slate-950 font-semibold border-t-2 border-cyan-600 shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/60'
              }`}
            >
              {getLanguageIcon(file)}

              <span className="truncate max-w-[140px] text-[11px]">
                {file.name}
              </span>

              {/* Unsaved indicator, Pin icon, or Close icon */}
              <div className="flex items-center w-4 h-4 justify-center">
                {isPinned ? (
                  onTogglePinTab ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePinTab(file.id);
                      }}
                      className={`p-0.5 rounded transition ${
                        isDark
                          ? 'text-cyan-400 hover:bg-slate-700/60 hover:text-amber-300'
                          : 'text-cyan-600 hover:bg-slate-200 hover:text-amber-700'
                      }`}
                      title={unpinLabel}
                      aria-label={`${unpinLabel} ${file.name}`}
                    >
                      <Pin className="w-3 h-3 rotate-45 fill-current" />
                    </button>
                  ) : (
                    <Pin className="w-3 h-3 rotate-45 text-cyan-400 fill-current" />
                  )
                ) : isUnsaved ? (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(file.id);
                      }}
                      className={`p-0.5 rounded transition group-hover:block hidden ${
                        isDark ? 'hover:bg-slate-700/60 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                      }`}
                      title={closeLabel}
                      aria-label={`${closeLabel} ${file.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <Circle className="w-2 h-2 fill-cyan-500 text-cyan-500 group-hover:hidden" />
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(file.id);
                    }}
                    className={`p-0.5 rounded opacity-65 hover:opacity-100 transition ${
                      isDark ? 'hover:bg-slate-700/60 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                    }`}
                    title={closeLabel}
                    aria-label={`${closeLabel} ${file.name}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Cursor & Save Status Indicator */}
      <div className="flex items-center gap-2 px-2 shrink-0 text-[11px] font-mono">
        {activeFileId && <CursorPositionBadge isDark={isDark} />}
        {isSaving ? (
          <span className={`flex items-center gap-1 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>{t(language, 'saving')}</span>
          </span>
        ) : (
          <span className={`flex items-center gap-1 ${isDark ? 'text-emerald-400/85' : 'text-emerald-700'}`}>
            <Check className="w-3 h-3" />
            <span className="hidden sm:inline">{t(language, 'saved')}</span>
          </span>
        )}
      </div>

      {/* Tab Context Menu */}
      {tabContextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: `${tabContextMenu.x}px`, top: `${tabContextMenu.y}px` }}
          className={`fixed z-50 border rounded-xl shadow-2xl p-1 text-xs w-44 animate-in fade-in zoom-in-95 duration-100 ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-200'
              : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          {onTogglePinTab && (
            <button
              type="button"
              onClick={() => {
                onTogglePinTab(tabContextMenu.fileId);
                setTabContextMenu(null);
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition ${
                isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Pin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>{isContextPinned ? unpinLabel : pinLabel}</span>
            </button>
          )}
          {onOpenInSplit && contextFile?.kind === 'text' && (
            <button
              type="button"
              onClick={() => {
                onOpenInSplit(tabContextMenu.fileId);
                setTabContextMenu(null);
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition ${
                isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>{openSplitLabel}</span>
            </button>
          )}
          {!isContextPinned && (
            <button
              type="button"
              onClick={() => {
                onCloseTab(tabContextMenu.fileId);
                setTabContextMenu(null);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg transition ${
                isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-800 hover:bg-slate-100'
              }`}
            >
              <span>{closeLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onCloseOtherTabs(tabContextMenu.fileId);
              setTabContextMenu(null);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg transition ${
              isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-800 hover:bg-slate-100'
            }`}
          >
            <span>{closeOthersLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseAllTabs();
              setTabContextMenu(null);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg transition ${
              isDark ? 'text-red-400 hover:bg-red-500/20' : 'text-red-600 hover:bg-red-50'
            }`}
          >
            <span>{closeAllLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
};
