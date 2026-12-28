import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DeletionTombstone, Project, ProjectFile } from '../types/editor';
import {
  DEFAULT_STARTER_HTML,
  DEFAULT_STARTER_CSS,
  DEFAULT_STARTER_JS,
} from './db';
import {
  buildTombstoneLookup,
  isFileTombstoned,
  isPristineStarterFile,
  isProjectTombstoned,
  mergeProjectWithCloud,
} from './cloudSync';

function makeStarterFiles(updatedAt: number, projectId = 'project-default'): ProjectFile[] {
  return [
    {
      id: 'f-html',
      projectId,
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      content: DEFAULT_STARTER_HTML,
      size: DEFAULT_STARTER_HTML.length,
      updatedAt,
      language: 'html',
    },
    {
      id: 'f-css',
      projectId,
      path: 'styles.css',
      name: 'styles.css',
      kind: 'text',
      content: DEFAULT_STARTER_CSS,
      size: DEFAULT_STARTER_CSS.length,
      updatedAt,
      language: 'css',
    },
    {
      id: 'f-js',
      projectId,
      path: 'script.js',
      name: 'script.js',
      kind: 'text',
      content: DEFAULT_STARTER_JS,
      size: DEFAULT_STARTER_JS.length,
      updatedAt,
      language: 'js',
    },
  ];
}

describe('cloudSync starter protection', () => {
  it('detects pristine starter files strictly by ID and exact default content', () => {
    const [html, css, js] = makeStarterFiles(9999);
    assert.equal(isPristineStarterFile(html), true);
    assert.equal(isPristineStarterFile(css), true);
    assert.equal(isPristineStarterFile(js), true);

    assert.equal(isPristineStarterFile({ ...html, content: html.content + '\n' }), false);
    assert.equal(isPristineStarterFile({ ...html, id: 'custom-html' }), false);
    assert.equal(isPristineStarterFile({ ...html, kind: 'image', content: undefined }), false);
  });

  it('new device with existing cloud data: cloud wins and pristine starters are never uploaded or duplicated', () => {
    const cloudTs = 1_000_000;
    const newDeviceNow = 9_999_999;

    const localProj: Project = {
      id: 'project-default',
      name: 'Starter Project',
      createdAt: newDeviceNow,
      updatedAt: newDeviceNow,
    };
    const cloudProj = {
      id: 'project-default',
      name: 'My Real Portfolio',
      clientCreatedAt: cloudTs - 5000,
      clientUpdatedAt: cloudTs,
    };

    const localFiles = makeStarterFiles(newDeviceNow);
    const cloudFiles = [
      {
        id: 'f-html',
        projectId: 'project-default',
        path: 'index.html',
        name: 'index.html',
        kind: 'text',
        content: '<h1>Real Work</h1>',
        size: 18,
        clientUpdatedAt: cloudTs,
        language: 'html',
      },
      {
        id: 'f-css',
        projectId: 'project-default',
        path: 'styles.css',
        name: 'styles.css',
        kind: 'text',
        content: 'body { background: black; }',
        size: 27,
        clientUpdatedAt: cloudTs,
        language: 'css',
      },
      // Note: f-js was intentionally removed in cloud
    ];

    const result = mergeProjectWithCloud({
      projId: 'project-default',
      localProj,
      cloudProj,
      localFiles,
      cloudFiles,
      now: newDeviceNow,
    });

    assert.equal(result.mergedProject.name, 'My Real Portfolio');
    assert.equal(result.mergedProject.updatedAt, cloudTs);
    assert.equal(result.filesToPushUp.length, 0);
    assert.deepEqual(result.filesToDeleteLocal, ['f-js']);

    assert.equal(result.mergedProjectFiles.length, 2);
    assert.equal(
      result.mergedProjectFiles.find((f) => f.id === 'f-html')?.content,
      '<h1>Real Work</h1>'
    );
    assert.equal(
      result.mergedProjectFiles.find((f) => f.id === 'f-css')?.content,
      'body { background: black; }'
    );
    assert.equal(result.filesToSaveLocal.length, 2);
  });

  it('new user with empty cloud: uploads local starter project normally', () => {
    const now = 5_000_000;
    const localProj: Project = {
      id: 'project-default',
      name: 'Starter Project',
      createdAt: now,
      updatedAt: now,
    };
    const localFiles = makeStarterFiles(now);

    const result = mergeProjectWithCloud({
      projId: 'project-default',
      localProj,
      cloudProj: undefined,
      localFiles,
      cloudFiles: [],
      now,
    });

    assert.equal(result.mergedProject.name, 'Starter Project');
    assert.equal(result.mergedProjectFiles.length, 3);
    assert.equal(result.filesToPushUp.length, 3);
    assert.equal(result.filesToDeleteLocal.length, 0);
    assert.equal(result.filesToSaveLocal.length, 0);
  });

  it('edited local starter: edited file merges normally while untouched siblings yield to cloud', () => {
    const cloudTs = 2_000_000;
    const newerLocalTs = 3_000_000;
    const olderLocalTs = 1_500_000;

    const localProj: Project = {
      id: 'project-default',
      name: 'Starter Project',
      createdAt: olderLocalTs,
      updatedAt: newerLocalTs,
    };
    const cloudProj = {
      id: 'project-default',
      name: 'Cloud Project',
      clientCreatedAt: cloudTs - 1000,
      clientUpdatedAt: cloudTs,
    };

    const [html, css, js] = makeStarterFiles(newerLocalTs);
    const editedHtml: ProjectFile = {
      ...html,
      content: '<h1>Edited Locally</h1>',
      size: 23,
      updatedAt: newerLocalTs,
    };
    const editedOlderJs: ProjectFile = {
      ...js,
      content: 'console.log("older local edit");',
      size: 32,
      updatedAt: olderLocalTs,
    };

    const cloudFiles = [
      {
        id: 'f-html',
        projectId: 'project-default',
        path: 'index.html',
        name: 'index.html',
        kind: 'text',
        content: '<h1>Older Cloud</h1>',
        size: 20,
        clientUpdatedAt: cloudTs,
        language: 'html',
      },
      {
        id: 'f-css',
        projectId: 'project-default',
        path: 'styles.css',
        name: 'styles.css',
        kind: 'text',
        content: 'body { color: lime; }',
        size: 21,
        clientUpdatedAt: cloudTs,
        language: 'css',
      },
      {
        id: 'f-js',
        projectId: 'project-default',
        path: 'script.js',
        name: 'script.js',
        kind: 'text',
        content: 'console.log("newer cloud edit");',
        size: 32,
        clientUpdatedAt: cloudTs,
        language: 'js',
      },
    ];

    const result = mergeProjectWithCloud({
      projId: 'project-default',
      localProj,
      cloudProj,
      localFiles: [editedHtml, css, editedOlderJs],
      cloudFiles,
      now: newerLocalTs,
    });

    // Edited local HTML is newer -> wins and uploads
    assert.equal(
      result.mergedProjectFiles.find((f) => f.id === 'f-html')?.content,
      '<h1>Edited Locally</h1>'
    );
    assert.deepEqual(
      result.filesToPushUp.map((f) => f.id),
      ['f-html']
    );

    // Pristine local CSS (even with newer timestamp) -> yields to cloud
    assert.equal(
      result.mergedProjectFiles.find((f) => f.id === 'f-css')?.content,
      'body { color: lime; }'
    );

    // Edited local JS is older than cloud -> yields to cloud normally
    assert.equal(
      result.mergedProjectFiles.find((f) => f.id === 'f-js')?.content,
      'console.log("newer cloud edit");'
    );
  });
});

