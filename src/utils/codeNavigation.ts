/**
 * Offline code navigation helpers:
 * - Document symbol extraction (Go to Symbol / Ctrl+Shift+O & Breadcrumbs)
 * - Enclosing symbol lookup for the current cursor line
 * - Go to Definition resolver (F12) for local files, JS symbols, CSS rules/vars, and HTML ids
 */

import { ProjectFile, detectLanguageFromName } from '../types/editor';
import { findFileByPath } from './pathUtils';

export type DocumentSymbolKind =
  | 'function'
  | 'class'
  | 'method'
  | 'variable'
  | 'property'
  | 'selector'
  | 'media'
  | 'keyframe'
  | 'element'
  | 'heading'
  | 'script'
  | 'style';

export interface DocumentSymbol {
  name: string;
  kind: DocumentSymbolKind;
  line: number;
  column: number;
  endLine?: number;
  detail?: string;
}

export interface DefinitionTarget {
  fileId: string;
  line: number;
  column: number;
  label: string;
  kind: 'file' | 'symbol' | 'css-selector' | 'css-var' | 'html-id';
}

const MAX_SCAN_CHARS = 120_000;

const JS_CONTROL_KEYWORDS = new Set([
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'catch',
  'finally',
  'try',
  'return',
  'throw',
  'typeof',
  'await',
  'new',
  'delete',
  'void',
  'function',
  'class',
  'with',
  'yield',
]);

function offsetToLineCol(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lastNewline = -1;
  const clamped = Math.min(Math.max(0, offset), text.length);
  for (let i = 0; i < clamped; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lastNewline = i;
    }
  }
  return { line, column: clamped - lastNewline };
}

function findMatchingBraceLine(lines: string[], startLineIdx: number): number | undefined {
  let depth = 0;
  let opened = false;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inBlockComment = false;

  for (let l = startLineIdx; l < lines.length; l++) {
    const line = lines[l];
    let inLineComment = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = i + 1 < line.length ? line[i + 1] : '';

      if (inLineComment) break;
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inSingle) {
        if (ch === '\\') i++;
        else if (ch === "'") inSingle = false;
        continue;
      }
      if (inDouble) {
        if (ch === '\\') i++;
        else if (ch === '"') inDouble = false;
        continue;
      }
      if (inTemplate) {
        if (ch === '\\') i++;
        else if (ch === '`') inTemplate = false;
        continue;
      }

      if (ch === '/' && next === '/') {
        inLineComment = true;
        break;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === "'") {
        inSingle = true;
        continue;
      }
      if (ch === '"') {
        inDouble = true;
        continue;
      }
      if (ch === '`') {
        inTemplate = true;
        continue;
      }

      if (ch === '{') {
        depth++;
        opened = true;
      } else if (ch === '}') {
        depth--;
        if (opened && depth <= 0) {
          return l + 1;
        }
      }
    }
    if (!opened && l > startLineIdx + 3) {
      return undefined;
    }
  }
  return undefined;
}

function extractJsSymbols(sample: string): DocumentSymbol[] {
  const symbols: DocumentSymbol[] = [];
  const lines = sample.split('\n');
  let inBlockComment = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    const lineNum = i + 1;

    if (inBlockComment) {
      if (trimmed.includes('*/')) inBlockComment = false;
      continue;
    }
    if (!trimmed || trimmed.startsWith('//')) continue;
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      continue;
    }

    // Class declaration
    const classMatch = rawLine.match(/^\s*(?:export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)/);
    if (classMatch) {
      const col = rawLine.indexOf(classMatch[1]) + 1;
      symbols.push({
        name: classMatch[1],
        kind: 'class',
        line: lineNum,
        column: col,
        endLine: findMatchingBraceLine(lines, i),
      });
      continue;
    }

    // Function declaration
    const fnMatch = rawLine.match(
      /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/
    );
    if (fnMatch) {
      const col = rawLine.indexOf(fnMatch[1]) + 1;
      symbols.push({
        name: fnMatch[1],
        kind: 'function',
        line: lineNum,
        column: col,
        endLine: findMatchingBraceLine(lines, i),
      });
      continue;
    }

    // Variable / arrow function declaration
    const varMatch = rawLine.match(
      /^\s*(?:export\s+)?(const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::[^=]+)?=\s*(.*)$/
    );
    if (varMatch && !/^\s*for\s*\(/.test(rawLine)) {
      const name = varMatch[2];
      const rhs = varMatch[3];
      const isFn =
        /^(?:async\s+)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|[A-Za-z_$][A-Za-z0-9_$]*\s*=>)/.test(
          rhs
        );
      const col = rawLine.indexOf(name) + 1;
      symbols.push({
        name,
        kind: isFn ? 'function' : 'variable',
        line: lineNum,
        column: col,
        endLine: isFn || rhs.includes('{') ? findMatchingBraceLine(lines, i) : undefined,
        detail: isFn ? undefined : varMatch[1],
      });
      continue;
    }

    // Class / object method: `methodName(args) {`
    const methodMatch = rawLine.match(
      /^\s*(?:public\s+|private\s+|protected\s+|static\s+|async\s+|get\s+|set\s+)*([A-Za-z_$][A-Za-z0-9_$]*)\s*\([^;]*\)\s*(?::[^{]+)?\{/
    );
    if (methodMatch && !JS_CONTROL_KEYWORDS.has(methodMatch[1])) {
      const name = methodMatch[1];
      const col = rawLine.indexOf(name) + 1;
      symbols.push({
        name,
        kind: 'method',
        line: lineNum,
        column: col,
        endLine: findMatchingBraceLine(lines, i),
      });
    }
  }

  return symbols;
}

