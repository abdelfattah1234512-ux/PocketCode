/**
 * IndexedDB storage engine for PocketCode using idb
 * Supports multiple projects, nested files, text/binary storage,
 * Learning Mode progress, and linked File System Access directory handles.
 */

import { openDB, DBSchema, IDBPDatabase } from 'idb';
import {
  Project,
  ProjectFile,
  EditorSettings,
  LearningProgress,
  DeletionTombstone,
  TombstoneEntityType,
  detectLanguageFromName,
} from '../types/editor';
import { normalizePath, getBaseName } from './pathUtils';

const DB_NAME = 'pocketcode_db';
const DB_VERSION = 3;

export interface PocketCodeDBSchema extends DBSchema {
  projects: {
    key: string;
    value: Project;
    indexes: { by_updated: number };
  };
  files: {
    key: string;
    value: ProjectFile;
    indexes: { by_project: string; by_project_path: [string, string] };
  };
  settings: {
    key: string;
    value: { key: string; value: any };
  };
  learningProgress: {
    key: string;
    value: { key: string; value: LearningProgress };
  };
  folderHandles: {
    key: string; // projectId
    value: { projectId: string; folderName: string; handle: any; updatedAt: number };
  };
  tombstones: {
    key: string; // deterministic Firestore-safe id
    value: DeletionTombstone;
    indexes: { by_project: string };
  };
}

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'dark',
  editorTheme: 'auto',
  stickyScroll: true,
  showMinimap: false,
  language: 'en',
  fontSize: 14,
  fontFamily: 'system-mono',
  tabSize: 2,
  lineNumbers: true,
  autoCloseBrackets: true,
  autoCloseTags: true,
  wordWrap: true,
  autosaveDelay: 600,
  formatOnSave: false,
  autocompleteEnabled: true,
  autocompleteAutoShow: true,
  autocompleteMaxItems: 50,
  showAccessoryBar: true,
  showShortcutsBar: false,
  explorerWidth: 250,
  aiEnabled: false,
  aiModel: 'gemini-3.5-flash-lite',
};

export const DEFAULT_LEARNING_PROGRESS: LearningProgress = {
  stars: 0,
  completedIds: [],
  currentExerciseId: null,
  sandboxCodeByExercise: {},
};

export const DEFAULT_STARTER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>PocketCode Playground</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <div class="card">
    <div class="badge">Offline Ready</div>
    <h1>Hello World</h1>
    <p>PocketCode running 100% offline on your device.</p>
    
    <div class="counter-box">
      <span class="count-label">Taps:</span>
      <span id="counter" class="count-value">0</span>
    </div>
    
    <div class="actions">
      <button id="btn-tap" class="primary-btn">Tap Me</button>
      <button id="btn-reset" class="secondary-btn">Reset</button>
    </div>
  </div>

  <script src="script.js"></script>
</body>
</html>`;

export const DEFAULT_STARTER_CSS = `/* CSS Stylesheet */
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background-color: #0f172a;
  color: #f8fafc;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  padding: 16px;
}

.card {
  background: rgba(30, 41, 59, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.1);
  padding: 24px;
  border-radius: 20px;
  box-shadow: 0 10px 30px -10px rgba(0, 0, 0, 0.5);
  text-align: center;
  max-width: 380px;
  width: 100%;
}

.badge {
  display: inline-block;
  padding: 4px 12px;
  background: #38bdf8;
  color: #0f172a;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  margin-bottom: 12px;
}

h1 {
  font-size: 26px;
  font-weight: 800;
  margin-bottom: 8px;
  color: #38bdf8;
}

p {
  color: #94a3b8;
  font-size: 14px;
  line-height: 1.5;
  margin-bottom: 20px;
}

.counter-box {
  background: #0f172a;
  padding: 12px;
  border-radius: 12px;
  margin-bottom: 20px;
  font-size: 18px;
  font-weight: 700;
}

.count-value {
  color: #38bdf8;
  margin-left: 6px;
}

.actions {
  display: flex;
  gap: 10px;
}

button {
  flex: 1;
  padding: 12px 16px;
  border-radius: 10px;
  border: none;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  transition: transform 0.1s;
}

button:active {
  transform: scale(0.97);
}

.primary-btn {
  background: #38bdf8;
  color: #0f172a;
}

