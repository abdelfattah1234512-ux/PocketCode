import { HTML_TAGS, HTML_ATTRIBUTES, ATTRIBUTE_VALUES, CompletionItemData } from '../data/htmlData';
import { CSS_PROPERTIES, CSS_VALUES } from '../data/cssData';
import { JS_ITEMS } from '../data/jsData';
import { CODE_SNIPPETS } from './snippets';
import { expandEmmet } from './emmet';

export type LanguageMode = 'html' | 'css' | 'js';

export interface AutocompleteSuggestion extends CompletionItemData {
  score: number;
  insertText: string;
  isEmmet?: boolean;
}

export interface AutocompleteContext {
  language: LanguageMode;
  lineBefore: string;
  wordBefore: string;
  fullTextBefore: string;
}

// User usage frequency map stored locally
const USAGE_STORAGE_KEY = 'pocketcode_usage_frequencies';

export function getUsageFrequencies(): Record<string, number> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function recordUsage(itemLabel: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const freqs = getUsageFrequencies();
    freqs[itemLabel] = (freqs[itemLabel] || 0) + 1;
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(freqs));
  } catch {
    // Ignore storage errors
  }
}

// Void HTML elements that cannot have closing tags
const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr'
]);

/**
 * Finds open, unclosed HTML tags in the text preceding the cursor
 */
export function findOpenHtmlTags(text: string): string[] {
  const tagRegex = /<\/?([a-zA-Z0-9\-]+)(?:\s+[^>]*)?\/?>/g;
  const stack: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(text)) !== null) {
    const fullTag = match[0];
    const tagName = match[1].toLowerCase();

    // Self-closing syntax like <img ... /> or void tags
    if (fullTag.endsWith('/>') || VOID_ELEMENTS.has(tagName)) {
      continue;
    }

    if (fullTag.startsWith('</')) {
      // Closing tag: pop matching tag from stack
      const lastIndex = stack.lastIndexOf(tagName);
      if (lastIndex !== -1) {
        stack.splice(lastIndex, 1);
      }
    } else {
      // Opening tag
      stack.push(tagName);
    }
  }

  // Return reversed so closest open tag is first
  return stack.reverse();
}

/**
 * Inspects position to determine contextual sub-mode in HTML
 * (e.g. inside <style>...</style>, inside <script>...</script>, inside a tag for attributes, etc.)
 */
