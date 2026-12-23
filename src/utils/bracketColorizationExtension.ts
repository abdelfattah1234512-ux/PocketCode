import type { Extension } from '@codemirror/state';
import { RangeSetBuilder } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

export const BRACKET_COLOR_COUNT = 6;
const MAX_LOOKBACK_CHARS = 20_000;

export interface BracketToken {
  pos: number;
  char: string;
  /** Nesting depth (0-based) for matched brackets, or -1 if unmatched closing bracket */
  depth: number;
  unmatched?: boolean;
}

export interface ScanBracketOptions {
  /** Inclusive start offset in `text` to collect tokens for (defaults to 0) */
  from?: number;
  /** Exclusive end offset in `text` to collect tokens for (defaults to text.length) */
  to?: number;
  /** Optional syntax-aware predicate returning true when a character offset is inside a string/comment/regex */
  shouldSkip?: (offset: number) => boolean;
}

const OPEN_TO_CLOSE: Record<string, string> = {
  '(': ')',
  '{': '}',
  '[': ']',
};

const CLOSE_TO_OPEN: Record<string, string> = {
  ')': '(',
  '}': '{',
  ']': '[',
};

const SKIP_NODE_PATTERN = /string|comment|regexp|template|escape|rawtext|doctype/i;

function isOpeningBracket(ch: string): boolean {
  return ch === '(' || ch === '{' || ch === '[';
}

function isClosingBracket(ch: string): boolean {
  return ch === ')' || ch === '}' || ch === ']';
}

/**
 * Scans `text` for nested `()`, `{}`, and `[]` brackets while skipping quoted strings,
 * template literals (including simple escaped quotes), and `//` or `/* ... *\/` comments.
 * Returns tokens only within `[from, to)`.
 */
export function scanBracketDepths(text: string, options: ScanBracketOptions = {}): BracketToken[] {
  const len = text.length;
  const from = Math.max(0, options.from ?? 0);
  const to = Math.min(len, options.to ?? len);
  const shouldSkip = options.shouldSkip;

  const tokens: BracketToken[] = [];
  const stack: string[] = [];

  let i = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;
  // Stack of brace depths for `${ ... }` expressions inside template literals
  const templateBraceDepths: number[] = [];

  while (i < to) {
    const ch = text[i];
    const next = i + 1 < len ? text[i + 1] : '';

    if (inLineComment) {
      if (ch === '\n' || ch === '\r') {
        inLineComment = false;
      }
      i++;
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    if (inSingle) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === "'") {
        inSingle = false;
      }
      i++;
      continue;
    }

    if (inDouble) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '"') {
        inDouble = false;
      }
      i++;
      continue;
    }

    if (inTemplate) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '`') {
        inTemplate = false;
        i++;
        continue;
      }
      if (ch === '$' && next === '{') {
        const depth = stack.length;
        if (i + 1 >= from && i + 1 < to && (!shouldSkip || !shouldSkip(i + 1))) {
          tokens.push({ pos: i + 1, char: '{', depth });
        }
        templateBraceDepths.push(depth);
        stack.push('{');
        inTemplate = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    // Not inside lexical string/comment
    if (!shouldSkip) {
      if (ch === '/' && next === '/') {
        inLineComment = true;
        i += 2;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 2;
        continue;
      }
      if (ch === "'") {
        inSingle = true;
        i++;
        continue;
      }
      if (ch === '"') {
        inDouble = true;
        i++;
        continue;
      }
      if (ch === '`') {
        inTemplate = true;
        i++;
        continue;
      }
    }

    if (isOpeningBracket(ch)) {
      if (shouldSkip && shouldSkip(i)) {
        i++;
        continue;
      }
      const depth = stack.length;
      stack.push(ch);
      if (i >= from) {
        tokens.push({ pos: i, char: ch, depth });
      }
      i++;
      continue;
    }

    if (isClosingBracket(ch)) {
      if (shouldSkip && shouldSkip(i)) {
        i++;
        continue;
      }
      const expectedOpen = CLOSE_TO_OPEN[ch];
      if (stack.length > 0 && stack[stack.length - 1] === expectedOpen) {
        stack.pop();
        const depth = stack.length;
        if (i >= from) {
          tokens.push({ pos: i, char: ch, depth });
        }
        // Resume template literal if this `}` closes a `${ ... }` interpolation
        if (
          ch === '}' &&
          templateBraceDepths.length > 0 &&
          templateBraceDepths[templateBraceDepths.length - 1] === depth
        ) {
          templateBraceDepths.pop();
          inTemplate = true;
        }
      } else {
        // Recover gracefully if an earlier matching opener exists on the stack
        let matchIndex = -1;
        for (let s = stack.length - 1; s >= 0; s--) {
          if (stack[s] === expectedOpen) {
            matchIndex = s;
            break;
          }
        }
        if (matchIndex !== -1) {
          stack.length = matchIndex;
          if (i >= from) {
            tokens.push({ pos: i, char: ch, depth: matchIndex });
          }
          if (
            ch === '}' &&
            templateBraceDepths.length > 0 &&
            templateBraceDepths[templateBraceDepths.length - 1] === matchIndex
          ) {
            templateBraceDepths.pop();
            inTemplate = true;
          }
        } else if (i >= from) {
          tokens.push({ pos: i, char: ch, depth: -1, unmatched: true });
        }
      }
      i++;
      continue;
    }

    i++;
  }

  return tokens;
}

