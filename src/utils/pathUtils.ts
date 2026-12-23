/**
 * Path manipulation and normalization utilities for PocketCode
 */

import { ProjectFile } from '../types/editor';
export {
  isImageFile,
  isAudioFile,
  isVideoFile,
  isBinaryFileKind,
  detectFileKind,
  getMediaMimeType,
} from '../types/editor';

/**
 * Normalizes a relative file or directory path:
 * - strips leading/trailing slashes
 * - resolves '.' and '..' segments
 * - replaces backslashes with forward slashes
 * - collapses multiple slashes
 */
export function normalizePath(inputPath: string): string {
  if (!inputPath) return '';

  // Clean query strings or hashes if present
  let clean = inputPath.split('?')[0].split('#')[0].trim();
  clean = clean.replace(/\\/g, '/');

  // Strip leading slashes
  while (clean.startsWith('/')) {
    clean = clean.slice(1);
  }

  const parts = clean.split('/');
  const resolved: string[] = [];

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === '.') {
      continue;
    }
    if (trimmed === '..') {
      if (resolved.length > 0 && resolved[resolved.length - 1] !== '..') {
        resolved.pop();
      }
    } else {
      resolved.push(trimmed);
    }
  }

  return resolved.join('/');
}

/**
 * Returns parent directory path, or empty string if at root
 */
export function getParentPath(path: string): string {
  const normalized = normalizePath(path);
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash === -1) return '';
  return normalized.slice(0, lastSlash);
}

/**
 * Returns the base name (filename with extension)
 */
export function getBaseName(path: string): string {
  const normalized = normalizePath(path);
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash === -1) return normalized;
  return normalized.slice(lastSlash + 1);
}

/**
 * Resolves a relative path reference against the directory of a context file.
 * Example:
 *   context: "css/style.css", target: "../images/logo.png" -> "images/logo.png"
 *   context: "index.html", target: "./logo.png" -> "logo.png"
 */
export function resolveRelativePath(contextFilePath: string, relativePath: string): string {
  const parent = getParentPath(contextFilePath);
  if (!parent) {
    return normalizePath(relativePath);
  }
  return normalizePath(`${parent}/${relativePath}`);
}

/**
 * Cleans a URL string from HTML src or CSS url():
 * - Decodes percent encoding (e.g. %20 -> space)
 * - Strips query strings (?v=1) and hashes (#icon)
 * - Identifies external / data / blob URLs
 */
export function cleanUrlReference(url: string): {
  cleanPath: string;
  isExternal: boolean;
} {
  const trimmed = url.trim().replace(/^['"]|['"]$/g, '');

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('#')
  ) {
    return { cleanPath: trimmed, isExternal: true };
  }

  // Strip query string and hash
  const withoutQuery = trimmed.split('?')[0].split('#')[0];
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    // Keep raw if decode fails
  }

  return {
    cleanPath: normalizePath(decoded),
    isExternal: false,
  };
}

/**
 * Finds a matching project file by path with fallback options:
 * 1. Exact normalized path match (or relative to context file)
 * 2. Basename match if unique
 * 3. Case-insensitive match
 */
export function findFileByPath(
  files: ProjectFile[],
  targetPath: string,
  contextFilePath?: string
): ProjectFile | undefined {
  const cleaned = cleanUrlReference(targetPath);
  if (cleaned.isExternal || !cleaned.cleanPath) return undefined;

  const resolved = contextFilePath
    ? resolveRelativePath(contextFilePath, cleaned.cleanPath)
    : cleaned.cleanPath;

  // 1. Exact path match
  const exact = files.find((f) => normalizePath(f.path) === resolved);
  if (exact) return exact;

  // 1b. Direct clean path without context resolution (e.g. absolute root relative)
  const rootMatch = files.find((f) => normalizePath(f.path) === cleaned.cleanPath);
  if (rootMatch) return rootMatch;

  // 2. Case-insensitive path match
  const lowerResolved = resolved.toLowerCase();
  const caseMatch = files.find((f) => normalizePath(f.path).toLowerCase() === lowerResolved);
  if (caseMatch) return caseMatch;

  // 3. Basename match (e.g. if target is "logo.png" and file is "images/logo.png")
  const targetBase = getBaseName(cleaned.cleanPath).toLowerCase();
  const baseMatches = files.filter((f) => getBaseName(f.path).toLowerCase() === targetBase);
  if (baseMatches.length === 1) {
    return baseMatches[0];
  }

  return undefined;
}

/**
 * Sanitizes a user-entered project name into a safe cross-platform directory name
 * for device internal storage (Android / ChromeOS / Desktop).
 */
export function sanitizeFolderName(rawName: string, fallback = 'PocketCode-Project'): string {
  const cleaned = (rawName || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }

  return cleaned.slice(0, 80).trim() || fallback;
}

