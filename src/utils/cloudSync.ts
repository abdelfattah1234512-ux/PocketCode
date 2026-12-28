import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DeletionTombstone,
  EditorSettings,
  LearningProgress,
  Project,
  ProjectFile,
  detectLanguageFromName,
} from '../types/editor';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_STARTER_HTML,
  DEFAULT_STARTER_CSS,
  DEFAULT_STARTER_JS,
  getAllTombstones,
  getFilesForProject,
  getUnsyncedTombstones,
  markTombstonesSynced,
  saveFiles,
  saveLearningProgress,
  saveSettings,
  saveTombstonesFromCloud,
  getDb,
} from './db';
import { normalizePath } from './pathUtils';

const MAX_CONTENT_CHARS = 400_000;
const PROGRESS_UPDATED_AT_KEY = 'pocketcode_learn_updated_at';

const STARTER_CONTENT_BY_FILE_ID: Record<string, string> = {
  'f-html': DEFAULT_STARTER_HTML,
  'f-css': DEFAULT_STARTER_CSS,
  'f-js': DEFAULT_STARTER_JS,
};

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = (raw || 'id').replace(/[^a-zA-Z0-9_\-]/g, '_');
  return cleaned.slice(0, 128) || 'item';
}

/**
 * Returns true if the file is an untouched default starter file
 * (starter ID with content identical to DEFAULT_STARTER_HTML/CSS/JS).
 */
export function isPristineStarterFile(file: ProjectFile): boolean {
  if (file.kind !== 'text' || typeof file.content !== 'string') return false;
  const starterContent = STARTER_CONTENT_BY_FILE_ID[sanitizeFirestoreId(file.id)];
  return starterContent !== undefined && file.content === starterContent;
}

export interface TombstoneLookup {
  projects: Set<string>;
  filesByProject: Map<string, Set<string>>;
  foldersByProject: Map<string, Set<string>>;
}

export function buildTombstoneLookup(tombstones: DeletionTombstone[] = []): TombstoneLookup {
  const projects = new Set<string>();
  const filesByProject = new Map<string, Set<string>>();
  const foldersByProject = new Map<string, Set<string>>();

  for (const t of tombstones) {
    const safeProjId = sanitizeFirestoreId(t.projectId);
    if (t.type === 'project') {
      projects.add(safeProjId);
    } else if (t.type === 'file' && t.fileId) {
      let set = filesByProject.get(safeProjId);
      if (!set) {
        set = new Set<string>();
        filesByProject.set(safeProjId, set);
      }
      set.add(sanitizeFirestoreId(t.fileId));
    } else if (t.type === 'folder' && t.folderPath) {
      const cleanFolder = normalizePath(t.folderPath);
      if (!cleanFolder) continue;
      let set = foldersByProject.get(safeProjId);
      if (!set) {
        set = new Set<string>();
        foldersByProject.set(safeProjId, set);
      }
      set.add(cleanFolder);
    }
  }

  return { projects, filesByProject, foldersByProject };
}

export function isProjectTombstoned(
  projectId: string,
  lookup: TombstoneLookup
): boolean {
  return lookup.projects.has(sanitizeFirestoreId(projectId));
}

export function isFileTombstoned(
  projectId: string,
  fileId: string,
  filePath: string,
  lookup: TombstoneLookup
): boolean {
  const safeProjId = sanitizeFirestoreId(projectId);
  if (lookup.projects.has(safeProjId)) return true;

  const fileSet = lookup.filesByProject.get(safeProjId);
  if (fileSet && fileSet.has(sanitizeFirestoreId(fileId))) return true;

  const folderSet = lookup.foldersByProject.get(safeProjId);
  if (folderSet && filePath) {
    const cleanPath = normalizePath(filePath);
    for (const folder of folderSet) {
      if (cleanPath === folder || cleanPath.startsWith(`${folder}/`)) {
        return true;
      }
    }
  }

  return false;
}