function extractCssSymbols(sample: string): DocumentSymbol[] {
  const symbols: DocumentSymbol[] = [];
  const lines = sample.split('\n');
  let inBlockComment = false;
  let braceDepth = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNum = i + 1;
    let trimmed = rawLine.trim();

    if (inBlockComment) {
      if (trimmed.includes('*/')) inBlockComment = false;
      continue;
    }
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      trimmed = trimmed.replace(/\/\*.*?\*\//g, '').trim();
    }
    if (!trimmed) continue;

    // Strip inline block comments for matching
    const clean = rawLine.replace(/\/\*.*?\*\//g, '');
    const cleanTrimmed = clean.trim();

    if (cleanTrimmed.startsWith('@media') && cleanTrimmed.includes('{')) {
      const name = cleanTrimmed.slice(0, cleanTrimmed.indexOf('{')).trim();
      symbols.push({
        name,
        kind: 'media',
        line: lineNum,
        column: rawLine.indexOf('@media') + 1,
        endLine: findMatchingBraceLine(lines, i),
      });
    } else if (cleanTrimmed.startsWith('@keyframes') && cleanTrimmed.includes('{')) {
      const name = cleanTrimmed.slice(0, cleanTrimmed.indexOf('{')).trim();
      symbols.push({
        name,
        kind: 'keyframe',
        line: lineNum,
        column: rawLine.indexOf('@keyframes') + 1,
        endLine: findMatchingBraceLine(lines, i),
      });
    } else if (cleanTrimmed.includes('{') && !cleanTrimmed.startsWith('}')) {
      const selectorPart = cleanTrimmed.slice(0, cleanTrimmed.indexOf('{')).trim();
      // Skip @keyframes stops like `0%`, `100%`, `from`, `to`
      const isKeyframeStop = /^(?:from|to|\d+(?:\.\d+)?%)(?:\s*,\s*(?:from|to|\d+(?:\.\d+)?%))*$/i.test(
        selectorPart
      );
      if (selectorPart && !isKeyframeStop && !selectorPart.includes(': ')) {
        symbols.push({
          name: selectorPart.slice(0, 80),
          kind: 'selector',
          line: lineNum,
          column: Math.max(1, rawLine.search(/\S/) + 1),
          endLine: findMatchingBraceLine(lines, i),
        });
      }
    } else if (braceDepth >= 1) {
      // Custom CSS property declaration
      const varMatch = clean.match(/^\s*(--[a-zA-Z0-9_-]+)\s*:/);
      if (varMatch) {
        symbols.push({
          name: varMatch[1],
          kind: 'variable',
          line: lineNum,
          column: rawLine.indexOf(varMatch[1]) + 1,
          detail: 'CSS var',
        });
      }
    }

    for (const ch of clean) {
      if (ch === '{') braceDepth++;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    }
  }

  return symbols;
}

const HTML_LANDMARK_TAGS = new Set([
  'header',
  'nav',
  'main',
  'section',
  'article',
  'aside',
  'footer',
  'form',
]);

