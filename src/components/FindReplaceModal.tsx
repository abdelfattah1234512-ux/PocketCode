import React, { useState } from 'react';
import { Search, Replace, ChevronUp, ChevronDown, X, CaseSensitive } from 'lucide-react';

interface FindReplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFindNext: (query: string, matchCase: boolean) => void;
  onFindPrev: (query: string, matchCase: boolean) => void;
  onReplace: (query: string, replacement: string, matchCase: boolean) => void;
  onReplaceAll: (query: string, replacement: string, matchCase: boolean) => void;
  matchCount?: { current: number; total: number };
}

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({
  isOpen,
  onClose,
  onFindNext,
  onFindPrev,
  onReplace,
  onReplaceAll,
  matchCount,
}) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="absolute top-12 left-2 right-2 z-40 bg-neutral-900/95 border border-neutral-700 rounded-xl p-3 shadow-2xl backdrop-blur-md text-neutral-200">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-neutral-800">
        <div className="flex items-center gap-2 text-xs font-semibold text-neutral-300">
          <Search className="w-3.5 h-3.5 text-sky-400" />
          Find & Replace
        </div>
        <button
          onClick={onClose}
          aria-label="Close find and replace"
          className="p-1 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-2">
        {/* Find Input Row */}
        <div className="flex items-center gap-1.5 bg-neutral-800/80 rounded-lg px-2.5 py-1.5 border border-neutral-700/60 focus-within:border-sky-500">
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value) onFindNext(e.target.value, matchCase);
            }}
            placeholder="Find text..."
            className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 outline-none"
            autoFocus
          />
          {matchCount && query && (
            <span className="text-[11px] text-neutral-400 font-mono">
              {matchCount.total > 0 ? `${matchCount.current} of ${matchCount.total}` : 'No matches'}
            </span>
          )}
          <button
            type="button"
            onClick={() => setMatchCase(!matchCase)}
            className={`p-1 rounded text-xs transition ${
              matchCase ? 'bg-sky-500/20 text-sky-400' : 'text-neutral-400 hover:text-white'
            }`}
            title="Match Case"
            aria-label="Toggle case sensitive"
          >
            <CaseSensitive className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onFindPrev(query, matchCase)}
            disabled={!query}
            className="p-1 text-neutral-300 hover:text-white disabled:opacity-40"
            aria-label="Previous match"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onFindNext(query, matchCase)}
            disabled={!query}
            className="p-1 text-neutral-300 hover:text-white disabled:opacity-40"
            aria-label="Next match"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>

        {/* Replace Input Row */}
        <div className="flex items-center gap-1.5 bg-neutral-800/80 rounded-lg px-2.5 py-1.5 border border-neutral-700/60 focus-within:border-sky-500">
          <Replace className="w-3.5 h-3.5 text-neutral-400" />
          <input
            type="text"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            placeholder="Replace with..."
            className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 outline-none"
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onReplace(query, replacement, matchCase)}
              disabled={!query}
              className="px-2 py-1 bg-neutral-700 hover:bg-neutral-600 disabled:opacity-40 rounded text-[11px] font-medium text-white transition"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={() => onReplaceAll(query, replacement, matchCase)}
              disabled={!query}
              className="px-2 py-1 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 rounded text-[11px] font-medium text-white transition"
            >
              All
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
