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

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', '.next', '.cache', '.vscode']);
const IGNORED_FILES = new Set(['.DS_Store', 'Thumbs.db']);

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
  depth = 0
): Promise<void> {
  if (depth > 8 || collected.length > 400) return;

  for await (const [name, entry] of dirHandle.entries()) {
    if (entry.kind === 'directory') {
      if (IGNORED_DIRS.has(name) || name.startsWith('.')) continue;
      const nextPrefix = prefix ? `${prefix}/${name}` : name;
      await readDirectoryRecursive(entry, nextPrefix, projectId, collected, depth + 1);
    } else if (entry.kind === 'file') {
      if (IGNORED_FILES.has(name) || name.startsWith('.')) continue;
      const fileObj: File = await entry.getFile();
      // Skip oversized binaries > 50MB to protect IDB memory
      if (fileObj.size > 50 * 1024 * 1024) continue;

      const relPath = normalizePath(prefix ? `${prefix}/${name}` : name);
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
): Promise<{ folderName: string; dirHandle: any; files: ProjectFile[] } | null> {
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
  await readDirectoryRecursive(dirHandle, '', projectId, files);

  return {
    folderName: dirHandle.name || 'Linked Folder',
    dirHandle,
    files,
  };
}

export async function pullFilesFromDirectory(
  dirHandle: any,
  projectId: string
): Promise<ProjectFile[]> {
  const ok = await verifyDirectoryPermission(dirHandle, false);
  if (!ok) throw new Error('Folder read permission denied');
  const files: ProjectFile[] = [];
  await readDirectoryRecursive(dirHandle, '', projectId, files);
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

export async function writeFileToDirectory(dirHandle: any, file: ProjectFile): Promise<void> {
  if (!dirHandle || file.name === '.keep') return;
  const ok = await verifyDirectoryPermission(dirHandle, true);
  if (!ok) return;

  const cleanPath = normalizePath(file.path || file.name);
  const segs = cleanPath.split('/').filter(Boolean);
  if (segs.length === 0) return;

  const fileName = segs.pop()!;
  const parentDir = await resolveDirectoryForPath(dirHandle, segs, true);
  if (!parentDir) return;

  const fileHandle = await parentDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  if (file.blob) {
    await writable.write(file.blob);
  } else {
    await writable.write(file.content || '');
  }
  await writable.close();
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