export interface ProjectMergeOutput {
  mergedProject: Project;
  mergedProjectFiles: ProjectFile[];
  filesToPushUp: ProjectFile[];
  filesToSaveLocal: ProjectFile[];
  filesToDeleteLocal: string[];
  filesToDeleteCloud: string[];
}

/**
 * Merges a single project's metadata and files between local state and cloud state.
 * Tombstoned items are never restored or re-uploaded and are marked for removal
 * both locally and in the cloud. When the cloud already has this project, pristine
 * local starter files never win by timestamp and are never uploaded or duplicated.
 */
export function mergeProjectWithCloud(params: {
  projId: string;
  localProj?: Project;
  cloudProj?: Record<string, any>;
  localFiles: ProjectFile[];
  cloudFiles: Array<Record<string, any>>;
  tombstones?: DeletionTombstone[];
  now?: number;
}): ProjectMergeOutput {
  const {
    projId,
    localProj,
    cloudProj,
    localFiles,
    cloudFiles,
    tombstones = [],
    now = Date.now(),
  } = params;
  const lookup = buildTombstoneLookup(tombstones);
  const hasCloudProj = Boolean(cloudProj);
  const allLocalArePristineStarters =
    hasCloudProj && localFiles.length > 0 && localFiles.every(isPristineStarterFile);

  const mergedProject: Project = allLocalArePristineStarters
    ? {
        id: localProj?.id || String(cloudProj?.id || projId),
        name: String(cloudProj?.name || localProj?.name || 'Project'),
        createdAt: Number(cloudProj?.clientCreatedAt || localProj?.createdAt || now),
        updatedAt: Number(cloudProj?.clientUpdatedAt || localProj?.updatedAt || 0),
      }
    : {
        id: localProj?.id || String(cloudProj?.id || projId),
        name:
          cloudProj && Number(cloudProj.clientUpdatedAt || 0) > Number(localProj?.updatedAt || 0)
            ? String(cloudProj.name || localProj?.name || 'Project')
            : localProj?.name || String(cloudProj?.name || 'Project'),
        createdAt: Number(localProj?.createdAt || cloudProj?.clientCreatedAt || now),
        updatedAt: Math.max(
          Number(localProj?.updatedAt || 0),
          Number(cloudProj?.clientUpdatedAt || 0)
        ),
      };

  const localFileById = new Map(localFiles.map((f) => [sanitizeFirestoreId(f.id), f]));
  const cloudFileById = new Map(cloudFiles.map((cf) => [sanitizeFirestoreId(String(cf.id)), cf]));
  const allFileIds = new Set([...localFileById.keys(), ...cloudFileById.keys()]);

  const mergedProjectFiles: ProjectFile[] = [];
  const filesToPushUp: ProjectFile[] = [];
  const filesToSaveLocal: ProjectFile[] = [];
  const filesToDeleteLocal: string[] = [];
  const filesToDeleteCloud: string[] = [];

  for (const fid of allFileIds) {
    const lf = localFileById.get(fid);
    const cf = cloudFileById.get(fid);

    const localPath = lf ? lf.path || lf.name : '';
    const cloudPath = cf ? String(cf.path || cf.name || '') : '';
    const tombstonedLocally = lf ? isFileTombstoned(projId, lf.id, localPath, lookup) : false;
    const tombstonedInCloud = cf
      ? isFileTombstoned(projId, String(cf.id), cloudPath, lookup)
      : false;

    if (tombstonedLocally || tombstonedInCloud) {
      if (lf) filesToDeleteLocal.push(lf.id);
      if (cf) filesToDeleteCloud.push(String(cf.id));
      continue;
    }

    if (lf && !cf) {
      // If cloud already owns this project, drop untouched local starter files instead of
      // re-uploading or duplicating them (e.g., if user deleted/replaced them in cloud).
      if (hasCloudProj && isPristineStarterFile(lf)) {
        filesToDeleteLocal.push(lf.id);
        continue;
      }
      mergedProjectFiles.push(lf);
      filesToPushUp.push(lf);
    } else if (!lf && cf) {
      const restored: ProjectFile = {
        id: String(cf.id),
        projectId: mergedProject.id,
        path: String(cf.path || cf.name || 'index.html'),
        name: String(cf.name || 'index.html'),
        kind:
          cf.kind === 'image' || cf.kind === 'audio' || cf.kind === 'video'
            ? cf.kind
            : 'text',
        content:
          cf.kind === 'text' && typeof cf.content === 'string'
            ? cf.content
            : cf.kind === 'image' || cf.kind === 'audio' || cf.kind === 'video'
            ? undefined
            : '',
        mime: typeof cf.mime === 'string' ? cf.mime : undefined,
        size: Number(cf.size || 0),
        updatedAt: Number(cf.clientUpdatedAt || now),
        language:
          (cf.language as ProjectFile['language']) ||
          detectLanguageFromName(String(cf.name || 'index.html')),
      };
      // Avoid orphan binary placeholders with no local blob
      if (restored.kind === 'text') {
        mergedProjectFiles.push(restored);
        filesToSaveLocal.push(restored);
      }
    } else if (lf && cf) {
      const cloudTs = Number(cf.clientUpdatedAt || 0);
      const localTs = Number(lf.updatedAt || 0);
      const localIsPristine = isPristineStarterFile(lf);
      const cloudWins =
        lf.kind === 'text' &&
        typeof cf.content === 'string' &&
        (localIsPristine || cloudTs > localTs);

      if (cloudWins) {
        const nextPath = String(cf.path || lf.path);
        const nextName = String(cf.name || lf.name);
        const nextContent = cf.content as string;
        const nextLang =
          (cf.language as ProjectFile['language']) ||
          detectLanguageFromName(nextName);
        const updatedLocal: ProjectFile = {
          ...lf,
          path: nextPath,
          name: nextName,
          content: nextContent,
          size: nextContent.length,
          updatedAt: cloudTs,
          language: nextLang,
        };
        mergedProjectFiles.push(updatedLocal);
        if (
          lf.path !== nextPath ||
          lf.name !== nextName ||
          lf.content !== nextContent ||
          lf.updatedAt !== cloudTs ||
          lf.language !== nextLang
        ) {
          filesToSaveLocal.push(updatedLocal);
        }
      } else {
        mergedProjectFiles.push(lf);
        if (!localIsPristine && localTs > cloudTs) {
          filesToPushUp.push(lf);
        }
      }
    }
  }

  return {
    mergedProject,
    mergedProjectFiles,
    filesToPushUp,
    filesToSaveLocal,
    filesToDeleteLocal,
    filesToDeleteCloud,
  };
}

