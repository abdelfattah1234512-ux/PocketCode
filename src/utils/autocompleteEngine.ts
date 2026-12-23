import {
  HTML_TAGS,
  HTML_ATTRIBUTES,
  HTML_TAG_ATTRIBUTES,
  ATTRIBUTE_VALUES,
  CompletionItemData,
} from '../data/htmlData';
import {
  CSS_PROPERTIES,
  CSS_VALUES,
  CSS_FUNCTIONS,
  CSS_AT_RULES,
  CSS_PSEUDO_SELECTORS,
  CSS_COLORS,
} from '../data/cssData';
import { JS_ITEMS } from '../data/jsData';
import { CODE_SNIPPETS } from './snippets';
import { loadUserSnippets, userSnippetsToCompletionItems } from './userSnippets';
import { expandEmmet } from './emmet';
import { ProjectFile } from '../types/editor';
import {
  extractProjectCssAndHtmlSymbols,
  extractLocalJsIdentifiers,
  getRelativeProjectPathCandidates,
} from './projectSymbols';

export type LanguageMode = 'html' | 'css' | 'js' | 'markdown';

export interface AutocompleteSuggestion extends CompletionItemData {
  score: number;
  insertText: string;
  isEmmet?: boolean;
  matchPositions?: number[];
}

export interface AutocompleteContext {
  language: LanguageMode;
  lineBefore: string;
  wordBefore: string;
  fullTextBefore: string;
  fullText?: string;
  files?: ProjectFile[];
  currentFilePath?: string;
  maxItems?: number;
}

export type SubMode =
  | 'html-tag'
  | 'html-close-tag'
  | 'html-attr'
  | 'html-attr-val'
  | 'html-path'
  | 'html-class-id'
  | 'css-prop'
  | 'css-val'
  | 'css-url'
  | 'css-at-rule'
  | 'css-selector'
  | 'js'
  | 'js-selector'
  | 'markdown'
  | 'emmet-or-snippet';

const USAGE_STORAGE_KEY = 'pocketcode_usage_frequencies';
const PATH_ATTRS = new Set(['src', 'href', 'poster', 'srcset', 'data-src']);

let usageFrequenciesCache: Record<string, number> | null = null;
let usageWriteTimer: ReturnType<typeof setTimeout> | null = null;

export function getUsageFrequencies(): Record<string, number> {
  if (usageFrequenciesCache !== null) return usageFrequenciesCache;
  if (typeof window === 'undefined' || !window.localStorage) {
    usageFrequenciesCache = {};
    return usageFrequenciesCache;
  }
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    usageFrequenciesCache = raw ? JSON.parse(raw) : {};
  } catch {
    usageFrequenciesCache = {};
  }
  return usageFrequenciesCache!;
}

export function recordUsage(itemLabel: string): void {
  const freqs = getUsageFrequencies();
  freqs[itemLabel] = (freqs[itemLabel] || 0) + 1;

  if (typeof window === 'undefined' || !window.localStorage) return;
  if (usageWriteTimer !== null) clearTimeout(usageWriteTimer);
  usageWriteTimer = setTimeout(() => {
    usageWriteTimer = null;
    try {
      localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(usageFrequenciesCache || {}));
    } catch {
      // Ignore storage errors
    }
  }, 500);
}

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

/**
 * Finds open, unclosed HTML tags in the text preceding the cursor.
 * Bounds scan to the last 12,000 chars for smooth 5,000-line file performance.
 */
export function findOpenHtmlTags(text: string): string[] {
  const sample = text.length > 12_000 ? text.slice(-12_000) : text;
  const tagRegex = /<\/?([a-zA-Z0-9\-]+)(?:\s+[^>]*)?\/?>/g;
  const stack: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(sample)) !== null) {
    const fullTag = match[0];
    const tagName = match[1].toLowerCase();

    if (fullTag.endsWith('/>') || VOID_ELEMENTS.has(tagName) || tagName.startsWith('!')) {
      continue;
    }

    if (fullTag.startsWith('</')) {
      const lastIndex = stack.lastIndexOf(tagName);
      if (lastIndex !== -1) {
        stack.splice(lastIndex, 1);
      }
    } else {
      stack.push(tagName);
    }
  }

  return stack.reverse();
}

