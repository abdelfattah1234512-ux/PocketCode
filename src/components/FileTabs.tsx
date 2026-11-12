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
  MoreVertical,
} from 'lucide-react';
import { ProjectFile } from '../types/editor';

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
      return <FileImage className="w-3.5 h-3.5 shrink-0 text-emerald-400" />;
    }
    switch (file.language) {
      case 'jsx':
      case 'tsx':
        return <Atom className="w-3.5 h-3.5 shrink-0 text-cyan-400" />;
      case 'json':
        return <Braces className="w-3.5 h-3.5 shrink-0 text-yellow-400" />;
      case 'html':
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-orange-400" />;
      case 'css':
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-sky-400" />;
      case 'js':
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-amber-400" />;
      default:
        return <FileText className="w-3.5 h-3.5 shrink-0 text-slate-400" />;
    }
  };

  // Only render tabs that correspond to valid files (excluding .keep markers)
  const openFiles = openFileIds
    .map((id) => files.find((f) => f.id === id))
    .filter((f): f is ProjectFile => Boolean(f) && f.name !== '.keep');

  return (
    <div
      className={`h-9 px-1 flex items-center justify-between border-b select-none overflow-x-auto no-scrollbar z-10 ${
        isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-200 border-slate-300'
      }`}
    >
      <div className="flex items-center gap-1 shrink-0 overflow-x-auto no-scrollbar">
        {openFiles.map((file) => {
          const isActive = file.id === activeFileId;
          const isUnsaved = unsavedFileIds.has(file.id);

          return (
            <div
              key={file.id}
              onClick={() => onSelectFile(file.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                setTabContextMenu({
                  x: Math.min(e.clientX, window.innerWidth - 160),
                  y: e.clientY + 10,
                  fileId: file.id,
                });
              }}
              className={`group relative h-7 px-2.5 rounded-t-md flex items-center gap-2 text-xs font-mono transition shrink-0 cursor-pointer ${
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

              {/* Unsaved indicator or close icon */}
              <div className="flex items-center w-4 h-4 justify-center">
                {isUnsaved ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(file.id);
                    }}
                    className="p-0.5 rounded hover:bg-slate-700/60 transition group-hover:block hidden"
                    title="Close tab"
                  >
                    <X className="w-3 h-3 text-slate-400 hover:text-white" />
                  </button>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(file.id);
                    }}
                    className="p-0.5 rounded hover:bg-slate-700/60 opacity-60 hover:opacity-100 transition"
                    title="Close tab"
                  >
                    <X className="w-3 h-3 text-slate-400 hover:text-white" />
                  </button>
                )}

                {isUnsaved && (
                  <Circle className="w-2 h-2 fill-cyan-400 text-cyan-400 group-hover:hidden" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Save Status Indicator */}
      <div className="flex items-center gap-2 px-2 shrink-0 text-[11px] font-mono">
        {isSaving ? (
          <span className="flex items-center gap-1 text-cyan-400">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
            <span>Saving...</span>
          </span>
        ) : (
          <span className="flex items-center gap-1 text-emerald-400/80">
            <Check className="w-3 h-3" />
            <span className="hidden sm:inline">Saved</span>
          </span>
        )}
      </div>

      {/* Tab Context Menu */}
      {tabContextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: `${tabContextMenu.x}px`, top: `${tabContextMenu.y}px` }}
          className="fixed z-50 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1 text-xs w-36 animate-in fade-in zoom-in-95 duration-100"
        >
          <button
            onClick={() => {
              onCloseTab(tabContextMenu.fileId);
              setTabContextMenu(null);
            }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-slate-200 hover:bg-slate-800 transition"
          >
            <span>Close</span>
          </button>
          <button
            onClick={() => {
              onCloseOtherTabs(tabContextMenu.fileId);
              setTabContextMenu(null);
            }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-slate-200 hover:bg-slate-800 transition"
          >
            <span>Close Others</span>
          </button>
          <button
            onClick={() => {
              onCloseAllTabs();
              setTabContextMenu(null);
            }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-red-400 hover:bg-red-500/20 transition"
          >
            <span>Close All</span>
          </button>
        </div>
      )}
    </div>
  );
};
