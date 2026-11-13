/**
 * Custom CodeMirror 6 CompletionSource wrapping PocketCode's context-aware
 * autocompleteEngine, snippets, Emmet, cross-file symbols, and image path thumbnails.
 */

import {
  CompletionContext,
  CompletionResult,
  Completion,
  CompletionInfo,
  startCompletion,
} from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { ProjectFile } from '../types/editor';
import {
  AutocompleteSuggestion,
  LanguageMode,
  detectContext,
  getSuggestions,
  getCompletionDocumentation,
  recordUsage,
} from './autocompleteEngine';
import { parseSnippetText } from './snippets';

export interface CompletionSourceOptions {
  getLanguage: () => LanguageMode;
  getFiles: () => ProjectFile[];
  getCurrentFilePath: () => string;
  getMaxItems: () => number;
  getEnabled: () => boolean;
  onPlaceholdersSet: (positions: number[]) => void;
}

interface PocketCodeCompletion extends Completion {
  suggestion: AutocompleteSuggestion;
}

const KIND_SVG_COLORS: Record<string, { color: string; path: string }> = {
  tag: {
    color: '#fb923c',
    path: '<path d="M8 3 4 8l4 5M16 3l4 5-4 5M13.5 3l-3 10" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  attribute: {
    color: '#38bdf8',
    path: '<circle cx="8" cy="8" r="2.5" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M12.5 5.5 19 12l-3.5 3.5L9 9" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round"/>',
  },
  snippet: {
    color: '#a78bfa',
    path: '<rect x="4" y="4" width="16" height="16" rx="2.5" stroke="currentColor" stroke-width="1.7" fill="none" stroke-dasharray="3 2"/><path d="M8 12h8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  },
  property: {
    color: '#2dd4bf',
    path: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  },
  keyword: {
    color: '#f472b6',
    path: '<path d="M4 6h16M4 12h10M4 18h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  },
  method: {
    color: '#facc15',
    path: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3z" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  },
  value: {
    color: '#60a5fa',
    path: '<rect x="5" y="5" width="14" height="14" rx="3" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  },
  file: {
    color: '#34d399',
    path: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" stroke-width="1.7" fill="none"/><polyline points="14 2 14 8 20 8" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  },
  color: {
    color: '#f87171',
    path: '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.7" fill="none"/>',
  },
};

export function createPocketCodeCompletionSource(options: CompletionSourceOptions) {
  return (ctx: CompletionContext): CompletionResult | null => {
    if (!options.getEnabled()) return null;

    const pos = ctx.pos;
    const state = ctx.state;
    const line = state.doc.lineAt(pos);
    const lineBefore = line.text.slice(0, pos - line.from);
    const textBeforeStart = Math.max(0, pos - 16_000);
    const fullTextBefore = state.doc.sliceString(textBeforeStart, pos);
    const language = options.getLanguage();
    const fullText =
      language === 'js'
        ? state.doc.sliceString(Math.max(0, pos - 24_000), Math.min(state.doc.length, pos + 12_000))
        : fullTextBefore;

    // Require either explicit Ctrl+Space OR at least 1 typed character / trigger character
    const wordMatch = lineBefore.match(/([a-zA-Z0-9_\-:#\.\>\*\+!@\/]+)$/);
    const wordBefore = wordMatch ? wordMatch[1] : '';

    const detection = detectContext({
      language,
      lineBefore,
      wordBefore,
      fullTextBefore,
    });

    const isTriggerChar =
      lineBefore.endsWith('<') ||
      lineBefore.endsWith('</') ||
      lineBefore.endsWith('.') ||
      lineBefore.endsWith('#') ||
      lineBefore.endsWith('@') ||
      lineBefore.endsWith(':"') ||
      lineBefore.endsWith('="') ||
      lineBefore.endsWith("='") ||
      lineBefore.endsWith('("') ||
      lineBefore.endsWith("('") ||
      lineBefore.endsWith('url(') ||
      (detection.subMode === 'css-val' &&
        (lineBefore.endsWith(':') || /\s$/.test(lineBefore)));

    if (!ctx.explicit && !detection.query && !isTriggerChar) {
      return null;
    }

    const suggestions = getSuggestions({
      language,
      lineBefore,
      wordBefore,
      fullTextBefore,
      fullText,
      files: options.getFiles(),
      currentFilePath: options.getCurrentFilePath(),
      maxItems: options.getMaxItems(),
    });

    if (suggestions.length === 0) return null;

    // Determine replacement start offset
    let replaceFrom = pos;
    if (detection.subMode === 'html-path' || detection.subMode === 'css-url') {
      replaceFrom = pos - detection.query.length;
    } else if (detection.subMode === 'css-at-rule') {
      replaceFrom = pos - detection.query.length;
    } else if (detection.subMode === 'css-selector' && detection.selectorPrefix === ':') {
      replaceFrom = pos - detection.query.length;
    } else if (detection.subMode === 'html-close-tag') {
      replaceFrom = pos - detection.query.length;
    } else if (detection.subMode === 'emmet-or-snippet' && wordBefore) {
      replaceFrom = pos - wordBefore.length;
    } else if (detection.query) {
      replaceFrom = pos - detection.query.length;
    }

    const completions: PocketCodeCompletion[] = suggestions.map((s) => ({
      label: s.label,
      detail: s.detail,
      type: s.type === 'method' ? 'function' : s.type === 'tag' ? 'type' : s.type,
      boost: s.score,
      suggestion: s,
      info: () => renderInfoPanel(s),
      apply: (view: EditorView, _completion: Completion, from: number, to: number) => {
        recordUsage(s.label);
        const parsed = parseSnippetText(s.insertText);
        const cursorAnchor = from + parsed.cursorOffset;

        if (parsed.placeholders.length > 1) {
          options.onPlaceholdersSet(parsed.placeholders.slice(1).map((p) => from + p.start));
        } else {
          options.onPlaceholdersSet([]);
        }

        view.dispatch({
          changes: { from, to, insert: parsed.text },
          selection: { anchor: cursorAnchor, head: cursorAnchor },
          scrollIntoView: true,
        });

        // Automatically open compatible value completions when cursor lands inside `: |;` or `="|"`
        if (
          (s.type === 'property' || s.type === 'attribute') &&
          parsed.cursorOffset < parsed.text.length
        ) {
          setTimeout(() => {
            if (view.dom.isConnected) {
              startCompletion(view);
            }
          }, 25);
        }
      },
    }));

    return {
      from: replaceFrom,
      to: pos,
      options: completions,
      filter: false, // Already ranked & filtered by autocompleteEngine (prefix > fuzzy > popularity)
    };
  };
}

/**
 * Custom CodeMirror addToOptions renderer for:
 * 1. Kind icon / Image thumbnail / CSS color swatch
 * 2. Matched character highlights in label
 */
export const pocketCodeCompletionOptionRenderer = [
  {
    render: (completion: Completion): Node | null => {
      const pc = completion as PocketCodeCompletion;
      const s = pc.suggestion;
      if (!s) return null;

      const wrap = document.createElement('span');
      wrap.className = 'pc-ac-icon';

      if (s.type === 'file' && s.thumbnailUrl) {
        const img = document.createElement('img');
        img.src = s.thumbnailUrl;
        img.alt = '';
        img.className = 'pc-ac-thumb';
        wrap.appendChild(img);
        return wrap;
      }

      if (s.type === 'color' && s.colorValue) {
        const swatch = document.createElement('span');
        swatch.className = 'pc-ac-color';
        swatch.style.background = s.colorValue;
        wrap.appendChild(swatch);
        return wrap;
      }

      const iconMeta = KIND_SVG_COLORS[s.type] || KIND_SVG_COLORS.keyword;
      wrap.style.color = iconMeta.color;
      wrap.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">${iconMeta.path}</svg>`;
      return wrap;
    },
    position: 20,
  },
  {
    render: (completion: Completion): Node | null => {
      const pc = completion as PocketCodeCompletion;
      const s = pc.suggestion;
      if (!s) return null;

      const labelEl = document.createElement('span');
      labelEl.className = 'cm-completionLabel pc-ac-label';
      const posSet = new Set(s.matchPositions || []);
      const text = s.label;

      for (let i = 0; i < text.length; i++) {
        if (posSet.has(i)) {
          const mark = document.createElement('mark');
          mark.className = 'pc-ac-match';
          mark.textContent = text[i];
          labelEl.appendChild(mark);
        } else {
          labelEl.appendChild(document.createTextNode(text[i]));
        }
      }
      return labelEl;
    },
    position: 50,
  },
];

function renderInfoPanel(s: AutocompleteSuggestion): CompletionInfo {
  const docs = getCompletionDocumentation(s);
  const container = document.createElement('div');
  container.className = 'pc-ac-docs';

  const header = document.createElement('div');
  header.className = 'pc-ac-docs-header';

  const title = document.createElement('span');
  title.className = 'pc-ac-docs-title';
  title.textContent = s.label;
  header.appendChild(title);

  const kind = document.createElement('span');
  kind.className = 'pc-ac-docs-kind';
  kind.textContent = s.isEmmet ? 'emmet' : s.type;
  header.appendChild(kind);
  container.appendChild(header);

  const desc = document.createElement('p');
  desc.className = 'pc-ac-docs-desc';
  desc.textContent = docs.description;
  container.appendChild(desc);

  if (docs.example) {
    const pre = document.createElement('pre');
    pre.className = 'pc-ac-docs-example';
    pre.textContent = docs.example;
    container.appendChild(pre);
  }

  return container;
}
