/**
 * IndexedDB storage engine for PocketCode using idb
 * Supports multiple projects, nested files, text and binary image storage.
 */

import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { Project, ProjectFile, EditorSettings, detectLanguageFromName } from '../types/editor';
import { normalizePath, getBaseName } from './pathUtils';

const DB_NAME = 'pocketcode_db';
const DB_VERSION = 1;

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
}

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'dark',
  fontSize: 14,
  autoCloseBrackets: true,
  autoCloseTags: true,
  wordWrap: true,
  showShortcutsBar: false,
  explorerWidth: 230,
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
      },
    });
  }
  return dbPromise;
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
  // Request persistent storage if supported
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // Ignore
    }
  }

  const db = await getDb();

  // 1. Check if we need to migrate from localStorage
  const migratedFlag = localStorage.getItem('pocketcode_migrated_to_idb');
  const existingProjects = await db.getAll('projects');

  if (!migratedFlag || existingProjects.length === 0) {
    // Perform migration with backup
    try {
      const oldFilesRaw = localStorage.getItem('pocketcode_files_v1');
      const oldActiveId = localStorage.getItem('pocketcode_active_file_v1');
      const oldSettingsRaw = localStorage.getItem('pocketcode_settings_v1');

      // Keep safe backup of old localStorage data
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

      // Migrate settings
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

  // Load all projects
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
  const settings: EditorSettings = settingsObj?.value || DEFAULT_SETTINGS;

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
  await db.delete('projects', projectId);

  // Delete all project files
  const tx = db.transaction('files', 'readwrite');
  const index = tx.store.index('by_project');
  let cursor = await index.openCursor(projectId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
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

export async function deleteFile(fileId: string): Promise<void> {
  const db = await getDb();
  await db.delete('files', fileId);
}

export async function deleteFiles(fileIds: string[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('files', 'readwrite');
  for (const id of fileIds) {
    await tx.store.delete(id);
  }
  await tx.done;
}

export async function saveSettings(settings: EditorSettings): Promise<void> {
  const db = await getDb();
  await db.put('settings', { key: 'editor_settings', value: settings });
}
