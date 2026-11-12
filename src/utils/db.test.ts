import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { saveFile, getFilesForProject, deleteFile } from './db';
import { ProjectFile } from '../types/editor';

describe('IndexedDB image storage tests', () => {
  before(() => {
    // Ensure global localStorage exists for any checks
    if (typeof globalThis.localStorage === 'undefined') {
      const store = new Map<string, string>();
      (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) || null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      };
    }
  });

  test('stores, reads, and deletes binary image files', async () => {
    const projectId = 'test-proj-images';
    const fakeImageData = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const imageBlob = new Blob([fakeImageData], { type: 'image/png' });

    const imageFile: ProjectFile = {
      id: 'img-file-123',
      projectId,
      path: 'assets/icon.png',
      name: 'icon.png',
      kind: 'image',
      blob: imageBlob,
      mime: 'image/png',
      size: imageBlob.size,
      updatedAt: Date.now(),
    };

    // 1. Store
    await saveFile(imageFile);

    // 2. Read
    const files = await getFilesForProject(projectId);
    assert.equal(files.length, 1, 'Should find 1 file in project');
    const retrieved = files[0];
    assert.equal(retrieved.id, 'img-file-123');
    assert.equal(retrieved.kind, 'image');
    assert.equal(retrieved.path, 'assets/icon.png');
    assert.equal(retrieved.mime, 'image/png');
    assert.ok(retrieved.blob, 'Retrieved file should contain Blob');

    const arrayBuffer = await retrieved.blob!.arrayBuffer();
    const retrievedBytes = new Uint8Array(arrayBuffer);
    assert.deepEqual(Array.from(retrievedBytes), Array.from(fakeImageData));

    // 3. Delete
    await deleteFile('img-file-123');
    const filesAfterDelete = await getFilesForProject(projectId);
    assert.equal(filesAfterDelete.length, 0, 'File should be removed');
  });
});
