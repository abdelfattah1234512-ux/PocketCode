/**
 * File System Access API helper for 2-way synchronization between PocketCode IndexedDB
 * workspaces and real folders on desktop/tablet devices.
 */

import { ProjectFile, detectLanguageFromName } from '../types/editor';
import {
  detectFileKind,
  isBinaryFileKind,
  getMediaMimeType,
  normalizePath,
  getBaseName,
  sanitizeFolderName,
} from './pathUtils';

export const WORKSPACE_ROOT_HANDLE_KEY = '__workspace_root__';

export const MAX_SCAN_DEPTH = 8;
export const MAX_SCAN_FILES = 400;
export const MAX_SCAN_FILE_BYTES = 50 * 1024 * 1024;

export const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', '.next', '.cache', '.vscode']);
export const IGNORED_FILES = new Set(['.DS_Store', 'Thumbs.db']);

export interface DiskScanStats {
  hitDepthLimit: boolean;
  hitFileLimit: boolean;
  skippedOversizedPaths: string[];
  skippedDepthCount: number;
  skippedFileLimitCount: number;
  skippedHiddenCount: number;
  skippedIgnoredDirCount: number;
}

export interface DiskPullPlan {
  addedFiles: ProjectFile[];
  changedFiles: ProjectFile[];
  unchangedFiles: ProjectFile[];
  removedFiles: ProjectFile[];
  preservedSkippedFiles: ProjectFile[];
  nextFiles: ProjectFile[];
  scanStats: DiskScanStats;
  previousById: Map<string, ProjectFile>;
}

export function createEmptyDiskScanStats(): DiskScanStats {
  return {
    hitDepthLimit: false,
    hitFileLimit: false,
    skippedOversizedPaths: [],
    skippedDepthCount: 0,
    skippedFileLimitCount: 0,
    skippedHiddenCount: 0,
    skippedIgnoredDirCount: 0,
  };
}

/**
 * Returns true when a project file would be skipped by the disk scanner
 * (hidden files/folders, .keep, ignored dirs/files, >50MB, depth > 8, or oversized on disk).
 * Such files must never be removed during Pull from Local Folder.
 */
export function isPathOrFileSkippedByScanner(
  file: Pick<ProjectFile, 'path' | 'name' | 'size'>,
  scanStats?: Partial<DiskScanStats>
): boolean {
  const cleanPath = normalizePath(file.path || file.name);
  if (!cleanPath) return true;
  const segs = cleanPath.split('/').filter(Boolean);
  if (segs.length === 0) return true;

  const fileName = segs[segs.length - 1];
  const dirSegs = segs.slice(0, -1);

  if (fileName === '.keep' || fileName.startsWith('.') || IGNORED_FILES.has(fileName)) {
    return true;
  }
  if (dirSegs.some((seg) => seg.startsWith('.') || IGNORED_DIRS.has(seg))) {
    return true;
  }
  if (dirSegs.length > MAX_SCAN_DEPTH) {
    return true;
  }
  if ((file.size || 0) > MAX_SCAN_FILE_BYTES) {
    return true;
  }
  if (scanStats?.skippedOversizedPaths?.includes(cleanPath)) {
    return true;
  }
  return false;
}

function isFileChangedFromDisk(existing: ProjectFile, diskFile: ProjectFile): boolean {
  if (existing.kind !== diskFile.kind) return true;
  if (existing.kind === 'text') {
    return (existing.content ?? '') !== (diskFile.content ?? '');
  }
  const existingBlobSize = existing.blob?.size;
  const diskBlobSize = diskFile.blob?.size;
  if (
    existing.size !== diskFile.size ||
    existing.mime !== diskFile.mime ||
    (existingBlobSize !== undefined && diskBlobSize !== undefined && existingBlobSize !== diskBlobSize)
  ) {
    return true;
  }
  return existing.updatedAt !== diskFile.updatedAt;
}

