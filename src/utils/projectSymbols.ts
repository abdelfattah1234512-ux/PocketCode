/**
 * Project-wide symbol and relative path extraction for context-aware autocomplete.
 * Extracts CSS classes, IDs, local JS identifiers, and relative project file paths.
 */

import { ProjectFile, detectLanguageFromName, formatBytes } from '../types/editor';
import { normalizePath, getParentPath } from './pathUtils';
import { getImageDataUrl } from './previewRewriter';

export interface ProjectSymbolSet {
  classes: Array<{ name: string; source: string }>;
  ids: Array<{ name: string; source: string }>;
}

export interface RelativePathCandidate {
  relativePath: string;
  file: ProjectFile;
  isImage: boolean;
  thumbnailUrl?: string;
  detail: string;
}

/**
 * Compute a relative path from `fromFilePath` directory to `targetFilePath`.
 */
export function computeRelativePath(fromFilePath: string, targetFilePath: string): string {
  const fromDir = getParentPath(normalizePath(fromFilePath));
  const targetNorm = normalizePath(targetFilePath);

  if (!fromDir) return targetNorm;

  const fromParts = fromDir.split('/').filter(Boolean);
  const targetParts = targetNorm.split('/').filter(Boolean);

  let common = 0;
  while (
    common < fromParts.length &&
    common < targetParts.length &&
    fromParts[common] === targetParts[common]
  ) {
    common++;
  }

  const upCount = fromParts.length - common;
  const downParts = targetParts.slice(common);
  const parts = [...Array(upCount).fill('..'), ...downParts];
  return parts.join('/') || targetParts[targetParts.length - 1] || targetNorm;
}

/**
 * Extracts CSS classes and IDs across project HTML and CSS files.
 * Caps scan per file to keep large files fast.
 */
export function extractProjectCssAndHtmlSymbols(files: ProjectFile[]): ProjectSymbolSet {
  const classMap = new Map<string, string>();
  const idMap = new Map<string, string>();

  for (const file of files) {
    if (file.kind !== 'text' || !file.content) continue;
    const text = file.content.length > 60_000 ? file.content.slice(0, 60_000) : file.content;
    const sourceName = file.path || file.name;
    const lang = file.language || detectLanguageFromName(sourceName);

    if (lang === 'css') {
      // Match .className and #idName selectors (outside property values when possible)
      const classRegex = /(?:^|[\s,{>+~])\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g;
      let m: RegExpExecArray | null;
      while ((m = classRegex.exec(text)) !== null) {
        if (!classMap.has(m[1])) classMap.set(m[1], sourceName);
      }

      // Match #idName selectors (skip 3/6/8-char hex colors after ':' or inside rule declarations)
      const idRegex = /(?:^|[\s,{>+~])#([a-zA-Z_][a-zA-Z0-9_-]*)/g;
      while ((m = idRegex.exec(text)) !== null) {
        if (!idMap.has(m[1])) idMap.set(m[1], sourceName);
      }
    } else if (lang === 'html' || lang === 'jsx' || lang === 'tsx') {
      // Match class="..." or className="..."
      const classAttrRegex = /\b(?:class|className)\s*=\s*["']([^"']+)["']/g;
      let m: RegExpExecArray | null;
      while ((m = classAttrRegex.exec(text)) !== null) {
        for (const cls of m[1].split(/\s+/)) {
          const clean = cls.trim();
          if (clean && !classMap.has(clean)) classMap.set(clean, sourceName);
        }
      }

      // Match id="..."
      const idAttrRegex = /\bid\s*=\s*["']([^"']+)["']/g;
      while ((m = idAttrRegex.exec(text)) !== null) {
        const clean = m[1].trim();
        if (clean && !idMap.has(clean)) idMap.set(clean, sourceName);
      }
    }
  }

  return {
    classes: Array.from(classMap.entries()).map(([name, source]) => ({ name, source })),
    ids: Array.from(idMap.entries()).map(([name, source]) => ({ name, source })),
  };
}

/**
 * Extracts local variable, function, class, and parameter identifiers from JS/TS code.
 */
export function extractLocalJsIdentifiers(code: string): string[] {
  const sample = code.length > 50_000 ? code.slice(0, 50_000) : code;
  const found = new Set<string>();

  // const/let/var declarations
  const declRegex = /\b(?:const|let|var|function|class)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/g;
  let m: RegExpExecArray | null;
  while ((m = declRegex.exec(sample)) !== null) {
    found.add(m[1]);
  }

  // Destructured object/array names: const { a, b } = ...
  const destructRegex = /\b(?:const|let|var)\s*[\[{]([^\]}]+)[\]}]/g;
  while ((m = destructRegex.exec(sample)) !== null) {
    for (const part of m[1].split(',')) {
      const id = part.trim().split(/[:=]/).pop()?.trim();
      if (id && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(id)) {
        found.add(id);
      }
    }
  }

  // Arrow/function parameters: (a, b) => or function foo(a, b)
  const paramRegex = /(?:function\s*[a-zA-Z0-9_$]*\s*|(?:\b|\s))\(([^()]{1,120})\)\s*(?:=>|\{)/g;
  while ((m = paramRegex.exec(sample)) !== null) {
    for (const part of m[1].split(',')) {
      const id = part.trim().replace(/=[\s\S]*$/, '').replace(/^\.\.\./, '').trim();
      if (id && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(id)) {
        found.add(id);
      }
    }
  }

  return Array.from(found);
}

/**
 * Lists relative paths from the current file to all project files (skipping .keep & current file).
 */
export function getRelativeProjectPathCandidates(
  files: ProjectFile[],
  currentFilePath: string,
  filterExtensions?: Set<string>
): RelativePathCandidate[] {
  const currentNorm = normalizePath(currentFilePath);
  const candidates: RelativePathCandidate[] = [];

  for (const file of files) {
    if (file.name === '.keep') continue;
    const fileNorm = normalizePath(file.path || file.name);
    if (fileNorm === currentNorm) continue;

    if (filterExtensions) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!filterExtensions.has(ext) && file.kind === 'text') continue;
    }

    const relativePath = computeRelativePath(currentNorm, fileNorm);
    const isImage = file.kind === 'image';
    const thumbnailUrl = isImage ? getImageDataUrl(file) : undefined;
    const detail =
      file.kind === 'image'
        ? `Image (${formatBytes(file.size)})`
        : file.kind === 'audio'
        ? `Audio (${formatBytes(file.size)})`
        : file.kind === 'video'
        ? `Video (${formatBytes(file.size)})`
        : `${file.language?.toUpperCase() || 'File'} (${formatBytes(file.size)})`;

    candidates.push({
      relativePath,
      file,
      isImage,
      thumbnailUrl,
      detail,
    });
  }

  return candidates.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}
