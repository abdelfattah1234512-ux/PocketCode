/**
 * Cross-file search & replace engine for PocketCode projects.
 * Supports plain text, case-sensitivity, and Regular Expression matching.
 */

import { ProjectFile } from '../types/editor';

export interface SearchOptions {
  query: string;
  matchCase: boolean;
  useRegex: boolean;
}

export interface SearchMatch {
  fileId: string;
  filePath: string;
  line: number;
  column: number;
  from: number;
  to: number;
  lineText: string;
  matchText: string;
}

export interface FileSearchGroup {
  fileId: string;
  filePath: string;
  matches: SearchMatch[];
}

export function buildSearchRegex(options: SearchOptions): { regex: RegExp | null; error?: string } {
  if (!options.query) return { regex: null };
  const flags = options.matchCase ? 'g' : 'gi';
  try {
    const pattern = options.useRegex
      ? options.query
      : options.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(pattern, flags);
    return { regex };
  } catch (err) {
    return { regex: null, error: (err as Error).message };
  }
}

export function searchAcrossProjectFiles(
  files: ProjectFile[],
  options: SearchOptions,
  maxMatches = 500
): { groups: FileSearchGroup[]; totalMatches: number; error?: string } {
  const { regex, error } = buildSearchRegex(options);
  if (error) return { groups: [], totalMatches: 0, error };
  if (!regex) return { groups: [], totalMatches: 0 };

  const groups: FileSearchGroup[] = [];
  let totalMatches = 0;

  for (const file of files) {
    if (file.kind !== 'text' || file.name === '.keep' || !file.content) continue;
    if (totalMatches >= maxMatches) break;

    const matches: SearchMatch[] = [];
    const lines = file.content.split('\n');
    let lineStartOffset = 0;

    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(lineText)) !== null) {
        if (m[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        matches.push({
          fileId: file.id,
          filePath: file.path || file.name,
          line: i + 1,
          column: m.index + 1,
          from: lineStartOffset + m.index,
          to: lineStartOffset + m.index + m[0].length,
          lineText,
          matchText: m[0],
        });
        totalMatches++;
        if (totalMatches >= maxMatches) break;
      }
      lineStartOffset += lineText.length + 1;
      if (totalMatches >= maxMatches) break;
    }

    if (matches.length > 0) {
      groups.push({
        fileId: file.id,
        filePath: file.path || file.name,
        matches,
      });
    }
  }

  return { groups, totalMatches };
}

export function replaceInText(
  text: string,
  options: SearchOptions,
  replacement: string
): { nextText: string; count: number; error?: string } {
  const { regex, error } = buildSearchRegex(options);
  if (error || !regex) return { nextText: text, count: 0, error };

  let count = 0;
  const nextText = text.replace(regex, (matched) => {
    count++;
    return options.useRegex ? matched.replace(new RegExp(options.query, options.matchCase ? '' : 'i'), replacement) : replacement;
  });

  return { nextText, count };
}
