/**
 * Safe, zero-dependency, offline Markdown parser returning structured AST blocks
 * and inline tokens so React renders elements directly (zero dangerouslySetInnerHTML / XSS risk).
 */

export type MarkdownInline =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: MarkdownInline[] }
  | { type: 'em'; children: MarkdownInline[] }
  | { type: 'strongEm'; children: MarkdownInline[] }
  | { type: 'del'; children: MarkdownInline[] }
  | { type: 'link'; href: string; children: MarkdownInline[] }
  | { type: 'image'; src: string; alt: string }
  | { type: 'break' };

export type MarkdownTableAlign = 'left' | 'center' | 'right' | null;

export interface MarkdownListItem {
  checked: boolean | null; // null = normal item, true/false = GFM task checkbox
  children: MarkdownInline[];
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; id: string; children: MarkdownInline[] }
  | { type: 'paragraph'; children: MarkdownInline[] }
  | { type: 'code'; lang: string; value: string }
  | { type: 'blockquote'; blocks: MarkdownBlock[] }
  | { type: 'list'; ordered: boolean; start: number; items: MarkdownListItem[] }
  | { type: 'hr' }
  | {
      type: 'table';
      headers: MarkdownInline[][];
      alignments: MarkdownTableAlign[];
      rows: MarkdownInline[][][];
    };

/**
 * Generates a URL-safe heading anchor slug supporting both Latin and Arabic text.
 */
export function slugifyHeading(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'section';
}

/**
 * Sanitizes Markdown link/image URLs.
 * Allows http(s), mailto, hash fragments, and safe relative project paths.
 * Blocks javascript:, vbscript:, file:, and non-image data: URIs.
 */
export function sanitizeMarkdownUrl(rawUrl: string, allowDataImage = false): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  // Strip control characters that browsers ignore when parsing protocols
  const compact = trimmed.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();

  if (compact.startsWith('#')) return trimmed;
  if (compact.startsWith('http://') || compact.startsWith('https://')) return trimmed;
  if (!allowDataImage && compact.startsWith('mailto:')) return trimmed;
  if (allowDataImage && /^data:image\/(png|jpeg|jpg|gif|webp|avif|bmp);base64,/i.test(compact)) {
    return trimmed;
  }

  // Block any other explicit scheme (e.g. javascript:, vbscript:, data:, blob:)
  if (/^[a-z][a-z0-9+.-]*:/i.test(compact)) {
    return null;
  }
  return trimmed;
}

/**
 * Parses inline Markdown syntax (code spans, images, links, bold, italic, strikethrough, escapes).
 */
