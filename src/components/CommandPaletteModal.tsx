import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Command,
  FileCode,
  FileImage,
  FileText,
  CornerDownLeft,
  X,
  Hash,
  FunctionSquare,
  Box,
  Braces,
  Palette,
  Heading,
  Code2,
  Sparkles,
  Music,
  Film,
} from 'lucide-react';
import { ProjectFile } from '../types/editor';
import { DocumentSymbol, DocumentSymbolKind } from '../utils/codeNavigation';

export interface CommandPaletteItem {
  id: string;
  label: string;
  category?: string;
  shortcut?: string;
  action: () => void;
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  mode: 'command' | 'quick-open' | 'goto-line' | 'symbol';
  onClose: () => void;
  commands: CommandPaletteItem[];
  files: ProjectFile[];
  symbols?: DocumentSymbol[];
  onSelectFile: (fileId: string) => void;
  onGoToLine: (line: number) => void;
  onGoToSymbol?: (line: number, column?: number) => void;
  isDark: boolean;
}

function renderSymbolIcon(kind: DocumentSymbolKind) {
  switch (kind) {
    case 'function':
    case 'method':
      return <FunctionSquare className="w-4 h-4 text-purple-400 shrink-0" />;
    case 'class':
      return <Box className="w-4 h-4 text-amber-400 shrink-0" />;
    case 'selector':
      return <Palette className="w-4 h-4 text-sky-400 shrink-0" />;
    case 'media':
    case 'keyframe':
      return <Sparkles className="w-4 h-4 text-pink-400 shrink-0" />;
    case 'heading':
      return <Heading className="w-4 h-4 text-orange-400 shrink-0" />;
    case 'element':
      return <Code2 className="w-4 h-4 text-emerald-400 shrink-0" />;
    case 'script':
    case 'style':
      return <FileCode className="w-4 h-4 text-cyan-400 shrink-0" />;
    case 'property':
    case 'variable':
    default:
      return <Braces className="w-4 h-4 text-blue-400 shrink-0" />;
  }
}