const depthMarks: Decoration[] = Array.from({ length: BRACKET_COLOR_COUNT }, (_, idx) =>
  Decoration.mark({ class: `cm-bracket-depth-${idx}` })
);
const unmatchedMark = Decoration.mark({ class: 'cm-bracket-unmatched' });

function isIgnoredSyntaxNode(view: EditorView, pos: number): boolean {
  const tree = syntaxTree(view.state);
  if (!tree || pos >= tree.length) return false;
  let cur: ReturnType<typeof tree.resolveInner> | null = tree.resolveInner(pos, 1);
  while (cur) {
    if (cur.name === 'Interpolation' || cur.name === 'ScriptText' || cur.name === 'StyleText') {
      return false;
    }
    if (SKIP_NODE_PATTERN.test(cur.name)) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  if (doc.length === 0 || view.visibleRanges.length === 0) {
    return builder.finish();
  }

  const firstVisibleFrom = view.visibleRanges[0].from;
  const lastVisibleTo = view.visibleRanges[view.visibleRanges.length - 1].to;
  const scanStart = Math.max(0, firstVisibleFrom - MAX_LOOKBACK_CHARS);
  const sliceText = doc.sliceString(scanStart, lastVisibleTo);

  const visibleRanges = view.visibleRanges;
  const isInsideVisible = (docPos: number): boolean => {
    for (let r = 0; r < visibleRanges.length; r++) {
      const range = visibleRanges[r];
      if (docPos >= range.from && docPos < range.to) return true;
      if (docPos < range.from) return false;
    }
    return false;
  };

  const hasTree = syntaxTree(view.state).length > 0;
  const tokens = scanBracketDepths(sliceText, {
    from: firstVisibleFrom - scanStart,
    to: lastVisibleTo - scanStart,
    shouldSkip: hasTree ? (localOffset) => isIgnoredSyntaxNode(view, scanStart + localOffset) : undefined,
  });

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const docPos = scanStart + token.pos;
    if (docPos >= doc.length || !isInsideVisible(docPos)) continue;
    const deco = token.unmatched
      ? unmatchedMark
      : depthMarks[((token.depth % BRACKET_COLOR_COUNT) + BRACKET_COLOR_COUNT) % BRACKET_COLOR_COUNT];
    builder.add(docPos, docPos + 1, deco);
  }

  return builder.finish();
}

export const bracketColorizationExtension: Extension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildDecorations(update.view);
      }
    }
  },
  {
    decorations: (v) => v.decorations,
  }
);