export function parseInlineMarkdown(input: string): MarkdownInline[] {
  const tokens: MarkdownInline[] = [];
  let i = 0;
  let textBuf = '';

  const flushText = () => {
    if (textBuf) {
      tokens.push({ type: 'text', value: textBuf });
      textBuf = '';
    }
  };

  while (i < input.length) {
    const ch = input[i];

    // Backslash escape
    if (ch === '\\' && i + 1 < input.length && /[\\`*_{}[\]()#+\-.!~|>]/.test(input[i + 1])) {
      textBuf += input[i + 1];
      i += 2;
      continue;
    }

    // Hard line break (two trailing spaces before \n or raw \n)
    if (ch === '\n') {
      flushText();
      tokens.push({ type: 'break' });
      i++;
      continue;
    }

    // Inline code span (supports single or multiple backticks)
    if (ch === '`') {
      let ticks = 1;
      while (i + ticks < input.length && input[i + ticks] === '`') ticks++;
      const fence = '`'.repeat(ticks);
      const closeIdx = input.indexOf(fence, i + ticks);
      if (closeIdx !== -1) {
        flushText();
        let codeVal = input.slice(i + ticks, closeIdx);
        if (codeVal.length >= 2 && codeVal.startsWith(' ') && codeVal.endsWith(' ') && codeVal.trim()) {
          codeVal = codeVal.slice(1, -1);
        }
        tokens.push({ type: 'code', value: codeVal });
        i = closeIdx + ticks;
        continue;
      }
      textBuf += fence;
      i += ticks;
      continue;
    }

    // Image: ![alt](src)
    if (ch === '!' && input[i + 1] === '[') {
      const altEnd = input.indexOf(']', i + 2);
      if (altEnd !== -1 && input[altEnd + 1] === '(') {
        const urlEnd = findClosingParen(input, altEnd + 2);
        if (urlEnd !== -1) {
          const alt = input.slice(i + 2, altEnd);
          const rawSrc = input.slice(altEnd + 2, urlEnd).trim().split(/\s+/)[0] || '';
          flushText();
          tokens.push({ type: 'image', src: rawSrc, alt });
          i = urlEnd + 1;
          continue;
        }
      }
    }

    // Link: [label](url)
    if (ch === '[') {
      const labelEnd = findMatchingBracket(input, i + 1);
      if (labelEnd !== -1 && input[labelEnd + 1] === '(') {
        const urlEnd = findClosingParen(input, labelEnd + 2);
        if (urlEnd !== -1) {
          const label = input.slice(i + 1, labelEnd);
          const rawHref = input.slice(labelEnd + 2, urlEnd).trim().split(/\s+/)[0] || '';
          const safeHref = sanitizeMarkdownUrl(rawHref, false);
          flushText();
          if (safeHref) {
            tokens.push({
              type: 'link',
              href: safeHref,
              children: parseInlineMarkdown(label),
            });
          } else {
            tokens.push({ type: 'text', value: label });
          }
          i = urlEnd + 1;
          continue;
        }
      }
    }

    // Bold + Italic: ***text*** or ___text___
    if ((ch === '*' || ch === '_') && input.slice(i, i + 3) === ch.repeat(3)) {
      const closeIdx = input.indexOf(ch.repeat(3), i + 3);
      if (closeIdx !== -1 && closeIdx > i + 3) {
        flushText();
        tokens.push({
          type: 'strongEm',
          children: parseInlineMarkdown(input.slice(i + 3, closeIdx)),
        });
        i = closeIdx + 3;
        continue;
      }
    }

    // Bold: **text** or __text__
    if ((ch === '*' || ch === '_') && input[i + 1] === ch) {
      const closeIdx = input.indexOf(ch + ch, i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flushText();
        tokens.push({
          type: 'strong',
          children: parseInlineMarkdown(input.slice(i + 2, closeIdx)),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Strikethrough: ~~text~~
    if (ch === '~' && input[i + 1] === '~') {
      const closeIdx = input.indexOf('~~', i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flushText();
        tokens.push({
          type: 'del',
          children: parseInlineMarkdown(input.slice(i + 2, closeIdx)),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Italic: *text* or _text_ (avoid splitting snake_case words)
    if (ch === '*' || ch === '_') {
      const prevChar = i > 0 ? input[i - 1] : '';
      const nextChar = i + 1 < input.length ? input[i + 1] : '';
      const validOpen =
        nextChar &&
        !/\s/.test(nextChar) &&
        !(ch === '_' && /[a-zA-Z0-9]/.test(prevChar));
      if (validOpen) {
        const closeIdx = findClosingSingleEmphasis(input, i + 1, ch);
        if (closeIdx !== -1) {
          flushText();
          tokens.push({
            type: 'em',
            children: parseInlineMarkdown(input.slice(i + 1, closeIdx)),
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    textBuf += ch;
    i++;
  }

  flushText();
  return tokens;
}

function findMatchingBracket(s: string, start: number): number {
  let depth = 1;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === '[') depth++;
    else if (s[i] === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findClosingParen(s: string, start: number): number {
  let depth = 1;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === '(') depth++;
    else if (s[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findClosingSingleEmphasis(s: string, start: number, marker: string): number {
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === marker && s[i + 1] !== marker) {
      const prev = s[i - 1];
      const next = i + 1 < s.length ? s[i + 1] : '';
      if (/\s/.test(prev)) continue;
      if (marker === '_' && /[a-zA-Z0-9]/.test(next)) continue;
      return i;
    }
  }
  return -1;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let buf = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      buf += '|';
      i++;
      continue;
    }
    if (trimmed[i] === '|') {
      cells.push(buf.trim());
      buf = '';
    } else {
      buf += trimmed[i];
    }
  }
  cells.push(buf.trim());
  return cells;
}

function parseTableSeparator(line: string): MarkdownTableAlign[] | null {
  if (!line.includes('|') && !line.includes('-')) return null;
  const cells = splitTableRow(line);
  if (cells.length === 0) return null;
  const aligns: MarkdownTableAlign[] = [];
  for (const c of cells) {
    if (!/^:?-{3,}:?$/.test(c)) return null;
    if (c.startsWith(':') && c.endsWith(':')) aligns.push('center');
    else if (c.endsWith(':')) aligns.push('right');
    else if (c.startsWith(':')) aligns.push('left');
    else aligns.push(null);
  }
  return aligns;
}

const BLOCK_START_RE = /^(#{1,6}\s+|```|~~~|>\s?|[-*+]\s+|\d+\.\s+|\s*(?:---+|\*\*\*+|___+)\s*$)/;

/**
 * Parses a full Markdown document into structured AST blocks.
 */
export function parseMarkdown(source: string): MarkdownBlock[] {
  const normalized = source.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];
  const usedIds = new Map<string, number>();

  const uniqueSlug = (text: string): string => {
    const base = slugifyHeading(text);
    const count = usedIds.get(base) || 0;
    usedIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (``` or ~~~)
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const lang = fenceMatch[2] || '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length) {
        if (lines[i].match(new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`))) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code', lang, value: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^ {0,3}(?:(\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/.test(line)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // ATX heading (# ... ######)
    const headingMatch = line.match(/^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+\s*)?$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      const rawText = headingMatch[2];
      blocks.push({
        type: 'heading',
        level,
        id: uniqueSlug(rawText),
        children: parseInlineMarkdown(rawText),
      });
      i++;
      continue;
    }

    // Blockquote
    if (/^ {0,3}>/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^ {0,3}>\s?/, ''));
        i++;
      }
      blocks.push({
        type: 'blockquote',
        blocks: parseMarkdown(quoteLines.join('\n')),
      });
      continue;
    }

    // GFM Table
    if (
      i + 1 < lines.length &&
      line.includes('|') &&
      parseTableSeparator(lines[i + 1]) !== null
    ) {
      const headerCells = splitTableRow(line).map((c) => parseInlineMarkdown(c));
      const alignments = parseTableSeparator(lines[i + 1])!;
      const rows: MarkdownInline[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        const rowCells = splitTableRow(lines[i]);
        const padded: MarkdownInline[][] = headerCells.map((_, idx) =>
          parseInlineMarkdown(rowCells[idx] ?? '')
        );
        rows.push(padded);
        i++;
      }
      blocks.push({ type: 'table', headers: headerCells, alignments, rows });
      continue;
    }

    // Unordered or task list
    const ulMatch = line.match(/^ {0,3}[-*+]\s+(.*)$/);
    if (ulMatch) {
      const items: MarkdownListItem[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^ {0,3}[-*+]\s+(.*)$/);
        if (!m) break;
        const rawItem = m[1];
        const taskMatch = rawItem.match(/^\[([ xX])\]\s+(.*)$/);
        if (taskMatch) {
          items.push({
            checked: taskMatch[1].toLowerCase() === 'x',
            children: parseInlineMarkdown(taskMatch[2]),
          });
        } else {
          items.push({
            checked: null,
            children: parseInlineMarkdown(rawItem),
          });
        }
        i++;
      }
      blocks.push({ type: 'list', ordered: false, start: 1, items });
      continue;
    }

    // Ordered list
    const olMatch = line.match(/^ {0,3}(\d+)\.\s+(.*)$/);
    if (olMatch) {
      const start = parseInt(olMatch[1], 10) || 1;
      const items: MarkdownListItem[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^ {0,3}\d+\.\s+(.*)$/);
        if (!m) break;
        items.push({
          checked: null,
          children: parseInlineMarkdown(m[1]),
        });
        i++;
      }
      blocks.push({ type: 'list', ordered: true, start, items });
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      if (!cur.trim()) break;
      if (paraLines.length > 0 && BLOCK_START_RE.test(cur)) break;
      if (
        paraLines.length > 0 &&
        i + 1 < lines.length &&
        cur.includes('|') &&
        parseTableSeparator(lines[i + 1]) !== null
      ) {
        break;
      }
      paraLines.push(cur.replace(/ {2,}$/, ''));
      i++;
    }
    blocks.push({
      type: 'paragraph',
      children: parseInlineMarkdown(paraLines.join('\n')),
    });
  }

  return blocks;
}