.secondary-btn {
  background: #334155;
  color: #f8fafc;
}`;

export const DEFAULT_STARTER_JS = `// JavaScript logic
console.log('PocketCode script initialized successfully!');

let count = 0;
const counterEl = document.getElementById('counter');
const btnTap = document.getElementById('btn-tap');
const btnReset = document.getElementById('btn-reset');

btnTap?.addEventListener('click', () => {
  count++;
  if (counterEl) counterEl.textContent = count.toString();
});

btnReset?.addEventListener('click', () => {
  count = 0;
  if (counterEl) counterEl.textContent = '0';
});`;

let dbPromise: Promise<IDBPDatabase<PocketCodeDBSchema>> | null = null;

export function getDb(): Promise<IDBPDatabase<PocketCodeDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<PocketCodeDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const projectStore = db.createObjectStore('projects', { keyPath: 'id' });
          projectStore.createIndex('by_updated', 'updatedAt');
        }

        if (!db.objectStoreNames.contains('files')) {
          const fileStore = db.createObjectStore('files', { keyPath: 'id' });
          fileStore.createIndex('by_project', 'projectId');
          fileStore.createIndex('by_project_path', ['projectId', 'path']);
        }

        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }

        if (!db.objectStoreNames.contains('learningProgress')) {
          db.createObjectStore('learningProgress', { keyPath: 'key' });
        }

        if (!db.objectStoreNames.contains('folderHandles')) {
          db.createObjectStore('folderHandles', { keyPath: 'projectId' });
        }

        if (!db.objectStoreNames.contains('tombstones')) {
          const tombstoneStore = db.createObjectStore('tombstones', { keyPath: 'id' });
          tombstoneStore.createIndex('by_project', 'projectId');
        }
      },
    });
  }
  return dbPromise;
}

function sanitizeKeyPart(raw: string): string {
  return (raw || 'id').replace(/[^a-zA-Z0-9_\-]/g, '_');
}

function stableHashHex(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/**
 * Generates a deterministic Firestore-safe document ID (1..128 chars, ^[a-zA-Z0-9_-]+$).
 */
export function makeTombstoneId(
  type: TombstoneEntityType,
  projectId: string,
  target?: string
): string {
  const safeProj = sanitizeKeyPart(projectId);
  if (type === 'project') {
    const candidate = `p_${safeProj}`;
    return candidate.length <= 128 ? candidate : `p_${stableHashHex(projectId)}`;
  }
  if (type === 'file') {
    const rawFile = target || '';
    const safeFile = sanitizeKeyPart(rawFile);
    const candidate = `f_${safeProj}__${safeFile}`;
    return candidate.length <= 128
      ? candidate
      : `f_${stableHashHex(`${projectId}::${rawFile}`)}`;
  }
  const normFolder = normalizePath(target || '');
  return `d_${stableHashHex(`${projectId}::${normFolder}`)}`;
}

export function buildTombstoneRecord(input: {
  type: TombstoneEntityType;
  projectId: string;
  fileId?: string;
  folderPath?: string;
  deletedAt?: number;
  synced?: boolean;
}): DeletionTombstone {
  const deletedAt = typeof input.deletedAt === 'number' ? input.deletedAt : Date.now();
  const safeProjectId = sanitizeKeyPart(input.projectId).slice(0, 128) || 'project';
  const cleanFolder = input.folderPath ? normalizePath(input.folderPath).slice(0, 512) : undefined;
  const safeFileId = input.fileId ? sanitizeKeyPart(input.fileId).slice(0, 128) : undefined;
  const id = makeTombstoneId(
    input.type,
    safeProjectId,
    input.type === 'file' ? safeFileId : cleanFolder
  );
  const record: DeletionTombstone = {
    id,
    type: input.type,
    projectId: safeProjectId,
    deletedAt,
    synced: Boolean(input.synced),
  };
  if (input.type === 'file' && safeFileId) {
    record.fileId = safeFileId;
  }
  if (input.type === 'folder' && cleanFolder) {
    record.folderPath = cleanFolder;
  }
  return record;
}

export async function recordTombstone(input: {
  type: TombstoneEntityType;
  projectId: string;
  fileId?: string;
  folderPath?: string;
  deletedAt?: number;
  synced?: boolean;
}): Promise<DeletionTombstone> {
  const db = await getDb();
  const rec = buildTombstoneRecord(input);
  await db.put('tombstones', rec);
  return rec;
}

export async function recordTombstones(
  inputs: Array<{
    type: TombstoneEntityType;
    projectId: string;
    fileId?: string;
    folderPath?: string;
    deletedAt?: number;
    synced?: boolean;
  }>
): Promise<DeletionTombstone[]> {
  if (inputs.length === 0) return [];
  const db = await getDb();
  const records = inputs.map(buildTombstoneRecord);
  const tx = db.transaction('tombstones', 'readwrite');
  for (const rec of records) {
    await tx.store.put(rec);
  }
  await tx.done;
  return records;
}

export async function getAllTombstones(): Promise<DeletionTombstone[]> {
  const db = await getDb();
  return db.getAll('tombstones');
}

export async function getUnsyncedTombstones(): Promise<DeletionTombstone[]> {
  const all = await getAllTombstones();
  return all.filter((t) => !t.synced);
}

export async function markTombstonesSynced(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const tx = db.transaction('tombstones', 'readwrite');
  for (const id of ids) {
    const existing = await tx.store.get(id);
    if (existing && !existing.synced) {
      await tx.store.put({ ...existing, synced: true });
    }
  }
  await tx.done;
}

export async function saveTombstonesFromCloud(
  tombstones: DeletionTombstone[]
): Promise<void> {
  if (tombstones.length === 0) return;
  const db = await getDb();
  const tx = db.transaction('tombstones', 'readwrite');
  for (const t of tombstones) {
    const existing = await tx.store.get(t.id);
    if (!existing || t.deletedAt > existing.deletedAt || !existing.synced) {
      await tx.store.put({
        ...t,
        deletedAt: Math.max(t.deletedAt, existing?.deletedAt || 0),
        synced: true,
      });
    }
  }
  await tx.done;
}

/**
 * Initializes DB and migrates old localStorage data on first run
 */
export async function initializeStorage(): Promise<{
  activeProjectId: string;
  projects: Project[];
  files: ProjectFile[];
  settings: EditorSettings;
}> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // Ignore
    }
  }

  const db = await getDb();

  const migratedFlag = localStorage.getItem('pocketcode_migrated_to_idb');
  const existingProjects = await db.getAll('projects');

  if (!migratedFlag || existingProjects.length === 0) {
    try {
      const oldFilesRaw = localStorage.getItem('pocketcode_files_v1');
      const oldActiveId = localStorage.getItem('pocketcode_active_file_v1');
      const oldSettingsRaw = localStorage.getItem('pocketcode_settings_v1');

      localStorage.setItem(
        'pocketcode_backup_before_idb_v1',
        JSON.stringify({
          files: oldFilesRaw,
          activeId: oldActiveId,
          settings: oldSettingsRaw,
          timestamp: Date.now(),
        })
      );

      const defaultProject: Project = {
        id: 'project-default',
        name: 'Starter Project',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await db.put('projects', defaultProject);

      let initialFiles: ProjectFile[] = [];

      if (oldFilesRaw) {
        try {
          const parsed = JSON.parse(oldFilesRaw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            initialFiles = parsed.map((f: any) => ({
              id: f.id || `f-${Math.random().toString(36).slice(2, 8)}`,
              projectId: defaultProject.id,
              path: normalizePath(f.path || f.name || 'index.html'),
              name: getBaseName(f.path || f.name || 'index.html'),
              kind: 'text' as const,
              content: typeof f.content === 'string' ? f.content : '',
              size: typeof f.content === 'string' ? new Blob([f.content]).size : 0,
              updatedAt: f.updatedAt || Date.now(),
              language: f.language || detectLanguageFromName(f.name || 'index.html'),
            }));
          }
        } catch {
          // Ignore parse error
        }
      }

      if (initialFiles.length === 0) {
        initialFiles = [
          {
            id: 'f-html',
            projectId: defaultProject.id,
            path: 'index.html',
            name: 'index.html',
            kind: 'text',
            content: DEFAULT_STARTER_HTML,
            size: DEFAULT_STARTER_HTML.length,
            updatedAt: Date.now(),
            language: 'html',
          },
          {
            id: 'f-css',
            projectId: defaultProject.id,
            path: 'styles.css',
            name: 'styles.css',
            kind: 'text',
            content: DEFAULT_STARTER_CSS,
            size: DEFAULT_STARTER_CSS.length,
            updatedAt: Date.now(),
            language: 'css',
          },
          {
            id: 'f-js',
            projectId: defaultProject.id,
            path: 'script.js',
            name: 'script.js',
            kind: 'text',
            content: DEFAULT_STARTER_JS,
            size: DEFAULT_STARTER_JS.length,
            updatedAt: Date.now(),
            language: 'js',
          },
        ];
      }

      const tx = db.transaction('files', 'readwrite');
      for (const file of initialFiles) {
        await tx.store.put(file);
      }
      await tx.done;

      let settings = DEFAULT_SETTINGS;
      if (oldSettingsRaw) {
        try {
          settings = { ...DEFAULT_SETTINGS, ...JSON.parse(oldSettingsRaw) };
        } catch {
          // Ignore
        }
      }
      await db.put('settings', { key: 'editor_settings', value: settings });

      localStorage.setItem('pocketcode_migrated_to_idb', 'true');
      localStorage.setItem('pocketcode_active_project_id', defaultProject.id);
    } catch (err) {
      console.error('Migration error:', err);
    }
  }

  let projects = await db.getAll('projects');
  if (projects.length === 0) {
    const starterProj: Project = {
      id: 'project-default',
      name: 'Starter Project',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.put('projects', starterProj);
    projects = [starterProj];
  }

  let activeProjectId = localStorage.getItem('pocketcode_active_project_id') || projects[0].id;
  if (!projects.some((p) => p.id === activeProjectId)) {
    activeProjectId = projects[0].id;
  }

  const files = await getFilesForProject(activeProjectId);
  const settingsObj = await db.get('settings', 'editor_settings');
  const settings: EditorSettings = {
    ...DEFAULT_SETTINGS,
    ...(settingsObj?.value || {}),
  };
  if (!settings.aiModel || settings.aiModel === 'gemini-4-hydrogen') {
    settings.aiModel = DEFAULT_SETTINGS.aiModel;
    await db.put('settings', { key: 'editor_settings', value: settings }).catch(() => {});
  }

  return {
    activeProjectId,
    projects,
    files,
    settings,
  };
}

export async function getProjects(): Promise<Project[]> {
  const db = await getDb();
  return db.getAll('projects');
}

export async function createProject(name: string): Promise<{ project: Project; files: ProjectFile[] }> {
  const db = await getDb();
  const project: Project = {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'New Project',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await db.put('projects', project);

  const starterFiles: ProjectFile[] = [
    {
      id: `f-${Date.now()}-1`,
      projectId: project.id,
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      content: DEFAULT_STARTER_HTML,
      size: DEFAULT_STARTER_HTML.length,
      updatedAt: Date.now(),
      language: 'html',
    },
    {
      id: `f-${Date.now()}-2`,
      projectId: project.id,
      path: 'styles.css',
      name: 'styles.css',
      kind: 'text',
      content: DEFAULT_STARTER_CSS,
      size: DEFAULT_STARTER_CSS.length,
      updatedAt: Date.now(),
      language: 'css',
    },
    {
      id: `f-${Date.now()}-3`,
      projectId: project.id,
      path: 'script.js',
      name: 'script.js',
      kind: 'text',
      content: DEFAULT_STARTER_JS,
      size: DEFAULT_STARTER_JS.length,
      updatedAt: Date.now(),
      language: 'js',
    },
  ];

  const tx = db.transaction('files', 'readwrite');
  for (const f of starterFiles) {
    await tx.store.put(f);
  }
  await tx.done;

  return { project, files: starterFiles };
}

export async function duplicateProject(
  projectId: string,
  newName?: string
): Promise<{ project: Project; files: ProjectFile[] }> {
  const db = await getDb();
  const original = await db.get('projects', projectId);
  if (!original) throw new Error('Project not found');

  const originalFiles = await getFilesForProject(projectId);

  const newProject: Project = {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: newName || `${original.name} (Copy)`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await db.put('projects', newProject);

  const duplicatedFiles: ProjectFile[] = originalFiles.map((f) => ({
    ...f,
    id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    projectId: newProject.id,
    updatedAt: Date.now(),
  }));

  const tx = db.transaction('files', 'readwrite');
  for (const file of duplicatedFiles) {
    await tx.store.put(file);
  }
  await tx.done;

  return { project: newProject, files: duplicatedFiles };
}

export async function renameProject(projectId: string, newName: string): Promise<void> {
  const db = await getDb();
  const project = await db.get('projects', projectId);
  if (project) {
    project.name = newName.trim();
    project.updatedAt = Date.now();
    await db.put('projects', project);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const tx = db.transaction(['projects', 'folderHandles', 'files', 'tombstones'], 'readwrite');
  await tx.objectStore('projects').delete(projectId);
  await tx.objectStore('folderHandles').delete(projectId);

  const fileIndex = tx.objectStore('files').index('by_project');
  let cursor = await fileIndex.openCursor(projectId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }

  await tx.objectStore('tombstones').put(
    buildTombstoneRecord({ type: 'project', projectId, deletedAt: now, synced: false })
  );
  await tx.done;
}

export async function getFilesForProject(projectId: string): Promise<ProjectFile[]> {
  const db = await getDb();
  const tx = db.transaction('files', 'readonly');
  const index = tx.store.index('by_project');
  return index.getAll(projectId);
}

export async function saveFile(file: ProjectFile): Promise<void> {
  const db = await getDb();
  await db.put('files', file);
}

export async function saveFiles(files: ProjectFile[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('files', 'readwrite');
  for (const f of files) {
    await tx.store.put(f);
  }
  await tx.done;
}

export async function deleteFile(fileId: string, projectIdHint?: string): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const tx = db.transaction(['files', 'tombstones'], 'readwrite');
  const existing = await tx.objectStore('files').get(fileId);
  await tx.objectStore('files').delete(fileId);
  const resolvedProjectId = existing?.projectId || projectIdHint;
  if (resolvedProjectId) {
    await tx.objectStore('tombstones').put(
      buildTombstoneRecord({
        type: 'file',
        projectId: resolvedProjectId,
        fileId,
        deletedAt: now,
        synced: false,
      })
    );
  }
  await tx.done;
}

export async function deleteFiles(fileIds: string[], projectIdHint?: string): Promise<void> {
  if (fileIds.length === 0) return;
  const db = await getDb();
  const now = Date.now();
  const tx = db.transaction(['files', 'tombstones'], 'readwrite');
  const filesStore = tx.objectStore('files');
  const tombstonesStore = tx.objectStore('tombstones');
  for (const id of fileIds) {
    const existing = await filesStore.get(id);
    await filesStore.delete(id);
    const resolvedProjectId = existing?.projectId || projectIdHint;
    if (resolvedProjectId) {
      await tombstonesStore.put(
        buildTombstoneRecord({
          type: 'file',
          projectId: resolvedProjectId,
          fileId: id,
          deletedAt: now,
          synced: false,
        })
      );
    }
  }
  await tx.done;
}

/**
 * Deletes every file/placeholder inside `folderPath` (e.g. "components" deletes "components/a.js" & "components/.keep")
 * and records tombstones for both the folder prefix and every deleted file inside it.
 */
export async function deleteFolderPrefix(projectId: string, folderPath: string): Promise<string[]> {
  const cleanFolder = normalizePath(folderPath);
  if (!cleanFolder) return [];
  const prefix = `${cleanFolder}/`;
  const all = await getFilesForProject(projectId);
  const matchingIds = all
    .filter((f) => {
      const p = normalizePath(f.path || f.name);
      return p === cleanFolder || p.startsWith(prefix);
    })
    .map((f) => f.id);

  if (matchingIds.length > 0) {
    await deleteFiles(matchingIds, projectId);
  }
  await recordTombstone({
    type: 'folder',
    projectId,
    folderPath: cleanFolder,
    deletedAt: Date.now(),
    synced: false,
  });
  return matchingIds;
}

/**
 * Renames a folder prefix and updates all descendant files in IndexedDB.
 */
export async function renameFolderPrefix(
  projectId: string,
  oldFolderPath: string,
  newFolderPath: string
): Promise<ProjectFile[]> {
  const oldClean = normalizePath(oldFolderPath);
  const newClean = normalizePath(newFolderPath);
  if (!oldClean || !newClean || oldClean === newClean) return [];
  const oldPrefix = `${oldClean}/`;

  const all = await getFilesForProject(projectId);
  const now = Date.now();
  const changed: ProjectFile[] = [];

  for (const f of all) {
    const p = normalizePath(f.path || f.name);
    if (p.startsWith(oldPrefix)) {
      const nextPath = normalizePath(`${newClean}/${p.slice(oldPrefix.length)}`);
      changed.push({
        ...f,
        path: nextPath,
        name: getBaseName(nextPath),
        updatedAt: now,
      });
    }
  }

  if (changed.length > 0) {
    await saveFiles(changed);
  }
  return changed;
}

export async function createProjectWithFiles(
  name: string,
  importedFiles: Omit<ProjectFile, 'projectId'>[]
): Promise<{ project: Project; files: ProjectFile[] }> {
  const db = await getDb();
  const project: Project = {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Imported Project',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await db.put('projects', project);

  const boundFiles: ProjectFile[] = importedFiles.map((f) => ({
    ...f,
    projectId: project.id,
  }));

  const tx = db.transaction('files', 'readwrite');
  for (const f of boundFiles) {
    await tx.store.put(f);
  }
  await tx.done;

  return { project, files: boundFiles };
}

export async function resetProjectFiles(projectId: string): Promise<ProjectFile[]> {
  const db = await getDb();
  const now = Date.now();

  const delTx = db.transaction(['files', 'tombstones'], 'readwrite');
  const filesStore = delTx.objectStore('files');
  const tombstonesStore = delTx.objectStore('tombstones');
  const index = filesStore.index('by_project');
  let cursor = await index.openCursor(projectId);
  while (cursor) {
    const deletedId = String(cursor.primaryKey);
    await tombstonesStore.put(
      buildTombstoneRecord({
        type: 'file',
        projectId,
        fileId: deletedId,
        deletedAt: now,
        synced: false,
      })
    );
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await delTx.done;

  const starterFiles: ProjectFile[] = [
    {
      id: `f-${now}-1`,
      projectId,
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      content: DEFAULT_STARTER_HTML,
      size: DEFAULT_STARTER_HTML.length,
      updatedAt: now,
      language: 'html',
    },
    {
      id: `f-${now}-2`,
      projectId,
      path: 'styles.css',
      name: 'styles.css',
      kind: 'text',
      content: DEFAULT_STARTER_CSS,
      size: DEFAULT_STARTER_CSS.length,
      updatedAt: now,
      language: 'css',
    },
    {
      id: `f-${now}-3`,
      projectId,
      path: 'script.js',
      name: 'script.js',
      kind: 'text',
      content: DEFAULT_STARTER_JS,
      size: DEFAULT_STARTER_JS.length,
      updatedAt: now,
      language: 'js',
    },
  ];

  const putTx = db.transaction('files', 'readwrite');
  for (const f of starterFiles) {
    await putTx.store.put(f);
  }
  await putTx.done;

  return starterFiles;
}

export async function saveSettings(settings: EditorSettings): Promise<void> {
  const db = await getDb();
  await db.put('settings', { key: 'editor_settings', value: settings });
}

export async function getLearningProgress(): Promise<LearningProgress> {
  try {
    const db = await getDb();
    const record = await db.get('learningProgress', 'main');
    if (record?.value) {
      return {
        ...DEFAULT_LEARNING_PROGRESS,
        ...record.value,
        completedIds: Array.isArray(record.value.completedIds) ? record.value.completedIds : [],
        sandboxCodeByExercise: record.value.sandboxCodeByExercise || {},
      };
    }
  } catch {
    // Fallback cleanly
  }
  return { ...DEFAULT_LEARNING_PROGRESS };
}

export async function saveLearningProgress(progress: LearningProgress): Promise<void> {
  const db = await getDb();
  await db.put('learningProgress', { key: 'main', value: progress });
}

export async function saveFolderHandle(
  projectId: string,
  folderName: string,
  handle: any
): Promise<void> {
  const db = await getDb();
  await db.put('folderHandles', {
    projectId,
    folderName,
    handle,
    updatedAt: Date.now(),
  });
}

export async function getFolderHandle(
  projectId: string
): Promise<{ folderName: string; handle: any } | null> {
  try {
    const db = await getDb();
    const rec = await db.get('folderHandles', projectId);
    if (rec?.handle) {
      return { folderName: rec.folderName, handle: rec.handle };
    }
  } catch {
    // Ignore IDB structured-clone edge cases
  }
  return null;
}

export async function clearFolderHandle(projectId: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete('folderHandles', projectId);
  } catch {
    // Ignore
  }
}
