/**
 * Full project ZIP import & export engine using fflate.
 * Retains directory hierarchy and handles binary images natively.
 */

import { zip, unzip, strToU8, strFromU8, AsyncZippable } from 'fflate';
import {
  ProjectFile,
  detectFileKind,
  isBinaryFileKind,
  getMediaMimeType,
  detectLanguageFromName,
} from '../types/editor';
import { normalizePath, getBaseName } from './pathUtils';

/**
 * Exports all project files (text & binary images) into a ZIP Blob
 */
export async function exportProjectToZip(files: ProjectFile[]): Promise<Blob> {
  const zippable: AsyncZippable = {};

  for (const file of files) {
    const cleanPath = normalizePath(file.path || file.name);
    if (!cleanPath) continue;

    if (isBinaryFileKind(file.kind) && file.blob) {
      const buffer = await file.blob.arrayBuffer();
      zippable[cleanPath] = new Uint8Array(buffer);
    } else {
      const text = typeof file.content === 'string' ? file.content : '';
      zippable[cleanPath] = strToU8(text);
    }
  }

  return new Promise((resolve, reject) => {
    zip(zippable, (err, data) => {
      if (err) {
        reject(err);
      } else {
        resolve(new Blob([data as unknown as BlobPart], { type: 'application/zip' }));
      }
    });
  });
}

/**
 * Imports a ZIP file, extracting text files and binary image files with full paths
 */
export async function importProjectFromZip(
  zipBlob: Blob,
  projectId: string
): Promise<ProjectFile[]> {
  const arrayBuffer = await zipBlob.arrayBuffer();
  const uint8 = new Uint8Array(arrayBuffer);

  return new Promise((resolve, reject) => {
    unzip(uint8, (err, unzipped) => {
      if (err) {
        reject(err);
        return;
      }

      const importedFiles: ProjectFile[] = [];

      for (const [rawPath, data] of Object.entries(unzipped)) {
        // Skip directory markers and macOS metadata
        if (
          rawPath.endsWith('/') ||
          rawPath.includes('__MACOSX') ||
          rawPath.includes('.DS_Store') ||
          rawPath.startsWith('.')
        ) {
          continue;
        }

        const cleanPath = normalizePath(rawPath);
        if (!cleanPath) continue;

        const baseName = getBaseName(cleanPath);
        const mime = getMediaMimeType(cleanPath);
        const kind = detectFileKind(cleanPath);

        if (isBinaryFileKind(kind)) {
          const mediaBlob = new Blob([data as unknown as BlobPart], { type: mime });
          importedFiles.push({
            id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            projectId,
            path: cleanPath,
            name: baseName,
            kind,
            blob: mediaBlob,
            mime,
            size: mediaBlob.size,
            updatedAt: Date.now(),
          });
        } else {
          const text = strFromU8(data);
          importedFiles.push({
            id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            projectId,
            path: cleanPath,
            name: baseName,
            kind: 'text',
            content: text,
            size: data.length,
            updatedAt: Date.now(),
            language: detectLanguageFromName(cleanPath),
          });
        }
      }

      resolve(importedFiles);
    });
  });
}
