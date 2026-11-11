import React, { useState } from 'react';
import { ChevronUp, ChevronDown, Sparkles, Tag, AtSign, Braces, Code, Terminal, Zap } from 'lucide-react';
import { AutocompleteSuggestion, recordUsage } from '../utils/autocompleteEngine';

interface SuggestionBarProps {
  suggestions: AutocompleteSuggestion[];
  onSelectSuggestion: (suggestion: AutocompleteSuggestion) => void;
  isDark: boolean;
}

export const SuggestionBar: React.FC<SuggestionBarProps> = ({
  suggestions,
  onSelectSuggestion,
  isDark,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (suggestions.length === 0) {
    return null;
  }

  const getTypeBadge = (type: AutocompleteSuggestion['type'], isEmmet?: boolean) => {
    if (isEmmet) {
      return (
        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30">
          <Zap className="w-2.5 h-2.5" />
          Emmet
        </span>
      );
    }

    switch (type) {
      case 'tag':
        return (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
            <Tag className="w-2.5 h-2.5" />
            Tag
          </span>
        );
      case 'attribute':
        return (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/30">
            <AtSign className="w-2.5 h-2.5" />
            Attr
          </span>
        );
      case 'property':
        return (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <Braces className="w-2.5 h-2.5" />
            CSS
          </span>
        );
      case 'value':
        return (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-teal-500/20 text-teal-300 border border-teal-500/30">
            Val
          </span>
        );
      case 'keyword':
        return (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
            <Code className="w-2.5 h-2.5" />
            JS
          </span>
        );
      case 'method':
        return (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-violet-500/20 text-violet-300 border border-violet-500/30">
            <Terminal className="w-2.5 h-2.5" />
            Method
          </span>
        );
      case 'snippet':
      default:
        return (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30">
            <Sparkles className="w-2.5 h-2.5" />
            Snippet
          </span>
        );
    }
  };

  const handleSelect = (item: AutocompleteSuggestion) => {
    recordUsage(item.label);
    onSelectSuggestion(item);
  };

  return (
    <div
      className={`border-t select-none transition-colors duration-150 z-30 ${
        isDark
          ? 'bg-neutral-900/95 border-neutral-800 text-neutral-100 shadow-[0_-4px_12px_rgba(0,0,0,0.5)]'
          : 'bg-neutral-100/95 border-neutral-200 text-neutral-900 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]'
      }`}
    >
      {/* Horizontal Bar with min 44px touch targets */}
      <div className="flex items-center h-12 px-2 gap-1.5">
        <div className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1">
          {suggestions.slice(0, 15).map((item, idx) => (
            <button
              key={`${item.label}-${item.type}-${idx}`}
              onClick={() => handleSelect(item)}
              className={`h-10 min-w-max px-3 rounded-lg flex items-center gap-2 text-left transition active:scale-95 touch-manipulation border shrink-0 ${
                idx === 0
                  ? isDark
                    ? 'bg-sky-500/25 border-sky-400/60 text-white font-semibold'
                    : 'bg-sky-500/20 border-sky-500 text-neutral-950 font-semibold'
                  : isDark
                  ? 'bg-neutral-800/90 border-neutral-700/60 text-neutral-200 hover:bg-neutral-700'
                  : 'bg-white border-neutral-200 text-neutral-800 hover:bg-neutral-50 shadow-xs'
              }`}
            >
              {getTypeBadge(item.type, item.isEmmet)}
              <span className="font-mono text-xs font-bold shrink-0">{item.label}</span>
              {item.detail && (
                <span
                  className={`text-[11px] truncate max-w-[130px] hidden sm:inline ${
                    isDark ? 'text-neutral-400' : 'text-neutral-500'
                  }`}
                >
                  {item.detail}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Expand / Collapse Full Suggestions List */}
        {suggestions.length > 3 && (
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition ${
              isDark
                ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white'
                : 'bg-white border-neutral-200 text-neutral-700 hover:text-neutral-950'
            }`}
            title={isExpanded ? 'Collapse' : 'Show all suggestions'}
            aria-label={isExpanded ? 'Collapse suggestions' : 'Show all suggestions'}
          >
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Expanded Suggestions Grid */}
      {isExpanded && (
        <div
          className={`max-h-48 overflow-y-auto p-2 border-t grid grid-cols-1 sm:grid-cols-2 gap-1.5 ${
            isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}
        >
          {suggestions.map((item, idx) => (
            <button
              key={`expanded-${item.label}-${idx}`}
              onClick={() => {
                handleSelect(item);
                setIsExpanded(false);
              }}
              className={`h-11 px-3 rounded-lg flex items-center justify-between text-left transition active:scale-98 border ${
                isDark
                  ? 'bg-neutral-900 border-neutral-800 text-neutral-200 hover:bg-neutral-800'
                  : 'bg-white border-neutral-200 text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              <div className="flex items-center gap-2 overflow-hidden">
                {getTypeBadge(item.type, item.isEmmet)}
                <span className="font-mono text-xs font-semibold">{item.label}</span>
              </div>
              {item.detail && (
                <span
                  className={`text-[11px] truncate max-w-[150px] pl-2 ${
                    isDark ? 'text-neutral-400' : 'text-neutral-500'
                  }`}
                >
                  {item.detail}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
