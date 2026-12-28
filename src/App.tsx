/**
 * PocketCode - Offline Code Editor
 * Fast, touch-friendly, keyboard-friendly offline web editor for HTML, CSS, JavaScript, and React.
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { Header, CloudAccountUser, CloudSyncStatus } from './components/Header';
import { ExplorerSidebar } from './components/ExplorerSidebar';
import { FileTabs } from './components/FileTabs';
import { BreadcrumbsBar } from './components/BreadcrumbsBar';
import { CodeEditor, CodeEditorHandle } from './components/CodeEditor';
import { ImageViewer } from './components/ImageViewer';
import { MediaViewer } from './components/MediaViewer';
import { MarkdownPreview } from './components/MarkdownPreview';
import { SnippetsManagerModal } from './components/SnippetsManagerModal';
import { TimelineModal } from './components/TimelineModal';
import { recordHistorySnapshot } from './utils/localHistory';
import {
  sortTabsWithPinned,
  togglePinnedId,
  getCloseOthersResult,
  getCloseAllResult,
  pickDefaultSplitFileId,
  loadPinnedTabsMap,
  savePinnedTabsMap,
} from './utils/tabLayout';
import { LivePreviewPanel } from './components/LivePreviewPanel';
import { PreviewDrawer } from './components/PreviewDrawer';
import { FindReplaceModal } from './components/FindReplaceModal';
import { OfflineGuideModal } from './components/OfflineGuideModal';
import { ErrorFinderModal, ProjectProblemItem } from './components/ErrorFinderModal';
import { ImportExportModal } from './components/ImportExportModal';
import { QuickAccessoryBar } from './components/QuickAccessoryBar';
import { CommandPaletteModal, CommandPaletteItem } from './components/CommandPaletteModal';
import { ProjectSearchModal } from './components/ProjectSearchModal';
import { SettingsModal } from './components/SettingsModal';
import { ConfirmDialogModal } from './components/ConfirmDialogModal';
import { AiAssistantModal } from './components/AiAssistantModal';
import type { AutocompleteSuggestion } from './utils/autocompleteEngine';
import {
  DocumentSymbol,
  extractDocumentSymbols,
  resolveDefinition,
} from './utils/codeNavigation';
import {
  Project,
  ProjectFile,
  FileKind,
  EditorSettings,
  UILanguage,
  LearningExercise,
  LearningProgress,
  ExerciseCheckResult,
  detectFileKind,
  detectLanguageFromName,
  isBinaryFileKind,
  isMarkdownFile,
  getMediaMimeType,
  formatBytes,
  resolveEffectiveTheme,
} from './types/editor';
import {
  initializeStorage,
  createProject,
  createProjectWithFiles,
  duplicateProject,
  renameProject,
  deleteProject,
  resetProjectFiles,
  getFilesForProject,
  saveFile,
  saveFiles,
  deleteFile,
  deleteFiles,
  deleteFolderPrefix,
  renameFolderPrefix,
  saveSettings,
  getLearningProgress,
  saveLearningProgress,
  saveFolderHandle,
  getFolderHandle,
  clearFolderHandle,
  DEFAULT_SETTINGS,
  DEFAULT_LEARNING_PROGRESS,
} from './utils/db';
import {
  normalizePath,
  getBaseName,
  getParentPath,
} from './utils/pathUtils';
import { warmImageDataUrls } from './utils/previewRewriter';
import { validateCode, ValidationResult } from './utils/codeValidator';
import {
  openLiveProjectInBrowser,
  shareOrDownloadStandaloneHtml,
} from './utils/previewBridge';
import {
  WORKSPACE_ROOT_HANDLE_KEY,
  isFileSystemAccessSupported,
  pickDirectoryAndImport,
  pickWorkspaceRootDirectory,
  createNamedProjectFolderAndSync,
  saveBackupJsonToDirectory,
  pullFilesFromDirectoryWithStats,
  planPullFromLocalFolder,
  DiskPullPlan,
  MAX_SCAN_DEPTH,
  MAX_SCAN_FILES,
  writeFileToDirectory,
  createSubfolderOnDisk,
  deletePathFromDirectory,
  syncAllFilesToDirectory,
} from './utils/fsAccess';
import {
  usePWAInstall,
  registerFileLaunchConsumer,
} from './utils/pwaRegistration';
import { runExerciseChecksInIframe } from './utils/learningChecker';
import { LEARNING_EXERCISES } from './data/learningExercises';
import { isRtlLanguage, t } from './utils/i18n';
import { parseSnippetText } from './utils/snippets';
import { AiTaskMode } from './utils/aiAssistant';
import {
  overlayLiveFiles,
  collectDirtyFilesForSave,
  reconcileSavedDirtyMarkers,
} from './utils/editorPerformance';
import {
  classifyAuthError,
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
} from './utils/firebase';
import {
  syncAndMergeWorkspaceOnLogin,
  syncCloudActiveProjectAndSettings,
  syncCloudFiles,
  syncCloudLearningProgress,
  syncCloudProjectMeta,
  pushPendingTombstones,
  touchLocalLearningUpdatedAt,
} from './utils/cloudSync';
import { AlertTriangle, Check, X, ArrowLeftRight } from 'lucide-react';

interface PendingUploadItem {
  file: File;
  targetPath: string;
  isLarge: boolean;
  isDuplicate: boolean;
  existingFileId?: string;
}

export default function App() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [openFileIds, setOpenFileIds] = useState<string[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [unsavedFileIds, setUnsavedFileIds] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const [settings, setSettings] = useState<EditorSettings>(DEFAULT_SETTINGS);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  // SVG Edit as code toggle override
  const [svgCodeModeIds, setSvgCodeModeIds] = useState<Set<string>>(new Set());

  // UI Panels (collapsed by default on small phone screens, open on tablets/desktops)
  const isWideViewport = typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
  const [showLivePreview, setShowLivePreview] = useState(isWideViewport);
  const [showExplorer, setShowExplorer] = useState(isWideViewport);
  const [sidebarTab, setSidebarTab] = useState<'explorer' | 'learn'>('explorer');
  const [entryHtmlPath, setEntryHtmlPath] = useState<string>('index.html');
  const [accessoryCollapsed, setAccessoryCollapsed] = useState(false);
  const [matchCount, setMatchCount] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });

  // Google Sign-In & Firebase Cloud Sync state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('idle');
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const cloudUserRef = useRef<User | null>(null);
  cloudUserRef.current = firebaseUser;
  const cloudSyncedUidRef = useRef<string | null>(null);
  const cloudSyncInFlightRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);
  const manualSignInActiveRef = useRef(false);

  // Learning Mode Sandbox state (isolated from user's own projects)
  const [learnProgress, setLearnProgress] = useState<LearningProgress>(DEFAULT_LEARNING_PROGRESS);
  const [learnActiveExercise, setLearnActiveExercise] = useState<LearningExercise | null>(null);
  const [learnSandboxCode, setLearnSandboxCode] = useState<{ html: string; css: string; js: string } | null>(null);
  const [learnActiveFileId, setLearnActiveFileId] = useState<string>('learn-html');
  const [learnCheckResults, setLearnCheckResults] = useState<ExerciseCheckResult[] | null>(null);
  const [learnCheckErrors, setLearnCheckErrors] = useState<string[]>([]);
  const [learnTimedOut, setLearnTimedOut] = useState(false);
  const [learnJustCompleted, setLearnJustCompleted] = useState(false);
  const [learnIsChecking, setLearnIsChecking] = useState(false);

  // 2-way Local Folder Sync state
  const fsSupported = useMemo(() => isFileSystemAccessSupported(), []);
  const [linkedFolderName, setLinkedFolderName] = useState<string | null>(null);
  const linkedDirHandleRef = useRef<any>(null);
  const [workspaceRootName, setWorkspaceRootName] = useState<string | null>(null);
  const workspaceRootHandleRef = useRef<any>(null);

  // PWA install & update state
  const { isInstallable, isInstalled, isIOS, install: triggerPwaInstall } = usePWAInstall();

  // Modals
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [isProjectSearchOpen, setIsProjectSearchOpen] = useState(false);
  const [paletteState, setPaletteState] = useState<{
    isOpen: boolean;
    mode: 'command' | 'quick-open' | 'goto-line' | 'symbol';
  }>({ isOpen: false, mode: 'command' });
  const [activeSymbols, setActiveSymbols] = useState<DocumentSymbol[]>([]);
  const navigationActionsRef = useRef<{
    openGoToSymbol: () => void;
    goToDefinition: () => void;
  }>({
    openGoToSymbol: () => {},
    goToDefinition: () => {},
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSnippetsOpen, setIsSnippetsOpen] = useState(false);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [markdownViewMode, setMarkdownViewMode] = useState<'code' | 'split' | 'preview'>('split');
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isErrorFinderOpen, setIsErrorFinderOpen] = useState(false);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [pendingPullPlan, setPendingPullPlan] = useState<DiskPullPlan | null>(null);
  const [aiModalState, setAiModalState] = useState<{
    isOpen: boolean;
    mode: AiTaskMode;
    problemMessage?: string;
    targetFileId?: string;
  }>({ isOpen: false, mode: 'explain' });
  const [toastState, setToastState] = useState<{
    message: string;
    variant: 'success' | 'error' | 'warning';
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Pending jump coordinates after opening another file from search/problems
  const pendingJumpRef = useRef<{ fileId: string; line: number; column?: number } | null>(null);

  // Upload warning & duplicate modal state
  const [uploadPrompt, setUploadPrompt] = useState<{
    items: PendingUploadItem[];
    currentIndex: number;
  } | null>(null);

  const editorRef = useRef<CodeEditorHandle>(null);
  const splitEditorRef = useRef<CodeEditorHandle>(null);
  const [pinnedByProject, setPinnedByProject] = useState<Record<string, string[]>>(() =>
    loadPinnedTabsMap()
  );
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [splitFileId, setSplitFileId] = useState<string | null>(null);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const learnSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudSettingsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Performance refs: pending/dirty state & latest mirrors so handlers stay stable and dirty-only
  const filesRef = useRef<ProjectFile[]>([]);
  filesRef.current = files;
  const projectsRef = useRef<Project[]>([]);
  projectsRef.current = projects;
  const activeProjectIdRef = useRef(activeProjectId);
  activeProjectIdRef.current = activeProjectId;
  const pendingContentRef = useRef<Map<string, string>>(new Map());
  const dirtyIdsRef = useRef<Set<string>>(new Set());
  const autosaveDelayRef = useRef<number>(settings.autosaveDelay || 600);
  autosaveDelayRef.current = settings.autosaveDelay || 600;
  const learnExerciseRef = useRef(learnActiveExercise);
  learnExerciseRef.current = learnActiveExercise;
  const learnSandboxRef = useRef(learnSandboxCode);
  learnSandboxRef.current = learnSandboxCode;
  const learnProgressRef = useRef(learnProgress);
  learnProgressRef.current = learnProgress;
  const activeFileIdRef = useRef(activeFileId);
  activeFileIdRef.current = activeFileId;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const showToast = useCallback(
    (
      msg: string,
      options?: { variant?: 'success' | 'error' | 'warning'; durationMs?: number }
    ) => {
      const variant = options?.variant || 'success';
      const durationMs = options?.durationMs ?? (variant === 'success' ? 2200 : 6000);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToastState({ message: msg, variant });
      toastTimerRef.current = setTimeout(() => {
        toastTimerRef.current = null;
        setToastState((cur) => (cur?.message === msg ? null : cur));
      }, durationMs);
    },
    []
  );

  const language: UILanguage = settings.language || 'en';
  const isRtl = isRtlLanguage(language);

  // 1. Initialize IndexedDB, load projects/files/progress/folder handle on startup
  useEffect(() => {
    async function init() {
      try {
        const [data, progress] = await Promise.all([
          initializeStorage(),
          getLearningProgress(),
        ]);
        setProjects(data.projects);
        setActiveProjectId(data.activeProjectId);
        setFiles(data.files);
        setSettings(data.settings);
        setLearnProgress(progress);

        const visible = data.files.filter((f) => f.name !== '.keep');
        const fileIds = visible.map((f) => f.id);
        setOpenFileIds(fileIds);
        const indexHtml = visible.find((f) => f.name === 'index.html');
        setActiveFileId(indexHtml ? indexHtml.id : fileIds[0] || null);
        if (indexHtml) setEntryHtmlPath(indexHtml.path || indexHtml.name);

        const [folderRec, rootRec] = await Promise.all([
          getFolderHandle(data.activeProjectId),
          getFolderHandle(WORKSPACE_ROOT_HANDLE_KEY),
        ]);
        if (folderRec) {
          linkedDirHandleRef.current = folderRec.handle;
          setLinkedFolderName(folderRec.folderName);
        }
        if (rootRec) {
          workspaceRootHandleRef.current = rootRec.handle;
          setWorkspaceRootName(rootRec.folderName);
        }

        setIsInitialized(true);
        warmImageDataUrls(data.files);
      } catch (err) {
        console.error('Initialization error:', err);
      }
    }
    init();
  }, []);

  // Register OS File Handler API (launchQueue) when files are opened directly with PocketCode
  useEffect(() => {
    registerFileLaunchConsumer(async (launchedFiles) => {
      const targetProjId = activeProjectIdRef.current;
      if (!targetProjId || launchedFiles.length === 0) return;

      const created: ProjectFile[] = launchedFiles.map((lf, idx) => ({
        id: `launch-${Date.now()}-${idx}`,
        projectId: targetProjId,
        path: lf.name,
        name: lf.name,
        kind: lf.kind,
        content: lf.content,
        blob: lf.blob,
        size: lf.blob ? lf.blob.size : (lf.content || '').length,
        updatedAt: Date.now(),
        language: lf.language,
      }));

      await saveFiles(created);
      setFiles((prev) => {
        const names = new Set(created.map((c) => c.path));
        const filtered = prev.filter((f) => !names.has(f.path || f.name));
        const next = [...filtered, ...created];
        warmImageDataUrls(next);
        return next;
      });
      setOpenFileIds((prev) => {
        const next = [...prev];
        for (const c of created) {
          if (!next.includes(c.id)) next.push(c.id);
        }
        return next;
      });
      setLearnActiveExercise(null);
      setLearnSandboxCode(null);
      setActiveFileId(created[0].id);
      showToast(`Opened ${created[0].name}`);
    });
  }, [showToast]);

  // 2. Listen for OS system theme changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  const effectiveTheme = resolveEffectiveTheme(settings.theme, systemDark);
  const isDark = effectiveTheme === 'dark';

  // 3. Persist settings locally (+ debounced cloud settings sync) & update DOM theme/dir/lang
  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    if (!isInitialized) return;
    saveSettings(settings);

    const user = cloudUserRef.current;
    if (user && cloudSyncedUidRef.current === user.uid && (typeof navigator === 'undefined' || navigator.onLine)) {
      if (cloudSettingsTimerRef.current) clearTimeout(cloudSettingsTimerRef.current);
      cloudSettingsTimerRef.current = setTimeout(() => {
        syncCloudActiveProjectAndSettings(user.uid, { settings }).catch(() => {});
      }, 700);
    }
  }, [settings, isDark, isInitialized, isRtl, language]);

  // 4. Listen to Firebase Google Auth state & perform bidirectional cloud sync (deduplicated)
  useEffect(() => {
    return subscribeAuthState((user) => {
      setFirebaseUser(user);
      if (!user) {
        cloudSyncedUidRef.current = null;
        cloudSyncInFlightRef.current = null;
        if (cloudSettingsTimerRef.current) {
          clearTimeout(cloudSettingsTimerRef.current);
          cloudSettingsTimerRef.current = null;
        }
        setCloudSyncStatus('idle');
      }
    });
  }, []);

  const runCloudWorkspaceSync = useCallback(
    async (user: User, showSuccessToast = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setCloudSyncStatus('error');
        return;
      }

      if (cloudSyncInFlightRef.current && cloudSyncInFlightRef.current.uid === user.uid) {
        await cloudSyncInFlightRef.current.promise;
        if (showSuccessToast && cloudSyncedUidRef.current === user.uid) {
          showToast(t(settingsRef.current.language || 'en', 'cloudSignedInToast'));
        }
        return;
      }

      setCloudSyncStatus('syncing');
      const task = (async () => {
        try {
          editorRef.current?.flush();
          const prevActiveProjId = activeProjectIdRef.current;
          const liveLocalFiles = overlayLiveFiles(filesRef.current, pendingContentRef.current);
          const merged = await syncAndMergeWorkspaceOnLogin(user, {
            projects: projectsRef.current,
            activeProjectId: prevActiveProjId,
            activeFiles: liveLocalFiles,
            settings: settingsRef.current,
            learningProgress: learnProgressRef.current,
          });
          cloudSyncedUidRef.current = user.uid;
          setProjects(merged.projects);
          setActiveProjectId(merged.activeProjectId);
          localStorage.setItem('pocketcode_active_project_id', merged.activeProjectId);

          const nextFiles =
            merged.activeProjectId === prevActiveProjId
              ? overlayLiveFiles(merged.activeFiles, pendingContentRef.current)
              : merged.activeFiles;
          setFiles(nextFiles);
          setSettings(merged.settings);
          setLearnProgress(merged.learningProgress);

          const visible = nextFiles.filter((f) => f.name !== '.keep');
          const visibleIds = visible.map((f) => f.id);
          setOpenFileIds(visibleIds);
          if (!activeFileIdRef.current || !visibleIds.includes(activeFileIdRef.current)) {
            const idxFile = visible.find((f) => f.name === 'index.html');
            setActiveFileId(idxFile ? idxFile.id : visibleIds[0] || null);
          }

          if (merged.activeProjectId !== prevActiveProjId) {
            const idxHtml =
              visible.find((f) => f.name.toLowerCase() === 'index.html') ||
              visible.find((f) => (f.path || f.name).toLowerCase().endsWith('.html'));
            if (idxHtml) setEntryHtmlPath(idxHtml.path || idxHtml.name);

            const handleRec = await getFolderHandle(merged.activeProjectId);
            if (handleRec) {
              linkedDirHandleRef.current = handleRec.handle;
              setLinkedFolderName(handleRec.folderName);
            } else {
              linkedDirHandleRef.current = null;
              setLinkedFolderName(null);
            }
          }

          warmImageDataUrls(nextFiles);
          setCloudSyncStatus('synced');
          if (showSuccessToast) {
            showToast(t(merged.settings.language || 'en', 'cloudSignedInToast'));
          }
        } catch (err) {
          console.error('Cloud workspace sync failed:', err);
          setCloudSyncStatus('error');
          if (showSuccessToast) {
            showToast(t(settingsRef.current.language || 'en', 'cloudError'), {
              variant: 'warning',
            });
          }
        } finally {
          if (cloudSyncInFlightRef.current?.uid === user.uid) {
            cloudSyncInFlightRef.current = null;
          }
        }
      })();

      cloudSyncInFlightRef.current = { uid: user.uid, promise: task };
      await task;
    },
    [showToast]
  );

  useEffect(() => {
    if (!isInitialized || !firebaseUser) return;
    if (manualSignInActiveRef.current) return;
    if (cloudSyncedUidRef.current === firebaseUser.uid) return;
    runCloudWorkspaceSync(firebaseUser, false);
  }, [isInitialized, firebaseUser, runCloudWorkspaceSync]);

  // Retry pending offline tombstones & re-sync cleanly whenever the browser comes back online
  useEffect(() => {
    if (!isInitialized || !firebaseUser) return;
    const handleOnline = () => {
      if (manualSignInActiveRef.current) return;
      runCloudWorkspaceSync(firebaseUser, false);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isInitialized, firebaseUser, runCloudWorkspaceSync]);

  const handleSignInGoogle = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast(t(language, 'authOfflineError'), { variant: 'warning' });
      return;
    }
    setIsAuthBusy(true);
    manualSignInActiveRef.current = true;
    try {
      const signedInUser = await signInWithGoogle();
      setFirebaseUser(signedInUser);
      if (isInitialized) {
        await runCloudWorkspaceSync(signedInUser, true);
      }
    } catch (err: any) {
      const kind = classifyAuthError(err);
      if (kind !== 'silent') {
        console.error('Google sign-in failed:', err);
        if (kind === 'offline') {
          showToast(t(language, 'authOfflineError'), { variant: 'warning' });
        } else if (kind === 'popup-blocked') {
          showToast(t(language, 'authPopupBlockedError'), { variant: 'error' });
        } else if (kind === 'unauthorized-domain') {
          const host = typeof window !== 'undefined' ? window.location.hostname : '';
          showToast(`${t(language, 'authUnauthorizedDomainError')} ${host}`, {
            variant: 'error',
            durationMs: 8000,
          });
        } else if (kind === 'unsupported-env') {
          showToast(t(language, 'authUnsupportedEnvError'), {
            variant: 'error',
            durationMs: 8000,
          });
        } else if (kind === 'network') {
          showToast(t(language, 'authNetworkError'), { variant: 'warning' });
        } else {
          showToast(t(language, 'authGenericError'), { variant: 'error' });
        }
      }
    } finally {
      manualSignInActiveRef.current = false;
      setIsAuthBusy(false);
    }
  }, [isInitialized, runCloudWorkspaceSync, showToast, language]);

  const handleSignOutGoogle = useCallback(async () => {
    if (cloudSettingsTimerRef.current) {
      clearTimeout(cloudSettingsTimerRef.current);
      cloudSettingsTimerRef.current = null;
    }
    try {
      await signOutUser();
      cloudSyncedUidRef.current = null;
      cloudSyncInFlightRef.current = null;
      setCloudSyncStatus('idle');
      showToast(t(language, 'cloudSignedOutToast'));
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  }, [language, showToast]);

  // Execute pending cursor jump after active file switches
  useEffect(() => {
    if (!pendingJumpRef.current || pendingJumpRef.current.fileId !== activeFileId) return;
    const { line, column } = pendingJumpRef.current;
    pendingJumpRef.current = null;
    const timer = setTimeout(() => {
      editorRef.current?.goToLine(line, column || 1);
    }, 50);
    return () => clearTimeout(timer);
  }, [activeFileId]);

  const activeProject = useMemo(() => {
    return (
      projects.find((p) => p.id === activeProjectId) ||
      projects[0] || {
        id: 'project-default',
        name: 'Starter Project',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
    );
  }, [projects, activeProjectId]);

  // Virtual sandbox files when Learning Mode has an active exercise open
  const isLearningSandboxActive = Boolean(learnActiveExercise && learnSandboxCode);
  const learnSandboxFiles: ProjectFile[] = useMemo(() => {
    if (!learnActiveExercise || !learnSandboxCode) return [];
    const now = Date.now();
    return [
      {
        id: 'learn-html',
        projectId: `sandbox-${learnActiveExercise.id}`,
        path: 'index.html',
        name: 'index.html',
        kind: 'text',
        content: learnSandboxCode.html,
        size: learnSandboxCode.html.length,
        updatedAt: now,
        language: 'html',
      },
      {
        id: 'learn-css',
        projectId: `sandbox-${learnActiveExercise.id}`,
        path: 'styles.css',
        name: 'styles.css',
        kind: 'text',
        content: learnSandboxCode.css,
        size: learnSandboxCode.css.length,
        updatedAt: now,
        language: 'css',
      },
      {
        id: 'learn-js',
        projectId: `sandbox-${learnActiveExercise.id}`,
        path: 'script.js',
        name: 'script.js',
        kind: 'text',
        content: learnSandboxCode.js,
        size: learnSandboxCode.js.length,
        updatedAt: now,
        language: 'js',
      },
    ];
  }, [learnActiveExercise, learnSandboxCode]);

  const displayedFiles = isLearningSandboxActive ? learnSandboxFiles : files;
  const activePinnedSet = useMemo(() => {
    if (isLearningSandboxActive) return new Set<string>();
    const ids = pinnedByProject[activeProjectId] || [];
    return new Set(ids);
  }, [isLearningSandboxActive, pinnedByProject, activeProjectId]);
  const displayedOpenFileIds = useMemo(() => {
    const raw = isLearningSandboxActive ? ['learn-html', 'learn-css', 'learn-js'] : openFileIds;
    return isLearningSandboxActive ? raw : sortTabsWithPinned(raw, activePinnedSet);
  }, [isLearningSandboxActive, openFileIds, activePinnedSet]);
  const displayedActiveFileId = isLearningSandboxActive ? learnActiveFileId : activeFileId;
  const splitFile = useMemo(() => {
    if (!isSplitOpen || !splitFileId) return null;
    const found = displayedFiles.find((f) => f.id === splitFileId && f.kind === 'text') || null;
    if (!found || found.id === displayedActiveFileId) return null;
    return found;
  }, [isSplitOpen, splitFileId, displayedFiles, displayedActiveFileId]);
  const splitCandidateFiles = useMemo(
    () =>
      displayedFiles.filter(
        (f) => f.kind === 'text' && f.name !== '.keep' && f.id !== displayedActiveFileId
      ),
    [displayedFiles, displayedActiveFileId]
  );

  const activeFile = useMemo(() => {
    if (!displayedActiveFileId) return null;
    return displayedFiles.find((f) => f.id === displayedActiveFileId) || null;
  }, [displayedFiles, displayedActiveFileId]);

  const activeProjectRef = useRef(activeProject);
  activeProjectRef.current = activeProject;
  const isLearningRef = useRef(isLearningSandboxActive);
  isLearningRef.current = isLearningSandboxActive;
  const learnSandboxFilesRef = useRef(learnSandboxFiles);
  learnSandboxFilesRef.current = learnSandboxFiles;

  // Returns latest files with any unflushed/pending text edits overlaid
  const getLiveFiles = useCallback((): ProjectFile[] => {
    const base = isLearningRef.current ? learnSandboxFilesRef.current : filesRef.current;
    return overlayLiveFiles(base, pendingContentRef.current);
  }, []);

  // Dirty-only persistence: saves ONLY changed files in IndexedDB, disk handle, and Firestore
  const persistDirty = useCallback(
    async (options?: {
      historySource?: 'autosave' | 'manual' | 'skip';
      historyLabel?: string;
      skipDiskWrite?: boolean;
      skipCloudSync?: boolean;
    }) => {
      const historySource = options?.historySource ?? 'autosave';
      const historyLabel = options?.historyLabel;
      const skipDiskWrite = Boolean(options?.skipDiskWrite);
      const skipCloudSync = Boolean(options?.skipCloudSync);
      if (dirtyIdsRef.current.size === 0) {
        setUnsavedFileIds((prev) => (prev.size === 0 ? prev : new Set()));
        setIsSaving(false);
        return;
      }

      const { dirtyFiles, snapshotById } = collectDirtyFilesForSave(
        filesRef.current,
        dirtyIdsRef.current,
        pendingContentRef.current
      );

      if (dirtyFiles.length === 0) {
        dirtyIdsRef.current.clear();
        pendingContentRef.current.clear();
        setUnsavedFileIds((prev) => (prev.size === 0 ? prev : new Set()));
        setIsSaving(false);
        return;
      }

      try {
        await saveFiles(dirtyFiles);
        if (historySource !== 'skip') {
          const fallbackProjId = activeProjectRef.current.id;
          const snapshotTasks: Array<Promise<unknown>> = [];
          for (const df of dirtyFiles) {
            if (df.kind === 'text' && typeof df.content === 'string') {
              snapshotTasks.push(
                recordHistorySnapshot({
                  projectId: df.projectId || fallbackProjId,
                  fileId: df.id,
                  filePath: df.path || df.name,
                  content: df.content,
                  source: historySource,
                  ...(historyLabel ? { label: historyLabel } : {}),
                }).catch(() => {})
              );
            }
          }
          if (historySource === 'manual' && snapshotTasks.length > 0) {
            await Promise.all(snapshotTasks);
          }
        }
        if (linkedDirHandleRef.current && !skipDiskWrite) {
          for (const df of dirtyFiles) {
            writeFileToDirectory(linkedDirHandleRef.current, df).catch(() => {});
          }
        }

        reconcileSavedDirtyMarkers(
          dirtyIdsRef.current,
          pendingContentRef.current,
          snapshotById,
          dirtyFiles.map((f) => f.id)
        );

        setUnsavedFileIds(dirtyIdsRef.current.size > 0 ? new Set(dirtyIdsRef.current) : new Set());
        setIsSaving(false);

        const user = cloudUserRef.current;
        const activeProj = activeProjectRef.current;
        const projDirtyFiles = dirtyFiles.filter((f) => f.projectId === activeProj.id);
        if (
          !skipCloudSync &&
          user &&
          cloudSyncedUidRef.current === user.uid &&
          projDirtyFiles.length > 0 &&
          (typeof navigator === 'undefined' || navigator.onLine)
        ) {
          setCloudSyncStatus('syncing');
          syncCloudFiles(user.uid, activeProj, projDirtyFiles)
            .then(() => setCloudSyncStatus('synced'))
            .catch(() => setCloudSyncStatus('error'));
        }
      } catch (err) {
        console.error('Auto-save error:', err);
        setIsSaving(false);
      }
    },
    []
  );

  const scheduleDebouncedSave = useCallback(() => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      saveTimeoutRef.current = null;
      persistDirty();
    }, autosaveDelayRef.current || 600);
  }, [persistDirty]);

  // Flushes editor debounce buffer into React state and writes dirty files to storage immediately
  const flushAndPersistNow = useCallback(
    async (options?: {
      historySource?: 'autosave' | 'manual' | 'skip';
      historyLabel?: string;
      skipDiskWrite?: boolean;
      skipCloudSync?: boolean;
    }) => {
      editorRef.current?.flush();
      splitEditorRef.current?.flush();
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
      await persistDirty(options);
    },
    [persistDirty]
  );

  // Flush and persist when tab goes hidden or unloads (tablets / mobile browser backgrounding)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushAndPersistNow();
      }
    };
    const handlePageHide = () => {
      flushAndPersistNow();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushAndPersistNow]);

  // Persist Learning Mode sandbox edits
  const persistLearnSandboxCode = useCallback(
    (exId: string, nextCode: { html: string; css: string; js: string }) => {
      setIsSaving(true);
      if (learnSaveTimeoutRef.current) clearTimeout(learnSaveTimeoutRef.current);

      learnSaveTimeoutRef.current = setTimeout(() => {
        learnSaveTimeoutRef.current = null;
        const now = Date.now();
        touchLocalLearningUpdatedAt(now);
        const updated: LearningProgress = {
          ...learnProgressRef.current,
          currentExerciseId: exId,
          sandboxCodeByExercise: {
            ...learnProgressRef.current.sandboxCodeByExercise,
            [exId]: nextCode,
          },
        };
        setLearnProgress(updated);
        saveLearningProgress(updated).catch(() => {});
        if (workspaceRootHandleRef.current) {
          saveBackupJsonToDirectory(
            workspaceRootHandleRef.current,
            '.pocketcode-progress.json',
            updated
          );
        }
        const user = cloudUserRef.current;
        if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
          setCloudSyncStatus('syncing');
          syncCloudLearningProgress(user.uid, updated, now)
            .then(() => setCloudSyncStatus('synced'))
            .catch(() => setCloudSyncStatus('error'));
        }
        setIsSaving(false);
      }, autosaveDelayRef.current || 600);
    },
    []
  );

  // Stable content change handler: NO side effects inside state updaters, zero per-keystroke allocations
  const handleContentChange = useCallback(
    (fileId: string, newContent: string) => {
      if (isLearningRef.current && learnExerciseRef.current) {
        const key =
          fileId === 'learn-html' ? 'html' : fileId === 'learn-css' ? 'css' : 'js';
        const base = learnSandboxRef.current || { html: '', css: '', js: '' };
        const nextCode = { ...base, [key]: newContent };
        setLearnSandboxCode(nextCode);
        setLearnJustCompleted(false);
        persistLearnSandboxCode(learnExerciseRef.current.id, nextCode);
        return;
      }

      pendingContentRef.current.set(fileId, newContent);
      dirtyIdsRef.current.add(fileId);

      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId
            ? { ...f, content: newContent, size: newContent.length, updatedAt: Date.now() }
            : f
        )
      );
      setUnsavedFileIds((prev) => (prev.has(fileId) ? prev : new Set(prev).add(fileId)));
      setIsSaving(true);
      scheduleDebouncedSave();
    },
    [persistLearnSandboxCode, scheduleDebouncedSave]
  );

  // Format active document using lazy-loaded Prettier (minimal undoable diff via applyFormatted)
  const formatActiveDocument = useCallback(async () => {
    if (!activeFile || activeFile.kind !== 'text') return;
    try {
      const { formatCodeWithPrettier } = await import('./utils/formatter');
      const currentText = editorRef.current?.getContent() ?? activeFile.content ?? '';
      const formatted = await formatCodeWithPrettier(
        currentText,
        activeFile.language || 'html',
        settings.tabSize || 2
      );
      if (formatted !== currentText) {
        editorRef.current?.applyFormatted(formatted);
        showToast(language === 'ar' ? 'تم تنسيق الكود (Prettier)' : 'Formatted with Prettier');
      } else {
        showToast(language === 'ar' ? 'الكود منسق بالفعل' : 'Already formatted');
      }
    } catch (err) {
      console.error('Format error:', err);
      showToast(language === 'ar' ? 'تعذر التنسيق: راجع الأخطاء' : 'Format failed: check syntax errors');
    }
  }, [activeFile, settings.tabSize, showToast, language]);

  // Manual save trigger (with optional Format on Save)
  const handleManualSave = useCallback(async () => {
    editorRef.current?.flush();
    splitEditorRef.current?.flush();
    if (isLearningRef.current && learnExerciseRef.current && learnSandboxRef.current) {
      if (learnSaveTimeoutRef.current) {
        clearTimeout(learnSaveTimeoutRef.current);
        learnSaveTimeoutRef.current = null;
      }
      setIsSaving(true);
      const now = Date.now();
      touchLocalLearningUpdatedAt(now);
      const updatedProgress: LearningProgress = {
        ...learnProgressRef.current,
        currentExerciseId: learnExerciseRef.current.id,
        sandboxCodeByExercise: {
          ...learnProgressRef.current.sandboxCodeByExercise,
          [learnExerciseRef.current.id]: learnSandboxRef.current,
        },
      };
      setLearnProgress(updatedProgress);
      await saveLearningProgress(updatedProgress);
      const user = cloudUserRef.current;
      if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
        syncCloudLearningProgress(user.uid, updatedProgress, now).catch(() => {});
      }
      setIsSaving(false);
      showToast(t(language, 'saved'));
      return;
    }

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }

    if (settings.formatOnSave && activeFile && activeFile.kind === 'text') {
      try {
        const { formatCodeWithPrettier } = await import('./utils/formatter');
        const currentText = editorRef.current?.getContent() ?? activeFile.content ?? '';
        const formatted = await formatCodeWithPrettier(
          currentText,
          activeFile.language || 'html',
          settings.tabSize || 2
        );
        if (formatted !== currentText) {
          editorRef.current?.applyFormatted(formatted);
        }
      } catch {
        // Keep saving unformatted if syntax prevents Prettier parse
      }
    }

    setIsSaving(true);
    await persistDirty({ historySource: 'skip' });
    if (activeFile && activeFile.kind === 'text') {
      const savedContent =
        pendingContentRef.current.get(activeFile.id) ??
        editorRef.current?.getContent() ??
        activeFile.content ??
        '';
      recordHistorySnapshot({
        projectId: activeFile.projectId || activeProjectRef.current.id,
        fileId: activeFile.id,
        filePath: activeFile.path || activeFile.name,
        content: savedContent,
        source: 'manual',
      }).catch(() => {});
    }
    showToast(t(language, 'saved'));
  }, [
    activeFile,
    settings.formatOnSave,
    settings.tabSize,
    persistDirty,
    showToast,
    language,
  ]);

  // Global keyboard shortcuts (VS Code desktop / tablet hardware keyboard workflows)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      if (e.key === 'F1' || (mod && e.shiftKey && e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        setPaletteState({ isOpen: true, mode: 'command' });
        return;
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPaletteState({ isOpen: true, mode: 'quick-open' });
        return;
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setPaletteState({ isOpen: true, mode: 'goto-line' });
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        navigationActionsRef.current.openGoToSymbol();
        return;
      }
      if (e.key === 'F12') {
        e.preventDefault();
        navigationActionsRef.current.goToDefinition();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        flushAndPersistNow();
        setIsProjectSearchOpen(true);
        return;
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setIsFindOpen((v) => !v);
        return;
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleManualSave();
        return;
      }
      if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        formatActiveDocument();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleManualSave, formatActiveDocument, flushAndPersistNow]);

  // --- Learning Mode Handlers ---
  const handleLearnSelectExercise = useCallback(
    async (exercise: LearningExercise) => {
      const saved = learnProgress.sandboxCodeByExercise[exercise.id];
      const code = saved
        ? { ...saved }
        : {
            html: exercise.starter.html,
            css: exercise.starter.css,
            js: exercise.starter.js,
          };

      setLearnActiveExercise(exercise);
      setLearnSandboxCode(code);
      setLearnCheckResults(null);
      setLearnCheckErrors([]);
      setLearnTimedOut(false);
      setLearnJustCompleted(false);
      setEntryHtmlPath('index.html');

      if (exercise.topic === 'css-basics' || exercise.topic === 'flexbox' || exercise.topic === 'grid') {
        setLearnActiveFileId('learn-css');
      } else if (exercise.topic === 'js-basics' || exercise.topic === 'dom') {
        setLearnActiveFileId('learn-js');
      } else {
        setLearnActiveFileId('learn-html');
      }

      if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        setShowLivePreview(true);
      }

      const now = Date.now();
      touchLocalLearningUpdatedAt(now);
      const nextProg: LearningProgress = {
        ...learnProgress,
        currentExerciseId: exercise.id,
      };
      setLearnProgress(nextProg);
      saveLearningProgress(nextProg).catch(() => {});
      const user = cloudUserRef.current;
      if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
        syncCloudLearningProgress(user.uid, nextProg, now).catch(() => {});
      }
    },
    [learnProgress]
  );

  const handleLearnExitExercise = useCallback(() => {
    editorRef.current?.flush();
    setLearnActiveExercise(null);
    setLearnSandboxCode(null);
    setLearnCheckResults(null);
    setLearnCheckErrors([]);
    setLearnTimedOut(false);
    setLearnJustCompleted(false);
    setSidebarTab('explorer');
  }, []);

  const handleLearnResetExercise = useCallback(async () => {
    if (!learnActiveExercise) return;
    const starter = {
      html: learnActiveExercise.starter.html,
      css: learnActiveExercise.starter.css,
      js: learnActiveExercise.starter.js,
    };
    setLearnSandboxCode(starter);
    if (displayedActiveFileId) {
      const targetText =
        displayedActiveFileId === 'learn-html'
          ? starter.html
          : displayedActiveFileId === 'learn-css'
          ? starter.css
          : starter.js;
      editorRef.current?.replaceDocument(targetText);
    }
    setLearnCheckResults(null);
    setLearnCheckErrors([]);
    setLearnTimedOut(false);
    setLearnJustCompleted(false);
    const nextMap = { ...learnProgress.sandboxCodeByExercise };
    delete nextMap[learnActiveExercise.id];
    const now = Date.now();
    touchLocalLearningUpdatedAt(now);
    const nextProg: LearningProgress = {
      ...learnProgress,
      sandboxCodeByExercise: nextMap,
    };
    setLearnProgress(nextProg);
    await saveLearningProgress(nextProg);
    const user = cloudUserRef.current;
    if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
      syncCloudLearningProgress(user.uid, nextProg, now).catch(() => {});
    }
    showToast(language === 'ar' ? 'تمت إعادة التمرين للوضع الابتدائي' : 'Exercise reset to starter');
  }, [learnActiveExercise, learnProgress, displayedActiveFileId, showToast, language]);

  const handleLearnCheckSolution = useCallback(async () => {
    if (!learnActiveExercise || !learnSandboxCode) return;
    editorRef.current?.flush();
    const liveFiles = getLiveFiles();
    const latestCode = {
      html: liveFiles.find((f) => f.id === 'learn-html')?.content ?? learnSandboxCode.html,
      css: liveFiles.find((f) => f.id === 'learn-css')?.content ?? learnSandboxCode.css,
      js: liveFiles.find((f) => f.id === 'learn-js')?.content ?? learnSandboxCode.js,
    };
    setLearnIsChecking(true);
    try {
      const outcome = await runExerciseChecksInIframe(latestCode, learnActiveExercise);
      setLearnCheckResults(outcome.results);
      setLearnCheckErrors(outcome.errors || []);
      setLearnTimedOut(Boolean(outcome.timedOut));

      if (outcome.passed) {
        setLearnJustCompleted(true);
        const alreadyCompleted = learnProgress.completedIds.includes(learnActiveExercise.id);
        const nextCompleted = alreadyCompleted
          ? learnProgress.completedIds
          : [...learnProgress.completedIds, learnActiveExercise.id];
        const nextStars = alreadyCompleted ? learnProgress.stars : learnProgress.stars + 1;
        const now = Date.now();
        touchLocalLearningUpdatedAt(now);

        const nextProg: LearningProgress = {
          ...learnProgress,
          stars: nextStars,
          completedIds: nextCompleted,
          sandboxCodeByExercise: {
            ...learnProgress.sandboxCodeByExercise,
            [learnActiveExercise.id]: latestCode,
          },
        };
        setLearnProgress(nextProg);
        await saveLearningProgress(nextProg);
        if (workspaceRootHandleRef.current) {
          saveBackupJsonToDirectory(
            workspaceRootHandleRef.current,
            '.pocketcode-progress.json',
            nextProg
          );
        }
        const user = cloudUserRef.current;
        if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
          syncCloudLearningProgress(user.uid, nextProg, now).catch(() => {});
        }
        showToast(language === 'ar' ? 'أحسنت! +1 نجمة ⭐' : 'Exercise Passed! +1 Star ⭐');
      } else {
        setLearnJustCompleted(false);
      }
    } finally {
      setLearnIsChecking(false);
    }
  }, [learnActiveExercise, learnSandboxCode, learnProgress, getLiveFiles, showToast, language]);

  const handleLearnNextExercise = useCallback(() => {
    if (!learnActiveExercise) return;
    const idx = LEARNING_EXERCISES.findIndex((e) => e.id === learnActiveExercise.id);
    if (idx >= 0 && idx + 1 < LEARNING_EXERCISES.length) {
      handleLearnSelectExercise(LEARNING_EXERCISES[idx + 1]);
    }
  }, [learnActiveExercise, handleLearnSelectExercise]);

  // --- Project Management ---
  const handleSelectProject = async (projectId: string) => {
    await flushAndPersistNow();
    setLearnActiveExercise(null);
    setLearnSandboxCode(null);
    if (projectId === activeProjectId) return;
    try {
      const projFiles = await getFilesForProject(projectId);
      setActiveProjectId(projectId);
      localStorage.setItem('pocketcode_active_project_id', projectId);
      setFiles(projFiles);
      const visible = projFiles.filter((f) => f.name !== '.keep');
      const fileIds = visible.map((f) => f.id);
      setOpenFileIds(fileIds);
      const indexFile =
        visible.find((f) => f.name.toLowerCase() === 'index.html') ||
        visible.find((f) => (f.path || f.name).toLowerCase().endsWith('.html'));
      setActiveFileId(indexFile ? indexFile.id : fileIds[0] || null);
      setEntryHtmlPath(indexFile ? indexFile.path || indexFile.name : 'index.html');

      const handleRec = await getFolderHandle(projectId);
      if (handleRec) {
        linkedDirHandleRef.current = handleRec.handle;
        setLinkedFolderName(handleRec.folderName);
      } else {
        linkedDirHandleRef.current = null;
        setLinkedFolderName(null);
      }

      warmImageDataUrls(projFiles);
      const user = cloudUserRef.current;
      if (
        user &&
        cloudSyncedUidRef.current === user.uid &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        syncCloudActiveProjectAndSettings(user.uid, { activeProjectId: projectId }).catch(() => {});
      }
    } catch (err) {
      console.error('Error switching project:', err);
    }
  };

  const handleSelectWorkspaceRoot = useCallback(async (): Promise<string | null> => {
    try {
      const picked = await pickWorkspaceRootDirectory();
      if (!picked) return null;
      await saveFolderHandle(WORKSPACE_ROOT_HANDLE_KEY, picked.folderName, picked.dirHandle);
      workspaceRootHandleRef.current = picked.dirHandle;
      setWorkspaceRootName(picked.folderName);
      showToast(
        language === 'ar'
          ? `تم تحديد المجلد الرئيسي "${picked.folderName}"`
          : `Base device folder set to "${picked.folderName}"`
      );
      return picked.folderName;
    } catch (err: any) {
      const msg =
        err?.name === 'SecurityError'
          ? language === 'ar'
            ? 'الوصول للمجلد يتطلب فتح التطبيق في نافذة مستقلة'
            : 'Folder access requires opening PocketCode in a full tab or installed PWA'
          : language === 'ar'
          ? 'تعذر اختيار مجلد الجهاز'
          : 'Could not select device folder';
      showToast(msg);
      return null;
    }
  }, [language, showToast]);

  const handleCreateProject = async (
    name: string,
    options?: { createDeviceFolder?: boolean }
  ) => {
    await flushAndPersistNow();
    setLearnActiveExercise(null);
    setLearnSandboxCode(null);
    try {
      let rootHandle = workspaceRootHandleRef.current;
      if (options?.createDeviceFolder && !rootHandle && fsSupported) {
        try {
          const picked = await pickWorkspaceRootDirectory();
          if (picked) {
            rootHandle = picked.dirHandle;
            workspaceRootHandleRef.current = picked.dirHandle;
            setWorkspaceRootName(picked.folderName);
            await saveFolderHandle(WORKSPACE_ROOT_HANDLE_KEY, picked.folderName, picked.dirHandle);
          }
        } catch (pickErr: any) {
          if (pickErr?.name === 'SecurityError') {
            showToast(
              language === 'ar'
                ? 'تم إنشاء المشروع محلياً (مجلد الجهاز يتطلب نافذة مستقلة)'
                : 'Created locally (device folder access requires a full tab or PWA)'
            );
          }
        }
      }

      const res = await createProject(name);
      setProjects((prev) => [res.project, ...prev]);
      setActiveProjectId(res.project.id);
      localStorage.setItem('pocketcode_active_project_id', res.project.id);
      setFiles(res.files);
      const fileIds = res.files.map((f) => f.id);
      setOpenFileIds(fileIds);
      setActiveFileId(fileIds[0] || null);
      setEntryHtmlPath('index.html');
      linkedDirHandleRef.current = null;
      setLinkedFolderName(null);

      const user = cloudUserRef.current;
      if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
        syncCloudFiles(user.uid, res.project, res.files).catch(() => {});
        syncCloudActiveProjectAndSettings(user.uid, { activeProjectId: res.project.id }).catch(() => {});
      }

      if (options?.createDeviceFolder && rootHandle) {
        try {
          const createdFolder = await createNamedProjectFolderAndSync(
            rootHandle,
            res.project.id,
            res.project.name,
            res.files
          );
          await saveFolderHandle(
            res.project.id,
            createdFolder.folderName,
            createdFolder.dirHandle
          );
          linkedDirHandleRef.current = createdFolder.dirHandle;
          setLinkedFolderName(createdFolder.folderName);
          showToast(
            language === 'ar'
              ? `تم إنشاء مجلد "${createdFolder.folderName}" على جهازك`
              : `Created folder "${createdFolder.folderName}" on device`
          );
        } catch (diskErr) {
          console.error('Device folder creation error:', diskErr);
        }
      }
    } catch (err) {
      console.error('Error creating project:', err);
    }
  };

  const handleRenameProject = async (projectId: string, newName: string) => {
    try {
      const trimmed = newName.trim();
      if (!trimmed) return;
      const existingProj = projectsRef.current.find((p) => p.id === projectId);
      await renameProject(projectId, trimmed);
      const now = Date.now();
      const updatedProj: Project | undefined = existingProj
        ? { ...existingProj, name: trimmed, updatedAt: now }
        : undefined;
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, name: trimmed, updatedAt: now } : p))
      );
      const user = cloudUserRef.current;
      if (
        user &&
        updatedProj &&
        cloudSyncedUidRef.current === user.uid &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        syncCloudProjectMeta(user.uid, updatedProj).catch(() => {});
      }
    } catch (err) {
      console.error('Error renaming project:', err);
    }
  };

  const handleDuplicateProject = async (projectId: string) => {
    await flushAndPersistNow();
    setLearnActiveExercise(null);
    setLearnSandboxCode(null);
    try {
      const res = await duplicateProject(projectId);
      setProjects((prev) => [res.project, ...prev]);
      setActiveProjectId(res.project.id);
      localStorage.setItem('pocketcode_active_project_id', res.project.id);
      setFiles(res.files);
      const fileIds = res.files.map((f) => f.id);
      setOpenFileIds(fileIds);
      setActiveFileId(fileIds[0] || null);
      linkedDirHandleRef.current = null;
      setLinkedFolderName(null);
      const user = cloudUserRef.current;
      if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
        syncCloudFiles(user.uid, res.project, res.files).catch(() => {});
        syncCloudActiveProjectAndSettings(user.uid, { activeProjectId: res.project.id }).catch(() => {});
      }
    } catch (err) {
      console.error('Error duplicating project:', err);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (projects.length <= 1) return;
    try {
      const deletingActive = projectId === activeProjectId;
      if (deletingActive) {
        if (saveTimeoutRef.current) {
          clearTimeout(saveTimeoutRef.current);
          saveTimeoutRef.current = null;
        }
        for (const f of filesRef.current) {
          if (f.projectId === projectId) {
            dirtyIdsRef.current.delete(f.id);
            pendingContentRef.current.delete(f.id);
          }
        }
        setUnsavedFileIds(new Set(dirtyIdsRef.current));
      }

      await deleteProject(projectId);
      await clearFolderHandle(projectId);
      const user = cloudUserRef.current;
      if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
        pushPendingTombstones(user.uid).catch(() => {});
      }
      const remaining = projects.filter((p) => p.id !== projectId);
      setProjects(remaining);
      if (deletingActive && remaining[0]) {
        await handleSelectProject(remaining[0].id);
      }
    } catch (err) {
      console.error('Error deleting project:', err);
    }
  };

  const handleExportProjectZip = async () => {
    await flushAndPersistNow();
    try {
      const { exportProjectToZip } = await import('./utils/zipEngine');
      const liveFiles = getLiveFiles();
      const zipBlob = await exportProjectToZip(liveFiles);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeProject.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export zip failed:', err);
    }
  };

  const handleImportZipAsProject = async (zipFile: File) => {
    await flushAndPersistNow();
    const { importProjectFromZip } = await import('./utils/zipEngine');
    const tempProjectId = `proj-${Date.now()}`;
    const importedFiles = await importProjectFromZip(zipFile, tempProjectId);
    const projectName = zipFile.name.replace(/\.zip$/i, '') || 'Imported Project';
    const res = await createProjectWithFiles(projectName, importedFiles);

    setLearnActiveExercise(null);
    setLearnSandboxCode(null);
    setProjects((prev) => [res.project, ...prev]);
    setActiveProjectId(res.project.id);
    localStorage.setItem('pocketcode_active_project_id', res.project.id);
    setFiles(res.files);

    const visibleFiles = res.files.filter((f) => f.name !== '.keep');
    const fileIds = visibleFiles.map((f) => f.id);
    setOpenFileIds(fileIds);
    const indexHtml = visibleFiles.find((f) => f.name.toLowerCase() === 'index.html');
    setActiveFileId(indexHtml ? indexHtml.id : fileIds[0] || null);
    linkedDirHandleRef.current = null;
    setLinkedFolderName(null);
    warmImageDataUrls(res.files);
    const user = cloudUserRef.current;
    if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
      syncCloudFiles(user.uid, res.project, res.files).catch(() => {});
    }
  };

  const handleResetProject = async () => {
    if (!activeProjectId) return;
    setLearnActiveExercise(null);
    setLearnSandboxCode(null);
    pendingContentRef.current.clear();
    dirtyIdsRef.current.clear();
    try {
      const starterFiles = await resetProjectFiles(activeProjectId);
      setFiles(starterFiles);
      const fileIds = starterFiles.map((f) => f.id);
      setOpenFileIds(fileIds);
      const nextActive = fileIds[0] || null;
      setActiveFileId(nextActive);
      if (nextActive && starterFiles[0]?.content !== undefined) {
        editorRef.current?.replaceDocument(starterFiles[0].content);
      }
      setUnsavedFileIds(new Set());
      setEntryHtmlPath('index.html');
      if (linkedDirHandleRef.current) {
        syncAllFilesToDirectory(linkedDirHandleRef.current, starterFiles).catch(() => {});
      }
      const user = cloudUserRef.current;
      if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
        pushPendingTombstones(user.uid)
          .then(() => syncCloudFiles(user.uid, activeProjectRef.current, starterFiles))
          .catch(() => {});
      }
      showToast(language === 'ar' ? 'تمت استعادة ملفات البداية' : 'Starter files restored');
    } catch (err) {
      console.error('Reset project failed:', err);
    }
  };

  // --- 2-Way Local Folder Sync Actions ---
  const handleOpenLocalFolder = async () => {
    await flushAndPersistNow();
    try {
      const tempId = `proj-${Date.now()}`;
      const picked = await pickDirectoryAndImport(tempId);
      if (!picked) return;

      const res = await createProjectWithFiles(picked.folderName, picked.files);
      await saveFolderHandle(res.project.id, picked.folderName, picked.dirHandle);

      setLearnActiveExercise(null);
      setLearnSandboxCode(null);
      setProjects((prev) => [res.project, ...prev]);
      setActiveProjectId(res.project.id);
      localStorage.setItem('pocketcode_active_project_id', res.project.id);
      setFiles(res.files);

      linkedDirHandleRef.current = picked.dirHandle;
      setLinkedFolderName(picked.folderName);

      const visibleFiles = res.files.filter((f) => f.name !== '.keep');
      const fileIds = visibleFiles.map((f) => f.id);
      setOpenFileIds(fileIds);
      const indexHtml = visibleFiles.find((f) => f.name.toLowerCase() === 'index.html');
      setActiveFileId(indexHtml ? indexHtml.id : fileIds[0] || null);
      setEntryHtmlPath(indexHtml ? indexHtml.path || indexHtml.name : 'index.html');
      warmImageDataUrls(res.files);

      showToast(
        language === 'ar'
          ? `تم ربط المجلد "${picked.folderName}" (${visibleFiles.length} ملف)`
          : `Linked folder "${picked.folderName}" (${visibleFiles.length} files)`
      );
    } catch (err) {
      console.error('Open local folder failed:', err);
      showToast(language === 'ar' ? 'تعذر فتح المجلد المحلي' : 'Could not open local folder');
    }
  };

  const formatScanLimitWarning = (stats: DiskPullPlan['scanStats']): string => {
    const parts: string[] = [];
    if (stats.hitFileLimit) {
      parts.push(
        language === 'ar'
          ? `تم الوصول إلى حد ${MAX_SCAN_FILES} ملفاً (تم الاحتفاظ بالملفات غير المفحوصة دون حذف)`
          : `Reached the ${MAX_SCAN_FILES}-file scan limit (unscanned files kept safe)`
      );
    }
    if (stats.hitDepthLimit) {
      parts.push(
        language === 'ar'
          ? `تم تخطي مجلدات أعمق من ${MAX_SCAN_DEPTH} مستويات`
          : `Skipped folders deeper than ${MAX_SCAN_DEPTH} levels`
      );
    }
    if (stats.skippedOversizedPaths.length > 0) {
      parts.push(
        language === 'ar'
          ? `تم تخطي ${stats.skippedOversizedPaths.length} ملفاً أكبر من 50MB`
          : `Skipped ${stats.skippedOversizedPaths.length} file(s) over 50MB`
      );
    }
    return parts.join(' • ');
  };

  const handlePullFromLocalFolder = async () => {
    if (!linkedDirHandleRef.current || !activeProjectId) return;
    try {
      // 1. Flush unsaved edits to IndexedDB & history WITHOUT overwriting disk files
      await flushAndPersistNow({
        historySource: 'manual',
        historyLabel:
          language === 'ar' ? 'قبل السحب من المجلد المحلي' : 'Before pull from local folder',
        skipDiskWrite: true,
        skipCloudSync: true,
      });

      // 2. Scan linked folder with full limit/skip tracking
      const { files: diskFiles, stats } = await pullFilesFromDirectoryWithStats(
        linkedDirHandleRef.current,
        activeProjectId
      );

      // 3. Match by path, keep existing IDs, protect skipped/limit-truncated files
      const currentLiveFiles = overlayLiveFiles(filesRef.current, pendingContentRef.current);
      const plan = planPullFromLocalFolder(currentLiveFiles, diskFiles, stats);

      const hasChanges =
        plan.addedFiles.length > 0 ||
        plan.changedFiles.length > 0 ||
        plan.removedFiles.length > 0;
      const limitWarning = formatScanLimitWarning(stats);

      if (!hasChanges) {
        if (limitWarning) {
          showToast(
            language === 'ar'
              ? `لا توجد تغييرات — ${limitWarning}`
              : `No changes — ${limitWarning}`,
            { variant: 'warning', durationMs: 4500 }
          );
        } else {
          showToast(
            language === 'ar'
              ? 'لا توجد تغييرات جديدة في المجلد المحلي'
              : 'No changes found in local folder'
          );
        }
        return;
      }

      // 4. Ask user to confirm exact list of additions, changes, and removals
      setPendingPullPlan(plan);
    } catch (err) {
      console.error('Pull from folder error:', err);
      showToast(language === 'ar' ? 'يرجى منح صلاحية القراءة للمجلد' : 'Folder permission denied');
    }
  };

  const handleConfirmPullFromLocalFolder = async () => {
    const plan = pendingPullPlan;
    setPendingPullPlan(null);
    if (!plan || !activeProjectId) return;

    try {
      // Flush any edits made while the confirmation dialog was open (never overwrite disk)
      await flushAndPersistNow({
        historySource: 'manual',
        historyLabel:
          language === 'ar' ? 'قبل السحب من المجلد المحلي' : 'Before pull from local folder',
        skipDiskWrite: true,
        skipCloudSync: true,
      });

      const snapshotLabel =
        language === 'ar' ? 'قبل السحب من المجلد المحلي' : 'Before pull from local folder';
      const now = Date.now();
      const snapshotTargets: ProjectFile[] = [];
      for (const cf of plan.changedFiles) {
        const prev = plan.previousById.get(cf.id);
        if (prev && prev.kind === 'text' && typeof prev.content === 'string') {
          snapshotTargets.push(prev);
        }
      }
      for (const rf of plan.removedFiles) {
        if (rf.kind === 'text' && typeof rf.content === 'string') {
          snapshotTargets.push(rf);
        }
      }
      if (snapshotTargets.length > 0) {
        await Promise.all(
          snapshotTargets.map((prev) =>
            recordHistorySnapshot({
              projectId: prev.projectId || activeProjectId,
              fileId: prev.id,
              filePath: prev.path || prev.name,
              content: prev.content || '',
              source: 'manual',
              label: snapshotLabel,
              now,
            }).catch(() => {})
          )
        );
      }

      const removedIds = plan.removedFiles.map((f) => f.id);
      const toSave = [...plan.addedFiles, ...plan.changedFiles];

      // Clear pending/dirty state for modified or removed IDs
      for (const id of removedIds) {
        pendingContentRef.current.delete(id);
        dirtyIdsRef.current.delete(id);
      }
      for (const f of toSave) {
        pendingContentRef.current.delete(f.id);
        dirtyIdsRef.current.delete(f.id);
      }
      setUnsavedFileIds(new Set(dirtyIdsRef.current));

      if (removedIds.length > 0) {
        await deleteFiles(removedIds, activeProjectId);
      }
      if (toSave.length > 0) {
        await saveFiles(toSave);
      }

      setFiles(plan.nextFiles);
      const removedSet = new Set(removedIds);
      const visible = plan.nextFiles.filter((f) => f.name !== '.keep');
      const visibleIds = visible.map((f) => f.id);

      setOpenFileIds((prev) => {
        const kept = prev.filter((id) => !removedSet.has(id) && visibleIds.includes(id));
        if (kept.length > 0) return kept;
        return visibleIds;
      });

      const changedById = new Map(plan.changedFiles.map((f) => [f.id, f]));
      if (activeFileId && removedSet.has(activeFileId)) {
        const indexHtml = visible.find((f) => f.name.toLowerCase() === 'index.html');
        const nextActive = indexHtml || visible[0];
        setActiveFileId(nextActive ? nextActive.id : null);
      } else if (activeFileId && changedById.has(activeFileId)) {
        const updatedActive = changedById.get(activeFileId);
        if (updatedActive && updatedActive.kind === 'text' && typeof updatedActive.content === 'string') {
          editorRef.current?.replaceDocument(updatedActive.content);
        }
      } else if (!activeFileId && visible[0]) {
        const indexHtml = visible.find((f) => f.name.toLowerCase() === 'index.html');
        setActiveFileId((indexHtml || visible[0]).id);
      }

      if (splitFileId && changedById.has(splitFileId)) {
        const updatedSplit = changedById.get(splitFileId);
        if (updatedSplit && updatedSplit.kind === 'text' && typeof updatedSplit.content === 'string') {
          splitEditorRef.current?.replaceDocument(updatedSplit.content);
        }
      }

      warmImageDataUrls(plan.nextFiles);

      // Sync deletions (tombstones) first, then upload added/changed files
      const user = cloudUserRef.current;
      if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
        pushPendingTombstones(user.uid)
          .then(() =>
            toSave.length > 0
              ? syncCloudFiles(user.uid, activeProjectRef.current, toSave)
              : undefined
          )
          .catch(() => {});
      }

      const limitWarning = formatScanLimitWarning(plan.scanStats);
      const summary =
        language === 'ar'
          ? `تمت المزامنة: +${plan.addedFiles.length} إضافة، ~${plan.changedFiles.length} تعديل، -${plan.removedFiles.length} حذف`
          : `Synced: +${plan.addedFiles.length} added, ~${plan.changedFiles.length} changed, -${plan.removedFiles.length} removed`;
      showToast(limitWarning ? `${summary} (${limitWarning})` : summary, {
        variant: limitWarning ? 'warning' : 'success',
        durationMs: limitWarning ? 5000 : 3000,
      });
    } catch (err) {
      console.error('Pull apply error:', err);
      showToast(
        language === 'ar' ? 'تعذر تطبيق التغييرات من المجلد المحلي' : 'Failed to apply disk changes',
        { variant: 'error' }
      );
    }
  };

  const handlePushToLocalFolder = async () => {
    if (!linkedDirHandleRef.current) return;
    await flushAndPersistNow();
    try {
      const count = await syncAllFilesToDirectory(linkedDirHandleRef.current, getLiveFiles());
      showToast(
        language === 'ar'
          ? `تمت كتابة ${count} ملفاً إلى القرص`
          : `Wrote ${count} file(s) to disk folder`
      );
    } catch (err) {
      console.error('Push to folder error:', err);
      showToast(language === 'ar' ? 'تعذرت الكتابة في المجلد' : 'Failed writing to disk folder');
    }
  };

  const handleUnlinkLocalFolder = async () => {
    if (activeProjectId) {
      await clearFolderHandle(activeProjectId);
    }
    linkedDirHandleRef.current = null;
    setLinkedFolderName(null);
    showToast(language === 'ar' ? 'تم فك ارتباط المجلد' : 'Unlinked local folder');
  };

  // --- Live Chrome Preview & Share HTML ---
  const handleOpenLiveChrome = useCallback(async () => {
    await flushAndPersistNow();
    const liveFiles = getLiveFiles();
    const targetProjectId = isLearningSandboxActive && learnActiveExercise
      ? `sandbox-${learnActiveExercise.id}`
      : activeProjectId;
    if (isLearningSandboxActive) {
      await saveFiles(liveFiles).catch(() => {});
    }
    const res = await openLiveProjectInBrowser({
      projectId: targetProjectId,
      files: liveFiles,
      entryHtmlPath,
    });
    if (res.mode === 'sandboxed-blob') {
      showToast(
        language === 'ar'
          ? 'تم الفتح في معاينة معزولة وآمنة'
          : 'Opened in an isolated sandboxed tab'
      );
    }
  }, [flushAndPersistNow, getLiveFiles, isLearningSandboxActive, learnActiveExercise, activeProjectId, entryHtmlPath, showToast, language]);

  const handleShareStandaloneHtml = useCallback(async () => {
    await flushAndPersistNow();
    const liveFiles = getLiveFiles();
    const result = await shareOrDownloadStandaloneHtml({
      files: liveFiles,
      entryHtmlPath,
      projectName: isLearningSandboxActive && learnActiveExercise ? learnActiveExercise.title : activeProject.name,
    });
    if (result === 'downloaded') {
      showToast(language === 'ar' ? 'تم تنزيل ملف HTML' : 'Downloaded standalone HTML');
    }
  }, [flushAndPersistNow, getLiveFiles, entryHtmlPath, isLearningSandboxActive, learnActiveExercise, activeProject.name, showToast, language]);

  // --- File & Folder Operations ---
  const handleCreateFile = async (
    targetPath: string,
    kind: FileKind,
    initialContent?: string,
    blob?: Blob
  ) => {
    const cleanPath = normalizePath(targetPath);
    const baseName = getBaseName(cleanPath);
    const isBinary = isBinaryFileKind(kind);

    const defaultContent =
      initialContent !== undefined
        ? initialContent
        : baseName.endsWith('.html')
        ? '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <title>New Document</title>\n</head>\n<body>\n  \n</body>\n</html>'
        : baseName.endsWith('.css')
        ? '/* Stylesheet */\n'
        : baseName.endsWith('.json')
        ? '{\n  \n}'
        : isMarkdownFile(baseName)
        ? `# ${baseName.replace(/\.(md|markdown|mdx)$/i, '')}\n\nWrite your notes here...\n`
        : '// JavaScript\n';

    const newFile: ProjectFile = {
      id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: activeProjectId,
      path: cleanPath,
      name: baseName,
      kind,
      content: kind === 'text' ? defaultContent : undefined,
      blob: isBinary ? blob : undefined,
      mime: isBinary ? getMediaMimeType(baseName) : undefined,
      size: isBinary && blob ? blob.size : defaultContent.length,
      updatedAt: Date.now(),
      language: detectLanguageFromName(baseName),
    };

    setFiles((prev) => [...prev, newFile]);
    await saveFile(newFile);

    const user = cloudUserRef.current;
    if (
      user &&
      cloudSyncedUidRef.current === user.uid &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      syncCloudFiles(user.uid, activeProjectRef.current, [newFile]).catch(() => {});
    }

    if (linkedDirHandleRef.current) {
      if (baseName === '.keep') {
        createSubfolderOnDisk(linkedDirHandleRef.current, getParentPath(cleanPath)).catch(() => {});
      } else {
        writeFileToDirectory(linkedDirHandleRef.current, newFile).catch(() => {});
      }
    }

    if (baseName !== '.keep') {
      if (!openFileIds.includes(newFile.id)) {
        setOpenFileIds((prev) => [...prev, newFile.id]);
      }
      setActiveFileId(newFile.id);
    }
  };

  const handleRenameFile = async (fileId: string, newPath: string) => {
    const oldFile = filesRef.current.find((f) => f.id === fileId);
    if (!oldFile) return;
    const oldCleanPath = normalizePath(oldFile.path || oldFile.name);
    const cleanPath = normalizePath(newPath);
    if (!cleanPath || cleanPath === oldCleanPath) return;

    const baseName = getBaseName(cleanPath);
    const pendingContent = pendingContentRef.current.get(fileId);
    const updated: ProjectFile = {
      ...oldFile,
      path: cleanPath,
      name: baseName,
      content: pendingContent !== undefined ? pendingContent : oldFile.content,
      size: pendingContent !== undefined ? pendingContent.length : oldFile.size,
      language: detectLanguageFromName(baseName),
      updatedAt: Date.now(),
    };

    setFiles((prev) => prev.map((f) => (f.id === fileId ? updated : f)));
    await saveFile(updated);

    if (linkedDirHandleRef.current) {
      const handle = linkedDirHandleRef.current;
      writeFileToDirectory(handle, updated)
        .then((wrote) => {
          if (wrote) return deletePathFromDirectory(handle, oldCleanPath);
        })
        .catch(() => {});
    }
    const user = cloudUserRef.current;
    if (
      user &&
      cloudSyncedUidRef.current === user.uid &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      syncCloudFiles(user.uid, activeProjectRef.current, [updated]).catch(() => {});
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    const target = files.find((f) => f.id === fileId);
    dirtyIdsRef.current.delete(fileId);
    pendingContentRef.current.delete(fileId);
    await deleteFile(fileId, activeProjectId || target?.projectId);
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    setOpenFileIds((prev) => prev.filter((id) => id !== fileId));

    const user = cloudUserRef.current;
    if (user && activeProjectId && (typeof navigator === 'undefined' || navigator.onLine)) {
      pushPendingTombstones(user.uid).catch(() => {});
    }

    if (linkedDirHandleRef.current && target) {
      deletePathFromDirectory(linkedDirHandleRef.current, target.path || target.name).catch(() => {});
    }

    if (activeFileId === fileId) {
      const remainingOpen = openFileIds.filter((id) => id !== fileId);
      setActiveFileId(remainingOpen[0] || null);
    }
  };

  const handleDeleteFolder = async (folderPath: string) => {
    if (!activeProjectId) return;
    const deletedIds = await deleteFolderPrefix(activeProjectId, folderPath);
    const deletedSet = new Set(deletedIds);
    for (const id of deletedIds) {
      dirtyIdsRef.current.delete(id);
      pendingContentRef.current.delete(id);
    }

    setFiles((prev) => prev.filter((f) => !deletedSet.has(f.id)));
    const nextOpen = openFileIds.filter((id) => !deletedSet.has(id));
    setOpenFileIds(nextOpen);
    if (activeFileId && deletedSet.has(activeFileId)) {
      setActiveFileId(nextOpen[0] || null);
    }

    const user = cloudUserRef.current;
    if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
      pushPendingTombstones(user.uid).catch(() => {});
    }

    if (linkedDirHandleRef.current) {
      deletePathFromDirectory(linkedDirHandleRef.current, folderPath).catch(() => {});
    }
    showToast(language === 'ar' ? 'تم حذف المجلد' : 'Folder deleted');
  };

  const handleRenameFolder = async (oldFolderPath: string, newFolderPath: string) => {
    if (!activeProjectId) return;
    const updatedFiles = await renameFolderPrefix(activeProjectId, oldFolderPath, newFolderPath);
    if (updatedFiles.length === 0) return;

    const updatedMap = new Map(updatedFiles.map((f) => [f.id, f]));
    setFiles((prev) => prev.map((f) => updatedMap.get(f.id) || f));

    const user = cloudUserRef.current;
    if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
      syncCloudFiles(user.uid, activeProjectRef.current, updatedFiles).catch(() => {});
    }

    if (linkedDirHandleRef.current) {
      deletePathFromDirectory(linkedDirHandleRef.current, oldFolderPath).catch(() => {});
      syncAllFilesToDirectory(linkedDirHandleRef.current, updatedFiles).catch(() => {});
    }
    showToast(language === 'ar' ? 'تم تغيير اسم المجلد' : 'Folder renamed');
  };

  const handleDuplicateFile = async (fileId: string) => {
    const original = filesRef.current.find((f) => f.id === fileId);
    if (!original) return;

    const dotIdx = original.name.lastIndexOf('.');
    const ext = dotIdx > 0 ? original.name.slice(dotIdx) : '';
    const nameWithoutExt = dotIdx > 0 ? original.name.slice(0, dotIdx) : original.name;
    const newName = `${nameWithoutExt}-copy${ext}`;
    const parentFolder = getParentPath(original.path || original.name);
    const newPath = parentFolder ? `${parentFolder}/${newName}` : newName;
    const pendingContent = pendingContentRef.current.get(fileId);

    const duplicated: ProjectFile = {
      ...original,
      id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      path: newPath,
      name: newName,
      content: pendingContent !== undefined ? pendingContent : original.content,
      size: pendingContent !== undefined ? pendingContent.length : original.size,
      updatedAt: Date.now(),
    };

    setFiles((prev) => [...prev, duplicated]);
    await saveFile(duplicated);
    const user = cloudUserRef.current;
    if (
      user &&
      cloudSyncedUidRef.current === user.uid &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      syncCloudFiles(user.uid, activeProjectRef.current, [duplicated]).catch(() => {});
    }
    if (linkedDirHandleRef.current) {
      writeFileToDirectory(linkedDirHandleRef.current, duplicated).catch(() => {});
    }
    setOpenFileIds((prev) => [...prev, duplicated.id]);
    setActiveFileId(duplicated.id);
  };

  const handleMoveFile = async (fileId: string, targetFolderPath: string) => {
    const targetFile = filesRef.current.find((f) => f.id === fileId);
    if (!targetFile) return;

    const oldCleanPath = normalizePath(targetFile.path || targetFile.name);
    const cleanFolder = targetFolderPath ? normalizePath(targetFolderPath) : '';
    const newPath = cleanFolder ? `${cleanFolder}/${targetFile.name}` : targetFile.name;
    const clean = normalizePath(newPath);
    if (!clean || clean === oldCleanPath) return;

    const pendingContent = pendingContentRef.current.get(fileId);
    const updated: ProjectFile = {
      ...targetFile,
      path: clean,
      content: pendingContent !== undefined ? pendingContent : targetFile.content,
      size: pendingContent !== undefined ? pendingContent.length : targetFile.size,
      updatedAt: Date.now(),
    };

    setFiles((prev) => prev.map((f) => (f.id === fileId ? updated : f)));
    await saveFile(updated);
    const user = cloudUserRef.current;
    if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
      syncCloudFiles(user.uid, activeProjectRef.current, [updated]).catch(() => {});
    }
    if (linkedDirHandleRef.current) {
      const handle = linkedDirHandleRef.current;
      writeFileToDirectory(handle, updated)
        .then((wrote) => {
          if (wrote) return deletePathFromDirectory(handle, oldCleanPath);
        })
        .catch(() => {});
    }
  };

  // --- Upload Files with >5MB check and Duplicate prompt ---
  const handleUploadFiles = async (fileList: FileList, targetFolder = '') => {
    if (fileList.length === 1 && fileList[0].name.toLowerCase().endsWith('.zip')) {
      await handleImportZipAsProject(fileList[0]);
      return;
    }

    const pendingItems: PendingUploadItem[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (file.name.startsWith('.')) continue;

      const rel = (file as { webkitRelativePath?: string }).webkitRelativePath;
      const basePath = rel ? rel : targetFolder ? `${targetFolder}/${file.name}` : file.name;
      const cleanPath = normalizePath(basePath);
      const isLarge = file.size > 5 * 1024 * 1024;
      const existing = files.find((f) => normalizePath(f.path || f.name) === cleanPath);

      pendingItems.push({
        file,
        targetPath: cleanPath,
        isLarge,
        isDuplicate: Boolean(existing),
        existingFileId: existing?.id,
      });
    }

    if (pendingItems.length === 0) return;

    const needsPrompt = pendingItems.some((item) => item.isLarge || item.isDuplicate);

    if (needsPrompt) {
      setUploadPrompt({
        items: pendingItems,
        currentIndex: 0,
      });
    } else {
      for (const item of pendingItems) {
        await processSingleUpload(item, 'overwrite');
      }
    }
  };

  const processSingleUpload = async (item: PendingUploadItem, resolution: 'overwrite' | 'rename') => {
    const kind = detectFileKind(item.file.name);
    const isBinary = isBinaryFileKind(kind);
    let finalPath = item.targetPath;

    if (isBinary && item.file.size > 50 * 1024 * 1024) {
      showToast(
        language === 'ar'
          ? 'حجم الملف يتجاوز 50 ميجابايت — تعذر حفظه داخل التطبيق.'
          : 'File exceeds 50 MB limit — cannot be stored locally in the app.',
        { variant: 'error' }
      );
      return;
    }

    if (resolution === 'rename' && item.isDuplicate) {
      const dotIdx = item.file.name.lastIndexOf('.');
      const ext = dotIdx > 0 ? item.file.name.slice(dotIdx) : '';
      const base = dotIdx > 0 ? item.file.name.slice(0, dotIdx) : item.file.name;
      const parent = getParentPath(item.targetPath);
      let count = 1;
      let candidate = parent ? `${parent}/${base}-${count}${ext}` : `${base}-${count}${ext}`;
      while (filesRef.current.some((f) => normalizePath(f.path || f.name) === candidate)) {
        count++;
        candidate = parent ? `${parent}/${base}-${count}${ext}` : `${base}-${count}${ext}`;
      }
      finalPath = candidate;
    }

    const baseName = getBaseName(finalPath);

    if (isBinary) {
      const newFile: ProjectFile = {
        id:
          item.existingFileId && resolution === 'overwrite'
            ? item.existingFileId
            : `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: activeProjectId,
        path: finalPath,
        name: baseName,
        kind,
        blob: item.file,
        mime: item.file.type || getMediaMimeType(baseName),
        size: item.file.size,
        updatedAt: Date.now(),
      };

      setFiles((prev) => {
        const remaining = prev.filter((f) => f.id !== newFile.id);
        const next = [...remaining, newFile];
        if (kind === 'image' || item.file.size <= 15 * 1024 * 1024) {
          warmImageDataUrls(next);
        }
        return next;
      });
      await saveFile(newFile);
      if (linkedDirHandleRef.current) {
        writeFileToDirectory(linkedDirHandleRef.current, newFile).catch(() => {});
      }

      if ((kind === 'audio' || kind === 'video') && item.file.size > 15 * 1024 * 1024) {
        showToast(
          language === 'ar'
            ? 'الملف أكبر من 15 ميجابايت: يعمل في مشغّل الوسائط وتبويب المعاينة المباشرة، وليس كـ Data URL مضمّن.'
            : 'File > 15 MB: plays in Media Viewer and Live Chrome tab instead of inline srcdoc preview.',
          { variant: 'warning' }
        );
      }

      setOpenFileIds((prev) => (prev.includes(newFile.id) ? prev : [...prev, newFile.id]));
      setActiveFileId(newFile.id);
    } else {
      const text = await item.file.text();
      const newFile: ProjectFile = {
        id:
          item.existingFileId && resolution === 'overwrite'
            ? item.existingFileId
            : `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: activeProjectId,
        path: finalPath,
        name: baseName,
        kind: 'text',
        content: text,
        size: item.file.size,
        updatedAt: Date.now(),
        language: detectLanguageFromName(baseName),
      };

      setFiles((prev) => {
        const remaining = prev.filter((f) => f.id !== newFile.id);
        return [...remaining, newFile];
      });
      await saveFile(newFile);
      if (newFile.id === activeFileIdRef.current) {
        editorRef.current?.replaceDocument(text);
      }
      const user = cloudUserRef.current;
      if (user && (typeof navigator === 'undefined' || navigator.onLine)) {
        syncCloudFiles(user.uid, activeProjectRef.current, [newFile]).catch(() => {});
      }
      if (linkedDirHandleRef.current) {
        writeFileToDirectory(linkedDirHandleRef.current, newFile).catch(() => {});
      }

      setOpenFileIds((prev) => (prev.includes(newFile.id) ? prev : [...prev, newFile.id]));
      setActiveFileId(newFile.id);
    }
  };

  const handleResolvePrompt = async (action: 'overwrite' | 'rename' | 'skip') => {
    if (!uploadPrompt) return;
    const currentItem = uploadPrompt.items[uploadPrompt.currentIndex];

    if (action !== 'skip') {
      await processSingleUpload(currentItem, action);
    }

    const nextIndex = uploadPrompt.currentIndex + 1;
    if (nextIndex < uploadPrompt.items.length) {
      setUploadPrompt({
        items: uploadPrompt.items,
        currentIndex: nextIndex,
      });
    } else {
      setUploadPrompt(null);
    }
  };

  // --- Tab Management ---
  const handleTogglePinTab = useCallback(
    (id: string) => {
      if (isLearningSandboxActive) return;
      setPinnedByProject((prev) => {
        const current = prev[activeProjectId] || [];
        const updated = { ...prev, [activeProjectId]: togglePinnedId(current, id) };
        savePinnedTabsMap(updated);
        return updated;
      });
      if (!openFileIds.includes(id)) {
        setOpenFileIds((prev) => [...prev, id]);
      }
    },
    [isLearningSandboxActive, activeProjectId, openFileIds]
  );

  const handleToggleSplitEditor = useCallback(() => {
    editorRef.current?.flush();
    splitEditorRef.current?.flush();
    if (isSplitOpen) {
      setIsSplitOpen(false);
      return;
    }
    const candidate = pickDefaultSplitFileId(
      displayedFiles,
      displayedOpenFileIds,
      displayedActiveFileId
    );
    if (!candidate) {
      showToast(
        language === 'ar'
          ? 'تحتاج إلى ملف نصي ثانٍ على الأقل لتقسيم المحرر'
          : 'Add another text file to use Split Editor',
        { variant: 'warning' }
      );
      return;
    }
    setSplitFileId(candidate);
    setIsSplitOpen(true);
  }, [isSplitOpen, displayedFiles, displayedOpenFileIds, displayedActiveFileId, language, showToast]);

  const handleOpenFileInSplit = useCallback(
    (id: string) => {
      const target = displayedFiles.find((f) => f.id === id && f.kind === 'text');
      if (!target) return;
      editorRef.current?.flush();
      splitEditorRef.current?.flush();
      if (id === displayedActiveFileId) {
        const other = pickDefaultSplitFileId(displayedFiles, displayedOpenFileIds, id);
        if (!other) {
          showToast(
            language === 'ar'
              ? 'تحتاج إلى ملف نصي ثانٍ لتقسيم المحرر'
              : 'Add another text file to use Split Editor',
            { variant: 'warning' }
          );
          return;
        }
        setSplitFileId(other);
        setIsSplitOpen(true);
        return;
      }
      setSplitFileId(id);
      setIsSplitOpen(true);
    },
    [displayedFiles, displayedOpenFileIds, displayedActiveFileId, language, showToast]
  );

  const handleSwapSplitPanes = useCallback(() => {
    if (!splitFile || !displayedActiveFileId) return;
    editorRef.current?.flush();
    splitEditorRef.current?.flush();
    const prevPrimary = displayedActiveFileId;
    const prevSecondary = splitFile.id;
    if (isLearningSandboxActive) {
      setLearnActiveFileId(prevSecondary);
      setSplitFileId(prevPrimary);
      return;
    }
    setActiveFileId(prevSecondary);
    setSplitFileId(prevPrimary);
    if (!openFileIds.includes(prevSecondary)) {
      setOpenFileIds((prev) => [...prev, prevSecondary]);
    }
  }, [splitFile, displayedActiveFileId, isLearningSandboxActive, openFileIds]);

  const handleSelectTab = (id: string) => {
    editorRef.current?.flush();
    splitEditorRef.current?.flush();
    if (isSplitOpen && splitFileId === id && displayedActiveFileId && displayedActiveFileId !== id) {
      // Swap panes so both editors never open the same file simultaneously
      setSplitFileId(displayedActiveFileId);
    }
    if (isLearningSandboxActive) {
      setLearnActiveFileId(id);
      return;
    }
    setActiveFileId(id);
    if (!openFileIds.includes(id)) {
      setOpenFileIds((prev) => [...prev, id]);
    }
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setShowExplorer(false);
    }
  };

  const handleCloseTab = (id: string) => {
    if (isLearningSandboxActive) return;
    if (activePinnedSet.has(id)) {
      showToast(
        language === 'ar'
          ? 'ألغِ تثبيت التبويب أولاً قبل إغلاقه'
          : 'Unpin this tab before closing it',
        { variant: 'warning' }
      );
      return;
    }
    editorRef.current?.flush();
    const nextOpen = openFileIds.filter((tabId) => tabId !== id);
    setOpenFileIds(nextOpen);
    if (activeFileId === id) {
      setActiveFileId(nextOpen[nextOpen.length - 1] || null);
    }
  };

  const handleCloseOtherTabs = (id: string) => {
    if (isLearningSandboxActive) return;
    editorRef.current?.flush();
    const nextOpen = getCloseOthersResult(openFileIds, id, activePinnedSet);
    setOpenFileIds(nextOpen);
    setActiveFileId(id);
  };

  const handleCloseAllTabs = () => {
    if (isLearningSandboxActive) return;
    editorRef.current?.flush();
    const nextOpen = getCloseAllResult(openFileIds, activePinnedSet);
    setOpenFileIds(nextOpen);
    setActiveFileId(nextOpen[0] || null);
  };

  // Jump to file & line/column from Problems or Project Search
  const handleJumpToLocation = (fileId: string, line: number, column = 1) => {
    if (fileId === displayedActiveFileId) {
      editorRef.current?.goToLine(line, column);
    } else {
      pendingJumpRef.current = { fileId, line, column };
      handleSelectTab(fileId);
    }
  };

  // Go to Symbol (Ctrl+Shift+O / Breadcrumbs click)
  const openGoToSymbol = () => {
    if (!activeFile || activeFile.kind !== 'text') return;
    const liveContent = editorRef.current?.getContent() ?? activeFile.content ?? '';
    setActiveSymbols(extractDocumentSymbols(liveContent, activeFile.language));
    setPaletteState({ isOpen: true, mode: 'symbol' });
  };

  // Go to Definition (F12 / Command Palette)
  const handleGoToDefinition = () => {
    if (!activeFile || activeFile.kind !== 'text') return;
    const liveContent = editorRef.current?.getContent() ?? activeFile.content ?? '';
    const cursorOffset = editorRef.current?.getCursorOffset() ?? 0;
    const target = resolveDefinition({
      file: activeFile,
      allFiles: displayedFiles,
      content: liveContent,
      cursorOffset,
    });
    if (!target) {
      showToast(
        language === 'ar' ? 'لم يتم العثور على تعريف لهذا العنصر' : 'No definition found',
        { variant: 'warning' }
      );
      return;
    }
    handleJumpToLocation(target.fileId, target.line, target.column);
  };

  navigationActionsRef.current = {
    openGoToSymbol,
    goToDefinition: handleGoToDefinition,
  };

  // Cross-file replace handlers (external mutations must use replaceDocument + dirty-only saving)
  const handleReplaceInFile = async (fileId: string, nextContent: string) => {
    if (fileId === displayedActiveFileId) {
      editorRef.current?.replaceDocument(nextContent);
      handleContentChange(fileId, nextContent);
      return;
    }
    if (isLearningSandboxActive) return;
    pendingContentRef.current.set(fileId, nextContent);
    dirtyIdsRef.current.add(fileId);
    setFiles((prev) =>
      prev.map((f) =>
        f.id === fileId
          ? { ...f, content: nextContent, size: nextContent.length, updatedAt: Date.now() }
          : f
      )
    );
    setUnsavedFileIds((prev) => (prev.has(fileId) ? prev : new Set(prev).add(fileId)));
    setIsSaving(true);
    scheduleDebouncedSave();
  };

  const handleReplaceAllAcrossProject = async (updates: Array<{ fileId: string; content: string }>) => {
    const updateMap = new Map(updates.map((u) => [u.fileId, u.content]));
    if (displayedActiveFileId && updateMap.has(displayedActiveFileId)) {
      editorRef.current?.replaceDocument(updateMap.get(displayedActiveFileId)!);
    }
    if (isLearningSandboxActive) return;
    for (const [id, content] of updateMap.entries()) {
      pendingContentRef.current.set(id, content);
      dirtyIdsRef.current.add(id);
    }
    setFiles((prev) =>
      prev.map((f) => {
        const nextText = updateMap.get(f.id);
        if (nextText !== undefined) {
          return { ...f, content: nextText, size: nextText.length, updatedAt: Date.now() };
        }
        return f;
      })
    );
    await flushAndPersistNow();
    showToast(`Updated ${updates.length} file(s)`);
  };

  // Active file & project-wide code validation
  const validationResult: ValidationResult = useMemo(() => {
    if (!activeFile || activeFile.kind !== 'text' || !activeFile.content) {
      return { isValid: true, errors: [] };
    }
    return validateCode(activeFile.content, activeFile.language || 'html');
  }, [activeFile]);

  const allProjectProblems: ProjectProblemItem[] = useMemo(() => {
    const list: ProjectProblemItem[] = [];
    for (const f of displayedFiles) {
      if (f.kind !== 'text' || f.name === '.keep' || !f.content) continue;
      const res =
        f.id === activeFile?.id
          ? validationResult
          : validateCode(f.content, f.language || 'html');
      for (const diagnostic of res.errors) {
        list.push({
          fileId: f.id,
          filePath: f.path || f.name,
          diagnostic,
        });
      }
    }
    return list;
  }, [displayedFiles, activeFile?.id, validationResult]);

  // Navbar Key Actions
  const handleInsertText = (text: string, delta?: number) => {
    editorRef.current?.insertText(text, delta);
  };
  const handleTab = () => editorRef.current?.handleTab();
  const handleUndo = () => editorRef.current?.handleUndo();
  const handleRedo = () => editorRef.current?.handleRedo();
  const handleToggleComment = () => editorRef.current?.handleToggleComment();
  const handleIndent = () => editorRef.current?.handleIndent();
  const handleOutdent = () => editorRef.current?.handleOutdent();

  // Find & Replace
  const handleFindNext = (query: string, matchCase: boolean, useRegex = false) => {
    if (editorRef.current) {
      setMatchCount(editorRef.current.findNext(query, matchCase, useRegex));
    }
  };
  const handleFindPrev = (query: string, matchCase: boolean, useRegex = false) => {
    if (editorRef.current) {
      setMatchCount(editorRef.current.findPrev(query, matchCase, useRegex));
    }
  };
  const handleReplace = (query: string, replacement: string, matchCase: boolean, useRegex = false) => {
    editorRef.current?.replaceCurrent(query, replacement, matchCase, useRegex);
  };
  const handleReplaceAll = (query: string, replacement: string, matchCase: boolean, useRegex = false) => {
    editorRef.current?.replaceAll(query, replacement, matchCase, useRegex);
  };

  // Command Palette actions
  const commands: CommandPaletteItem[] = useMemo(
    () => [
      {
        id: 'cmd-format',
        label: t(language, 'formatDocument'),
        category: 'Editor',
        shortcut: 'Shift+Alt+F',
        action: formatActiveDocument,
      },
      {
        id: 'cmd-quick-open',
        label: t(language, 'quickOpen'),
        category: 'Navigation',
        shortcut: 'Ctrl+P',
        action: () => setPaletteState({ isOpen: true, mode: 'quick-open' }),
      },
      {
        id: 'cmd-goto-line',
        label: language === 'ar' ? 'الانتقال إلى سطر...' : 'Go to Line...',
        category: 'Navigation',
        shortcut: 'Ctrl+G',
        action: () => setPaletteState({ isOpen: true, mode: 'goto-line' }),
      },
      {
        id: 'cmd-goto-symbol',
        label: language === 'ar' ? 'الانتقال إلى رمز في الملف...' : 'Go to Symbol in File...',
        category: 'Navigation',
        shortcut: 'Ctrl+Shift+O',
        action: () => navigationActionsRef.current.openGoToSymbol(),
      },
      {
        id: 'cmd-goto-definition',
        label: language === 'ar' ? 'الانتقال إلى التعريف' : 'Go to Definition',
        category: 'Navigation',
        shortcut: 'F12',
        action: () => navigationActionsRef.current.goToDefinition(),
      },
      {
        id: 'cmd-search-project',
        label: t(language, 'searchProject'),
        category: 'Search',
        shortcut: 'Ctrl+Shift+F',
        action: () => {
          flushAndPersistNow();
          setIsProjectSearchOpen(true);
        },
      },
      {
        id: 'cmd-find',
        label: t(language, 'findReplace'),
        category: 'Search',
        shortcut: 'Ctrl+F',
        action: () => setIsFindOpen(true),
      },
      {
        id: 'cmd-autocomplete',
        label: language === 'ar' ? 'إظهار الإكمال التلقائي' : 'Trigger Inline Autocomplete',
        category: 'Editor',
        shortcut: 'Ctrl+Space',
        action: () => editorRef.current?.triggerAutocomplete(),
      },
      {
        id: 'cmd-duplicate-line',
        label: language === 'ar' ? 'تكرار السطر للأسفل' : 'Duplicate Line Down',
        category: 'Editor',
        shortcut: 'Shift+Alt+↓',
        action: () => editorRef.current?.duplicateLine(),
      },
      {
        id: 'cmd-duplicate-line-up',
        label: language === 'ar' ? 'تكرار السطر للأعلى' : 'Duplicate Line Up',
        category: 'Editor',
        shortcut: 'Shift+Alt+↑',
        action: () => editorRef.current?.duplicateLineUp(),
      },
      {
        id: 'cmd-move-line-up',
        label: language === 'ar' ? 'تحريك السطر للأعلى' : 'Move Line Up',
        category: 'Editor',
        shortcut: 'Alt+↑',
        action: () => editorRef.current?.moveLineUp(),
      },
      {
        id: 'cmd-move-line-down',
        label: language === 'ar' ? 'تحريك السطر للأسفل' : 'Move Line Down',
        category: 'Editor',
        shortcut: 'Alt+↓',
        action: () => editorRef.current?.moveLineDown(),
      },
      {
        id: 'cmd-delete-line',
        label: language === 'ar' ? 'حذف السطر' : 'Delete Line',
        category: 'Editor',
        shortcut: 'Ctrl+Shift+K',
        action: () => editorRef.current?.deleteLine(),
      },
      {
        id: 'cmd-select-line',
        label: language === 'ar' ? 'تحديد السطر الحالي' : 'Select Line',
        category: 'Editor',
        shortcut: 'Ctrl+L',
        action: () => editorRef.current?.selectLine(),
      },
      {
        id: 'cmd-comment',
        label: language === 'ar' ? 'تعليق / إلغاء تعليق السطر' : 'Toggle Line Comment',
        category: 'Editor',
        shortcut: 'Ctrl+/',
        action: handleToggleComment,
      },
      {
        id: 'cmd-select-next',
        label: 'Add Next Occurrence (Multi-Cursor)',
        category: 'Editor',
        shortcut: 'Ctrl+D',
        action: () => editorRef.current?.selectNextOccurrence(),
      },
      {
        id: 'cmd-fold-all',
        label: 'Fold All Code Blocks',
        category: 'Editor',
        action: () => editorRef.current?.foldAll(),
      },
      {
        id: 'cmd-unfold-all',
        label: 'Unfold All Code Blocks',
        category: 'Editor',
        action: () => editorRef.current?.unfoldAll(),
      },
      {
        id: 'cmd-toggle-wrap',
        label: `${t(language, 'wordWrap')} (${settings.wordWrap ? 'ON' : 'OFF'})`,
        category: 'View',
        action: () => setSettings((s) => ({ ...s, wordWrap: !s.wordWrap })),
      },
      {
        id: 'cmd-toggle-sticky-scroll',
        label:
          language === 'ar'
            ? `تثبيت النطاق أعلى الشاشة (${settings.stickyScroll !== false ? 'مفعّل' : 'موقوف'})`
            : `Sticky Scroll (${settings.stickyScroll !== false ? 'ON' : 'OFF'})`,
        category: 'View',
        action: () =>
          setSettings((s) => ({ ...s, stickyScroll: s.stickyScroll === false ? true : false })),
      },
      {
        id: 'cmd-toggle-minimap',
        label:
          language === 'ar'
            ? `خريطة الكود المصغرة (${settings.showMinimap ? 'مفعّلة' : 'موقوفة'})`
            : `Code Minimap (${settings.showMinimap ? 'ON' : 'OFF'})`,
        category: 'View',
        action: () => setSettings((s) => ({ ...s, showMinimap: !s.showMinimap })),
      },
      {
        id: 'cmd-toggle-split-editor',
        label:
          language === 'ar'
            ? isSplitOpen
              ? 'إغلاق تقسيم المحرر'
              : 'تقسيم المحرر (Split Editor)'
            : isSplitOpen
            ? 'Close Split Editor'
            : 'Toggle Split Editor',
        category: 'View',
        action: handleToggleSplitEditor,
      },
      ...(activeFile && !isLearningSandboxActive
        ? [
            {
              id: 'cmd-toggle-pin-tab',
              label:
                language === 'ar'
                  ? activePinnedSet.has(activeFile.id)
                    ? 'إلغاء تثبيت التبويب الحالي'
                    : 'تثبيت التبويب الحالي'
                  : activePinnedSet.has(activeFile.id)
                  ? 'Unpin Active Tab'
                  : 'Pin Active Tab',
              category: 'View',
              action: () => handleTogglePinTab(activeFile.id),
            },
          ]
        : []),
      {
        id: 'cmd-toggle-language',
        label: language === 'ar' ? 'Switch to English (LTR)' : 'التبديل إلى العربية (RTL)',
        category: 'View',
        action: () => setSettings((s) => ({ ...s, language: s.language === 'ar' ? 'en' : 'ar' })),
      },
      {
        id: 'cmd-toggle-learn',
        label: language === 'ar' ? 'فتح وضع التعلّم التفاعلي' : 'Open Interactive Learning Mode',
        category: 'Learn',
        action: () => {
          setShowExplorer(true);
          setSidebarTab('learn');
        },
      },
      {
        id: 'cmd-toggle-explorer',
        label: t(language, 'toggleExplorer'),
        category: 'View',
        action: () => setShowExplorer((v) => !v),
      },
      {
        id: 'cmd-toggle-live-preview',
        label: t(language, 'sideLivePreview'),
        category: 'Preview',
        action: () => setShowLivePreview((v) => !v),
      },
      {
        id: 'cmd-full-preview',
        label: t(language, 'full'),
        category: 'Preview',
        action: () => setIsPreviewOpen(true),
      },
      {
        id: 'cmd-live-chrome',
        label: t(language, 'openInChrome'),
        category: 'Preview',
        action: handleOpenLiveChrome,
      },
      ...(fsSupported
        ? [
            {
              id: 'cmd-open-local-folder',
              label: t(language, 'openDeviceFolder'),
              category: 'File',
              action: handleOpenLocalFolder,
            },
          ]
        : []),
      {
        id: 'cmd-problems',
        label: t(language, 'problemsLinter'),
        category: 'Diagnostics',
        action: () => setIsErrorFinderOpen(true),
      },
      {
        id: 'cmd-save',
        label: t(language, 'save'),
        category: 'File',
        shortcut: 'Ctrl+S',
        action: handleManualSave,
      },
      {
        id: 'cmd-export-zip',
        label: t(language, 'exportZip'),
        category: 'File',
        action: handleExportProjectZip,
      },
      {
        id: 'cmd-import-export',
        label: t(language, 'importExport'),
        category: 'File',
        action: () => setIsImportExportOpen(true),
      },
      {
        id: 'cmd-reset-starter',
        label: t(language, 'resetStarterFiles'),
        category: 'File',
        action: () => setIsResetConfirmOpen(true),
      },
      ...(settings.aiEnabled
        ? [
            {
              id: 'cmd-ai-assistant',
              label: t(language, 'aiAssistant'),
              category: 'AI',
              action: () => setAiModalState({ isOpen: true, mode: 'explain' }),
            },
          ]
        : []),
      {
        id: 'cmd-user-snippets',
        label:
          language === 'ar'
            ? 'إدارة مقاطع الكود المخصصة (User Snippets)'
            : 'Manage User Snippets',
        category: 'Editor',
        action: () => setIsSnippetsOpen(true),
      },
      ...(activeFile && activeFile.kind === 'text'
        ? [
            {
              id: 'cmd-local-history',
              label:
                language === 'ar'
                  ? 'سجل التعديلات المحلي للملف (Timeline)'
                  : 'Open File Timeline (Local History)',
              category: 'File',
              action: () => {
                editorRef.current?.flush();
                setIsTimelineOpen(true);
              },
            },
          ]
        : []),
      ...(activeFile && isMarkdownFile(activeFile.name)
        ? [
            {
              id: 'cmd-toggle-md-preview',
              label:
                language === 'ar'
                  ? 'تبديل معاينة Markdown الحية'
                  : 'Toggle Markdown Live Preview',
              category: 'Preview',
              action: () =>
                setMarkdownViewMode((m) =>
                  m === 'code' ? 'split' : m === 'split' ? 'preview' : 'code'
                ),
            },
          ]
        : []),
      {
        id: 'cmd-settings',
        label: t(language, 'editorSettings'),
        category: 'Preferences',
        action: () => setIsSettingsOpen(true),
      },
      {
        id: 'cmd-guide',
        label: t(language, 'helpGuide'),
        category: 'Help',
        action: () => setIsGuideOpen(true),
      },
    ],
    [
      language,
      formatActiveDocument,
      settings.wordWrap,
      settings.stickyScroll,
      settings.showMinimap,
      isSplitOpen,
      isLearningSandboxActive,
      activePinnedSet,
      handleToggleSplitEditor,
      handleTogglePinTab,
      settings.aiEnabled,
      handleOpenLiveChrome,
      fsSupported,
      handleManualSave,
      activeFile,
    ]
  );

  // Toggle SVG code edit mode
  const handleEditSvgAsCode = async (svgFile: ProjectFile) => {
    if (!svgFile.content && svgFile.blob) {
      const text = await svgFile.blob.text();
      svgFile.content = text;
      await saveFile(svgFile);
    }
    setSvgCodeModeIds((prev) => new Set(prev).add(svgFile.id));
  };

  const isCurrentFileSvgCode = activeFile && svgCodeModeIds.has(activeFile.id);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`fixed inset-0 flex flex-col overflow-hidden select-none ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Top App Header */}
      <Header
        onToggleExplorer={() => setShowExplorer(!showExplorer)}
        showExplorer={showExplorer}
        onOpenPreview={() => setIsPreviewOpen(true)}
        onToggleFind={() => setIsFindOpen(!isFindOpen)}
        isFindOpen={isFindOpen}
        onOpenProjectSearch={() => {
          flushAndPersistNow();
          setIsProjectSearchOpen(true);
        }}
        onOpenCommandPalette={() => setPaletteState({ isOpen: true, mode: 'command' })}
        onOpenQuickOpen={() => setPaletteState({ isOpen: true, mode: 'quick-open' })}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onFormatDocument={formatActiveDocument}
        theme={effectiveTheme}
        onToggleTheme={() =>
          setSettings((s) => ({
            ...s,
            theme: effectiveTheme === 'dark' ? 'light' : 'dark',
          }))
        }
        language={language}
        onToggleLanguage={() =>
          setSettings((s) => ({
            ...s,
            language: s.language === 'ar' ? 'en' : 'ar',
          }))
        }
        fontSize={settings.fontSize}
        onChangeFontSize={(delta) =>
          setSettings((s) => ({ ...s, fontSize: Math.min(22, Math.max(11, s.fontSize + delta)) }))
        }
        onOpenGuide={() => setIsGuideOpen(true)}
        onExportProject={handleExportProjectZip}
        onRequestResetProject={() => setIsResetConfirmOpen(true)}
        errorCount={allProjectProblems.length}
        onOpenErrorFinder={() => setIsErrorFinderOpen(true)}
        wordWrap={settings.wordWrap}
        onToggleWordWrap={() => setSettings((s) => ({ ...s, wordWrap: !s.wordWrap }))}
        showLivePreview={showLivePreview}
        onToggleLivePreview={() => setShowLivePreview(!showLivePreview)}
        onOpenImportExport={() => setIsImportExportOpen(true)}
        onOpenLiveChrome={handleOpenLiveChrome}
        aiEnabled={Boolean(settings.aiEnabled)}
        onOpenAiAssistant={() => setAiModalState({ isOpen: true, mode: 'explain' })}
        cloudUser={
          firebaseUser
            ? {
                uid: firebaseUser.uid,
                displayName: firebaseUser.displayName,
                email: firebaseUser.email,
                photoURL: firebaseUser.photoURL,
              }
            : null
        }
        cloudSyncStatus={cloudSyncStatus}
        isAuthBusy={isAuthBusy}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onSyncCloudNow={() => firebaseUser && runCloudWorkspaceSync(firebaseUser, true)}
      />

      {/* Top Unified Controls, PWA Status & Extended Value Suggestions Bar */}
      <QuickAccessoryBar
        showBar={settings.showAccessoryBar}
        hasEditableFile={Boolean(activeFile && (activeFile.kind === 'text' || isCurrentFileSvgCode))}
        isCollapsed={accessoryCollapsed}
        onToggleCollapse={() => setAccessoryCollapsed((v) => !v)}
        onInsertText={handleInsertText}
        onApplyContextualValue={(suggestion: AutocompleteSuggestion, replaceLength: number) =>
          editorRef.current?.applyContextualValue(suggestion, replaceLength)
        }
        onTab={handleTab}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleComment={handleToggleComment}
        onIndent={handleIndent}
        onOutdent={handleOutdent}
        onTriggerAutocomplete={() => editorRef.current?.triggerAutocomplete()}
        language={language}
        isDark={isDark}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        onInstallPwa={triggerPwaInstall}
      />

      {/* Main 3-Section Workspace */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left / Start: VS Code Explorer & Learning Mode Sidebar */}
        <ExplorerSidebar
          isOpen={showExplorer}
          onClose={() => setShowExplorer(false)}
          activeTab={sidebarTab}
          onChangeTab={setSidebarTab}
          projects={projects}
          activeProject={activeProject}
          onSelectProject={handleSelectProject}
          onCreateProject={handleCreateProject}
          onRenameProject={handleRenameProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onExportProjectZip={handleExportProjectZip}
          onRequestResetStarter={() => setIsResetConfirmOpen(true)}
          files={displayedFiles}
          activeFileId={displayedActiveFileId}
          onSelectFile={handleSelectTab}
          onCreateFile={handleCreateFile}
          onRenameFile={handleRenameFile}
          onDeleteFile={handleDeleteFile}
          onRenameFolder={handleRenameFolder}
          onDeleteFolder={handleDeleteFolder}
          onDuplicateFile={handleDuplicateFile}
          onMoveFile={handleMoveFile}
          onUploadFiles={handleUploadFiles}
          fsSupported={fsSupported}
          linkedFolderName={linkedFolderName}
          workspaceRootName={workspaceRootName}
          onSelectWorkspaceRoot={handleSelectWorkspaceRoot}
          onOpenLocalFolder={handleOpenLocalFolder}
          onPullFromLocalFolder={handlePullFromLocalFolder}
          onPushToLocalFolder={handlePushToLocalFolder}
          onUnlinkLocalFolder={handleUnlinkLocalFolder}
          learnActiveExercise={learnActiveExercise}
          learnProgress={learnProgress}
          learnCheckResults={learnCheckResults}
          learnCheckErrors={learnCheckErrors}
          learnTimedOut={learnTimedOut}
          learnJustCompleted={learnJustCompleted}
          learnIsChecking={learnIsChecking}
          onLearnSelectExercise={handleLearnSelectExercise}
          onLearnExitExercise={handleLearnExitExercise}
          onLearnCheckSolution={handleLearnCheckSolution}
          onLearnResetExercise={handleLearnResetExercise}
          onLearnNextExercise={handleLearnNextExercise}
          width={settings.explorerWidth || 250}
          onWidthChange={(w) => setSettings((s) => ({ ...s, explorerWidth: w }))}
          language={language}
          isDark={isDark}
        />

        {/* Center: File Tabs & CodeEditor / ImageViewer + Optional QuickAccessoryBar */}
        <main className="flex-1 min-w-0 relative flex flex-col overflow-hidden">
          <FileTabs
            files={displayedFiles}
            openFileIds={displayedOpenFileIds}
            activeFileId={displayedActiveFileId}
            unsavedFileIds={isLearningSandboxActive ? new Set() : unsavedFileIds}
            isSaving={isSaving}
            onSelectFile={handleSelectTab}
            onCloseTab={handleCloseTab}
            onCloseOtherTabs={handleCloseOtherTabs}
            onCloseAllTabs={handleCloseAllTabs}
            pinnedFileIds={activePinnedSet}
            onTogglePinTab={isLearningSandboxActive ? undefined : handleTogglePinTab}
            onOpenInSplit={handleOpenFileInSplit}
            language={language}
            isDark={isDark}
          />

          {activeFile && (
            <BreadcrumbsBar
              file={activeFile}
              onOpenQuickOpen={() => setPaletteState({ isOpen: true, mode: 'quick-open' })}
              onOpenGoToSymbol={openGoToSymbol}
              onOpenTimeline={() => {
                editorRef.current?.flush();
                setIsTimelineOpen(true);
              }}
              isSplitOpen={Boolean(splitFile)}
              onToggleSplit={handleToggleSplitEditor}
              isDark={isDark}
              language={language}
            />
          )}

          <FindReplaceModal
            isOpen={isFindOpen}
            onClose={() => setIsFindOpen(false)}
            onFindNext={handleFindNext}
            onFindPrev={handleFindPrev}
            onReplace={handleReplace}
            onReplaceAll={handleReplaceAll}
            matchCount={matchCount}
            language={language}
            isDark={isDark}
          />

          {/* Editor Canvas or Image Viewer */}
          <div className="flex-1 relative flex flex-col overflow-hidden">
            {activeFile ? (
              activeFile.kind === 'image' && !isCurrentFileSvgCode ? (
                <ImageViewer
                  file={activeFile}
                  allFiles={displayedFiles}
                  onDeleteFile={handleDeleteFile}
                  onEditAsCode={handleEditSvgAsCode}
                  onClose={() => handleCloseTab(activeFile.id)}
                />
              ) : activeFile.kind === 'audio' || activeFile.kind === 'video' ? (
                <MediaViewer
                  file={activeFile}
                  allFiles={displayedFiles}
                  onDeleteFile={handleDeleteFile}
                  language={language}
                  isDark={isDark}
                />
              ) : isMarkdownFile(activeFile.name) ? (
                <div className="flex-1 flex flex-col overflow-hidden">
                  {/* Compact Markdown Mode Toolbar */}
                  <div
                    className={`h-9 px-3 border-b flex items-center justify-between gap-2 shrink-0 text-xs ${
                      isDark
                        ? 'bg-slate-900/90 border-slate-800 text-slate-300'
                        : 'bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <span className="font-mono text-[11px] font-semibold text-cyan-400">
                      Markdown
                    </span>
                    <div
                      className={`flex items-center gap-0.5 p-0.5 rounded-lg border ${
                        isDark
                          ? 'bg-slate-950 border-slate-800'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      {(
                        [
                          { id: 'code', label: language === 'ar' ? 'كود' : 'Code' },
                          { id: 'split', label: language === 'ar' ? 'منقسم' : 'Split' },
                          { id: 'preview', label: language === 'ar' ? 'معاينة' : 'Preview' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setMarkdownViewMode(opt.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                            markdownViewMode === opt.id
                              ? isDark
                                ? 'bg-cyan-500/20 text-cyan-300'
                                : 'bg-sky-100 text-sky-900'
                              : isDark
                              ? 'text-slate-400 hover:text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Markdown Editor / Preview Stage */}
                  <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                    {markdownViewMode !== 'preview' && (
                      <div
                        className={`flex flex-col overflow-hidden ${
                          markdownViewMode === 'split'
                            ? 'flex-1 min-h-0 min-w-0 border-b md:border-b-0 md:border-e border-slate-800/70'
                            : 'flex-1 min-h-0 min-w-0'
                        }`}
                      >
                        <CodeEditor
                          ref={editorRef}
                          cacheKey={
                            isLearningSandboxActive && learnActiveExercise
                              ? `sandbox-${learnActiveExercise.id}::${activeFile.id}`
                              : `${activeProjectId}::${activeFile.id}`
                          }
                          file={activeFile}
                          allFiles={displayedFiles}
                          onChangeContent={handleContentChange}
                          onGoToDefinition={handleGoToDefinition}
                          effectiveTheme={effectiveTheme}
                          settings={settings}
                        />
                      </div>
                    )}
                    {markdownViewMode !== 'code' && (
                      <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
                        <MarkdownPreview
                          file={activeFile}
                          content={activeFile.content || ''}
                          allFiles={displayedFiles}
                          onOpenFile={handleSelectTab}
                          language={language}
                          isDark={isDark}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col md:flex-row min-h-0 min-w-0 overflow-hidden">
                  <div
                    className={`flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden ${
                      splitFile
                        ? isDark
                          ? 'border-b md:border-b-0 md:border-e border-slate-800'
                          : 'border-b md:border-b-0 md:border-e border-slate-300'
                        : ''
                    }`}
                  >
                    <CodeEditor
                      ref={editorRef}
                      cacheKey={
                        isLearningSandboxActive && learnActiveExercise
                          ? `sandbox-${learnActiveExercise.id}::${activeFile.id}`
                          : `${activeProjectId}::${activeFile.id}`
                      }
                      file={activeFile}
                      allFiles={displayedFiles}
                      onChangeContent={handleContentChange}
                      onGoToDefinition={handleGoToDefinition}
                      effectiveTheme={effectiveTheme}
                      settings={settings}
                    />
                  </div>
                  {splitFile && (
                    <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
                      <div
                        dir="ltr"
                        className={`h-8 px-2 flex items-center justify-between gap-2 border-b shrink-0 text-xs ${
                          isDark
                            ? 'bg-slate-900 border-slate-800 text-slate-300'
                            : 'bg-slate-100 border-slate-300 text-slate-700'
                        }`}
                      >
                        <select
                          aria-label={language === 'ar' ? 'ملف اللوحة الثانية' : 'Secondary pane file'}
                          value={splitFile.id}
                          onChange={(e) => {
                            splitEditorRef.current?.flush();
                            setSplitFileId(e.target.value);
                          }}
                          className={`min-w-0 max-w-[220px] font-mono text-[11px] rounded px-1.5 py-0.5 border outline-none ${
                            isDark
                              ? 'bg-slate-950 border-slate-700 text-slate-200'
                              : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        >
                          {splitCandidateFiles.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.path || f.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={handleSwapSplitPanes}
                            title={language === 'ar' ? 'تبديل الملفين' : 'Swap Panes'}
                            aria-label={language === 'ar' ? 'تبديل الملفين' : 'Swap Panes'}
                            className={`p-1 rounded transition ${
                              isDark
                                ? 'text-slate-400 hover:text-cyan-300 hover:bg-slate-800'
                                : 'text-slate-500 hover:text-cyan-700 hover:bg-slate-200'
                            }`}
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              splitEditorRef.current?.flush();
                              setIsSplitOpen(false);
                            }}
                            title={language === 'ar' ? 'إغلاق اللوحة' : 'Close Split Pane'}
                            aria-label={language === 'ar' ? 'إغلاق اللوحة' : 'Close Split Pane'}
                            className={`p-1 rounded transition ${
                              isDark
                                ? 'text-slate-400 hover:text-rose-400 hover:bg-slate-800'
                                : 'text-slate-500 hover:text-rose-600 hover:bg-slate-200'
                            }`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <CodeEditor
                        ref={splitEditorRef}
                        cacheKey={
                          isLearningSandboxActive && learnActiveExercise
                            ? `sandbox-${learnActiveExercise.id}::${splitFile.id}`
                            : `${activeProjectId}::${splitFile.id}`
                        }
                        file={splitFile}
                        allFiles={displayedFiles}
                        onChangeContent={handleContentChange}
                        effectiveTheme={effectiveTheme}
                        settings={settings}
                        isSecondaryPane
                      />
                    </div>
                  )}
                </div>
              )
            ) : (
              <div
                className={`flex-1 flex flex-col items-center justify-center p-6 text-xs text-center ${
                  isDark ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                <p className="font-semibold text-sm">{t(language, 'noFilesOpen')}</p>
                <p className="mt-1 opacity-80 max-w-xs">{t(language, 'selectFilePrompt')}</p>
              </div>
            )}
          </div>

          {/* Toast Indicator */}
          {toastState && (
            <div
              role={toastState.variant === 'error' ? 'alert' : 'status'}
              className={`absolute top-12 end-4 z-40 max-w-sm text-white text-xs font-semibold px-3 py-2 rounded-lg shadow-lg flex items-center gap-2 animate-in fade-in ${
                toastState.variant === 'error'
                  ? 'bg-rose-600'
                  : toastState.variant === 'warning'
                  ? 'bg-amber-600'
                  : 'bg-emerald-600'
              }`}
            >
              {toastState.variant === 'success' ? (
                <Check className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="leading-snug">{toastState.message}</span>
              <button
                type="button"
                onClick={() => setToastState(null)}
                aria-label={t(language, 'dismiss')}
                className="p-0.5 opacity-80 hover:opacity-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </main>

        {/* End / Right: Multi-File Virtual Live Preview + Console REPL */}
        {showLivePreview && (
          <LivePreviewPanel
            projectId={
              isLearningSandboxActive && learnActiveExercise
                ? `sandbox-${learnActiveExercise.id}`
                : activeProjectId
            }
            files={displayedFiles}
            entryHtmlPath={entryHtmlPath}
            onChangeEntryHtml={setEntryHtmlPath}
            onOpenFullPreview={() => setIsPreviewOpen(true)}
            onOpenLiveChrome={handleOpenLiveChrome}
            onShareHtml={handleShareStandaloneHtml}
            onClose={() => setShowLivePreview(false)}
            language={language}
            isDark={isDark}
          />
        )}
      </div>

      {/* Fullscreen Sandbox Preview Modal */}
      <PreviewDrawer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        files={displayedFiles}
        entryHtmlPath={entryHtmlPath}
        onChangeEntryHtml={setEntryHtmlPath}
        onOpenLiveChrome={handleOpenLiveChrome}
        onShareHtml={handleShareStandaloneHtml}
        language={language}
      />

      {/* Command Palette / Quick Open / Go to Line */}
      <CommandPaletteModal
        isOpen={paletteState.isOpen}
        mode={paletteState.mode}
        onClose={() => setPaletteState((s) => ({ ...s, isOpen: false }))}
        commands={commands}
        files={displayedFiles}
        symbols={activeSymbols}
        onSelectFile={handleSelectTab}
        onGoToLine={(line) => editorRef.current?.goToLine(line)}
        onGoToSymbol={(line, column) => editorRef.current?.goToLine(line, column || 1)}
        isDark={isDark}
      />

      {/* Cross-File Project Search & Replace */}
      <ProjectSearchModal
        isOpen={isProjectSearchOpen}
        onClose={() => setIsProjectSearchOpen(false)}
        files={displayedFiles}
        onOpenMatch={handleJumpToLocation}
        onReplaceInFile={handleReplaceInFile}
        onReplaceAllAcrossProject={handleReplaceAllAcrossProject}
        isDark={isDark}
      />

      {/* Editor Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
        onResetSettings={() => setSettings(DEFAULT_SETTINGS)}
        onOpenSnippetsManager={() => setIsSnippetsOpen(true)}
        isDark={isDark}
      />

      {/* User Snippets Manager Modal */}
      <SnippetsManagerModal
        isOpen={isSnippetsOpen}
        onClose={() => setIsSnippetsOpen(false)}
        hasActiveEditableFile={Boolean(
          activeFile && (activeFile.kind === 'text' || isCurrentFileSvgCode)
        )}
        onInsertSnippet={(body) => {
          const parsed = parseSnippetText(body);
          editorRef.current?.insertText(
            parsed.text,
            parsed.cursorOffset - parsed.text.length
          );
        }}
        language={language}
        isDark={isDark}
      />

      {/* Local History / Timeline & Diff Viewer Modal */}
      {activeFile && activeFile.kind === 'text' && (
        <TimelineModal
          isOpen={isTimelineOpen}
          onClose={() => setIsTimelineOpen(false)}
          projectId={activeFile.projectId || activeProject.id}
          fileId={activeFile.id}
          filePath={activeFile.path || activeFile.name}
          fileName={activeFile.name}
          currentContent={
            pendingContentRef.current.get(activeFile.id) ??
            editorRef.current?.getContent() ??
            activeFile.content ??
            ''
          }
          onRestore={async (restoredContent) => {
            const current =
              pendingContentRef.current.get(activeFile.id) ??
              editorRef.current?.getContent() ??
              activeFile.content ??
              '';
            await recordHistorySnapshot({
              projectId: activeFile.projectId || activeProject.id,
              fileId: activeFile.id,
              filePath: activeFile.path || activeFile.name,
              content: current,
              source: 'restore',
              label:
                language === 'ar'
                  ? 'نسخة احتياطية قبل الاستعادة'
                  : 'Backup before restore',
            });
            const now = Date.now();
            const updatedFile: ProjectFile = {
              ...activeFile,
              content: restoredContent,
              updatedAt: now,
            };
            pendingContentRef.current.set(activeFile.id, restoredContent);
            dirtyIdsRef.current.add(activeFile.id);
            setFiles((prev) =>
              prev.map((f) => (f.id === activeFile.id ? updatedFile : f))
            );
            filesRef.current = filesRef.current.map((f) =>
              f.id === activeFile.id ? updatedFile : f
            );
            if (editorRef.current) {
              editorRef.current.replaceDocument(restoredContent);
              editorRef.current.flush();
            }
            await persistDirty({ historySource: 'skip' });
            showToast(
              language === 'ar'
                ? 'تمت استعادة النسخة وحفظ نسخة احتياطية من السابقة'
                : 'Version restored (previous content backed up)'
            );
          }}
          language={language}
          isDark={isDark}
        />
      )}

      {/* Offline & PWA Installation Guide Modal */}
      <OfflineGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        onInstall={triggerPwaInstall}
        isInstallable={isInstallable}
        isIOS={isIOS}
        language={language}
        isDark={isDark}
      />

      {/* Error Finder / Problems Modal */}
      {activeFile && (
        <ErrorFinderModal
          isOpen={isErrorFinderOpen}
          onClose={() => setIsErrorFinderOpen(false)}
          activeFileId={activeFile.id}
          fileName={activeFile.path || activeFile.name}
          errors={validationResult.errors}
          allProblems={allProjectProblems}
          onGoToLocation={handleJumpToLocation}
          aiEnabled={Boolean(settings.aiEnabled)}
          onFixWithAi={(problemMessage, fileId) => {
            setIsErrorFinderOpen(false);
            if (fileId !== displayedActiveFileId) {
              handleSelectTab(fileId);
            }
            setAiModalState({
              isOpen: true,
              mode: 'fix',
              problemMessage,
              targetFileId: fileId,
            });
          }}
          language={language}
          isDark={isDark}
        />
      )}

      {/* Import / Export Project Modal */}
      <ImportExportModal
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        projectId={
          isLearningSandboxActive && learnActiveExercise
            ? `sandbox-${learnActiveExercise.id}`
            : activeProjectId
        }
        files={displayedFiles}
        activeFile={activeFile || displayedFiles[0] || null}
        projectName={activeProject.name}
        entryHtmlPath={entryHtmlPath}
        onUploadFiles={handleUploadFiles}
        onImportZipAsProject={handleImportZipAsProject}
        fsSupported={fsSupported}
        linkedFolderName={linkedFolderName}
        onOpenLocalFolder={handleOpenLocalFolder}
        onPushToLocalFolder={handlePushToLocalFolder}
        onOpenLiveChrome={handleOpenLiveChrome}
        onShareHtml={handleShareStandaloneHtml}
        language={language}
        isDark={isDark}
      />

      {/* Reset Starter Files In-App Confirmation Modal */}
      <ConfirmDialogModal
        isOpen={isResetConfirmOpen}
        title={t(language, 'resetStarterConfirmTitle')}
        description={t(language, 'resetStarterConfirmBody')}
        confirmLabel={t(language, 'resetStarterConfirmBtn')}
        cancelLabel={t(language, 'cancel')}
        variant="warning"
        onConfirm={() => {
          setIsResetConfirmOpen(false);
          handleResetProject();
        }}
        onCancel={() => setIsResetConfirmOpen(false)}
        isDark={isDark}
      />

      {/* Pull from Local Folder Diff Confirmation Modal */}
      <ConfirmDialogModal
        isOpen={Boolean(pendingPullPlan)}
        title={
          language === 'ar'
            ? 'تأكيد السحب من المجلد المحلي'
            : 'Confirm Pull from Local Folder'
        }
        description={
          language === 'ar'
            ? 'سيتم حفظ نسخة احتياطية في السجل المحلي قبل تطبيق التغييرات التالية. الملفات المخفية والمجلدات المتجاهلة وملفات .keep لن تُحذف أبداً.'
            : 'A snapshot will be saved to Local History before applying these changes. Hidden files, ignored folders, and .keep markers will never be removed.'
        }
        details={
          pendingPullPlan ? (
            <div className="space-y-2.5 max-h-64 overflow-y-auto text-[11px] font-mono">
              {(pendingPullPlan.scanStats.hitFileLimit ||
                pendingPullPlan.scanStats.hitDepthLimit ||
                pendingPullPlan.scanStats.skippedOversizedPaths.length > 0) && (
                <div
                  className={`p-2 rounded-lg border font-sans text-[11px] leading-snug ${
                    isDark
                      ? 'bg-amber-950/50 border-amber-700/60 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  {formatScanLimitWarning(pendingPullPlan.scanStats)}
                  {pendingPullPlan.scanStats.skippedOversizedPaths.length > 0 && (
                    <div className="mt-1 font-mono text-[10px] opacity-85 truncate">
                      {pendingPullPlan.scanStats.skippedOversizedPaths.slice(0, 5).join(', ')}
                    </div>
                  )}
                </div>
              )}

              {pendingPullPlan.addedFiles.length > 0 && (
                <div>
                  <div className="font-sans font-semibold text-emerald-500 mb-1">
                    {language === 'ar'
                      ? `ستُضاف (${pendingPullPlan.addedFiles.length})`
                      : `Added (${pendingPullPlan.addedFiles.length})`}
                  </div>
                  <ul className="space-y-0.5 ps-2">
                    {pendingPullPlan.addedFiles.slice(0, 30).map((f) => (
                      <li key={f.id} className="text-emerald-400 truncate">
                        + {f.path || f.name}
                      </li>
                    ))}
                    {pendingPullPlan.addedFiles.length > 30 && (
                      <li className="text-slate-400 font-sans">
                        {language === 'ar'
                          ? `... و${pendingPullPlan.addedFiles.length - 30} ملفات أخرى`
                          : `... and ${pendingPullPlan.addedFiles.length - 30} more`}
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {pendingPullPlan.changedFiles.length > 0 && (
                <div>
                  <div className="font-sans font-semibold text-amber-500 mb-1">
                    {language === 'ar'
                      ? `ستُعدّل (${pendingPullPlan.changedFiles.length})`
                      : `Changed (${pendingPullPlan.changedFiles.length})`}
                  </div>
                  <ul className="space-y-0.5 ps-2">
                    {pendingPullPlan.changedFiles.slice(0, 30).map((f) => (
                      <li key={f.id} className="text-amber-400 truncate">
                        ~ {f.path || f.name}
                      </li>
                    ))}
                    {pendingPullPlan.changedFiles.length > 30 && (
                      <li className="text-slate-400 font-sans">
                        {language === 'ar'
                          ? `... و${pendingPullPlan.changedFiles.length - 30} ملفات أخرى`
                          : `... and ${pendingPullPlan.changedFiles.length - 30} more`}
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {pendingPullPlan.removedFiles.length > 0 && (
                <div>
                  <div className="font-sans font-semibold text-rose-500 mb-1">
                    {language === 'ar'
                      ? `ستُحذف (${pendingPullPlan.removedFiles.length})`
                      : `Removed (${pendingPullPlan.removedFiles.length})`}
                  </div>
                  <ul className="space-y-0.5 ps-2">
                    {pendingPullPlan.removedFiles.slice(0, 30).map((f) => (
                      <li key={f.id} className="text-rose-400 truncate">
                        - {f.path || f.name}
                      </li>
                    ))}
                    {pendingPullPlan.removedFiles.length > 30 && (
                      <li className="text-slate-400 font-sans">
                        {language === 'ar'
                          ? `... و${pendingPullPlan.removedFiles.length - 30} ملفات أخرى`
                          : `... and ${pendingPullPlan.removedFiles.length - 30} more`}
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {pendingPullPlan.preservedSkippedFiles.length > 0 && (
                <div className={`font-sans text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {language === 'ar'
                    ? `تم الاحتفاظ بـ ${pendingPullPlan.preservedSkippedFiles.length} ملفاً محمياً (مخفية / متجاهلة / أكبر من الحد).`
                    : `Kept ${pendingPullPlan.preservedSkippedFiles.length} protected/skipped file(s) untouched.`}
                </div>
              )}
            </div>
          ) : undefined
        }
        confirmLabel={language === 'ar' ? 'تطبيق المزامنة' : 'Apply Sync'}
        cancelLabel={t(language, 'cancel')}
        variant={pendingPullPlan && pendingPullPlan.removedFiles.length > 0 ? 'danger' : 'warning'}
        onConfirm={handleConfirmPullFromLocalFolder}
        onCancel={() => setPendingPullPlan(null)}
        isDark={isDark}
      />

      {/* Optional Gemini AI Assistant Modal (only active if user explicitly enables in Settings) */}
      <AiAssistantModal
        isOpen={aiModalState.isOpen}
        onClose={() => setAiModalState((s) => ({ ...s, isOpen: false }))}
        model={settings.aiModel || 'gemini-3.5-flash-lite'}
        languageMode={activeFile?.language || 'html'}
        uiLanguage={language}
        codeContext={activeFile?.content || ''}
        initialMode={aiModalState.mode}
        initialProblem={aiModalState.problemMessage}
        onInsertAtCursor={(code) => {
          editorRef.current?.insertText(code);
          showToast(t(language, 'aiInsertCursor'));
        }}
        onReplaceDocument={(code) => {
          if (!activeFile) return;
          editorRef.current?.replaceDocument(code);
          handleContentChange(activeFile.id, code);
          showToast(t(language, 'aiReplaceSelection'));
        }}
        isDark={isDark}
      />

      {/* Upload Confirmation Modal (>5MB or Duplicate File) */}
      {uploadPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div
            className={`border rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`p-4 border-b flex items-center justify-between ${
                isDark ? 'border-slate-800' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center gap-2 text-amber-500 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>{language === 'ar' ? 'تأكيد استيراد الملف' : 'Upload Confirmation'}</span>
              </div>
              <button
                type="button"
                onClick={() => setUploadPrompt(null)}
                className={`p-1 rounded-lg ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className={`text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {language === 'ar' ? 'الملف:' : 'File:'}{' '}
                <strong className="font-mono" dir="ltr">
                  {uploadPrompt.items[uploadPrompt.currentIndex].file.name}
                </strong>
                <span className={`ms-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  ({formatBytes(uploadPrompt.items[uploadPrompt.currentIndex].file.size)})
                </span>
              </div>

              {uploadPrompt.items[uploadPrompt.currentIndex].isLarge && (
                <div
                  className={`border rounded-lg p-2.5 text-xs ${
                    isDark
                      ? 'bg-amber-950/40 border-amber-600/40 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <strong>{language === 'ar' ? 'تنبيه:' : 'Warning:'}</strong>{' '}
                  {language === 'ar'
                    ? 'حجم هذا الملف يتجاوز 5 ميجابايت وقد يؤثر على الذاكرة في الهواتف الضعيفة.'
                    : 'This file is larger than 5MB. Large binary files in IndexedDB may impact memory on low-end mobile devices.'}
                </div>
              )}

              {uploadPrompt.items[uploadPrompt.currentIndex].isDuplicate && (
                <div
                  className={`border rounded-lg p-2.5 text-xs ${
                    isDark
                      ? 'bg-sky-950/40 border-sky-600/40 text-sky-200'
                      : 'bg-sky-50 border-sky-300 text-sky-900'
                  }`}
                >
                  {language === 'ar'
                    ? 'يوجد ملف بنفس الاسم في هذا المجلد. ماذا تريد أن تفعل؟'
                    : 'A file with this name already exists in this folder. What would you like to do?'}
                </div>
              )}
            </div>

            <div
              className={`p-3 border-t flex items-center justify-end gap-2 text-xs ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => handleResolvePrompt('skip')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                {language === 'ar' ? 'تخطي' : 'Skip File'}
              </button>
              {uploadPrompt.items[uploadPrompt.currentIndex].isDuplicate ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleResolvePrompt('rename')}
                    className={`px-3 py-1.5 rounded-lg font-medium transition ${
                      isDark ? 'bg-slate-800 hover:bg-slate-700 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-900'
                    }`}
                  >
                    {language === 'ar' ? 'تسمية تلقائية' : 'Auto-Rename'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolvePrompt('overwrite')}
                    className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold shadow transition"
                  >
                    {language === 'ar' ? 'استبدال الموجود' : 'Overwrite Existing'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleResolvePrompt('overwrite')}
                  className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold shadow transition"
                >
                  {language === 'ar' ? 'متابعة الاستيراد' : 'Proceed with Upload'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
