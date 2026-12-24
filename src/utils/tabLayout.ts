import type { ProjectFile } from '../types/editor';

export const PINNED_TABS_STORAGE_KEY = 'pocketcode_pinned_tabs_v1';

/**
 * Returns openFileIds sorted so pinned tabs always appear first,
 * preserving relative order within pinned and unpinned groups.
 */
export function sortTabsWithPinned(
  openFileIds: string[],
  pinnedIds: ReadonlySet<string> | string[]
): string[] {
  const pinnedSet = pinnedIds instanceof Set ? pinnedIds : new Set(pinnedIds);
  const pinned: string[] = [];
  const rest: string[] = [];
  for (const id of openFileIds) {
    if (pinnedSet.has(id)) {
      pinned.push(id);
    } else {
      rest.push(id);
    }
  }
  return [...pinned, ...rest];
}

/**
 * Toggles whether a file ID is present in the pinned list.
 */
export function togglePinnedId(pinnedIds: string[], fileId: string): string[] {
  if (!fileId) return pinnedIds;
  if (pinnedIds.includes(fileId)) {
    return pinnedIds.filter((id) => id !== fileId);
  }
  return [...pinnedIds, fileId];
}

/**
 * Keeps keepId and all currently pinned open tabs when closing "other" tabs.
 */
export function getCloseOthersResult(
  openFileIds: string[],
  keepId: string,
  pinnedIds: ReadonlySet<string> | string[]
): string[] {
  const pinnedSet = pinnedIds instanceof Set ? pinnedIds : new Set(pinnedIds);
  return openFileIds.filter((id) => id === keepId || pinnedSet.has(id));
}

/**
 * Keeps pinned open tabs when closing all unpinned tabs.
 */
export function getCloseAllResult(
  openFileIds: string[],
  pinnedIds: ReadonlySet<string> | string[]
): string[] {
  const pinnedSet = pinnedIds instanceof Set ? pinnedIds : new Set(pinnedIds);
  return openFileIds.filter((id) => pinnedSet.has(id));
}

/**
 * Picks a sensible default text file for the secondary split editor pane,
 * preferring another open text file and falling back to any other text file.
 */
export function pickDefaultSplitFileId(
  files: ProjectFile[],
  openFileIds: string[],
  primaryFileId: string | null
): string | null {
  const textById = new Map<string, ProjectFile>();
  for (const f of files) {
    if (f.kind === 'text' && f.name !== '.keep') {
      textById.set(f.id, f);
    }
  }

  for (const id of openFileIds) {
    if (id !== primaryFileId && textById.has(id)) {
      return id;
    }
  }

  for (const f of textById.values()) {
    if (f.id !== primaryFileId) {
      return f.id;
    }
  }

  return null;
}

export function loadPinnedTabsMap(): Record<string, string[]> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(PINNED_TABS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, string[]> = {};
    for (const [projectId, ids] of Object.entries(parsed)) {
      if (Array.isArray(ids)) {
        result[projectId] = ids.filter((x): x is string => typeof x === 'string');
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function savePinnedTabsMap(map: Record<string, string[]>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PINNED_TABS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
