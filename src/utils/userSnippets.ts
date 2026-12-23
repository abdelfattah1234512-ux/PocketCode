/**
 * Local offline User Snippets Manager backed by localStorage.
 * Supports VS Code-style placeholders ($1, $2, $0), per-language scoping,
 * instant autocomplete cache invalidation, and safe JSON import/export.
 */

import type { CompletionItemData } from '../data/htmlData';

export type SnippetScope = 'all' | 'html' | 'css' | 'js' | 'markdown';

export interface UserSnippet {
  id: string;
  prefix: string;
  name: string;
  description?: string;
  scope: SnippetScope;
  body: string;
  createdAt: number;
  updatedAt: number;
}

export interface UserSnippetDraft {
  id?: string;
  prefix: string;
  name: string;
  description?: string;
  scope: SnippetScope;
  body: string;
}

export const USER_SNIPPETS_STORAGE_KEY = 'pocketcode_user_snippets_v1';

const VALID_SCOPES = new Set<SnippetScope>(['all', 'html', 'css', 'js', 'markdown']);

let memoryCache: UserSnippet[] | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeUserSnippets(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function normalizeScope(raw: unknown): SnippetScope {
  if (typeof raw === 'string' && VALID_SCOPES.has(raw as SnippetScope)) {
    return raw as SnippetScope;
  }
  return 'all';
}

function sanitizeSnippet(raw: unknown): UserSnippet | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const prefix = typeof obj.prefix === 'string' ? obj.prefix.trim() : '';
  const body = typeof obj.body === 'string' ? obj.body : '';
  if (!prefix || !body) return null;
  const name =
    typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : prefix;
  const description =
    typeof obj.description === 'string' && obj.description.trim()
      ? obj.description.trim()
      : undefined;
  const now = Date.now();
  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `snp-${now}-${Math.random().toString(36).slice(2, 7)}`,
    prefix: prefix.slice(0, 64),
    name: name.slice(0, 100),
    description: description?.slice(0, 240),
    scope: normalizeScope(obj.scope),
    body: body.slice(0, 20_000),
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
  };
}

export function loadUserSnippets(): UserSnippet[] {
  if (memoryCache !== null) return memoryCache;
  if (typeof window === 'undefined' || !window.localStorage) {
    memoryCache = [];
    return memoryCache;
  }
  try {
    const raw = window.localStorage.getItem(USER_SNIPPETS_STORAGE_KEY);
    if (!raw) {
      memoryCache = [];
      return memoryCache;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      memoryCache = [];
      return memoryCache;
    }
    memoryCache = parsed
      .map(sanitizeSnippet)
      .filter((s): s is UserSnippet => s !== null);
  } catch {
    memoryCache = [];
  }
  return memoryCache;
}

export function saveUserSnippets(snippets: UserSnippet[]): void {
  memoryCache = snippets;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(USER_SNIPPETS_STORAGE_KEY, JSON.stringify(snippets));
    } catch {
      // Ignore quota errors cleanly
    }
  }
  notifyListeners();
}

export function upsertUserSnippet(
  existing: UserSnippet[],
  draft: UserSnippetDraft,
  now = Date.now()
): UserSnippet[] {
  const prefix = draft.prefix.trim();
  const body = draft.body;
  if (!prefix || !body) return existing;

  const cleanName = draft.name.trim() || prefix;
  const cleanDesc = draft.description?.trim() || undefined;
  const scope = normalizeScope(draft.scope);

  if (draft.id) {
    let found = false;
    const updated = existing.map((item) => {
      if (item.id !== draft.id) return item;
      found = true;
      return {
        ...item,
        prefix: prefix.slice(0, 64),
        name: cleanName.slice(0, 100),
        description: cleanDesc?.slice(0, 240),
        scope,
        body: body.slice(0, 20_000),
        updatedAt: now,
      };
    });
    if (found) return updated;
  }

  const created: UserSnippet = {
    id: draft.id || `snp-${now}-${Math.random().toString(36).slice(2, 7)}`,
    prefix: prefix.slice(0, 64),
    name: cleanName.slice(0, 100),
    description: cleanDesc?.slice(0, 240),
    scope,
    body: body.slice(0, 20_000),
    createdAt: now,
    updatedAt: now,
  };
  return [created, ...existing];
}

export function deleteUserSnippet(existing: UserSnippet[], id: string): UserSnippet[] {
  return existing.filter((s) => s.id !== id);
}

export function getUserSnippetsForLanguage(
  snippets: UserSnippet[],
  language: string
): UserSnippet[] {
  const normalizedLang =
    language === 'jsx' || language === 'tsx' || language === 'json'
      ? 'js'
      : language === 'markdown'
      ? 'markdown'
      : language === 'css'
      ? 'css'
      : 'html';

  return snippets.filter(
    (s) => s.scope === 'all' || s.scope === normalizedLang
  );
}

export function userSnippetsToCompletionItems(
  snippets: UserSnippet[],
  language: string
): CompletionItemData[] {
  return getUserSnippetsForLanguage(snippets, language).map((s) => ({
    label: s.prefix,
    type: 'snippet',
    popularity: 120,
    detail: `★ ${s.name}`,
    documentation: s.description || `User snippet (${s.scope})`,
    snippet: s.body,
    example: s.body.replace(/\$\d+/g, ''),
  }));
}

export function exportUserSnippetsJson(snippets: UserSnippet[]): string {
  return JSON.stringify(
    {
      format: 'pocketcode-snippets',
      version: 1,
      exportedAt: new Date().toISOString(),
      snippets: snippets.map(({ prefix, name, description, scope, body }) => ({
        prefix,
        name,
        ...(description ? { description } : {}),
        scope,
        body,
      })),
    },
    null,
    2
  );
}

export function importUserSnippetsJson(
  rawJson: string,
  existing: UserSnippet[],
  now = Date.now()
): { snippets: UserSnippet[]; added: number; updated: number; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { snippets: existing, added: 0, updated: 0, error: 'Invalid JSON syntax' };
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { snippets?: unknown }).snippets)
    ? (parsed as { snippets: unknown[] }).snippets
    : null;

  if (!list) {
    return {
      snippets: existing,
      added: 0,
      updated: 0,
      error: 'Expected a JSON array or { "snippets": [...] } object',
    };
  }

  const next = [...existing];
  let added = 0;
  let updated = 0;

  for (const entry of list) {
    const clean = sanitizeSnippet(entry);
    if (!clean) continue;
    const existingIdx = next.findIndex(
      (item) => item.prefix === clean.prefix && item.scope === clean.scope
    );
    if (existingIdx !== -1) {
      next[existingIdx] = {
        ...next[existingIdx],
        name: clean.name,
        description: clean.description,
        body: clean.body,
        updatedAt: now,
      };
      updated++;
    } else {
      next.unshift({
        ...clean,
        id: `snp-${now}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }
  }

  return { snippets: next, added, updated };
}