function findHtmlCloseLine(lines: string[], startLineIdx: number, tag: string): number | undefined {
  const openRe = new RegExp(`<${tag}(?:\\s|>)`, 'gi');
  const closeRe = new RegExp(`</${tag}\\s*>`, 'gi');
  const selfCloseRe = new RegExp(`<${tag}\\b[^>]*/>`, 'i');
  if (selfCloseRe.test(lines[startLineIdx]) && !closeRe.test(lines[startLineIdx])) {
    return undefined;
  }
  closeRe.lastIndex = 0;

  let depth = 0;
  for (let l = startLineIdx; l < lines.length; l++) {
    const line = lines[l];
    const opens = (line.match(openRe) || []).length;
    const closes = (line.match(closeRe) || []).length;
    depth += opens - closes;
    if (l >= startLineIdx && depth <= 0 && closes > 0) {
      return l + 1;
    }
  }
  return undefined;
}

function extractHtmlSymbols(sample: string): DocumentSymbol[] {
  const symbols: DocumentSymbol[] = [];
  const lines = sample.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNum = i + 1;

    // Ignore HTML comment lines
    if (rawLine.trim().startsWith('<!--')) continue;

    // Headings <h1>..<h6>
    const headingRegex = /<(h[1-6])\b[^>]*>([^<]{0,60})/gi;
    let m: RegExpExecArray | null;
    while ((m = headingRegex.exec(rawLine)) !== null) {
      const text = m[2].replace(/\s+/g, ' ').trim();
      symbols.push({
        name: text ? `${m[1].toUpperCase()}: ${text}` : m[1].toUpperCase(),
        kind: 'heading',
        line: lineNum,
        column: m.index + 1,
      });
    }

    // <script> and <style>
    const scriptStyleRegex = /<(script|style)\b([^>]*)>/gi;
    while ((m = scriptStyleRegex.exec(rawLine)) !== null) {
      const tag = m[1].toLowerCase();
      const attrs = m[2] || '';
      const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      symbols.push({
        name: srcMatch ? `<${tag}> ${srcMatch[1]}` : `<${tag}>`,
        kind: tag === 'script' ? 'script' : 'style',
        line: lineNum,
        column: m.index + 1,
        endLine: srcMatch ? undefined : findHtmlCloseLine(lines, i, tag),
      });
    }

    // Elements with id="..." or semantic landmarks
    const tagRegex = /<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
    while ((m = tagRegex.exec(rawLine)) !== null) {
      const tag = m[1].toLowerCase();
      const attrs = m[2] || '';
      const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
      if (idMatch) {
        symbols.push({
          name: `${tag}#${idMatch[1]}`,
          kind: 'element',
          line: lineNum,
          column: m.index + 1,
          endLine: findHtmlCloseLine(lines, i, tag),
        });
      } else if (HTML_LANDMARK_TAGS.has(tag)) {
        const clsMatch = attrs.match(/\bclass\s*=\s*["']([^"']+)["']/i);
        const firstCls = clsMatch ? clsMatch[1].trim().split(/\s+/)[0] : '';
        symbols.push({
          name: firstCls ? `${tag}.${firstCls}` : `<${tag}>`,
          kind: 'element',
          line: lineNum,
          column: m.index + 1,
          endLine: findHtmlCloseLine(lines, i, tag),
        });
      }
    }
  }

  return symbols;
}

function extractJsonSymbols(sample: string): DocumentSymbol[] {
  const symbols: DocumentSymbol[] = [];
  const lines = sample.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const m = rawLine.match(/^(\s{0,4})"([^"]+)"\s*:/);
    if (m) {
      symbols.push({
        name: m[2],
        kind: 'property',
        line: i + 1,
        column: m[1].length + 2,
      });
    }
  }
  return symbols;
}

function extractMarkdownSymbols(content: string): DocumentSymbol[] {
  const symbols: DocumentSymbol[] = [];
  const lines = content.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceChar = fenceMatch[1][0];
        fenceLen = fenceMatch[1].length;
      } else if (fenceMatch[1][0] === fenceChar && fenceMatch[1].length >= fenceLen) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;
    const hMatch = line.match(/^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+\s*)?$/);
    if (hMatch) {
      symbols.push({
        name: hMatch[2].trim(),
        kind: 'heading',
        line: i + 1,
        column: 1,
        detail: `H${hMatch[1].length}`,
      });
    }
  }
  return symbols;
}