export function detectContext(context: AutocompleteContext): {
  subMode: 'html-tag' | 'html-close-tag' | 'html-attr' | 'html-attr-val' | 'css-prop' | 'css-val' | 'js' | 'emmet-or-snippet';
  activeAttr?: string;
  activeProp?: string;
  query: string;
} {
  const { language, lineBefore, fullTextBefore } = context;

  // Determine if inside embedded <style> or <script>
  if (language === 'html') {
    const lastStyleOpen = fullTextBefore.lastIndexOf('<style');
    const lastStyleClose = fullTextBefore.lastIndexOf('</style>');
    if (lastStyleOpen > lastStyleClose && !fullTextBefore.slice(lastStyleOpen).includes('>')) {
      // Still inside <style ...> tag itself
    } else if (lastStyleOpen > lastStyleClose) {
      // Inside CSS <style> block!
      return detectCssContext(lineBefore);
    }

    const lastScriptOpen = fullTextBefore.lastIndexOf('<script');
    const lastScriptClose = fullTextBefore.lastIndexOf('</script>');
    if (lastScriptOpen > lastScriptClose && !fullTextBefore.slice(lastScriptOpen).includes('>')) {
      // Still inside <script ...> tag itself
    } else if (lastScriptOpen > lastScriptClose) {
      // Inside JavaScript <script> block!
      const jsWord = getWordAtCursor(lineBefore);
      return { subMode: 'js', query: jsWord };
    }
  }

  if (language === 'css') {
    return detectCssContext(lineBefore);
  }

  if (language === 'js') {
    const jsWord = getWordAtCursor(lineBefore);
    return { subMode: 'js', query: jsWord };
  }

  // Pure HTML mode
  // 1. Check for closing tag: </...
  const closeTagMatch = lineBefore.match(/<\/([a-zA-Z0-9\-]*)$/);
  if (closeTagMatch) {
    return { subMode: 'html-close-tag', query: closeTagMatch[1] };
  }

  // 2. Check for open bracket: <tag...
  const tagStartMatch = lineBefore.match(/<([a-zA-Z0-9\-]*)$/);
  if (tagStartMatch) {
    return { subMode: 'html-tag', query: tagStartMatch[1] };
  }

  // 3. Inside a tag: check if between '<' and '>'
  const lastLt = lineBefore.lastIndexOf('<');
  const lastGt = lineBefore.lastIndexOf('>');
  if (lastLt > lastGt) {
    // Inside a tag definition like `<input type="t` or `<div class=`
    const afterLt = lineBefore.slice(lastLt + 1);
    
    // Check if inside attribute value: attr="val or attr='val
    const attrValMatch = afterLt.match(/([a-zA-Z0-9_\-]+)=(?:["']([^"']*))$/);
    if (attrValMatch) {
      return {
        subMode: 'html-attr-val',
        activeAttr: attrValMatch[1].toLowerCase(),
        query: attrValMatch[2] || '',
      };
    }

    // Inside tag, suggesting attribute
    const attrMatch = afterLt.match(/([a-zA-Z0-9_\-]*)$/);
    return {
      subMode: 'html-attr',
      query: attrMatch ? attrMatch[1] : '',
    };
  }

  // 4. Default in HTML body: snippets, emmet, or tags
  const defaultWord = getWordAtCursor(lineBefore);
  return { subMode: 'emmet-or-snippet', query: defaultWord };
}

function detectCssContext(lineBefore: string): {
  subMode: 'css-prop' | 'css-val';
  activeProp?: string;
  query: string;
} {
  const colonIndex = lineBefore.lastIndexOf(':');
  const semicolonIndex = lineBefore.lastIndexOf(';');
  const braceIndex = lineBefore.lastIndexOf('{');

  // If there's a colon after the last semicolon and opening brace, we are in property value mode!
  if (colonIndex > semicolonIndex && colonIndex > braceIndex) {
    const beforeColon = lineBefore.slice(0, colonIndex).trim();
    const propMatch = beforeColon.match(/([a-zA-Z\-]+)$/);
    const activeProp = propMatch ? propMatch[1].toLowerCase() : '';
    const afterColon = lineBefore.slice(colonIndex + 1);
    const valMatch = afterColon.match(/([a-zA-Z0-9\-%_]*)$/);
    return {
      subMode: 'css-val',
      activeProp,
      query: valMatch ? valMatch[1] : '',
    };
  }

  // Suggesting property
  const word = getWordAtCursor(lineBefore);
  return { subMode: 'css-prop', query: word };
}

function getWordAtCursor(line: string): string {
  // Capture valid token chars including symbols for emmet/shortcuts like ! or html:5 or # or . or -
  const match = line.match(/([a-zA-Z0-9_\-:#\.\>\*\+!]+)$/);
  return match ? match[1] : '';
}

/**
 * Calculates score for matching a suggestion item with query:
 * - Exact match: 1000
 * - Starts with (prefix): 500 - index
 * - Contains: 200
 * - Fuzzy: 100
 * Plus popularity (1-100)
 * Plus learned usage frequency (freq * 20)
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
    return 1000 + item.popularity + usageBonus;
  }

  if (label.startsWith(q)) {
    return 500 + (100 - label.length) + item.popularity + usageBonus;
  }

  if (label.includes(q)) {
    return 200 + item.popularity + usageBonus;
  }

  // Substring acronym / fuzzy match: e.g. "clg" -> "console.log"
  let qIdx = 0;
  for (let i = 0; i < label.length && qIdx < q.length; i++) {
    if (label[i] === q[qIdx]) {
      qIdx++;
    }
  }

  if (qIdx === q.length) {
    return 100 + item.popularity + usageBonus;
  }

  return 0;
}

/**
 * Main Autocomplete Generator
 */
export function getSuggestions(context: AutocompleteContext): AutocompleteSuggestion[] {
  const { lineBefore, fullTextBefore, language } = context;
  const detection = detectContext(context);
  const { subMode, query, activeAttr, activeProp } = detection;
  const usageFreqs = getUsageFrequencies();

  let pool: CompletionItemData[] = [];

  // 1. Closest tag closing (</...)
  if (subMode === 'html-close-tag') {
    const openTags = findOpenHtmlTags(fullTextBefore);
    if (openTags.length > 0) {
      // Suggest closest open tag first
      const closest = openTags[0];
      return [
        {
          label: `${closest}>`,
          type: 'tag',
          popularity: 100,
          detail: `Close <${closest}>`,
          insertText: `${closest}>`,
          score: 2000,
        },
        ...openTags.slice(1).map((tag, idx) => ({
          label: `${tag}>`,
          type: 'tag' as const,
          popularity: 90 - idx * 5,
          detail: `Close <${tag}>`,
          insertText: `${tag}>`,
          score: 1500 - idx * 10,
        }))
      ];
    }
    pool = HTML_TAGS.map((t) => ({ ...t, label: `${t.label}>`, snippet: `${t.label}>` }));
  } else if (subMode === 'html-tag') {
    pool = [...HTML_TAGS, ...CODE_SNIPPETS.html];
  } else if (subMode === 'html-attr') {
    pool = HTML_ATTRIBUTES;
  } else if (subMode === 'html-attr-val') {
    if (activeAttr && ATTRIBUTE_VALUES[activeAttr]) {
      pool = ATTRIBUTE_VALUES[activeAttr];
    } else {
      pool = [];
    }
  } else if (subMode === 'css-prop') {
    pool = [...CSS_PROPERTIES, ...CODE_SNIPPETS.css];
  } else if (subMode === 'css-val') {
    if (activeProp && CSS_VALUES[activeProp]) {
      pool = CSS_VALUES[activeProp];
    } else {
      pool = [];
    }
  } else if (subMode === 'js') {
    pool = [...JS_ITEMS, ...CODE_SNIPPETS.js];
  } else {
    // emmet-or-snippet in HTML body
    pool = [...HTML_TAGS, ...CODE_SNIPPETS.html];

    // Check if query is an Emmet expression
    const emmetExpanded = expandEmmet(query);
    if (emmetExpanded) {
      const emmetItem: AutocompleteSuggestion = {
        label: query,
        type: 'snippet',
        popularity: 100,
        detail: `Emmet: ${query}`,
        insertText: emmetExpanded,
        score: 3000,
        isEmmet: true,
      };
      // Place Emmet right at the top!
      const otherRanked = rankAndFilter(pool, query, usageFreqs);
      return [emmetItem, ...otherRanked.filter((s) => s.label !== query)];
    }
  }

  return rankAndFilter(pool, query, usageFreqs);
}

function rankAndFilter(
  pool: CompletionItemData[],
  query: string,
  usageFreqs: Record<string, number>
): AutocompleteSuggestion[] {
  const scored: AutocompleteSuggestion[] = [];

  for (const item of pool) {
    const score = rankSuggestion(item, query, usageFreqs);
    if (score > 0) {
      scored.push({
        ...item,
        score,
        insertText: item.snippet || item.label,
      });
    }
  }

  // Sort descending by score
  scored.sort((a, b) => b.score - a.score);

  // Return top 25 suggestions for optimal mobile performance
  return scored.slice(0, 25);
}