export function sanitizeSettingsForCloud(settings: EditorSettings): Record<string, unknown> {
  const safe: Record<string, unknown> = {
    theme: settings.theme,
    language: settings.language,
    fontSize: settings.fontSize,
    fontFamily: settings.fontFamily,
    tabSize: settings.tabSize,
    lineNumbers: settings.lineNumbers,
    autoCloseBrackets: settings.autoCloseBrackets,
    autoCloseTags: settings.autoCloseTags,
    wordWrap: settings.wordWrap,
    autosaveDelay: settings.autosaveDelay,
    formatOnSave: settings.formatOnSave,
    autocompleteEnabled: settings.autocompleteEnabled,
    autocompleteAutoShow: settings.autocompleteAutoShow,
    autocompleteMaxItems: settings.autocompleteMaxItems,
    showAccessoryBar: settings.showAccessoryBar,
  };
  if (typeof settings.explorerWidth === 'number') {
    safe.explorerWidth = settings.explorerWidth;
  }
  return safe;
}

export function getLocalLearningUpdatedAt(): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    return Number(localStorage.getItem(PROGRESS_UPDATED_AT_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

export function touchLocalLearningUpdatedAt(ts = Date.now()): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(PROGRESS_UPDATED_AT_KEY, String(ts));
  } catch {
    // Ignore storage errors
  }
}

