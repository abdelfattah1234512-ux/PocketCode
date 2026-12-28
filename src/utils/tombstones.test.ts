import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import {
  createProject,
  deleteFile,
  deleteFolderPrefix,
  deleteProject,
  getAllTombstones,
  getDb,
  getFilesForProject,
  getProjects,
  getUnsyncedTombstones,
  makeTombstoneId,
  markTombstonesSynced,
  resetProjectFiles,
  saveFile,
  saveTombstonesFromCloud,
} from './db';

describe('IndexedDB v2 -> v3 upgrade & deletion tombstones', () => {
  before(async () => {
    if (typeof globalThis.localStorage === 'undefined') {
      const store = new Map<string, string>();
      (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) || null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      };
    }

    // Seed a realistic v2 database BEFORE db.ts opens v3
    const v2 = await openDB('pocketcode_db', 2, {
      upgrade(db) {
        const projectStore = db.createObjectStore('projects', { keyPath: 'id' });
        projectStore.createIndex('by_updated', 'updatedAt');
        const fileStore = db.createObjectStore('files', { keyPath: 'id' });
        fileStore.createIndex('by_project', 'projectId');
        fileStore.createIndex('by_project_path', ['projectId', 'path']);
        db.createObjectStore('settings', { keyPath: 'key' });
        db.createObjectStore('learningProgress', { keyPath: 'key' });
        db.createObjectStore('folderHandles', { keyPath: 'projectId' });
      },
    });
    await v2.put('projects', {
      id: 'legacy-proj',
      name: 'Legacy Project',
      createdAt: 1000,
      updatedAt: 2000,
    });
    await v2.put('files', {
      id: 'legacy-file',
      projectId: 'legacy-proj',
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      content: '<h1>Keep Me Safe</h1>',
      size: 21,
      updatedAt: 2000,
      language: 'html',
    });
    await v2.put('settings', { key: 'editor_settings', value: { theme: 'light', language: 'ar' } });
    v2.close();
  });

  test('upgrades safely from v2 to v3 preserving existing user data and adding tombstones store', async () => {
    const db = await getDb();
    assert.equal(db.version, 3);
    assert.equal(db.objectStoreNames.contains('tombstones'), true);

    const projects = await getProjects();
    assert.equal(projects.length, 1);
    assert.equal(projects[0].id, 'legacy-proj');

    const files = await getFilesForProject('legacy-proj');
    assert.equal(files.length, 1);
    assert.equal(files[0].content, '<h1>Keep Me Safe</h1>');

    const settingsRec = await db.get('settings', 'editor_settings');
    assert.equal(settingsRec?.value?.language, 'ar');
  });

  test('makeTombstoneId always produces Firestore-safe IDs even for long or Arabic paths', () => {
    const idRegex = /^[a-zA-Z0-9_-]{1,128}$/;
    const longProj = 'p'.repeat(100);
    const longFile = 'f'.repeat(100);
    assert.match(makeTombstoneId('project', longProj), idRegex);
    assert.match(makeTombstoneId('file', longProj, longFile), idRegex);
    assert.match(makeTombstoneId('folder', 'proj-1', 'مجلد/فرعي/قديم'), idRegex);
    assert.equal(makeTombstoneId('folder', 'proj-1', '/src//old/'), makeTombstoneId('folder', 'proj-1', 'src/old'));
  });

  test('records tombstones for file, folder, reset project, and project deletions', async () => {
    const { project, files } = await createProject('Tombstone Lab');
    const [firstFile] = files;

    await saveFile({
      id: 'nested-1',
      projectId: project.id,
      path: 'components/old/card.js',
      name: 'card.js',
      kind: 'text',
      content: 'export const x = 1;',
      size: 19,
      updatedAt: Date.now(),
      language: 'js',
    });

    // 1. Delete single file
    await deleteFile(firstFile.id);
    // 2. Delete folder prefix
    const deletedFolderIds = await deleteFolderPrefix(project.id, 'components/old');
    assert.deepEqual(deletedFolderIds, ['nested-1']);
    // 3. Reset project (should tombstone remaining files and create fresh starter IDs)
    const remainingBeforeReset = await getFilesForProject(project.id);
    const newStarters = await resetProjectFiles(project.id);
    assert.equal(newStarters.length, 3);
    assert.ok(newStarters.every((f) => !remainingBeforeReset.some((old) => old.id === f.id)));
    // 4. Delete entire project
    await deleteProject(project.id);

    const all = await getAllTombstones();
    assert.ok(all.some((t) => t.type === 'file' && t.fileId === firstFile.id && t.projectId === project.id && t.synced === false));
    assert.ok(all.some((t) => t.type === 'folder' && t.folderPath === 'components/old' && t.projectId === project.id && t.synced === false));
    assert.ok(all.some((t) => t.type === 'file' && t.fileId === 'nested-1' && t.projectId === project.id && t.synced === false));
    for (const oldFile of remainingBeforeReset) {
      assert.ok(all.some((t) => t.type === 'file' && t.fileId === oldFile.id && t.projectId === project.id));
    }
    assert.ok(all.some((t) => t.type === 'project' && t.projectId === project.id && t.synced === false));
  });

  test('tracks unsynced tombstones, marks them synced, and merges cloud tombstones', async () => {
    const unsyncedBefore = await getUnsyncedTombstones();
    assert.ok(unsyncedBefore.length > 0);

    const ids = unsyncedBefore.map((t) => t.id);
    await markTombstonesSynced(ids);
    const unsyncedAfter = await getUnsyncedTombstones();
    assert.equal(unsyncedAfter.length, 0);

    await saveTombstonesFromCloud([
      {
        id: 'p_cloud-deleted-proj',
        type: 'project',
        projectId: 'cloud-deleted-proj',
        deletedAt: 123456,
        synced: true,
      },
    ]);

    const all = await getAllTombstones();
    const cloudRec = all.find((t) => t.id === 'p_cloud-deleted-proj');
    assert.ok(cloudRec);
    assert.equal(cloudRec.synced, true);
    assert.equal(cloudRec.deletedAt, 123456);
  });
});
