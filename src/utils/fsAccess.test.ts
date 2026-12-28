import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectFile } from '../types/editor';
import {
  MAX_SCAN_DEPTH,
  MAX_SCAN_FILE_BYTES,
  MAX_SCAN_FILES,
  createEmptyDiskScanStats,
  isPathOrFileSkippedByScanner,
  planPullFromLocalFolder,
  pullFilesFromDirectoryWithStats,
  writeFileToDirectory,
} from './fsAccess';

function makeFile(overrides: Partial<ProjectFile> & { id: string; path: string }): ProjectFile {
  const name = overrides.path.split('/').pop() || overrides.path;
  const content = overrides.content ?? '';
  return {
    projectId: 'proj-1',
    name,
    kind: 'text',
    content,
    size: content.length,
    updatedAt: 1000,
    language: 'html',
    ...overrides,
  };
}

function makeFakeFileHandle(name: string, content: string, sizeOverride?: number) {
  return {
    kind: 'file',
    name,
    async getFile() {
      const size = sizeOverride ?? content.length;
      return {
        size,
        type: 'text/plain',
        lastModified: 2000,
        async text() {
          return content;
        },
      };
    },
  };
}

function makeFakeDirHandle(
  name: string,
  entriesMap: Record<string, any>,
  permission: 'granted' | 'denied' = 'granted'
) {
  return {
    kind: 'directory',
    name,
    async queryPermission() {
      return permission;
    },
    async requestPermission() {
      return permission;
    },
    async *entries() {
      for (const [k, v] of Object.entries(entriesMap)) {
        yield [k, v];
      }
    },
  };
}