function buildCloudFilePayload(
  uid: string,
  projectId: string,
  file: ProjectFile,
  isCreate: boolean
): Record<string, unknown> {
  const safeId = sanitizeFirestoreId(file.id);
  const safeProjId = sanitizeFirestoreId(projectId);
  const basePath = (file.path || file.name || 'file.txt').slice(0, 512);
  const baseName = (file.name || 'file.txt').slice(0, 160);

  const payload: Record<string, unknown> = {
    id: safeId,
    uid,
    projectId: safeProjId,
    path: basePath,
    name: baseName,
    kind:
      file.kind === 'image' || file.kind === 'audio' || file.kind === 'video'
        ? file.kind
        : 'text',
    size: Math.max(0, Math.min(50_000_000, Number(file.size || 0))),
    language: (file.language || detectLanguageFromName(baseName)).slice(0, 20),
    clientUpdatedAt: Number(file.updatedAt || Date.now()),
    updatedAt: serverTimestamp(),
  };

  if (file.kind === 'text' && typeof file.content === 'string') {
    payload.content = file.content.slice(0, MAX_CONTENT_CHARS);
  }
  if (file.mime) {
    payload.mime = file.mime.slice(0, 100);
  }
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

export async function ensureCloudUserProfile(
  user: User,
  activeProjectId?: string,
  settings?: EditorSettings
): Promise<Record<string, unknown> | null> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const profilePatch: Record<string, unknown> = {
    displayName: (user.displayName || '').slice(0, 120),
    photoURL: (user.photoURL || '').slice(0, 500),
    email: (user.email || '').slice(0, 256),
    updatedAt: serverTimestamp(),
  };
  if (settings) {
    profilePatch.settings = sanitizeSettingsForCloud(settings);
  }

  if (!snap.exists()) {
    const createPayload: Record<string, unknown> = {
      uid,
      ...profilePatch,
      createdAt: serverTimestamp(),
    };
    if (activeProjectId) {
      createPayload.activeProjectId = sanitizeFirestoreId(activeProjectId);
    }
    try {
      await setDoc(userRef, createPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return null;
  }

  try {
    await updateDoc(userRef, profilePatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
  return snap.data() as Record<string, unknown>;
}

export async function syncCloudActiveProjectAndSettings(
  uid: string,
  patch: { activeProjectId?: string; settings?: EditorSettings }
): Promise<void> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const updateBody: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.activeProjectId) {
    updateBody.activeProjectId = sanitizeFirestoreId(patch.activeProjectId);
  }
  if (patch.settings) {
    updateBody.settings = sanitizeSettingsForCloud(patch.settings);
  }
  if (Object.keys(updateBody).length <= 1) return;

  try {
    await updateDoc(userRef, updateBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function syncCloudLearningProgress(
  uid: string,
  progress: LearningProgress,
  clientUpdatedAt = Date.now()
): Promise<void> {
  const progressPath = `users/${uid}/learning/progress`;
  const ref = doc(db, 'users', uid, 'learning', 'progress');

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, progressPath);
  }

  const sanitizedSandbox: Record<string, { html: string; css: string; js: string }> = {};
  const entries = Object.entries(progress.sandboxCodeByExercise || {}).slice(0, 100);
  for (const [exId, code] of entries) {
    sanitizedSandbox[sanitizeFirestoreId(exId)] = {
      html: (code.html || '').slice(0, 50_000),
      css: (code.css || '').slice(0, 50_000),
      js: (code.js || '').slice(0, 50_000),
    };
  }

  const payload = {
    uid,
    stars: Math.max(0, Math.min(1000, Math.floor(progress.stars || 0))),
    completedIds: (progress.completedIds || []).slice(0, 200),
    currentExerciseId: (progress.currentExerciseId || '').slice(0, 128),
    sandboxCodeByExercise: sanitizedSandbox,
    clientUpdatedAt,
    updatedAt: serverTimestamp(),
  };

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, progressPath);
    }
  } else {
    try {
      await updateDoc(ref, {
        stars: payload.stars,
        completedIds: payload.completedIds,
        currentExerciseId: payload.currentExerciseId,
        sandboxCodeByExercise: payload.sandboxCodeByExercise,
        clientUpdatedAt: payload.clientUpdatedAt,
        updatedAt: payload.updatedAt,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, progressPath);
    }
  }
}

export async function syncCloudProjectMeta(uid: string, project: Project): Promise<void> {
  const projId = sanitizeFirestoreId(project.id);
  const path = `users/${uid}/projects/${projId}`;
  const ref = doc(db, 'users', uid, 'projects', projId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        id: projId,
        uid,
        name: (project.name || 'Project').slice(0, 120),
        clientCreatedAt: Number(project.createdAt || Date.now()),
        clientUpdatedAt: Number(project.updatedAt || Date.now()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        name: (project.name || 'Project').slice(0, 120),
        clientUpdatedAt: Number(project.updatedAt || Date.now()),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function syncCloudFiles(
  uid: string,
  project: Project,
  files: ProjectFile[]
): Promise<void> {
  if (files.length === 0) return;
  const projId = sanitizeFirestoreId(project.id);
  await syncCloudProjectMeta(uid, project);

  const filesColPath = `users/${uid}/projects/${projId}/files`;
  for (const file of files) {
    const fileId = sanitizeFirestoreId(file.id);
    const filePath = `${filesColPath}/${fileId}`;
    const ref = doc(db, 'users', uid, 'projects', projId, 'files', fileId);

    let snap;
    try {
      snap = await getDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, filePath);
    }

    if (!snap.exists()) {
      try {
        await setDoc(ref, buildCloudFilePayload(uid, projId, file, true));
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, filePath);
      }
    } else {
      const patch: Record<string, unknown> = {
        path: (file.path || file.name).slice(0, 512),
        name: file.name.slice(0, 160),
        kind:
          file.kind === 'image' || file.kind === 'audio' || file.kind === 'video'
            ? file.kind
            : 'text',
        size: Math.max(0, Math.min(50_000_000, Number(file.size || 0))),
        language: (file.language || detectLanguageFromName(file.name)).slice(0, 20),
        clientUpdatedAt: Number(file.updatedAt || Date.now()),
        updatedAt: serverTimestamp(),
      };
      if (file.kind === 'text' && typeof file.content === 'string') {
        patch.content = file.content.slice(0, MAX_CONTENT_CHARS);
      }
      if (file.mime) {
        patch.mime = file.mime.slice(0, 100);
      }
      try {
        await updateDoc(ref, patch);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, filePath);
      }
    }
  }
}

export async function deleteCloudFile(
  uid: string,
  projectId: string,
  fileId: string
): Promise<void> {
  const projId = sanitizeFirestoreId(projectId);
  const safeFileId = sanitizeFirestoreId(fileId);
  const path = `users/${uid}/projects/${projId}/files/${safeFileId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projId, 'files', safeFileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCloudProject(uid: string, projectId: string): Promise<void> {
  const projId = sanitizeFirestoreId(projectId);
  const filesPath = `users/${uid}/projects/${projId}/files`;
  const projPath = `users/${uid}/projects/${projId}`;

  try {
    const q = query(collection(db, 'users', uid, 'projects', projId, 'files'), where('uid', '==', uid));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.forEach((docSnap) => batch.delete(docSnap.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, filesPath);
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, projPath);
  }
}

function buildCloudTombstonePayload(
  uid: string,
  tombstone: DeletionTombstone,
  isCreate: boolean
): Record<string, unknown> {
  const safeId = sanitizeFirestoreId(tombstone.id);
  const safeProjId = sanitizeFirestoreId(tombstone.projectId);
  const payload: Record<string, unknown> = {
    id: safeId,
    uid,
    type: tombstone.type,
    projectId: safeProjId,
    clientDeletedAt: Math.max(0, Number(tombstone.deletedAt || Date.now())),
    updatedAt: serverTimestamp(),
  };
  if (tombstone.type === 'file' && tombstone.fileId) {
    payload.fileId = sanitizeFirestoreId(tombstone.fileId);
  }
  if (tombstone.type === 'folder' && tombstone.folderPath) {
    payload.folderPath = normalizePath(tombstone.folderPath).slice(0, 512);
  }
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

export async function pushPendingTombstones(uid: string): Promise<string[]> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];
  const pending = await getUnsyncedTombstones();
  if (pending.length === 0) return [];

  const syncedIds: string[] = [];
  for (const t of pending) {
    const safeId = sanitizeFirestoreId(t.id);
    const path = `users/${uid}/deletions/${safeId}`;
    const ref = doc(db, 'users', uid, 'deletions', safeId);

    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, buildCloudTombstonePayload(uid, t, true));
      } else {
        await updateDoc(ref, {
          clientDeletedAt: Math.max(
            Number(snap.data()?.clientDeletedAt || 0),
            Number(t.deletedAt || 0)
          ),
          updatedAt: serverTimestamp(),
        });
      }

      if (t.type === 'project') {
        await deleteCloudProject(uid, t.projectId);
      } else if (t.type === 'file' && t.fileId) {
        await deleteCloudFile(uid, t.projectId, t.fileId);
      }

      syncedIds.push(t.id);
    } catch (error) {
      // Keep tombstone unsynced so it retries when back online or on next sign-in
      console.warn(`Failed to sync deletion tombstone ${path}:`, error);
    }
  }

  if (syncedIds.length > 0) {
    await markTombstonesSynced(syncedIds);
  }
  return syncedIds;
}

export async function fetchCloudTombstones(uid: string): Promise<DeletionTombstone[]> {
  const deletionsPath = `users/${uid}/deletions`;
  let docs: Array<Record<string, any>> = [];
  try {
    const dq = query(collection(db, 'users', uid, 'deletions'), where('uid', '==', uid));
    const dSnap = await getDocs(dq);
    docs = dSnap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, deletionsPath);
  }

  const parsed: DeletionTombstone[] = [];
  for (const d of docs) {
    if (
      !d ||
      typeof d.id !== 'string' ||
      typeof d.projectId !== 'string' ||
      (d.type !== 'file' && d.type !== 'folder' && d.type !== 'project')
    ) {
      continue;
    }
    const item: DeletionTombstone = {
      id: d.id,
      type: d.type,
      projectId: d.projectId,
      deletedAt: Number(d.clientDeletedAt || 0),
      synced: true,
    };
    if (d.type === 'file' && typeof d.fileId === 'string' && d.fileId) {
      item.fileId = d.fileId;
    }
    if (d.type === 'folder' && typeof d.folderPath === 'string' && d.folderPath) {
      item.folderPath = normalizePath(d.folderPath);
    }
    parsed.push(item);
  }
  return parsed;
}

export interface CloudSyncMergeResult {
  projects: Project[];
  activeProjectId: string;
  activeFiles: ProjectFile[];
  settings: EditorSettings;
  learningProgress: LearningProgress;
}

/**
 * Bidirectional restore & merge when a user signs in (or reloads while signed in).
 * Preserves local-first offline edits and restores any missing/newer cloud projects,
 * code files, settings, and Learning Mode stars/progress.
 */
export async function syncAndMergeWorkspaceOnLogin(
  user: User,
  localState: {
    projects: Project[];
    activeProjectId: string;
    activeFiles: ProjectFile[];
    settings: EditorSettings;
    learningProgress: LearningProgress;
  }
): Promise<CloudSyncMergeResult> {
  const uid = user.uid;
  const cloudUserData = await ensureCloudUserProfile(
    user,
    localState.activeProjectId,
    localState.settings
  );

  // 1. Merge settings (preserve local AI toggle and model choice on device)
  let mergedSettings = { ...localState.settings };
  if (cloudUserData?.settings && typeof cloudUserData.settings === 'object') {
    const cloudSettings = cloudUserData.settings as Partial<EditorSettings>;
    mergedSettings = {
      ...mergedSettings,
      ...cloudSettings,
      aiEnabled: localState.settings.aiEnabled,
      aiModel: localState.settings.aiModel,
    };
    await saveSettings(mergedSettings);
  }

  // 2. Fetch cloud learning progress and merge cleanly
  const progressPath = `users/${uid}/learning/progress`;
  let mergedLearning = { ...localState.learningProgress };
  let cloudLearningData: Record<string, any> | null = null;
  try {
    const progSnap = await getDoc(doc(db, 'users', uid, 'learning', 'progress'));
    if (progSnap.exists()) {
      cloudLearningData = progSnap.data();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, progressPath);
  }

  const localProgTs = getLocalLearningUpdatedAt();
  const cloudProgTs = Number(cloudLearningData?.clientUpdatedAt || 0);

  if (cloudLearningData) {
    const completedSet = new Set<string>([
      ...(localState.learningProgress.completedIds || []),
      ...(Array.isArray(cloudLearningData.completedIds) ? cloudLearningData.completedIds : []),
    ]);
    const cloudSandbox =
      cloudLearningData.sandboxCodeByExercise &&
      typeof cloudLearningData.sandboxCodeByExercise === 'object'
        ? (cloudLearningData.sandboxCodeByExercise as LearningProgress['sandboxCodeByExercise'])
        : {};
    const mergedSandbox =
      cloudProgTs >= localProgTs
        ? { ...localState.learningProgress.sandboxCodeByExercise, ...cloudSandbox }
        : { ...cloudSandbox, ...localState.learningProgress.sandboxCodeByExercise };

    mergedLearning = {
      stars: Math.max(
        localState.learningProgress.stars || 0,
        Number(cloudLearningData.stars || 0),
        completedSet.size
      ),
      completedIds: Array.from(completedSet),
      currentExerciseId:
        (cloudProgTs >= localProgTs
          ? cloudLearningData.currentExerciseId
          : localState.learningProgress.currentExerciseId) ||
        cloudLearningData.currentExerciseId ||
        localState.learningProgress.currentExerciseId ||
        null,
      sandboxCodeByExercise: mergedSandbox,
    };
    await saveLearningProgress(mergedLearning);
  }

  await syncCloudLearningProgress(uid, mergedLearning, Math.max(localProgTs, cloudProgTs, Date.now()));

  // 2.5 Sync deletion tombstones before merging projects/files so deleted items never resurrect
  await pushPendingTombstones(uid);
  const cloudTombstones = await fetchCloudTombstones(uid);
  if (cloudTombstones.length > 0) {
    await saveTombstonesFromCloud(cloudTombstones);
  }
  const allTombstones = await getAllTombstones();
  const tombstoneLookup = buildTombstoneLookup(allTombstones);

  // 3. Fetch all cloud projects
  const projectsPath = `users/${uid}/projects`;
  let cloudProjectDocs: Array<Record<string, any>> = [];
  try {
    const pq = query(collection(db, 'users', uid, 'projects'), where('uid', '==', uid));
    const pSnap = await getDocs(pq);
    cloudProjectDocs = pSnap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, projectsPath);
  }

  const idb = await getDb();
  const localProjectMap = new Map<string, Project>();
  for (const p of localState.projects) {
    localProjectMap.set(sanitizeFirestoreId(p.id), p);
  }

  const cloudProjectMap = new Map<string, Record<string, any>>();
  for (const cp of cloudProjectDocs) {
    if (cp?.id) {
      cloudProjectMap.set(sanitizeFirestoreId(String(cp.id)), cp);
    }
  }

  const allProjectIds = new Set<string>([
    ...localProjectMap.keys(),
    ...cloudProjectMap.keys(),
  ]);

  const mergedProjects: Project[] = [];
  const filesByProject = new Map<string, ProjectFile[]>();

  for (const projId of allProjectIds) {
    const localProj = localProjectMap.get(projId);
    const cloudProj = cloudProjectMap.get(projId);

    // Never restore or re-upload a tombstoned project; clean it up locally and in the cloud
    if (isProjectTombstoned(projId, tombstoneLookup)) {
      if (localProj) {
        const delTx = idb.transaction(['projects', 'folderHandles', 'files'], 'readwrite');
        await delTx.objectStore('projects').delete(localProj.id);
        await delTx.objectStore('folderHandles').delete(localProj.id);
        const fileIdx = delTx.objectStore('files').index('by_project');
        let cursor = await fileIdx.openCursor(localProj.id);
        while (cursor) {
          await cursor.delete();
          cursor = await cursor.continue();
        }
        await delTx.done;
      }
      if (cloudProj) {
        await deleteCloudProject(uid, projId);
      }
      continue;
    }

    const localFiles = localProj
      ? projId === sanitizeFirestoreId(localState.activeProjectId)
        ? localState.activeFiles
        : await getFilesForProject(localProj.id)
      : [];

    let cloudFiles: Array<Record<string, any>> = [];
    if (cloudProj) {
      const fPath = `users/${uid}/projects/${projId}/files`;
      try {
        const fq = query(
          collection(db, 'users', uid, 'projects', projId, 'files'),
          where('uid', '==', uid)
        );
        const fSnap = await getDocs(fq);
        cloudFiles = fSnap.docs.map((d) => d.data());
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, fPath);
      }
    }

    const {
      mergedProject: mergedProj,
      mergedProjectFiles,
      filesToPushUp,
      filesToSaveLocal,
      filesToDeleteLocal,
      filesToDeleteCloud,
    } = mergeProjectWithCloud({
      projId,
      localProj,
      cloudProj,
      localFiles,
      cloudFiles,
      tombstones: allTombstones,
    });

    mergedProjects.push(mergedProj);
    await idb.put('projects', mergedProj);

    if (filesToDeleteLocal.length > 0) {
      const tx = idb.transaction('files', 'readwrite');
      for (const fileId of filesToDeleteLocal) {
        await tx.store.delete(fileId);
      }
      await tx.done;
    }
    if (filesToDeleteCloud.length > 0) {
      for (const fileId of filesToDeleteCloud) {
        await deleteCloudFile(uid, projId, fileId);
      }
    }
    if (filesToSaveLocal.length > 0) {
      await saveFiles(filesToSaveLocal);
    }
    if (!cloudProj) {
      await syncCloudFiles(uid, mergedProj, mergedProjectFiles);
    } else if (filesToPushUp.length > 0) {
      await syncCloudFiles(uid, mergedProj, filesToPushUp);
    }

    filesByProject.set(mergedProj.id, mergedProjectFiles);
  }

  mergedProjects.sort((a, b) => b.updatedAt - a.updatedAt);

  // Pick active project (cloud preferred if user signed in on fresh browser with starter-only local)
  const cloudActiveId =
    typeof cloudUserData?.activeProjectId === 'string' && cloudUserData.activeProjectId
      ? cloudUserData.activeProjectId
      : '';
  const resolvedActiveId =
    cloudActiveId && mergedProjects.some((p) => p.id === cloudActiveId)
      ? cloudActiveId
      : mergedProjects.some((p) => p.id === localState.activeProjectId)
      ? localState.activeProjectId
      : mergedProjects[0]?.id || localState.activeProjectId;

  const activeFiles =
    filesByProject.get(resolvedActiveId) || (await getFilesForProject(resolvedActiveId));

  await syncCloudActiveProjectAndSettings(uid, { activeProjectId: resolvedActiveId });

  return {
    projects: mergedProjects,
    activeProjectId: resolvedActiveId,
    activeFiles,
    settings: mergedSettings,
    learningProgress: mergedLearning,
  };
}
