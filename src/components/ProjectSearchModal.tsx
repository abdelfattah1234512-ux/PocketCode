import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  Replace,
  CaseSensitive,
  Regex,
  X,
  FileCode,
  ChevronRight,
  ChevronDown,
  AlertCircle,
} from 'lucide-react';
import { ProjectFile } from '../types/editor';
import { searchAcrossProjectFiles, replaceInText } from '../utils/projectSearch';

interface ProjectSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  files: ProjectFile[];
  onOpenMatch: (fileId: string, line: number, column: number) => void;
  onReplaceInFile: (fileId: string, nextContent: string) => void;
  onReplaceAllAcrossProject: (updates: Array<{ fileId: string; content: string }>) => void;
  isDark: boolean;
}

export const ProjectSearchModal: React.FC<ProjectSearchModalProps> = ({
  isOpen,
  onClose,
  files,
  onOpenMatch,
  onReplaceInFile,
  onReplaceAllAcrossProject,
  isDark,
}) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [collapsedFileIds, setCollapsedFileIds] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTimeout(() => inputRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const searchResult = useMemo(() => {
    if (!query) return { groups: [], totalMatches: 0, error: undefined };
    return searchAcrossProjectFiles(files, { query, matchCase, useRegex });
  }, [files, query, matchCase, useRegex]);

  if (!isOpen) return null;

  const toggleGroup = (fileId: string) => {
    setCollapsedFileIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  const handleReplaceFile = (fileId: string) => {
    const file = files.find((f) => f.id === fileId);
    if (!file || typeof file.content !== 'string') return;
    const { nextText, count } = replaceInText(file.content, { query, matchCase, useRegex }, replacement);
    if (count > 0) {
      onReplaceInFile(fileId, nextText);
    }
  };

  const handleReplaceAll = () => {
    const updates: Array<{ fileId: string; content: string }> = [];
    for (const group of searchResult.groups) {
      const file = files.find((f) => f.id === group.fileId);
      if (!file || typeof file.content !== 'string') continue;
      const { nextText, count } = replaceInText(file.content, { query, matchCase, useRegex }, replacement);
      if (count > 0) {
        updates.push({ fileId: file.id, content: nextText });
      }
    }
    if (updates.length > 0) {
      onReplaceAllAcrossProject(updates);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-neutral-900 border-neutral-700 text-neutral-100' : 'bg-white border-neutral-300 text-neutral-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 border-b shrink-0 ${
            isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-bold">Search Across Project</h2>
            {query && !searchResult.error && (
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
                  isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-800'
                }`}
              >
                {searchResult.totalMatches} {searchResult.totalMatches === 1 ? 'match' : 'matches'} in{' '}
                {searchResult.groups.length} {searchResult.groups.length === 1 ? 'file' : 'files'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project search"
            className={`p-1.5 rounded-lg transition ${
              isDark
                ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inputs */}
        <div
          className={`p-3 border-b space-y-2 shrink-0 ${
            isDark ? 'border-neutral-800 bg-neutral-900' : 'border-neutral-200 bg-neutral-50'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${
              isDark
                ? 'bg-neutral-800 border-neutral-700 focus-within:border-sky-500'
                : 'bg-white border-neutral-300 focus-within:border-sky-500'
            }`}
          >
            <Search className="w-4 h-4 text-neutral-400 shrink-0" />
            <input
              ref={inputRef}
              dir="ltr"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onClose();
              }}
              placeholder="Search in all project files..."
              className="flex-1 bg-transparent text-sm outline-none font-mono"
            />
            <button
              type="button"
              onClick={() => setMatchCase((v) => !v)}
              title="Match Case"
              aria-label="Toggle match case"
              className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center transition ${
                matchCase
                  ? isDark
                    ? 'bg-sky-500/25 text-sky-300 border border-sky-500/40'
                    : 'bg-sky-100 text-sky-800 border border-sky-300'
                  : isDark
                  ? 'text-neutral-400 hover:text-white hover:bg-neutral-700/50'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/70'
              }`}
            >
              <CaseSensitive className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setUseRegex((v) => !v)}
              title="Use Regular Expression"
              aria-label="Toggle regular expression"
              className={`min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center transition ${
                useRegex
                  ? isDark
                    ? 'bg-sky-500/25 text-sky-300 border border-sky-500/40'
                    : 'bg-sky-100 text-sky-800 border border-sky-300'
                  : isDark
                  ? 'text-neutral-400 hover:text-white hover:bg-neutral-700/50'
                  : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/70'
              }`}
            >
              <Regex className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${
              isDark
                ? 'bg-neutral-800 border-neutral-700 focus-within:border-sky-500'
                : 'bg-white border-neutral-300 focus-within:border-sky-500'
            }`}
          >
            <Replace className="w-4 h-4 text-neutral-400 shrink-0" />
            <input
              type="text"
              dir="ltr"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder="Replace in matched files..."
              className="flex-1 bg-transparent text-sm outline-none font-mono"
            />
            <button
              type="button"
              disabled={!query || searchResult.totalMatches === 0 || Boolean(searchResult.error)}
              onClick={handleReplaceAll}
              className="min-h-[36px] px-3 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-semibold transition shrink-0"
            >
              Replace All ({searchResult.totalMatches})
            </button>
          </div>

          {searchResult.error && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Invalid RegExp: {searchResult.error}</span>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {!query ? (
            <div className="py-10 text-center text-xs text-neutral-500">
              Type text or a regular expression above to search across all text files in your project.
            </div>
          ) : searchResult.groups.length === 0 && !searchResult.error ? (
            <div className="py-10 text-center text-xs text-neutral-500">
              No matches found for{' '}
              <span className={`font-mono ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`}>
                &ldquo;{query}&rdquo;
              </span>
            </div>
          ) : (
            searchResult.groups.map((group) => {
              const isCollapsed = collapsedFileIds.has(group.fileId);
              return (
                <div
                  key={group.fileId}
                  className={`rounded-xl border overflow-hidden ${
                    isDark ? 'border-neutral-800 bg-neutral-950/50' : 'border-neutral-200 bg-neutral-50'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between px-3 py-2 border-b ${
                      isDark ? 'border-neutral-800 bg-neutral-800/50' : 'border-neutral-200 bg-neutral-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.fileId)}
                      className="flex items-center gap-2 text-xs font-bold truncate"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      )}
                      <FileCode className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span className="font-mono truncate" dir="ltr">
                        {group.filePath}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          isDark ? 'bg-neutral-700/60 text-neutral-200' : 'bg-neutral-200 text-neutral-800'
                        }`}
                      >
                        {group.matches.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleReplaceFile(group.fileId)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition shrink-0 ${
                        isDark
                          ? 'bg-neutral-700 hover:bg-sky-600 text-white'
                          : 'bg-neutral-200 hover:bg-sky-600 hover:text-white text-neutral-900'
                      }`}
                    >
                      Replace File
                    </button>
                  </div>

                  {!isCollapsed && (
                    <div className={isDark ? 'divide-y divide-neutral-800/40' : 'divide-y divide-neutral-200'}>
                      {group.matches.map((match, idx) => (
                        <button
                          key={`${match.fileId}-${match.line}-${match.column}-${idx}`}
                          type="button"
                          onClick={() => {
                            onOpenMatch(match.fileId, match.line, match.column);
                            onClose();
                          }}
                          dir="ltr"
                          className={`w-full min-h-[44px] px-3 py-2 flex items-center gap-3 text-left font-mono text-xs transition ${
                            isDark ? 'hover:bg-neutral-800/80' : 'hover:bg-neutral-200/70'
                          }`}
                        >
                          <span className="text-[11px] text-sky-500 shrink-0 w-10 text-right">
                            :{match.line}
                          </span>
                          <span className={`truncate ${isDark ? 'text-neutral-300' : 'text-neutral-800'}`}>
                            {match.lineText.trim()}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
