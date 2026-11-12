import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { exportProjectToZip, importProjectFromZip } from './zipEngine';
import { ProjectFile } from '../types/editor';

describe('zipEngine tests', () => {
  test('round-trips text and binary image files with directory paths', async () => {
    // Fake 4-byte PNG header
    const fakePng = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });

    const originalFiles: ProjectFile[] = [
      {
        id: 'f-1',
        projectId: 'test-proj',
        path: 'index.html',
        name: 'index.html',
        kind: 'text',
        content: '<h1>Hello World</h1><img src="images/logo.png" />',
        size: 47,
        updatedAt: 1000,
        language: 'html',
      },
      {
        id: 'f-2',
        projectId: 'test-proj',
        path: 'css/style.css',
        name: 'style.css',
        kind: 'text',
        content: 'body { background: #fff; }',
        size: 26,
        updatedAt: 1000,
        language: 'css',
      },
      {
        id: 'f-3',
        projectId: 'test-proj',
        path: 'images/logo.png',
        name: 'logo.png',
        kind: 'image',
        blob: fakePng,
        mime: 'image/png',
        size: 4,
        updatedAt: 1000,
      },
    ];

    const zipBlob = await exportProjectToZip(originalFiles);
    assert.ok(zipBlob.size > 0, 'Zip blob should be non-empty');

    const importedFiles = await importProjectFromZip(zipBlob, 'imported-proj');
    assert.equal(importedFiles.length, 3, 'Should import all 3 files');

    const htmlFile = importedFiles.find((f) => f.path === 'index.html');
    assert.ok(htmlFile, 'index.html should exist');
    assert.equal(htmlFile?.content, '<h1>Hello World</h1><img src="images/logo.png" />');
    assert.equal(htmlFile?.kind, 'text');

    const cssFile = importedFiles.find((f) => f.path === 'css/style.css');
    assert.ok(cssFile, 'css/style.css should exist');
    assert.equal(cssFile?.content, 'body { background: #fff; }');

    const imgFile = importedFiles.find((f) => f.path === 'images/logo.png');
    assert.ok(imgFile, 'images/logo.png should exist');
    assert.equal(imgFile?.kind, 'image');
    assert.equal(imgFile?.mime, 'image/png');
    assert.ok(imgFile?.blob, 'Image should have Blob');

    const buffer = await imgFile!.blob!.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    assert.deepEqual(Array.from(bytes), [137, 80, 78, 71]);
  });
});
