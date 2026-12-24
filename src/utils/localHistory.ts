import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type { UILanguage } from '../types/editor';

export type HistorySource = 'manual' | 'autosave' | 'restore';

export interface HistorySnapshot {
  id: string;
  projectId: string;
  fileId: string;
  filePath: string;
  content: string;
  size: number;
  createdAt: number;
  source: HistorySource;
  label?: string;
}

export type DiffLineType = 'equal' | 'add' | 'del';

export interface DiffLine {
  type: DiffLineType;
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface DiffSummary {
  lines: DiffLine[];
  added: number;
  removed: number;
  truncated: boolean;
}

interface HistoryDBSchema extends DBSchema {
  snapshots: {
    key: string;
    value: HistorySnapshot;
    indexes: {
      by_file: string;
    };
  };
}

export const HISTORY_DB_NAME = 'pocketcode_history_db';
export const HISTORY_DB_VERSION = 1;
export const MAX_SNAPSHOTS_PER_FILE = 30;
export const MAX_SNAPSHOT_CHARS = 200_000;
export const AUTOSAVE_MIN_INTERVAL_MS = 60_000;
export const MAX_DIFF_WINDOW = 600;

let historyDbPromise: Promise<IDBPDatabase<HistoryDBSchema>> | null = null;
let historyDbInstance: IDBPDatabase<HistoryDBSchema> | null = null;

function getHistoryDb(): Promise<IDBPDatabase<HistoryDBSchema>> {
  if (!historyDbPromise) {
    historyDbPromise = openDB<HistoryDBSchema>(HISTORY_DB_NAME, HISTORY_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('snapshots')) {
          const store = db.createObjectStore('snapshots', { keyPath: 'id' });
          store.createIndex('by_file', 'fileId');
        }
      },
      blocked() {
        historyDbPromise = null;
        historyDbInstance = null;
      },
      blocking() {
        historyDbInstance?.close();
        historyDbInstance = null;
        historyDbPromise = null;
      },
      terminated() {
        historyDbInstance = null;
        historyDbPromise = null;
      },
    }).then((db) => {
      historyDbInstance = db;
      return db;
    });
  }
  return historyDbPromise;
}

/**
 * Close and reset cached DB promise (useful for tests or after DB deletion).
 */
export async function resetHistoryDbCache(): Promise<void> {
  const prev = historyDbInstance;
  historyDbInstance = null;
  historyDbPromise = null;
  if (prev) {
    prev.close();
  }
}

function makeSnapshotId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `snap_${Date.now()}_${rand}`;
}

function computeByteSize(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

export interface RecordSnapshotInput {
  projectId: string;
  fileId: string;
  filePath: string;
  content: string;
  source: HistorySource;
  label?: string;
  now?: number;
  minIntervalMs?: number;
}

/**
 * Saves a local history snapshot for a text file into dedicated IndexedDB.
 * Skips oversized files, identical content matching the latest snapshot,
 * and throttles 'autosave' snapshots by minIntervalMs.
 * Returns the saved snapshot or null if skipped.
 */
export async function recordHistorySnapshot(
  input: RecordSnapshotInput
): Promise<HistorySnapshot | null> {
  const {
    projectId,
    fileId,
    filePath,
    content,
    source,
    label,
    now = Date.now(),
    minIntervalMs = AUTOSAVE_MIN_INTERVAL_MS,
  } = input;

  if (!fileId || !projectId) return null;
  if (typeof content !== 'string') return null;
  if (content.length > MAX_SNAPSHOT_CHARS) return null;

  try {
    const db = await getHistoryDb();
    const existing = await db.getAllFromIndex('snapshots', 'by_file', fileId);
    existing.sort((a, b) => b.createdAt - a.createdAt);

    const latest = existing[0];
    if (latest) {
      // Skip exact duplicate unless user explicitly provided a custom label on manual save
      if (latest.content === content && !(source === 'manual' && label && label.trim())) {
        return null;
      }
      // Throttle autosave snapshots
      if (source === 'autosave' && now - latest.createdAt < minIntervalMs) {
        return null;
      }
    }

    const snapshot: HistorySnapshot = {
      id: makeSnapshotId(),
      projectId,
      fileId,
      filePath,
      content,
      size: computeByteSize(content),
      createdAt: now,
      source,
      ...(label && label.trim() ? { label: label.trim() } : {}),
    };

    const tx = db.transaction('snapshots', 'readwrite');
    await tx.store.put(snapshot);

    // Prune oldest snapshots beyond MAX_SNAPSHOTS_PER_FILE
    if (existing.length + 1 > MAX_SNAPSHOTS_PER_FILE) {
      const toDelete = existing.slice(MAX_SNAPSHOTS_PER_FILE - 1);
      for (const old of toDelete) {
        await tx.store.delete(old.id);
      }
    }

    await tx.done;
    return snapshot;
  } catch (err) {
    console.warn('Local history snapshot skipped:', err);
    return null;
  }
}

export async function getHistorySnapshots(fileId: string): Promise<HistorySnapshot[]> {
  if (!fileId) return [];
  try {
    const db = await getHistoryDb();
    const items = await db.getAllFromIndex('snapshots', 'by_file', fileId);
    items.sort((a, b) => b.createdAt - a.createdAt);
    return items;
  } catch (err) {
    console.warn('Failed to read local history:', err);
    return [];
  }
}

export async function deleteHistorySnapshot(snapshotId: string): Promise<void> {
  if (!snapshotId) return;
  try {
    const db = await getHistoryDb();
    await db.delete('snapshots', snapshotId);
  } catch (err) {
    console.warn('Failed to delete history snapshot:', err);
  }
}

export async function clearHistoryForFile(fileId: string): Promise<void> {
  if (!fileId) return;
  try {
    const db = await getHistoryDb();
    const tx = db.transaction('snapshots', 'readwrite');
    const keys = await tx.store.index('by_file').getAllKeys(fileId);
    for (const key of keys) {
      await tx.store.delete(key);
    }
    await tx.done;
  } catch (err) {
    console.warn('Failed to clear history for file:', err);
  }
}

function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  return text.replace(/\r\n/g, '\n').split('\n');
}