/**
 * Extracts outline symbols from a document for Go to Symbol and Breadcrumbs.
 */
export function extractDocumentSymbols(
  content: string,
  language: ProjectFile['language']
): DocumentSymbol[] {
  if (!content) return [];
  const sample = content.length > MAX_SCAN_CHARS ? content.slice(0, MAX_SCAN_CHARS) : content;

  switch (language) {
    case 'css':
      return extractCssSymbols(sample);
    case 'html':
      return extractHtmlSymbols(sample);
    case 'json':
      return extractJsonSymbols(sample);
    case 'markdown':
      return extractMarkdownSymbols(sample);
    case 'js':
    case 'jsx':
    case 'tsx':
    default:
      return extractJsSymbols(sample);
  }
}

/**
 * Returns the innermost symbol enclosing `line` (1-based).
 */
export function findEnclosingSymbol(
  symbols: DocumentSymbol[],
  line: number
): DocumentSymbol | null {
  let best: DocumentSymbol | null = null;
  let bestSpan = Number.POSITIVE_INFINITY;

  for (let i = 0; i < symbols.length; i++) {
    const sym = symbols[i];
    if (sym.line > line) continue;

    if (sym.endLine !== undefined) {
      if (line <= sym.endLine) {
        const span = sym.endLine - sym.line;
        if (span <= bestSpan) {
          best = sym;
          bestSpan = span;
        }
      }
    } else if (!best || best.endLine === undefined) {
      // For flat symbols (HTML headings/landmarks, JSON keys), pick the nearest preceding one
      best = sym;
    }
  }

  return best;
}

function getWordRangeAt(lineText: string, colOffset: number, extraChars = ''): string {
  const isWordChar = (ch: string) =>
    /[A-Za-z0-9_$-]/.test(ch) || extraChars.includes(ch);
  let start = colOffset;
  let end = colOffset;
  while (start > 0 && isWordChar(lineText[start - 1])) start--;
  while (end < lineText.length && isWordChar(lineText[end])) end++;
  return lineText.slice(start, end);
}