function fuzzyScore(text: string, query: string): number {
  const t = text.toLowerCase();
  const q = query.toLowerCase().trim();
  if (!q) return 1;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (t.includes(q)) return 60;

  let qi = 0;
  let gaps = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) {
      qi++;
    } else if (qi > 0) {
      gaps++;
    }
  }
  if (qi < q.length) return -1;
  return Math.max(10, 50 - gaps);
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  mode,
  onClose,
  commands,
  files,
  symbols = [],
  onSelectFile,
  onGoToLine,
  onGoToSymbol,
  isDark,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery(
        mode === 'command' ? '>' : mode === 'goto-line' ? ':' : mode === 'symbol' ? '@' : ''
      );
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen, mode]);

  const effectiveMode = useMemo(() => {
    if (query.startsWith('>')) return 'command';
    if (query.startsWith(':')) return 'goto-line';
    if (query.startsWith('@')) return 'symbol';
    return mode;
  }, [query, mode]);

  const cleanQuery = useMemo(() => {
    if (query.startsWith('>') || query.startsWith(':') || query.startsWith('@')) {
      return query.slice(1).trim();
    }
    return query.trim();
  }, [query]);

  const results = useMemo(() => {
    if (effectiveMode === 'goto-line') {
      const lineNum = parseInt(cleanQuery, 10);
      if (!isNaN(lineNum) && lineNum > 0) {
        return [
          {
            kind: 'goto-line' as const,
            id: `goto-${lineNum}`,
            label: `Go to Line ${lineNum}`,
            detail: 'Press Enter to jump cursor',
            shortcut: 'Ctrl+G',
            run: () => onGoToLine(lineNum),
          },
        ];
      }
      return [
        {
          kind: 'goto-line' as const,
          id: 'goto-hint',
          label: 'Type a line number (e.g. :25)',
          detail: 'Jump directly to a line in the active file',
          shortcut: 'Ctrl+G',
          run: () => {},
        },
      ];
    }

    if (effectiveMode === 'command') {
      return commands
        .map((cmd) => ({
          cmd,
          score: fuzzyScore(`${cmd.category || ''} ${cmd.label}`, cleanQuery),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(({ cmd }) => ({
          kind: 'command' as const,
          id: cmd.id,
          label: cmd.label,
          detail: cmd.category || 'Command',
          shortcut: cmd.shortcut,
          run: cmd.action,
        }));
    }

    if (effectiveMode === 'symbol') {
      return symbols
        .map((sym, idx) => ({
          sym,
          idx,
          score: fuzzyScore(`${sym.name} ${sym.kind} ${sym.detail || ''}`, cleanQuery),
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.sym.line - b.sym.line))
        .map(({ sym, idx }) => ({
          kind: 'symbol' as const,
          id: `sym-${idx}-${sym.line}-${sym.name}`,
          label: sym.name,
          detail: sym.detail ? `${sym.kind} • ${sym.detail}` : sym.kind,
          symbolKind: sym.kind,
          shortcut: `Ln ${sym.line}`,
          run: () => (onGoToSymbol ? onGoToSymbol(sym.line, sym.column) : onGoToLine(sym.line)),
        }));
    }

    const visibleFiles = files.filter((f) => f.name !== '.keep');
    return visibleFiles
      .map((f) => ({
        file: f,
        score: fuzzyScore(f.path || f.name, cleanQuery),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ file }) => ({
        kind: 'file' as const,
        id: file.id,
        label: file.name,
        detail: file.path || file.name,
        fileKind: file.kind,
        run: () => onSelectFile(file.id),
      }));
  }, [effectiveMode, cleanQuery, commands, files, symbols, onGoToLine, onGoToSymbol, onSelectFile]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleSelectItem = (idx: number) => {
    const item = results[idx];
    if (!item) return;
    if (item.id === 'goto-hint') return;
    onClose();
    item.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSelectItem(selectedIndex);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-16 px-3 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100 ${
          isDark
            ? 'bg-neutral-900 border-neutral-700 text-neutral-100'
            : 'bg-white border-neutral-300 text-neutral-900'
        }`}
      >
        {/* Search Input Header */}
        <div
          className={`flex items-center gap-2.5 px-3.5 py-2.5 border-b ${
            isDark ? 'border-neutral-800 bg-neutral-950/60' : 'border-neutral-200 bg-neutral-50'
          }`}
        >
          {effectiveMode === 'command' ? (
            <Command className="w-4 h-4 text-sky-400 shrink-0" />
          ) : effectiveMode === 'goto-line' ? (
            <Hash className="w-4 h-4 text-amber-400 shrink-0" />
          ) : effectiveMode === 'symbol' ? (
            <Braces className="w-4 h-4 text-purple-400 shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-sky-400 shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            dir="auto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="File name, > command, @ symbol, or :line..."
            aria-label="Command palette or quick open search"
            className="flex-1 bg-transparent text-sm outline-none placeholder-neutral-500 font-mono"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close palette"
            className={`p-1.5 rounded-lg transition ${
              isDark
                ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Hint Bar */}
        <div
          className={`px-3.5 py-1.5 text-[11px] flex items-center justify-between border-b ${
            isDark
              ? 'border-neutral-800/80 bg-neutral-900 text-neutral-400'
              : 'border-neutral-200 bg-neutral-100/70 text-neutral-600'
          }`}
        >
          <span>
            {effectiveMode === 'command'
              ? 'Command Palette (prefix @ for symbols, : for line)'
              : effectiveMode === 'goto-line'
              ? 'Go to Line (:number)'
              : effectiveMode === 'symbol'
              ? 'Go to Symbol in File (@name)'
              : 'Quick Open File (> command, @ symbol, : line)'}
          </span>
          <span className="font-mono text-[10px] hidden sm:inline">↑↓ Navigate • ↵ Select • Esc Close</span>
        </div>

        {/* Results List */}
        <div className="max-h-[55vh] overflow-y-auto p-1.5 space-y-0.5">
          {results.length === 0 ? (
            <div className="py-8 text-center text-xs text-neutral-500">
              No matching results for &ldquo;{cleanQuery}&rdquo;
            </div>
          ) : (
            results.slice(0, 40).map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectItem(idx)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-start transition ${
                    isSelected
                      ? isDark
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-500/30'
                        : 'bg-sky-100 text-sky-950 border border-sky-300'
                      : isDark
                      ? 'hover:bg-neutral-800/80 text-neutral-200 border border-transparent'
                      : 'hover:bg-neutral-100 text-neutral-800 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.kind === 'file' ? (
                      item.fileKind === 'image' ? (
                        <FileImage className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : item.fileKind === 'audio' ? (
                        <Music className="w-4 h-4 text-pink-500 shrink-0" />
                      ) : item.fileKind === 'video' ? (
                        <Film className="w-4 h-4 text-violet-500 shrink-0" />
                      ) : item.label.match(/\.(html|css|js|jsx|ts|tsx|json)$/i) ? (
                        <FileCode className="w-4 h-4 text-sky-500 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-neutral-400 shrink-0" />
                      )
                    ) : item.kind === 'goto-line' ? (
                      <Hash className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : item.kind === 'symbol' ? (
                      renderSymbolIcon(item.symbolKind)
                    ) : (
                      <CornerDownLeft className="w-4 h-4 text-sky-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      {item.detail && (
                        <div
                          className={`text-[11px] font-mono truncate ${
                            isDark ? 'text-neutral-400' : 'text-neutral-500'
                          }`}
                        >
                          {item.detail}
                        </div>
                      )}
                    </div>
                  </div>

                  {'shortcut' in item && item.shortcut && (
                    <kbd
                      className={`px-2 py-0.5 rounded text-[10px] font-mono shrink-0 border ${
                        isDark
                          ? 'bg-neutral-800 border-neutral-700 text-neutral-300'
                          : 'bg-neutral-100 border-neutral-300 text-neutral-700'
                      }`}
                    >
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