/**
 * Computes a clean line-by-line diff from oldText -> newText.
 * Trims common prefix/suffix first, then runs a bounded LCS DP on the changed window.
 * If the changed window exceeds MAX_DIFF_WINDOW on both sides, falls back to a compact
 * delete-then-add hunk so large refactors stay instant and never freeze the UI.
 */
export function computeLineDiff(oldText: string, newText: string): DiffSummary {
  const a = splitLines(oldText);
  const b = splitLines(newText);

  if (a.length === 0 && b.length === 0) {
    return { lines: [], added: 0, removed: 0, truncated: false };
  }

  // Trim common prefix
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) {
    prefix++;
  }

  // Trim common suffix
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const lines: DiffLine[] = [];
  for (let i = 0; i < prefix; i++) {
    lines.push({
      type: 'equal',
      text: a[i],
      oldLine: i + 1,
      newLine: i + 1,
    });
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);

  let added = 0;
  let removed = 0;
  let truncated = false;

  if (midA.length === 0 && midB.length === 0) {
    // Identical files
  } else if (midA.length === 0) {
    for (let j = 0; j < midB.length; j++) {
      lines.push({
        type: 'add',
        text: midB[j],
        newLine: prefix + j + 1,
      });
      added++;
    }
  } else if (midB.length === 0) {
    for (let i = 0; i < midA.length; i++) {
      lines.push({
        type: 'del',
        text: midA[i],
        oldLine: prefix + i + 1,
      });
      removed++;
    }
  } else if (midA.length > MAX_DIFF_WINDOW || midB.length > MAX_DIFF_WINDOW) {
    // Compact fallback to avoid huge DP matrices
    truncated = true;
    for (let i = 0; i < midA.length; i++) {
      lines.push({
        type: 'del',
        text: midA[i],
        oldLine: prefix + i + 1,
      });
      removed++;
    }
    for (let j = 0; j < midB.length; j++) {
      lines.push({
        type: 'add',
        text: midB[j],
        newLine: prefix + j + 1,
      });
      added++;
    }
  } else {
    // Standard LCS DP on the changed window
    const m = midA.length;
    const n = midB.length;
    const cols = n + 1;
    const dp = new Uint16Array((m + 1) * cols);

    for (let i = m - 1; i >= 0; i--) {
      const rowOffset = i * cols;
      const nextRowOffset = (i + 1) * cols;
      for (let j = n - 1; j >= 0; j--) {
        if (midA[i] === midB[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        lines.push({
          type: 'equal',
          text: midA[i],
          oldLine: prefix + i + 1,
          newLine: prefix + j + 1,
        });
        i++;
        j++;
      } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
        lines.push({
          type: 'del',
          text: midA[i],
          oldLine: prefix + i + 1,
        });
        removed++;
        i++;
      } else {
        lines.push({
          type: 'add',
          text: midB[j],
          newLine: prefix + j + 1,
        });
        added++;
        j++;
      }
    }
    while (i < m) {
      lines.push({
        type: 'del',
        text: midA[i],
        oldLine: prefix + i + 1,
      });
      removed++;
      i++;
    }
    while (j < n) {
      lines.push({
        type: 'add',
        text: midB[j],
        newLine: prefix + j + 1,
      });
      added++;
      j++;
    }
  }

  for (let s = 0; s < suffix; s++) {
    const oldIdx = a.length - suffix + s;
    const newIdx = b.length - suffix + s;
    lines.push({
      type: 'equal',
      text: a[oldIdx],
      oldLine: oldIdx + 1,
      newLine: newIdx + 1,
    });
  }

  return { lines, added, removed, truncated };
}

/**
 * Filter diff lines down to changed hunks with small surrounding context.
 */
export function filterChangedDiffLines(
  lines: DiffLine[],
  context = 2
): Array<DiffLine | { type: 'gap'; skipped: number }> {
  const changedIndices: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].type !== 'equal') changedIndices.push(i);
  }
  if (changedIndices.length === 0) return [];

  const keep = new Uint8Array(lines.length);
  for (const idx of changedIndices) {
    const start = Math.max(0, idx - context);
    const end = Math.min(lines.length - 1, idx + context);
    for (let k = start; k <= end; k++) {
      keep[k] = 1;
    }
  }

  const out: Array<DiffLine | { type: 'gap'; skipped: number }> = [];
  let skipped = 0;
  for (let i = 0; i < lines.length; i++) {
    if (keep[i]) {
      if (skipped > 0) {
        out.push({ type: 'gap', skipped });
        skipped = 0;
      }
      out.push(lines[i]);
    } else {
      skipped++;
    }
  }
  if (skipped > 0) {
    out.push({ type: 'gap', skipped });
  }
  return out;
}

export function formatSnapshotBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeTime(timestamp: number, language: UILanguage, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (language === 'ar') {
    if (diffSec < 10) return 'الآن';
    if (diffSec < 60) return `منذ ${diffSec} ث`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `منذ ${diffMin} د`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `منذ ${diffHr} س`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return `منذ ${diffDay} يوم`;
    return new Date(timestamp).toLocaleDateString('ar-EG');
  }
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString('en-US');
}