describe('fsAccess safe pull & scanner limits', () => {
  it('detects all files skipped by the scanner so they are never removed', () => {
    assert.equal(isPathOrFileSkippedByScanner({ path: '.keep', name: '.keep', size: 0 }), true);
    assert.equal(isPathOrFileSkippedByScanner({ path: 'src/.keep', name: '.keep', size: 0 }), true);
    assert.equal(isPathOrFileSkippedByScanner({ path: '.env', name: '.env', size: 12 }), true);
    assert.equal(isPathOrFileSkippedByScanner({ path: '.git/config', name: 'config', size: 100 }), true);
    assert.equal(isPathOrFileSkippedByScanner({ path: 'node_modules/a/index.js', name: 'index.js', size: 50 }), true);
    assert.equal(isPathOrFileSkippedByScanner({ path: 'dist/bundle.js', name: 'bundle.js', size: 50 }), true);
    assert.equal(isPathOrFileSkippedByScanner({ path: 'assets/.DS_Store', name: '.DS_Store', size: 100 }), true);
    assert.equal(isPathOrFileSkippedByScanner({ path: 'Thumbs.db', name: 'Thumbs.db', size: 100 }), true);
    assert.equal(
      isPathOrFileSkippedByScanner({ path: 'video.mp4', name: 'video.mp4', size: MAX_SCAN_FILE_BYTES + 1 }),
      true
    );
    assert.equal(
      isPathOrFileSkippedByScanner(
        { path: 'big.bin', name: 'big.bin', size: 100 },
        { skippedOversizedPaths: ['big.bin'] }
      ),
      true
    );

    const deepPath = `${Array.from({ length: MAX_SCAN_DEPTH + 1 }, (_, i) => `d${i}`).join('/')}/leaf.js`;
    assert.equal(isPathOrFileSkippedByScanner({ path: deepPath, name: 'leaf.js', size: 10 }), true);

    const okPath = `${Array.from({ length: MAX_SCAN_DEPTH }, (_, i) => `d${i}`).join('/')}/leaf.js`;
    assert.equal(isPathOrFileSkippedByScanner({ path: okPath, name: 'leaf.js', size: 10 }), false);
    assert.equal(isPathOrFileSkippedByScanner({ path: 'src/app.js', name: 'app.js', size: 100 }), false);
  });

  it('matches files by path, keeps existing IDs, and never removes skipped files', () => {
    const deepPath = `${Array.from({ length: MAX_SCAN_DEPTH + 1 }, (_, i) => `d${i}`).join('/')}/deep.js`;
    const existingFiles: ProjectFile[] = [
      makeFile({ id: 'keep-html', path: 'index.html', content: '<h1>Old</h1>' }),
      makeFile({ id: 'same-css', path: 'styles.css', content: 'body{}', language: 'css' }),
      makeFile({ id: 'gone-js', path: 'removed.js', content: 'console.log(1)', language: 'js' }),
      makeFile({ id: 'dot-keep', path: 'empty/.keep', content: '' }),
      makeFile({ id: 'hidden-env', path: '.env', content: 'A=1' }),
      makeFile({ id: 'ignored-nm', path: 'node_modules/pkg/a.js', content: 'x', language: 'js' }),
      makeFile({ id: 'too-deep', path: deepPath, content: 'deep', language: 'js' }),
      makeFile({ id: 'too-big', path: 'media/huge.mp4', kind: 'video', content: undefined, size: MAX_SCAN_FILE_BYTES + 10 }),
    ];

    const diskFiles: ProjectFile[] = [
      makeFile({ id: 'fs-new-1', path: './index.html', content: '<h1>New</h1>' }),
      makeFile({ id: 'fs-new-2', path: 'styles.css', content: 'body{}', language: 'css' }),
      makeFile({ id: 'fs-new-3', path: 'added.js', content: 'console.log(2)', language: 'js' }),
    ];

    const stats = createEmptyDiskScanStats();
    stats.skippedOversizedPaths.push('media/huge.mp4');

    const plan = planPullFromLocalFolder(existingFiles, diskFiles, stats);

    assert.deepEqual(plan.addedFiles.map((f) => f.path), ['added.js']);
    assert.deepEqual(plan.changedFiles.map((f) => ({ id: f.id, path: f.path, content: f.content })), [
      { id: 'keep-html', path: 'index.html', content: '<h1>New</h1>' },
    ]);
    assert.deepEqual(plan.unchangedFiles.map((f) => f.id), ['same-css']);
    assert.deepEqual(plan.removedFiles.map((f) => f.id), ['gone-js']);
    assert.deepEqual(
      plan.preservedSkippedFiles.map((f) => f.id).sort(),
      ['dot-keep', 'hidden-env', 'ignored-nm', 'too-big', 'too-deep']
    );
    assert.equal(plan.nextFiles.length, existingFiles.length - 1 + 1);
  });

  it('preserves all unmatched files when the 400-file scan limit is hit', () => {
    const existingFiles: ProjectFile[] = [
      makeFile({ id: 'f-1', path: 'a.js', content: '1', language: 'js' }),
      makeFile({ id: 'f-2', path: 'b.js', content: '2', language: 'js' }),
    ];
    const diskFiles: ProjectFile[] = [
      makeFile({ id: 'fs-1', path: 'a.js', content: '1-updated', language: 'js' }),
    ];
    const stats = createEmptyDiskScanStats();
    stats.hitFileLimit = true;
    stats.skippedFileLimitCount = 5;

    const plan = planPullFromLocalFolder(existingFiles, diskFiles, stats);
    assert.equal(plan.changedFiles.length, 1);
    assert.equal(plan.changedFiles[0].id, 'f-1');
    assert.equal(plan.removedFiles.length, 0);
    assert.deepEqual(plan.preservedSkippedFiles.map((f) => f.id), ['f-2']);
  });

  it('pullFilesFromDirectoryWithStats reports hidden, ignored, oversized, depth, and file limits', async () => {
    const entries: Record<string, any> = {
      '.env': makeFakeFileHandle('.env', 'SECRET=1'),
      node_modules: makeFakeDirHandle('node_modules', {
        'x.js': makeFakeFileHandle('x.js', 'x'),
      }),
      'huge.mp4': makeFakeFileHandle('huge.mp4', '', MAX_SCAN_FILE_BYTES + 1),
    };
    for (let i = 0; i < MAX_SCAN_FILES + 3; i++) {
      entries[`f${i}.txt`] = makeFakeFileHandle(`f${i}.txt`, 'ok');
    }

    // Build a chain exceeding MAX_SCAN_DEPTH
    let deepNode: any = makeFakeDirHandle('leaf', { 'deep.txt': makeFakeFileHandle('deep.txt', 'd') });
    for (let d = MAX_SCAN_DEPTH + 1; d >= 1; d--) {
      deepNode = makeFakeDirHandle(`lvl${d}`, { sub: deepNode });
    }
    entries.deepRoot = deepNode;

    const root = makeFakeDirHandle('root', entries);
    const { files, stats } = await pullFilesFromDirectoryWithStats(root, 'proj-1');

    assert.equal(files.length, MAX_SCAN_FILES);
    assert.equal(stats.hitFileLimit, true);
    assert.equal(stats.skippedFileLimitCount, 3);
    assert.equal(stats.hitDepthLimit, true);
    assert.equal(stats.skippedHiddenCount, 1);
    assert.equal(stats.skippedIgnoredDirCount, 1);
    assert.deepEqual(stats.skippedOversizedPaths, ['huge.mp4']);
  });

  it('writeFileToDirectory returns false for .keep or denied permission, and true on success', async () => {
    const keepFile = makeFile({ id: 'k', path: 'dir/.keep', content: '' });
    assert.equal(await writeFileToDirectory(makeFakeDirHandle('root', {}), keepFile), false);

    const normalFile = makeFile({ id: 'n', path: 'index.html', content: 'hi' });
    assert.equal(
      await writeFileToDirectory(makeFakeDirHandle('root', {}, 'denied'), normalFile),
      false
    );

    let writtenContent = '';
    const writableRoot = {
      async queryPermission() {
        return 'granted';
      },
      async requestPermission() {
        return 'granted';
      },
      async getFileHandle() {
        return {
          async createWritable() {
            return {
              async write(data: string) {
                writtenContent = data;
              },
              async close() {},
            };
          },
        };
      },
    };
    assert.equal(await writeFileToDirectory(writableRoot, normalFile), true);
    assert.equal(writtenContent, 'hi');
  });
});