export function detectContext(context: AutocompleteContext): {
  subMode: SubMode;
  activeTag?: string;
  activeAttr?: string;
  activeProp?: string;
  selectorPrefix?: '.' | '#' | ':';
  query: string;
} {
  const { language, lineBefore, fullTextBefore } = context;

  // Embedded <style> or <script> inside HTML
  if (language === 'html') {
    const sampleBefore = fullTextBefore.length > 16_000 ? fullTextBefore.slice(-16_000) : fullTextBefore;
    const lastStyleOpen = sampleBefore.lastIndexOf('<style');
    const lastStyleClose = sampleBefore.lastIndexOf('</style>');
    if (lastStyleOpen > lastStyleClose && sampleBefore.slice(lastStyleOpen).includes('>')) {
      return detectCssContext(lineBefore, sampleBefore.slice(lastStyleOpen));
    }

    const lastScriptOpen = sampleBefore.lastIndexOf('<script');
    const lastScriptClose = sampleBefore.lastIndexOf('</script>');
    if (lastScriptOpen > lastScriptClose && sampleBefore.slice(lastScriptOpen).includes('>')) {
      return detectJsContext(lineBefore);
    }
  }

  if (language === 'css') {
    return detectCssContext(lineBefore, fullTextBefore);
  }

  if (language === 'js') {
    return detectJsContext(lineBefore);
  }

  if (language === 'markdown') {
    return { subMode: 'markdown', query: getWordAtCursor(lineBefore) };
  }

  // Pure HTML mode
  const closeTagMatch = lineBefore.match(/<\/([a-zA-Z0-9\-]*)$/);
  if (closeTagMatch) {
    return { subMode: 'html-close-tag', query: closeTagMatch[1] };
  }

  const tagStartMatch = lineBefore.match(/<([a-zA-Z0-9\-]*)$/);
  if (tagStartMatch) {
    return { subMode: 'html-tag', query: tagStartMatch[1] };
  }

  const lastLt = lineBefore.lastIndexOf('<');
  const lastGt = lineBefore.lastIndexOf('>');
  if (lastLt > lastGt) {
    const afterLt = lineBefore.slice(lastLt + 1);
    const activeTagMatch = afterLt.match(/^([a-zA-Z0-9\-]+)/);
    const activeTag = activeTagMatch ? activeTagMatch[1].toLowerCase() : undefined;

    const attrValMatch = afterLt.match(/([a-zA-Z0-9_\-]+)\s*=\s*(?:["']([^"']*))$/);
    if (attrValMatch) {
      const attrName = attrValMatch[1].toLowerCase();
      const rawVal = attrValMatch[2] || '';

      if (PATH_ATTRS.has(attrName)) {
        return {
          subMode: 'html-path',
          activeTag,
          activeAttr: attrName,
          query: rawVal,
        };
      }

      if (attrName === 'class' || attrName === 'id') {
        const lastToken = rawVal.split(/\s+/).pop() || '';
        return {
          subMode: 'html-class-id',
          activeTag,
          activeAttr: attrName,
          query: lastToken,
        };
      }

      if (attrName === 'style') {
        const lastDecl = rawVal.split(';').pop() ?? rawVal;
        return detectCssContext(lastDecl, `{ ${rawVal}`);
      }

      return {
        subMode: 'html-attr-val',
        activeTag,
        activeAttr: attrName,
        query: rawVal,
      };
    }

    const attrMatch = afterLt.match(/([a-zA-Z0-9_\-]*)$/);
    return {
      subMode: 'html-attr',
      activeTag,
      query: attrMatch ? attrMatch[1] : '',
    };
  }

  const defaultWord = getWordAtCursor(lineBefore);
  return { subMode: 'emmet-or-snippet', query: defaultWord };
}

function detectJsContext(lineBefore: string): {
  subMode: 'js' | 'js-selector';
  selectorPrefix?: '.' | '#';
  query: string;
} {
  // Check for document.querySelector('.foo') or getElementById('foo')
  const qsMatch = lineBefore.match(
    /(?:querySelector|querySelectorAll|closest)\(\s*['"]([.#]?)([a-zA-Z0-9_\-]*)$/
  );
  if (qsMatch) {
    return {
      subMode: 'js-selector',
      selectorPrefix: (qsMatch[1] as '.' | '#') || undefined,
      query: qsMatch[2] || '',
    };
  }

  const byIdMatch = lineBefore.match(/getElementById\(\s*['"]([a-zA-Z0-9_\-]*)$/);
  if (byIdMatch) {
    return {
      subMode: 'js-selector',
      selectorPrefix: '#',
      query: byIdMatch[1] || '',
    };
  }

  return { subMode: 'js', query: getJsWordAtCursor(lineBefore) };
}

function detectCssContext(
  lineBefore: string,
  fullTextBefore: string
): {
  subMode: 'css-prop' | 'css-val' | 'css-url' | 'css-at-rule' | 'css-selector';
  activeProp?: string;
  selectorPrefix?: '.' | '#' | ':';
  query: string;
} {
  // 1. Inside url(...)
  const urlMatch = lineBefore.match(/url\(\s*['"]?([^'")\s]*)$/i);
  if (urlMatch) {
    return {
      subMode: 'css-url',
      query: urlMatch[1] || '',
    };
  }

  // 2. Determine if inside a `{ ... }` declaration block
  const sample = fullTextBefore.length > 8000 ? fullTextBefore.slice(-8000) : fullTextBefore;
  const lastOpenBrace = sample.lastIndexOf('{');
  const lastCloseBrace = sample.lastIndexOf('}');
  const insideBlock = lastOpenBrace > lastCloseBrace;

  // At-rule like @med
  const atMatch = lineBefore.match(/@([a-zA-Z\-]*)$/);
  if (atMatch && !insideBlock) {
    return {
      subMode: 'css-at-rule',
      query: `@${atMatch[1]}`,
    };
  }

  const colonIndex = lineBefore.lastIndexOf(':');
  const semicolonIndex = lineBefore.lastIndexOf(';');
  const braceIndex = lineBefore.lastIndexOf('{');

  if (insideBlock && colonIndex > semicolonIndex && colonIndex > braceIndex) {
    const beforeColon = lineBefore.slice(0, colonIndex).trim();
    const propMatch = beforeColon.match(/([a-zA-Z\-]+)$/);
    const activeProp = propMatch ? propMatch[1].toLowerCase() : '';
    const afterColon = lineBefore.slice(colonIndex + 1);
    const valMatch = afterColon.match(/([#a-zA-Z0-9\-%_()]*)$/);
    return {
      subMode: 'css-val',
      activeProp,
      query: valMatch ? valMatch[1] : '',
    };
  }

  // Selector level (outside block)
  if (!insideBlock) {
    const selMatch = lineBefore.match(/([.#:]?)([a-zA-Z0-9_\-]*)$/);
    if (selMatch && (selMatch[1] === '.' || selMatch[1] === '#' || selMatch[1] === ':')) {
      return {
        subMode: 'css-selector',
        selectorPrefix: selMatch[1],
        query: selMatch[1] === ':' ? `:${selMatch[2]}` : selMatch[2],
      };
    }
  }

  const word = getWordAtCursor(lineBefore);
  return { subMode: 'css-prop', query: word };
}

function getWordAtCursor(line: string): string {
  const match = line.match(/([a-zA-Z0-9_\-:#\.\>\*\+!@]+)$/);
  return match ? match[1] : '';
}

function getJsWordAtCursor(line: string): string {
  const match = line.match(/([a-zA-Z0-9_$.]+)$/);
  return match ? match[1] : '';
}

/**
 * Returns matched character indices inside `label` for highlighting in the popup,
 * or null if `query` does not match `label`.
 */
export function fuzzyMatchPositions(query: string, label: string): number[] | null {
  const q = query.toLowerCase();
  const l = label.toLowerCase();
  if (!q) return [];

  // Exact or prefix match
  if (l.startsWith(q)) {
    return Array.from({ length: q.length }, (_, i) => i);
  }

  // Contiguous substring match
  const subIdx = l.indexOf(q);
  if (subIdx !== -1) {
    return Array.from({ length: q.length }, (_, i) => subIdx + i);
  }

  // Acronym / subsequence fuzzy match
  const positions: number[] = [];
  let qIdx = 0;
  for (let i = 0; i < l.length && qIdx < q.length; i++) {
    if (l[i] === q[qIdx]) {
      positions.push(i);
      qIdx++;
    }
  }
  return qIdx === q.length ? positions : null;
}

/**
 * Tiered ranking:
 *  - Exact match: 4000
 *  - Prefix match: 2000 - length penalty (ensures ALL prefix matches beat fuzzy matches)
 *  - Substring match: 1000
 *  - Fuzzy subsequence match: 400
 *  + popularity (1-100)
 *  + learned usage bonus (0-200)
 */
export function rankSuggestion(
  item: CompletionItemData,
  query: string,
  usageFreqs: Record<string, number>
): number {
  const q = query.toLowerCase();
  const label = item.label.toLowerCase();
  const usageBonus = Math.min((usageFreqs[item.label] || 0) * 20, 200);

  if (!q) {
    return item.popularity + usageBonus;
  }

  if (label === q) {
    return 4000 + item.popularity + usageBonus;
  }

  if (label.startsWith(q)) {
    return 2000 + Math.max(0, 100 - label.length) + item.popularity + usageBonus;
  }

  const subIdx = label.indexOf(q);
  if (subIdx !== -1) {
    return 1000 + Math.max(0, 50 - subIdx) + item.popularity + usageBonus;
  }

  const fuzzy = fuzzyMatchPositions(q, label);
  if (fuzzy) {
    const spread = fuzzy[fuzzy.length - 1] - fuzzy[0];
    return 400 + Math.max(0, 40 - spread) + item.popularity + usageBonus;
  }

  return 0;
}

export function getCompletionDocumentation(item: CompletionItemData): {
  description: string;
  example?: string;
} {
  if (item.documentation) {
    return {
      description: item.documentation,
      example: item.example || (item.snippet ? item.snippet.replace(/\$\d+/g, '') : undefined),
    };
  }

  const cleanedSnippet = item.snippet ? item.snippet.replace(/\$\d+/g, '') : undefined;

  if (item.type === 'tag') {
    return {
      description: item.detail || `HTML <${item.label}> element`,
      example: cleanedSnippet || `<${item.label}></${item.label}>`,
    };
  }
  if (item.type === 'attribute') {
    return {
      description: item.detail || `HTML ${item.label} attribute`,
      example: `<div ${cleanedSnippet || `${item.label}=""`}></div>`,
    };
  }
  if (item.type === 'property') {
    return {
      description: item.detail || `CSS ${item.label} property`,
      example: cleanedSnippet || `${item.label}: value;`,
    };
  }
  if (item.type === 'file') {
    return {
      description: `Project file: ${item.filePath || item.label}`,
      example: item.detail,
    };
  }
  return {
    description: item.detail || `${item.type} completion`,
    example: cleanedSnippet && cleanedSnippet !== item.label ? cleanedSnippet : undefined,
  };
}

/**
 * Main Autocomplete Generator
 */
export function getSuggestions(context: AutocompleteContext): AutocompleteSuggestion[] {
  const { fullTextBefore, fullText, files = [], currentFilePath = 'index.html', maxItems = 50 } = context;
  const detection = detectContext(context);
  const { subMode, query, activeTag, activeAttr, activeProp, selectorPrefix } = detection;
  const usageFreqs = getUsageFrequencies();

  let pool: CompletionItemData[] = [];

  const userSnippetItems = userSnippetsToCompletionItems(
    loadUserSnippets(),
    context.language
  );

  if (subMode === 'markdown') {
    if (userSnippetItems.length === 0) return [];
    return rankAndFilter(userSnippetItems, query, usageFreqs, maxItems);
  }

  if (subMode === 'html-close-tag') {
    const openTags = findOpenHtmlTags(fullTextBefore);
    if (openTags.length > 0) {
      const filtered = query
        ? openTags.filter((t) => t.startsWith(query.toLowerCase()))
        : openTags;
      const list = filtered.length > 0 ? filtered : openTags;
      return list.slice(0, maxItems).map((tag, idx) => ({
        label: `${tag}>`,
        type: 'tag' as const,
        popularity: Math.max(50, 100 - idx * 5),
        detail: `Close <${tag}>`,
        insertText: `${tag}>`,
        score: 4500 - idx * 50,
        matchPositions: query ? fuzzyMatchPositions(query, `${tag}>`) || undefined : undefined,
      }));
    }
    pool = HTML_TAGS.map((t) => ({ ...t, label: `${t.label}>`, snippet: `${t.label}>` }));
  } else if (subMode === 'html-tag') {
    pool = [...HTML_TAGS, ...CODE_SNIPPETS.html, ...userSnippetItems];
  } else if (subMode === 'html-attr') {
    const tagSpecific = activeTag ? HTML_TAG_ATTRIBUTES[activeTag] : undefined;
    if (tagSpecific) {
      const specificSet = new Set(tagSpecific);
      pool = HTML_ATTRIBUTES.map((attr) =>
        specificSet.has(attr.label)
          ? { ...attr, popularity: Math.min(100, attr.popularity + 20), detail: `${attr.detail} (for <${activeTag}>)` }
          : attr
      );
    } else {
      pool = HTML_ATTRIBUTES;
    }
  } else if (subMode === 'html-path') {
    const candidates = getRelativeProjectPathCandidates(files, currentFilePath);
    pool = candidates.map((c) => ({
      label: c.relativePath,
      type: 'file',
      popularity: c.isImage ? 95 : 88,
      detail: c.detail,
      snippet: c.relativePath,
      thumbnailUrl: c.thumbnailUrl,
      filePath: c.file.path || c.file.name,
    }));
  } else if (subMode === 'html-class-id') {
    const symbols = extractProjectCssAndHtmlSymbols(files);
    if (activeAttr === 'class') {
      pool = symbols.classes.map((c) => ({
        label: c.name,
        type: 'value',
        popularity: 90,
        detail: `Class from ${c.source}`,
      }));
    } else {
      pool = symbols.ids.map((i) => ({
        label: i.name,
        type: 'value',
        popularity: 90,
        detail: `ID from ${i.source}`,
      }));
    }
  } else if (subMode === 'html-attr-val') {
    pool = activeAttr && ATTRIBUTE_VALUES[activeAttr] ? ATTRIBUTE_VALUES[activeAttr] : [];
  } else if (subMode === 'css-url') {
    const candidates = getRelativeProjectPathCandidates(
      files,
      currentFilePath,
      new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'woff', 'woff2', 'ttf', 'otf'])
    );
    pool = candidates.map((c) => ({
      label: c.relativePath,
      type: 'file',
      popularity: 95,
      detail: c.detail,
      snippet: c.relativePath,
      thumbnailUrl: c.thumbnailUrl,
      filePath: c.file.path || c.file.name,
    }));
  } else if (subMode === 'css-at-rule') {
    pool = CSS_AT_RULES;
  } else if (subMode === 'css-selector') {
    const symbols = extractProjectCssAndHtmlSymbols(files);
    if (selectorPrefix === '.') {
      pool = symbols.classes.map((c) => ({
        label: c.name,
        type: 'value',
        popularity: 92,
        detail: `Class from ${c.source}`,
        snippet: `${c.name} {\n  $0\n}`,
      }));
    } else if (selectorPrefix === '#') {
      pool = symbols.ids.map((id) => ({
        label: id.name,
        type: 'value',
        popularity: 92,
        detail: `ID from ${id.source}`,
        snippet: `${id.name} {\n  $0\n}`,
      }));
    } else {
      pool = CSS_PSEUDO_SELECTORS;
    }
  } else if (subMode === 'css-prop') {
    pool = [...CSS_PROPERTIES, ...CODE_SNIPPETS.css, ...userSnippetItems, ...CSS_AT_RULES];
  } else if (subMode === 'css-val') {
    const propVals = activeProp && CSS_VALUES[activeProp] ? CSS_VALUES[activeProp] : [];
    const COLOR_CAPABLE_PROPS = new Set([
      'color',
      'background',
      'background-color',
      'background-image',
      'border',
      'border-top',
      'border-right',
      'border-bottom',
      'border-left',
      'border-color',
      'outline',
      'outline-color',
      'box-shadow',
      'text-shadow',
      'text-decoration-color',
      'accent-color',
      'caret-color',
      'fill',
      'stroke',
    ]);
    const isColorProp = Boolean(activeProp && COLOR_CAPABLE_PROPS.has(activeProp));
    const prioritizedPropVals = propVals.map((item) => ({
      ...item,
      popularity: item.popularity + 30,
    }));
    const merged = isColorProp
      ? [...prioritizedPropVals, ...CSS_COLORS, ...CSS_FUNCTIONS]
      : prioritizedPropVals.length > 0
      ? [...prioritizedPropVals, ...CSS_FUNCTIONS]
      : [...CSS_COLORS, ...CSS_FUNCTIONS];

    // Deduplicate by label (keeping first / highest-specificity entry)
    const seen = new Set<string>();
    pool = merged.filter((item) => {
      if (seen.has(item.label)) return false;
      seen.add(item.label);
      return true;
    });
  } else if (subMode === 'js-selector') {
    const symbols = extractProjectCssAndHtmlSymbols(files);
    if (selectorPrefix === '#') {
      pool = symbols.ids.map((id) => ({
        label: id.name,
        type: 'value',
        popularity: 92,
        detail: `ID in ${id.source}`,
      }));
    } else if (selectorPrefix === '.') {
      pool = symbols.classes.map((c) => ({
        label: c.name,
        type: 'value',
        popularity: 92,
        detail: `Class in ${c.source}`,
      }));
    } else {
      pool = [
        ...symbols.classes.map((c) => ({
          label: `.${c.name}`,
          type: 'value' as const,
          popularity: 90,
          detail: `Class in ${c.source}`,
        })),
        ...symbols.ids.map((id) => ({
          label: `#${id.name}`,
          type: 'value' as const,
          popularity: 88,
          detail: `ID in ${id.source}`,
        })),
      ];
    }
  } else if (subMode === 'js') {
    const localIds = extractLocalJsIdentifiers(fullText || fullTextBefore);
    const knownLabels = new Set(JS_ITEMS.map((i) => i.label));
    const localItems: CompletionItemData[] = localIds
      .filter((id) => !knownLabels.has(id) && id.length > 1)
      .slice(0, 60)
      .map((id) => ({
        label: id,
        type: 'keyword',
        popularity: 85,
        detail: 'Local identifier',
      }));
    pool = [...localItems, ...JS_ITEMS, ...CODE_SNIPPETS.js, ...userSnippetItems];
  } else {
    // emmet-or-snippet in HTML body
    pool = [...HTML_TAGS, ...CODE_SNIPPETS.html, ...userSnippetItems];

    const emmetExpanded = expandEmmet(query);
    if (emmetExpanded) {
      const emmetItem: AutocompleteSuggestion = {
        label: query,
        type: 'snippet',
        popularity: 100,
        detail: `Emmet: ${query}`,
        insertText: emmetExpanded,
        score: 5000,
        isEmmet: true,
        documentation: 'Emmet abbreviation expansion',
        example: emmetExpanded,
        matchPositions: Array.from({ length: query.length }, (_, i) => i),
      };
      const otherRanked = rankAndFilter(pool, query, usageFreqs, maxItems - 1);
      return [emmetItem, ...otherRanked.filter((s) => s.label !== query)];
    }
  }

  return rankAndFilter(pool, query, usageFreqs, maxItems);
}

function rankAndFilter(
  pool: CompletionItemData[],
  query: string,
  usageFreqs: Record<string, number>,
  maxItems: number
): AutocompleteSuggestion[] {
  const scored: AutocompleteSuggestion[] = [];

  for (const item of pool) {
    const score = rankSuggestion(item, query, usageFreqs);
    if (score > 0) {
      const matchPositions = query ? fuzzyMatchPositions(query, item.label) || undefined : undefined;
      scored.push({
        ...item,
        score,
        insertText: item.snippet || item.label,
        matchPositions,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxItems);
}

export interface ContextualValuesState {
  isValuePosition: boolean;
  isEmptySlot: boolean;
  subMode: SubMode;
  contextLabel?: string;
  replaceLength: number;
  values: AutocompleteSuggestion[];
}

const VALUE_SUBMODES = new Set<SubMode>([
  'css-val',
  'css-url',
  'html-attr-val',
  'html-path',
  'html-class-id',
  'js-selector',
]);

export function isValueSubMode(subMode: SubMode): boolean {
  return VALUE_SUBMODES.has(subMode);
}

/**
 * Returns compatible contextual values for the current cursor position
 * (used both for the QuickAccessoryBar symbol/value strip and auto-popup triggers).
 */
export function getContextualValuesForCursor(
  context: AutocompleteContext
): ContextualValuesState {
  const detection = detectContext(context);
  const { subMode, activeProp, activeAttr, query } = detection;

  if (!VALUE_SUBMODES.has(subMode)) {
    return {
      isValuePosition: false,
      isEmptySlot: false,
      subMode,
      replaceLength: 0,
      values: [],
    };
  }

  const values = getSuggestions({
    ...context,
    maxItems: context.maxItems ?? 24,
  });

  let contextLabel = activeProp || activeAttr || '';
  if (!contextLabel && subMode === 'css-url') contextLabel = 'url()';
  if (!contextLabel && subMode === 'js-selector') contextLabel = 'selector';

  return {
    isValuePosition: true,
    isEmptySlot: query.length === 0,
    subMode,
    contextLabel,
    replaceLength: query.length,
    values,
  };
}