/**
 * Matches disk files to existing project files by normalized path, preserves existing IDs,
 * and never schedules removal for files skipped by the scanner (or any unmatched files
 * when the 400-file scan limit was hit).
 */
export function planPullFromLocalFolder(
  existingFiles: ProjectFile[],
  diskFiles: ProjectFile[],
  scanStats: DiskScanStats
): DiskPullPlan {
  const existingByPath = new Map<string, ProjectFile>();
  const previousById = new Map<string, ProjectFile>();

  for (const f of existingFiles) {
    previousById.set(f.id, f);
    const key = normalizePath(f.path || f.name);
    if (key && !existingByPath.has(key)) {
      existingByPath.set(key, f);
    }
  }

  const matchedExistingIds = new Set<string>();
  const addedFiles: ProjectFile[] = [];
  const changedFiles: ProjectFile[] = [];
  const unchangedFiles: ProjectFile[] = [];
  const nextFiles: ProjectFile[] = [];
  const seenDiskPaths = new Set<string>();

  for (const df of diskFiles) {
    const key = normalizePath(df.path || df.name);
    if (!key || seenDiskPaths.has(key)) continue;
    seenDiskPaths.add(key);

    const existing = existingByPath.get(key);
    if (existing) {
      matchedExistingIds.add(existing.id);
      if (isFileChangedFromDisk(existing, df)) {
        const merged: ProjectFile = {
          ...df,
          id: existing.id,
          projectId: existing.projectId,
          path: key,
          name: getBaseName(key),
          language: df.kind === 'text' ? detectLanguageFromName(key) : df.language,
        };
        changedFiles.push(merged);
        nextFiles.push(merged);
      } else {
        unchangedFiles.push(existing);
        nextFiles.push(existing);
      }
    } else {
      const created: ProjectFile = {
        ...df,
        path: key,
        name: getBaseName(key),
      };
      addedFiles.push(created);
      nextFiles.push(created);
    }
  }

  const removedFiles: ProjectFile[] = [];
  const preservedSkippedFiles: ProjectFile[] = [];

  for (const existing of existingFiles) {
    if (matchedExistingIds.has(existing.id)) continue;
    // Never delete files the scanner skips, nor unseen files when the 400-file cap was reached
    if (scanStats.hitFileLimit || isPathOrFileSkippedByScanner(existing, scanStats)) {
      preservedSkippedFiles.push(existing);
      nextFiles.push(existing);
    } else {
      removedFiles.push(existing);
    }
  }

  return {
    addedFiles,
    changedFiles,
    unchangedFiles,
    removedFiles,
    preservedSkippedFiles,
    nextFiles,
    scanStats,
    previousById,
  };
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function verifyDirectoryPermission(
  dirHandle: any,
  readWrite = true
): Promise<boolean> {
  if (!dirHandle) return false;
  const opts = { mode: readWrite ? 'readwrite' : 'read' };
  try {
    if ((await dirHandle.queryPermission(opts)) === 'granted') {
      return true;
    }
    if ((await dirHandle.requestPermission(opts)) === 'granted') {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function readDirectoryRecursive(
  dirHandle: any,
  prefix: string,
  projectId: string,
  collected: ProjectFile[],
  stats: DiskScanStats,
  depth = 0
): Promise<void> {
  if (depth > MAX_SCAN_DEPTH) {
    stats.hitDepthLimit = true;
    stats.skippedDepthCount++;
    return;
  }

  for await (const [name, entry] of dirHandle.entries()) {
    if (entry.kind === 'directory') {
      if (IGNORED_DIRS.has(name) || name.startsWith('.')) {
        stats.skippedIgnoredDirCount++;
        continue;
      }
      const nextPrefix = prefix ? `${prefix}/${name}` : name;
      await readDirectoryRecursive(entry, nextPrefix, projectId, collected, stats, depth + 1);
    } else if (entry.kind === 'file') {
      if (IGNORED_FILES.has(name) || name.startsWith('.')) {
        stats.skippedHiddenCount++;
        continue;
      }
      const relPath = normalizePath(prefix ? `${prefix}/${name}` : name);
      if (collected.length >= MAX_SCAN_FILES) {
        stats.hitFileLimit = true;
        stats.skippedFileLimitCount++;
        continue;
      }
      const fileObj: File = await entry.getFile();
      // Skip oversized binaries > 50MB to protect IDB memory
      if (fileObj.size > MAX_SCAN_FILE_BYTES) {
        stats.skippedOversizedPaths.push(relPath);
        continue;
      }

      const kind = detectFileKind(name);
      const id = `fs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      if (isBinaryFileKind(kind)) {
        collected.push({
          id,
          projectId,
          path: relPath,
          name: getBaseName(relPath),
          kind,
          blob: fileObj,
          mime: fileObj.type || getMediaMimeType(name),
          size: fileObj.size,
          updatedAt: fileObj.lastModified || Date.now(),
        });
      } else {
        const text = await fileObj.text();
        collected.push({
          id,
          projectId,
          path: relPath,
          name: getBaseName(relPath),
          kind: 'text',
          content: text,
          size: fileObj.size,
          updatedAt: fileObj.lastModified || Date.now(),
          language: detectLanguageFromName(relPath),
        });
      }
    }
  }
}

export async function pickDirectoryAndImport(
  projectId: string
): Promise<{ folderName: string; dirHandle: any; files: ProjectFile[]; stats: DiskScanStats } | null> {
  if (!isFileSystemAccessSupported()) {
    throw new Error('File System Access API is not supported in this browser.');
  }

  let dirHandle: any;
  try {
    dirHandle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
  } catch (err: any) {
    if (err?.name === 'AbortError') return null;
    dirHandle = await (window as any).showDirectoryPicker();
  }

  const files: ProjectFile[] = [];
  const stats = createEmptyDiskScanStats();
  await readDirectoryRecursive(dirHandle, '', projectId, files, stats);

  return {
    folderName: dirHandle.name || 'Linked Folder',
    dirHandle,
    files,
    stats,
  };
}

export async function pullFilesFromDirectoryWithStats(
  dirHandle: any,
  projectId: string
): Promise<{ files: ProjectFile[]; stats: DiskScanStats }> {
  const ok = await verifyDirectoryPermission(dirHandle, false);
  if (!ok) throw new Error('Folder read permission denied');
  const files: ProjectFile[] = [];
  const stats = createEmptyDiskScanStats();
  await readDirectoryRecursive(dirHandle, '', projectId, files, stats);
  return { files, stats };
}

export async function pullFilesFromDirectory(
  dirHandle: any,
  projectId: string
): Promise<ProjectFile[]> {
  const { files } = await pullFilesFromDirectoryWithStats(dirHandle, projectId);
  return files;
}

async function resolveDirectoryForPath(
  rootHandle: any,
  segments: string[],
  create: boolean
): Promise<any | null> {
  let current = rootHandle;
  for (const seg of segments) {
    if (!seg) continue;
    try {
      current = await current.getDirectoryHandle(seg, { create });
    } catch {
      return null;
    }
  }
  return current;
}

export async function createSubfolderOnDisk(dirHandle: any, folderPath: string): Promise<void> {
  if (!dirHandle) return;
  const ok = await verifyDirectoryPermission(dirHandle, true);
  if (!ok) return;
  const segs = normalizePath(folderPath).split('/').filter(Boolean);
  await resolveDirectoryForPath(dirHandle, segs, true);
}

export async function writeFileToDirectory(dirHandle: any, file: ProjectFile): Promise<boolean> {
  if (!dirHandle || file.name === '.keep') return false;
  const ok = await verifyDirectoryPermission(dirHandle, true);
  if (!ok) return false;

  const cleanPath = normalizePath(file.path || file.name);
  const segs = cleanPath.split('/').filter(Boolean);
  if (segs.length === 0) return false;

  const fileName = segs.pop()!;
  const parentDir = await resolveDirectoryForPath(dirHandle, segs, true);
  if (!parentDir) return false;

  const fileHandle = await parentDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  if (file.blob) {
    await writable.write(file.blob);
  } else {
    await writable.write(file.content || '');
  }
  await writable.close();
  return true;
}

export async function deletePathFromDirectory(dirHandle: any, relPath: string): Promise<void> {
  if (!dirHandle) return;
  const cleanPath = normalizePath(relPath);
  if (!cleanPath || cleanPath === '.keep' || cleanPath.endsWith('/.keep')) return;

  const ok = await verifyDirectoryPermission(dirHandle, true);
  if (!ok) return;

  const segs = cleanPath.split('/').filter(Boolean);
  if (segs.length === 0) return;
  const targetName = segs.pop()!;
  const parentDir = await resolveDirectoryForPath(dirHandle, segs, false);
  if (!parentDir) return;

  try {
    await parentDir.removeEntry(targetName, { recursive: true });
  } catch {
    // Entry may already not exist on disk
  }
}

export async function syncAllFilesToDirectory(
  dirHandle: any,
  files: ProjectFile[]
): Promise<number> {
  const ok = await verifyDirectoryPermission(dirHandle, true);
  if (!ok) throw new Error('Folder write permission denied');

  let count = 0;
  for (const file of files) {
    const clean = normalizePath(file.path || file.name);
    if (file.name === '.keep') {
      const parent = clean.slice(0, -'/.keep'.length);
      if (parent) {
        await resolveDirectoryForPath(dirHandle, parent.split('/').filter(Boolean), true);
      }
      continue;
    }

    const segs = clean.split('/').filter(Boolean);
    const fileName = segs.pop();
    if (!fileName) continue;
    const parentDir = await resolveDirectoryForPath(dirHandle, segs, true);
    if (!parentDir) continue;
    const fileHandle = await parentDir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    if (file.blob) {
      await writable.write(file.blob);
    } else {
      await writable.write(file.content || '');
    }
    await writable.close();
    count++;
  }
  return count;
}

export async function pickWorkspaceRootDirectory(): Promise<{
  folderName: string;
  dirHandle: any;
} | null> {
  if (!isFileSystemAccessSupported()) {
    throw new Error('File System Access API is not supported in this browser.');
  }

  let dirHandle: any;
  try {
    dirHandle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
  } catch (err: any) {
    if (err?.name === 'AbortError') return null;
    throw err;
  }

  return {
    folderName: dirHandle.name || 'Device Storage',
    dirHandle,
  };
}

export async function saveBackupJsonToDirectory(
  dirHandle: any,
  filename: string,
  payload: unknown
): Promise<void> {
  if (!dirHandle) return;
  try {
    if ((await dirHandle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      return;
    }
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(payload, null, 2));
    await writable.close();
  } catch {
    // Best-effort backup without interrupting user workflow
  }
}

export async function createNamedProjectFolderAndSync(
  rootHandle: any,
  projectId: string,
  projectName: string,
  files: ProjectFile[]
): Promise<{ folderName: string; dirHandle: any }> {
  const ok = await verifyDirectoryPermission(rootHandle, true);
  if (!ok) throw new Error('Folder write permission denied');

  const safeFolderName = sanitizeFolderName(projectName);
  const subHandle = await rootHandle.getDirectoryHandle(safeFolderName, { create: true });

  await syncAllFilesToDirectory(subHandle, files);
  await saveBackupJsonToDirectory(subHandle, '.pocketcode-project.json', {
    projectId,
    projectName,
    folderName: safeFolderName,
    updatedAt: Date.now(),
  });

  return {
    folderName: safeFolderName,
    dirHandle: subHandle,
  };
}