function findQuotedValueAt(lineText: string, colOffset: number): { value: string; before: string } | null {
  // Check single or double quotes spanning colOffset
  for (let i = 0; i < lineText.length; i++) {
    const q = lineText[i];
    if (q !== '"' && q !== "'") continue;
    let end = i + 1;
    while (end < lineText.length && lineText[end] !== q) {
      if (lineText[end] === '\\') end++;
      end++;
    }
    if (end < lineText.length && colOffset >= i && colOffset <= end) {
      return {
        value: lineText.slice(i + 1, end),
        before: lineText.slice(0, i),
      };
    }
    i = end;
  }
  return null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findFileWithJsExtensions(
  allFiles: ProjectFile[],
  rawPath: string,
  contextFilePath: string
): ProjectFile | undefined {
  const direct = findFileByPath(allFiles, rawPath, contextFilePath);
  if (direct) return direct;

  if (!/\.[a-zA-Z0-9]+$/.test(rawPath)) {
    const exts = ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.json', '.css', '.html'];
    for (const ext of exts) {
      const candidate = findFileByPath(allFiles, `${rawPath}${ext}`, contextFilePath);
      if (candidate) return candidate;
    }
  }
  return undefined;
}

function findRegexInFiles(
  files: ProjectFile[],
  pattern: RegExp,
  kind: DefinitionTarget['kind'],
  label: string
): DefinitionTarget | null {
  for (const f of files) {
    if (f.kind !== 'text' || !f.content) continue;
    const match = pattern.exec(f.content);
    if (match && match.index !== undefined) {
      const pos = offsetToLineCol(f.content, match.index);
      return {
        fileId: f.id,
        line: pos.line,
        column: pos.column,
        label: label || f.path || f.name,
        kind,
      };
    }
  }
  return null;
}

function findDeclarationInText(text: string, identifier: string): { line: number; column: number } | null {
  const esc = escapeRegExp(identifier);
  const patterns = [
    new RegExp(`\\b(?:export\\s+(?:default\\s+)?)?(?:async\\s+)?function\\s*\\*?\\s*(${esc})\\b`),
    new RegExp(`\\b(?:export\\s+(?:default\\s+)?)?(?:abstract\\s+)?class\\s+(${esc})\\b`),
    new RegExp(`\\b(?:export\\s+)?(?:const|let|var)\\s+(${esc})\\b`),
    new RegExp(`^\\s*(?:static\\s+|async\\s+|public\\s+|private\\s+|protected\\s+)*(${esc})\\s*\\([^;]*\\)\\s*\\{`, 'm'),
  ];

  for (const regex of patterns) {
    const m = regex.exec(text);
    if (m && m.index !== undefined) {
      const idOffset = m.index + m[0].indexOf(identifier);
      return offsetToLineCol(text, idOffset);
    }
  }
  return null;
}

/**
 * Resolves a Go-to-Definition target at `cursorOffset` inside `file`.
 */
export function resolveDefinition(params: {
  file: ProjectFile;
  allFiles: ProjectFile[];
  content: string;
  cursorOffset: number;
}): DefinitionTarget | null {
  const { file, allFiles, content, cursorOffset } = params;
  if (!content) return null;

  const lineStart = content.lastIndexOf('\n', Math.max(0, cursorOffset - 1)) + 1;
  const lineEndIdx = content.indexOf('\n', cursorOffset);
  const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;
  const lineText = content.slice(lineStart, lineEnd);
  const colOffset = Math.max(0, cursorOffset - lineStart);
  const filePath = file.path || file.name;
  const lang = file.language || detectLanguageFromName(filePath);

  const quoted = findQuotedValueAt(lineText, colOffset);

  // 1. Local file references (HTML src/href, CSS url/@import, JS import/require)
  if (quoted && quoted.value.trim()) {
    const rawVal = quoted.value.trim();

    // Same-file anchor href="#id"
    if (lang === 'html' && /\bhref\s*=\s*$/.test(quoted.before) && rawVal.startsWith('#')) {
      const anchor = rawVal.slice(1);
      if (anchor) {
        const anchorRe = new RegExp(`\\bid\\s*=\\s*["']${escapeRegExp(anchor)}["']`);
        const m = anchorRe.exec(content);
        if (m && m.index !== undefined) {
          const pos = offsetToLineCol(content, m.index);
          return { fileId: file.id, line: pos.line, column: pos.column, label: `#${anchor}`, kind: 'html-id' };
        }
      }
    }

    // Direct path reference (src, href, from, require, import, @import, url)
    const looksLikeFileRef =
      /\b(?:src|href|poster|action)\s*=\s*$/.test(quoted.before) ||
      /\bfrom\s*$/.test(quoted.before) ||
      /\b(?:require|import)\s*\(\s*$/.test(quoted.before) ||
      /@import\s+$/.test(quoted.before) ||
      /url\s*\(\s*$/.test(quoted.before);

    if (looksLikeFileRef && !/^(?:https?:|data:|blob:|mailto:|tel:|\/\/|#)/i.test(rawVal)) {
      const target = findFileWithJsExtensions(allFiles, rawVal, filePath);
      if (target) {
        return {
          fileId: target.id,
          line: 1,
          column: 1,
          label: target.path || target.name,
          kind: 'file',
        };
      }
    }

    // HTML class="..." / id="..." -> matching CSS rule
    if (lang === 'html') {
      const cssFiles = allFiles.filter(
        (f) => f.kind === 'text' && (f.language === 'css' || /\.css$/i.test(f.name))
      );
      const searchTargets = [file, ...cssFiles];

      if (/\b(?:class|className)\s*=\s*$/.test(quoted.before)) {
        const token = getWordRangeAt(lineText, colOffset);
        if (token) {
          const re = new RegExp(`\\.${escapeRegExp(token)}(?![A-Za-z0-9_-])`);
          const found = findRegexInFiles(searchTargets, re, 'css-selector', `.${token}`);
          if (found) return found;
        }
      }

      if (/\bid\s*=\s*$/.test(quoted.before)) {
        const token = getWordRangeAt(lineText, colOffset);
        if (token) {
          const re = new RegExp(`#${escapeRegExp(token)}(?![A-Za-z0-9_-])`);
          const found = findRegexInFiles(searchTargets, re, 'css-selector', `#${token}`);
          if (found) return found;
        }
      }
    }

    // JS getElementById('foo') / querySelector('#foo' | '.bar')
    if (lang === 'js' || lang === 'jsx' || lang === 'tsx') {
      const htmlFiles = allFiles.filter(
        (f) => f.kind === 'text' && (f.language === 'html' || /\.html?$/i.test(f.name))
      );
      const cssFiles = allFiles.filter(
        (f) => f.kind === 'text' && (f.language === 'css' || /\.css$/i.test(f.name))
      );
      if (/getElementById\s*\(\s*$/.test(quoted.before)) {
        const idName = rawVal;
        const found = findRegexInFiles(
          htmlFiles,
          new RegExp(`\\bid\\s*=\\s*["']${escapeRegExp(idName)}["']`),
          'html-id',
          `#${idName}`
        );
        if (found) return found;
      }
      if (/querySelector(?:All)?\s*\(\s*$/.test(quoted.before)) {
        if (/^#[A-Za-z_][A-Za-z0-9_-]*$/.test(rawVal)) {
          const idName = rawVal.slice(1);
          const found = findRegexInFiles(
            htmlFiles,
            new RegExp(`\\bid\\s*=\\s*["']${escapeRegExp(idName)}["']`),
            'html-id',
            rawVal
          );
          if (found) return found;
        }
        if (/^\.[A-Za-z_-][A-Za-z0-9_-]*$/.test(rawVal)) {
          const clsName = rawVal.slice(1);
          const found =
            findRegexInFiles(
              cssFiles,
              new RegExp(`\\.${escapeRegExp(clsName)}(?![A-Za-z0-9_-])`),
              'css-selector',
              rawVal
            ) ||
            findRegexInFiles(
              htmlFiles,
              new RegExp(`\\bclass\\s*=\\s*["'][^"']*\\b${escapeRegExp(clsName)}\\b`),
              'css-selector',
              rawVal
            );
          if (found) return found;
        }
      }
    }
  }

  // CSS unquoted url(path/to/file)
  if (lang === 'css') {
    const urlMatch = lineText.match(/url\(\s*([^)'"]+)\s*\)/i);
    if (urlMatch) {
      const start = lineText.indexOf(urlMatch[0]);
      const end = start + urlMatch[0].length;
      if (colOffset >= start && colOffset <= end) {
        const target = findFileByPath(allFiles, urlMatch[1].trim(), filePath);
        if (target) {
          return {
            fileId: target.id,
            line: 1,
            column: 1,
            label: target.path || target.name,
            kind: 'file',
          };
        }
      }
    }
  }

  // 2. CSS custom property definition (`--my-var`)
  const cssVar = getWordRangeAt(lineText, colOffset, '-');
  if (cssVar.startsWith('--') && cssVar.length > 2) {
    const defRegex = new RegExp(`${escapeRegExp(cssVar)}\\s*:`);
    const curMatch = defRegex.exec(content);
    if (curMatch && curMatch.index !== undefined) {
      const pos = offsetToLineCol(content, curMatch.index);
      return { fileId: file.id, line: pos.line, column: pos.column, label: cssVar, kind: 'css-var' };
    }
    const otherCss = allFiles.filter(
      (f) => f.id !== file.id && f.kind === 'text' && (f.language === 'css' || f.language === 'html')
    );
    const otherMatch = findRegexInFiles(otherCss, defRegex, 'css-var', cssVar);
    if (otherMatch) return otherMatch;
  }

  // 3. JS/TS symbol declaration lookup (current file first, then project JS/TS files)
  if (lang === 'js' || lang === 'jsx' || lang === 'tsx') {
    const word = getWordRangeAt(lineText, colOffset);
    if (word && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(word) && !JS_CONTROL_KEYWORDS.has(word)) {
      const localDef = findDeclarationInText(content, word);
      if (localDef) {
        return {
          fileId: file.id,
          line: localDef.line,
          column: localDef.column,
          label: word,
          kind: 'symbol',
        };
      }

      const otherScripts = allFiles.filter(
        (f) =>
          f.id !== file.id &&
          f.kind === 'text' &&
          (f.language === 'js' || f.language === 'jsx' || f.language === 'tsx')
      );
      for (const other of otherScripts) {
        if (!other.content) continue;
        const remoteDef = findDeclarationInText(other.content, word);
        if (remoteDef) {
          return {
            fileId: other.id,
            line: remoteDef.line,
            column: remoteDef.column,
            label: `${word} (${other.name})`,
            kind: 'symbol',
          };
        }
      }
    }
  }

  return null;
}
