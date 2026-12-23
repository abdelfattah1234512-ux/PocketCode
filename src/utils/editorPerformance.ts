/**
 * Pure performance & synchronization helpers for PocketCode.
 * Decoupled from React and CodeMirror so timing, dirty-only saving,
 * live file overlays, and minimal diff patching can be unit tested deterministically.
 */

import type { ProjectFile } from '../types/editor';

export interface DebouncedTextSyncController {
  markDirty: (fileId: string, readContent: () => string) => void;
  flush: () => void;
  cancel: () => void;
  isDirty: () => boolean;
  getActiveFileId: () => string | null;
  setActiveFileId: (fileId: string | null) => void;
}

export interface DebouncedTextSyncOptions {
  debounceMs?: number;
  maxWaitMs?: number;
  onSync: (fileId: string, content: string) => void;
}

/**
 * Debounced text push controller:
 * - Marks editor dirty without immediately copying document text
 * - Pushes text after `debounceMs` (default 250ms) of inactivity
 * - Guarantees a push after at most `maxWaitMs` (default 2000ms) during continuous typing
 * - Binds every push to `currentFileId` so late flushes never write to the wrong file
 */
export function createDebouncedTextSync(
  options: DebouncedTextSyncOptions
): DebouncedTextSyncController {
  const debounceMs = options.debounceMs ?? 250;
  const maxWaitMs = options.maxWaitMs ?? 2000;

  let dirty = false;
  let activeFileId: string | null = null;
  let latestReader: (() => string) | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let maxWaitTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimers = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (maxWaitTimer !== null) {
      clearTimeout(maxWaitTimer);
      maxWaitTimer = null;
    }
  };

  const flush = () => {
    clearTimers();
    if (!dirty || !activeFileId || !latestReader) {
      dirty = false;
      return;
    }
    const targetId = activeFileId;
    const content = latestReader();
    dirty = false;
    options.onSync(targetId, content);
  };

  const cancel = () => {
    clearTimers();
    dirty = false;
  };

  const markDirty = (fileId: string, readContent: () => string) => {
    if (activeFileId && activeFileId !== fileId && dirty) {
      flush();
    }
    activeFileId = fileId;
    latestReader = readContent;
    dirty = true;

    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(flush, debounceMs);

    if (maxWaitTimer === null) {
      maxWaitTimer = setTimeout(flush, maxWaitMs);
    }
  };

  const setActiveFileId = (fileId: string | null) => {
    if (activeFileId !== fileId) {
      if (dirty) {
        flush();
      } else {
        clearTimers();
      }
      activeFileId = fileId;
      latestReader = null;
    }
  };

  return {
    markDirty,
    flush,
    cancel,
    isDirty: () => dirty,
    getActiveFileId: () => activeFileId,
    setActiveFileId,
  };
}

export interface MinimalDiffChange {
  from: number;
  to: number;
  insert: string;
}

/**
 * Computes the smallest contiguous single replacement span between `oldText` and `newText`,
 * keeping undo diffs surgical and preserving unaffected viewport lines.
 */
export function computeMinimalDiffChange(
  oldText: string,
  newText: string
): MinimalDiffChange | null {
  if (oldText === newText) return null;

  const oldLen = oldText.length;
  const newLen = newText.length;
  let prefix = 0;

  while (prefix < oldLen && prefix < newLen && oldText.charCodeAt(prefix) === newText.charCodeAt(prefix)) {
    prefix++;
  }

  let oldEnd = oldLen;
  let newEnd = newLen;
  while (
    oldEnd > prefix &&
    newEnd > prefix &&
    oldText.charCodeAt(oldEnd - 1) === newText.charCodeAt(newEnd - 1)
  ) {
    oldEnd--;
    newEnd--;
  }

  return {
    from: prefix,
    to: oldEnd,
    insert: newText.slice(prefix, newEnd),
  };
}

/**
 * Overlays in-flight pending text changes onto `files` without cloning untouched files or Blobs.
 */
export function overlayLiveFiles(
  files: ProjectFile[],
  pendingContentMap: ReadonlyMap<string, string>
): ProjectFile[] {
  if (pendingContentMap.size === 0) return files;
  let changed = false;
  const result = files.map((file) => {
    const pending = pendingContentMap.get(file.id);
    if (pending !== undefined && file.content !== pending) {
      changed = true;
      return {
        ...file,
        content: pending,
        size: pending.length,
      };
    }
    return file;
  });
  return changed ? result : files;
}

/**
 * Collects ONLY dirty text files ready to persist, skipping untouched files and untouched image Blobs.
 */
export function collectDirtyFilesForSave(
  files: ProjectFile[],
  dirtyIds: ReadonlySet<string>,
  pendingContentMap: ReadonlyMap<string, string>,
  now = Date.now()
): { dirtyFiles: ProjectFile[]; snapshotById: Map<string, string> } {
  const dirtyFiles: ProjectFile[] = [];
  const snapshotById = new Map<string, string>();

  if (dirtyIds.size === 0) {
    return { dirtyFiles, snapshotById };
  }

  for (const file of files) {
    if (!dirtyIds.has(file.id)) continue;
    // Never overwrite untouched binary Blobs (images, audio, video) during text edits unless explicitly dirty
    const pending = pendingContentMap.get(file.id);
    if (file.kind !== 'text' && pending === undefined) {
      continue;
    }
    const content = pending !== undefined ? pending : file.content ?? '';
    const updatedFile: ProjectFile =
      pending !== undefined
        ? {
            ...file,
            content,
            size: content.length,
            updatedAt: now,
          }
        : file;
    dirtyFiles.push(updatedFile);
    if (pending !== undefined) {
      snapshotById.set(file.id, pending);
    }
  }

  return { dirtyFiles, snapshotById };
}

/**
 * Clears pending/dirty markers for each saved file ONLY if content was not modified again mid-save.
 */
export function reconcileSavedDirtyMarkers(
  dirtyIds: Set<string>,
  pendingContentMap: Map<string, string>,
  savedSnapshotById: ReadonlyMap<string, string>,
  savedIds: Iterable<string>
): void {
  for (const id of savedIds) {
    const savedContent = savedSnapshotById.get(id);
    if (savedContent === undefined) {
      dirtyIds.delete(id);
      pendingContentMap.delete(id);
      continue;
    }
    const latestPending = pendingContentMap.get(id);
    if (latestPending === undefined || latestPending === savedContent) {
      dirtyIds.delete(id);
      pendingContentMap.delete(id);
    }
  }
}
