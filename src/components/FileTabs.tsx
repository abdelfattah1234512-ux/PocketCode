import React, { useState } from 'react';
import {
  Plus,
  X,
  Edit2,
  Trash2,
  FileCode2,
  Save,
  MoreVertical,
  FolderUp,
  Atom,
  Braces,
  ExternalLink,
} from 'lucide-react';
import { ProjectFile } from '../types/editor';

interface FileTabsProps {
  files: ProjectFile[];
  activeFileId: string;
  onSelectFile: (id: string) => void;
  onNewFile: (name: string) => void;
  onRenameFile: (id: string, newName: string) => void;
  onDeleteFile: (id: string) => void;
  onSave: () => void;
  onOpenImportExport: () => void;
  isDark: boolean;
}

export const FileTabs: React.FC<FileTabsProps> = ({
  files,
  activeFileId,
  onSelectFile,
  onNewFile,
  onRenameFile,
  onDeleteFile,
  onSave,
  onOpenImportExport,
  isDark,
}) => {
  const [showNewModal, setShowNewModal] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [menuFileId, setMenuFileId] = useState<string | null>(null);

  const getLanguageIcon = (lang: ProjectFile['language']) => {
    switch (lang) {
      case 'jsx':
      case 'tsx':
        return <Atom className="w-3.5 h-3.5 shrink-0 text-cyan-400 animate-spin-slow" />;
      case 'json':
        return <Braces className="w-3.5 h-3.5 shrink-0 text-yellow-400" />;
      case 'html':
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-orange-500" />;
      case 'css':
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-sky-400" />;
      case 'js':
      default:
        return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-amber-400" />;
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    let finalName = newFileName.trim();
    if (!finalName.includes('.')) {
      finalName += '.html';
    }
    onNewFile(finalName);
    setNewFileName('');
    setShowNewModal(false);
  };

  const handleRenameSubmit = (id: string) => {
    if (renameValue.trim()) {
      onRenameFile(id, renameValue.trim());
    }
    setEditingFileId(null);
    setMenuFileId(null);
  };

  return (
    <div
      className={`h-11 px-1 flex items-center justify-between border-b select-none overflow-x-auto no-scrollbar z-10 ${
        isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-neutral-200 border-neutral-300'
      }`}
    >
      <div className="flex items-center gap-1 shrink-0">
        {files.map((file) => {
          const isActive = file.id === activeFileId;
          const isEditing = editingFileId === file.id;

          return (
            <div
              key={file.id}
              className={`group relative h-9 px-3 rounded-lg flex items-center gap-2 text-xs font-mono transition shrink-0 cursor-pointer ${
                isActive
                  ? isDark
                    ? 'bg-neutral-900 text-white font-semibold shadow-xs border-b-2 border-sky-500'
                    : 'bg-white text-neutral-950 font-semibold shadow-xs border-b-2 border-sky-600'
                  : isDark
                  ? 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900/50'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-300/60'
              }`}
              onClick={() => onSelectFile(file.id)}
            >
              {getLanguageIcon(file.language)}

              {isEditing ? (
                <input
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => handleRenameSubmit(file.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRenameSubmit(file.id);
                    if (e.key === 'Escape') setEditingFileId(null);
                  }}
                  autoFocus
                  className="w-24 bg-neutral-800 text-white px-1 py-0.5 rounded outline-none border border-sky-500"
                />
              ) : (
                <span className="truncate max-w-[120px]">{file.name}</span>
              )}

              {/* Action Menu Trigger */}
              <div className="relative">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuFileId(menuFileId === file.id ? null : file.id);
                  }}
                  className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-neutral-700/50"
                  aria-label={`Options for ${file.name}`}
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>

                {/* Dropdown Options */}
                {menuFileId === file.id && (
                  <div
                    className={`absolute right-0 top-full mt-1 w-32 py-1 rounded-xl shadow-xl border z-50 animate-in fade-in ${
                      isDark
                        ? 'bg-neutral-900 border-neutral-700 text-neutral-200'
                        : 'bg-white border-neutral-200 text-neutral-800'
                    }`}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingFileId(file.id);
                        setRenameValue(file.name);
                        setMenuFileId(null);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs flex items-center gap-2 hover:bg-sky-500/20 hover:text-sky-400"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Rename
                    </button>
                    {files.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteFile(file.id);
                          setMenuFileId(null);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs flex items-center gap-2 text-rose-400 hover:bg-rose-500/20"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* New File Button */}
        <button
          onClick={() => setShowNewModal(true)}
          className={`h-8 px-2 rounded-lg flex items-center gap-1 text-xs shrink-0 transition ${
            isDark
              ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              : 'text-neutral-600 hover:text-neutral-950 hover:bg-neutral-300'
          }`}
          title="New File (HTML, CSS, JS, React)"
          aria-label="Create new file"
        >
          <Plus className="w-4 h-4" />
        </button>

        {/* Import Files / Folder Button */}
        <button
          onClick={onOpenImportExport}
          className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium shrink-0 transition border ${
            isDark
              ? 'bg-sky-500/10 border-sky-500/30 text-sky-300 hover:bg-sky-500/20'
              : 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100'
          }`}
          title="Import / Export Files & Folders"
          aria-label="Import files or folder"
        >
          <FolderUp className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden sm:inline">Import / Export</span>
        </button>
      </div>

      {/* Right Controls: Save Button */}
      <div className="flex items-center gap-1.5 pl-2 shrink-0">
        <button
          onClick={onSave}
          className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-semibold transition ${
            isDark
              ? 'bg-neutral-800/80 hover:bg-neutral-700 text-neutral-200'
              : 'bg-neutral-300 hover:bg-neutral-400/80 text-neutral-800'
          }`}
          title="Save file locally"
          aria-label="Save changes"
        >
          <Save className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Save</span>
        </button>
      </div>

      {/* New File Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleCreateSubmit}
            className={`w-full max-w-xs p-5 rounded-2xl shadow-2xl border ${
              isDark ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-white border-neutral-200 text-neutral-900'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold">Create New File</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1 rounded text-neutral-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-400 mb-3">
              Enter filename with extension (e.g. <span className="text-sky-400">index.html</span>,{' '}
              <span className="text-sky-400">App.jsx</span>, <span className="text-sky-400">styles.css</span>,{' '}
              <span className="text-sky-400">script.js</span>, <span className="text-sky-400">data.json</span>):
            </p>
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder="e.g. Component.jsx"
              autoFocus
              className={`w-full px-3 py-2 rounded-xl text-sm font-mono border mb-4 outline-none ${
                isDark
                  ? 'bg-neutral-800 border-neutral-700 text-white focus:border-sky-500'
                  : 'bg-neutral-50 border-neutral-300 text-neutral-950 focus:border-sky-600'
              }`}
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-neutral-950 text-xs font-bold transition"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
