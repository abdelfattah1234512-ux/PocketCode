import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, ProjectFile } from '../types/editor';
import {
  DEFAULT_STARTER_HTML,
  DEFAULT_STARTER_CSS,
  DEFAULT_STARTER_JS,
} from './db';
import { isPristineStarterFile, mergeProjectWithCloud } from './cloudSync';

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
