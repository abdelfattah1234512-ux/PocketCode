import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDebouncedTextSync,
  computeMinimalDiffChange,
  overlayLiveFiles,
  collectDirtyFilesForSave,
  reconcileSavedDirtyMarkers,
} from './editorPerformance';
import type { ProjectFile } from '../types/editor';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test('createDebouncedTextSync waits 250ms idle before syncing and binds to originating fileId', async () => {
  const pushed: Array<{ fileId: string; content: string }> = [];
  let text = 'hello';

  const ctrl = createDebouncedTextSync({
    debounceMs: 40,
    maxWaitMs: 200,
    onSync: (fileId, content) => pushed.push({ fileId, content }),
  });

  ctrl.markDirty('f-1', () => text);
  text = 'hello world';
  ctrl.markDirty('f-1', () => text);
  assert.equal(pushed.length, 0);
  assert.equal(ctrl.isDirty(), true);

  await wait(65);
  assert.equal(pushed.length, 1);
  assert.deepEqual(pushed[0], { fileId: 'f-1', content: 'hello world' });
  assert.equal(ctrl.isDirty(), false);
});

test('createDebouncedTextSync flushes on maxWait during continuous rapid typing', async () => {
  const pushed: Array<{ fileId: string; content: string }> = [];
  let text = '0';

  const ctrl = createDebouncedTextSync({
    debounceMs: 80,
    maxWaitMs: 110,
    onSync: (fileId, content) => pushed.push({ fileId, content }),
  });

  for (let i = 1; i <= 5; i++) {
    text += `-${i}`;
    ctrl.markDirty('f-html', () => text);
    await wait(30);
  }

  assert.ok(pushed.length >= 1, 'maxWait should trigger at least one push during continuous typing');
  ctrl.flush();
  assert.equal(pushed[pushed.length - 1].content, text);
});

test('createDebouncedTextSync flushes old file immediately on activeFileId switch without leaking into new file', () => {
  const pushed: Array<{ fileId: string; content: string }> = [];
  let docA = 'file A edit';

  const ctrl = createDebouncedTextSync({
    debounceMs: 250,
    maxWaitMs: 2000,
    onSync: (fileId, content) => pushed.push({ fileId, content }),
  });

  ctrl.markDirty('file-a', () => docA);
  ctrl.setActiveFileId('file-b');

  assert.equal(pushed.length, 1);
  assert.deepEqual(pushed[0], { fileId: 'file-a', content: 'file A edit' });
  assert.equal(ctrl.getActiveFileId(), 'file-b');
  assert.equal(ctrl.isDirty(), false);
  ctrl.cancel();
});

test('computeMinimalDiffChange isolates changed middle range cleanly', () => {
  const diff = computeMinimalDiffChange(
    '<html>\n  <body><h1>Hi</h1></body>\n</html>',
    '<html>\n  <body>\n    <h1>Hi</h1>\n  </body>\n</html>'
  );
  assert.ok(diff !== null);
  const patched =
    '<html>\n  <body><h1>Hi</h1></body>\n</html>'.slice(0, diff!.from) +
    diff!.insert +
    '<html>\n  <body><h1>Hi</h1></body>\n</html>'.slice(diff!.to);
  assert.equal(patched, '<html>\n  <body>\n    <h1>Hi</h1>\n  </body>\n</html>');
  assert.equal(computeMinimalDiffChange('same', 'same'), null);
});

test('overlayLiveFiles merges pending edits without cloning untouched files or Blobs', () => {
  const imageBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
  const files: ProjectFile[] = [
    { id: 'f1', path: 'index.html', name: 'index.html', kind: 'text', content: 'old', size: 3, updatedAt: 1, language: 'html' },
    { id: 'f2', path: 'logo.png', name: 'logo.png', kind: 'image', blob: imageBlob, size: 3, updatedAt: 1 },
  ];

  const pending = new Map<string, string>([['f1', 'updated html']]);
  const live = overlayLiveFiles(files, pending);

  assert.equal(live[0].content, 'updated html');
  assert.equal(live[0].size, 'updated html'.length);
  assert.strictEqual(live[1], files[1]);
  assert.strictEqual(live[1].blob, imageBlob);
});

test('collectDirtyFilesForSave skips untouched files/image Blobs and reconcile preserves concurrent mid-save edits', () => {
  const imageBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
  const files: ProjectFile[] = [
    { id: 'f-dirty', path: 'index.html', name: 'index.html', kind: 'text', content: 'v1', size: 2, updatedAt: 1, language: 'html' },
    { id: 'f-clean', path: 'styles.css', name: 'styles.css', kind: 'text', content: 'body{}', size: 6, updatedAt: 1, language: 'css' },
    { id: 'f-img', path: 'hero.png', name: 'hero.png', kind: 'image', blob: imageBlob, size: 3, updatedAt: 1 },
  ];

  const dirtyIds = new Set(['f-dirty']);
  const pendingMap = new Map<string, string>([['f-dirty', 'v2']]);

  const { dirtyFiles, snapshotById } = collectDirtyFilesForSave(files, dirtyIds, pendingMap, 999);
  assert.equal(dirtyFiles.length, 1);
  assert.equal(dirtyFiles[0].id, 'f-dirty');
  assert.equal(dirtyFiles[0].content, 'v2');

  // Simulate user typing 'v3' while save for 'v2' was in flight
  pendingMap.set('f-dirty', 'v3');
  reconcileSavedDirtyMarkers(dirtyIds, pendingMap, snapshotById, ['f-dirty']);
  assert.equal(dirtyIds.has('f-dirty'), true);
  assert.equal(pendingMap.get('f-dirty'), 'v3');

  // Now save 'v3' cleanly without further edits
  const round2 = collectDirtyFilesForSave(files, dirtyIds, pendingMap, 1000);
  reconcileSavedDirtyMarkers(dirtyIds, pendingMap, round2.snapshotById, ['f-dirty']);
  assert.equal(dirtyIds.has('f-dirty'), false);
  assert.equal(pendingMap.has('f-dirty'), false);
});