describe('cloudSync deletion tombstones', () => {
  it('buildTombstoneLookup matches tombstoned projects, files, and nested folders accurately', () => {
    const tombstones: DeletionTombstone[] = [
      { id: 'p_old-proj', type: 'project', projectId: 'old-proj', deletedAt: 100, synced: true },
      { id: 'f_p1__secret', type: 'file', projectId: 'p1', fileId: 'secret', deletedAt: 200, synced: false },
      { id: 'd_1234567890abcdef', type: 'folder', projectId: 'p1', folderPath: 'components/old', deletedAt: 300, synced: true },
    ];
    const lookup = buildTombstoneLookup(tombstones);

    assert.equal(isProjectTombstoned('old-proj', lookup), true);
    assert.equal(isProjectTombstoned('p1', lookup), false);

    // Every file inside a tombstoned project counts as tombstoned
    assert.equal(isFileTombstoned('old-proj', 'any', 'index.html', lookup), true);

    // Direct file tombstone
    assert.equal(isFileTombstoned('p1', 'secret', 'secret.js', lookup), true);
    assert.equal(isFileTombstoned('p1', 'keep', 'keep.js', lookup), false);

    // Folder prefix tombstone matches descendants only, not similarly named siblings
    assert.equal(isFileTombstoned('p1', 'a', 'components/old/btn.js', lookup), true);
    assert.equal(isFileTombstoned('p1', 'b', 'components/old/nested/card.js', lookup), true);
    assert.equal(isFileTombstoned('p1', 'c', 'components/old-v2/btn.js', lookup), false);
  });

  it('offline-deleted file is never restored or re-uploaded and is marked for cloud deletion', () => {
    const proj: Project = { id: 'p1', name: 'App', createdAt: 100, updatedAt: 500 };
    const keptLocal: ProjectFile = {
      id: 'keep',
      projectId: 'p1',
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      content: '<h1>Keep</h1>',
      size: 13,
      updatedAt: 500,
      language: 'html',
    };
    const cloudFiles = [
      {
        id: 'keep',
        projectId: 'p1',
        path: 'index.html',
        name: 'index.html',
        kind: 'text',
        content: '<h1>Keep</h1>',
        size: 13,
        clientUpdatedAt: 400,
        language: 'html',
      },
      {
        id: 'deleted-offline',
        projectId: 'p1',
        path: 'notes.js',
        name: 'notes.js',
        kind: 'text',
        content: 'console.log("should stay deleted");',
        size: 35,
        clientUpdatedAt: 9_999_999,
        language: 'js',
      },
    ];
    const tombstones: DeletionTombstone[] = [
      {
        id: 'f_p1__deleted-offline',
        type: 'file',
        projectId: 'p1',
        fileId: 'deleted-offline',
        deletedAt: 600,
        synced: false,
      },
    ];

    const result = mergeProjectWithCloud({
      projId: 'p1',
      localProj: proj,
      cloudProj: { id: 'p1', name: 'App', clientCreatedAt: 100, clientUpdatedAt: 9_999_999 },
      localFiles: [keptLocal],
      cloudFiles,
      tombstones,
      now: 1000,
    });

    assert.deepEqual(
      result.mergedProjectFiles.map((f) => f.id),
      ['keep']
    );
    assert.deepEqual(result.filesToSaveLocal, []);
    assert.deepEqual(result.filesToDeleteCloud, ['deleted-offline']);
    assert.deepEqual(result.filesToDeleteLocal, []);
  });

  it('folder tombstone blocks cloud files inside the folder while keeping siblings', () => {
    const proj: Project = { id: 'p1', name: 'App', createdAt: 100, updatedAt: 500 };
    const staleLocalInsideFolder: ProjectFile = {
      id: 'local-inside',
      projectId: 'p1',
      path: 'assets/old/a.js',
      name: 'a.js',
      kind: 'text',
      content: 'stale',
      size: 5,
      updatedAt: 500,
      language: 'js',
    };
    const cloudFiles = [
      {
        id: 'cloud-inside',
        projectId: 'p1',
        path: 'assets/old/b.js',
        name: 'b.js',
        kind: 'text',
        content: 'ghost',
        size: 5,
        clientUpdatedAt: 900,
        language: 'js',
      },
      {
        id: 'sibling-ok',
        projectId: 'p1',
        path: 'assets/new/c.js',
        name: 'c.js',
        kind: 'text',
        content: 'ok',
        size: 2,
        clientUpdatedAt: 900,
        language: 'js',
      },
    ];
    const tombstones: DeletionTombstone[] = [
      {
        id: 'd_1234567890abcdef',
        type: 'folder',
        projectId: 'p1',
        folderPath: 'assets/old',
        deletedAt: 700,
        synced: true,
      },
    ];

    const result = mergeProjectWithCloud({
      projId: 'p1',
      localProj: proj,
      cloudProj: { id: 'p1', name: 'App', clientCreatedAt: 100, clientUpdatedAt: 900 },
      localFiles: [staleLocalInsideFolder],
      cloudFiles,
      tombstones,
      now: 1000,
    });

    assert.deepEqual(
      result.mergedProjectFiles.map((f) => f.id),
      ['sibling-ok']
    );
    assert.deepEqual(result.filesToDeleteLocal, ['local-inside']);
    assert.deepEqual(result.filesToDeleteCloud, ['cloud-inside']);
    assert.deepEqual(result.filesToPushUp, []);
  });

  it('reset project: old tombstoned files are deleted in cloud while new starter IDs upload cleanly', () => {
    const resetTs = 8_000_000;
    const proj: Project = { id: 'p1', name: 'Starter', createdAt: 100, updatedAt: resetTs };
    const newStarters: ProjectFile[] = [
      {
        id: `f-${resetTs}-1`,
        projectId: 'p1',
        path: 'index.html',
        name: 'index.html',
        kind: 'text',
        content: DEFAULT_STARTER_HTML,
        size: DEFAULT_STARTER_HTML.length,
        updatedAt: resetTs,
        language: 'html',
      },
    ];
    const oldCloudFiles = [
      {
        id: 'f-html',
        projectId: 'p1',
        path: 'index.html',
        name: 'index.html',
        kind: 'text',
        content: '<h1>Old Code Before Reset</h1>',
        size: 30,
        clientUpdatedAt: 5_000_000,
        language: 'html',
      },
      {
        id: 'custom-extra',
        projectId: 'p1',
        path: 'extra.js',
        name: 'extra.js',
        kind: 'text',
        content: 'console.log("extra");',
        size: 21,
        clientUpdatedAt: 5_000_000,
        language: 'js',
      },
    ];
    const tombstones: DeletionTombstone[] = [
      { id: 'f_p1__f-html', type: 'file', projectId: 'p1', fileId: 'f-html', deletedAt: resetTs, synced: false },
      { id: 'f_p1__custom-extra', type: 'file', projectId: 'p1', fileId: 'custom-extra', deletedAt: resetTs, synced: false },
    ];

    const result = mergeProjectWithCloud({
      projId: 'p1',
      localProj: proj,
      cloudProj: { id: 'p1', name: 'Starter', clientCreatedAt: 100, clientUpdatedAt: 5_000_000 },
      localFiles: newStarters,
      cloudFiles: oldCloudFiles,
      tombstones,
      now: resetTs,
    });

    assert.deepEqual(
      result.filesToDeleteCloud.sort(),
      ['custom-extra', 'f-html']
    );
    assert.deepEqual(
      result.mergedProjectFiles.map((f) => f.id),
      [`f-${resetTs}-1`]
    );
    assert.deepEqual(
      result.filesToPushUp.map((f) => f.id),
      [`f-${resetTs}-1`]
    );
  });
});
