/**
 * PocketCode - Offline Code Editor
 * Fast, touch-friendly, keyboard-friendly offline web editor for HTML, CSS, JavaScript, and React.
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Header } from './components/Header';
import { ExplorerSidebar } from './components/ExplorerSidebar';
import { FileTabs } from './components/FileTabs';
import { CodeEditor, CodeEditorHandle } from './components/CodeEditor';
import { ImageViewer } from './components/ImageViewer';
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
import type {
  AutocompleteSuggestion,
  ContextualValuesState,
} from './utils/autocompleteEngine';
import {
  Project,
  ProjectFile,
  EditorSettings,
  UILanguage,
  LearningExercise,
  LearningProgress,
  ExerciseCheckResult,
  detectLanguageFromName,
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
  isImageFile,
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
  pullFilesFromDirectory,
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
import { AiTaskMode } from './utils/aiAssistant';
import { AlertTriangle, Check, X } from 'lucide-react';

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
  const [contextualValues, setContextualValues] = useState<ContextualValuesState | null>(null);
  const [matchCount, setMatchCount] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });

  // Learning Mode Sandbox state (isolated from user's own projects)
  const [learnProgress, setLearnProgress] = useState<LearningProgress>(DEFAULT_LEARNING_PROGRESS);
  const [learnActiveExercise, setLearnActiveExercise] = useState<LearningExercise | null>(null);
  const [learnSandboxCode, setLearnSandboxCode] = useState<{ html: string; css: string; js: string } | null>(null);
  const [learnActiveFileId, setLearnActiveFileId] = useState<string>('learn-html');
  const [learnCheckResults, setLearnCheckResults] = useState<ExerciseCheckResult[] | null>(null);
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
    mode: 'command' | 'quick-open' | 'goto-line';
  }>({ isOpen: false, mode: 'command' });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isErrorFinderOpen, setIsErrorFinderOpen] = useState(false);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [aiModalState, setAiModalState] = useState<{
    isOpen: boolean;
    mode: AiTaskMode;
    problemMessage?: string;
    targetFileId?: string;
  }>({ isOpen: false, mode: 'explain' });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Pending jump coordinates after opening another file from search/problems
  const pendingJumpRef = useRef<{ fileId: string; line: number; column?: number } | null>(null);

  // Upload warning & duplicate modal state
  const [uploadPrompt, setUploadPrompt] = useState<{
    items: PendingUploadItem[];
    currentIndex: number;
  } | null>(null);

  const editorRef = useRef<CodeEditorHandle>(null);
  const saveTimeoutRef = useRef<any>(null);
  const activeProjectIdRef = useRef(activeProjectId);
  activeProjectIdRef.current = activeProjectId;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 2200);
  }, []);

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

  // 3. Persist settings & update root dark class + dir + lang attributes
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
  }, [settings, isDark, isInitialized, isRtl, language]);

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
  const displayedOpenFileIds = useMemo(
    () => (isLearningSandboxActive ? ['learn-html', 'learn-css', 'learn-js'] : openFileIds),
    [isLearningSandboxActive, openFileIds]
  );
  const displayedActiveFileId = isLearningSandboxActive ? learnActiveFileId : activeFileId;

  const activeFile = useMemo(() => {
    if (!displayedActiveFileId) return null;
    return displayedFiles.find((f) => f.id === displayedActiveFileId) || null;
  }, [displayedFiles, displayedActiveFileId]);

  // Auto-save files with configurable debounce (+ optional sync to linked disk folder)
  const triggerDebouncedSave = useCallback(
    (newFiles: ProjectFile[], changedFileId?: string) => {
      setIsSaving(true);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

      saveTimeoutRef.current = setTimeout(async () => {
        try {
          await saveFiles(newFiles);
          if (linkedDirHandleRef.current && changedFileId) {
            const changed = newFiles.find((f) => f.id === changedFileId);
            if (changed) {
              writeFileToDirectory(linkedDirHandleRef.current, changed).catch(() => {});
            }
          }
          setUnsavedFileIds(new Set());
          setIsSaving(false);
        } catch (err) {
          console.error('Auto-save error:', err);
          setIsSaving(false);
        }
      }, settings.autosaveDelay || 500);
    },
    [settings.autosaveDelay]
  );

  // Persist Learning Mode sandbox edits
  const persistLearnSandboxCode = useCallback(
    (exId: string, nextCode: { html: string; css: string; js: string }) => {
      setIsSaving(true);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

      saveTimeoutRef.current = setTimeout(async () => {
        setLearnProgress((prev) => {
          const updated: LearningProgress = {
            ...prev,
            currentExerciseId: exId,
            sandboxCodeByExercise: {
              ...prev.sandboxCodeByExercise,
              [exId]: nextCode,
            },
          };
          saveLearningProgress(updated).catch(() => {});
          if (workspaceRootHandleRef.current) {
            saveBackupJsonToDirectory(
              workspaceRootHandleRef.current,
              '.pocketcode-progress.json',
              updated
            );
          }
          return updated;
        });
        setIsSaving(false);
      }, settings.autosaveDelay || 400);
    },
    [settings.autosaveDelay]
  );

  // Content change handler (routes to Learning sandbox OR active user project)
  const handleContentChange = useCallback(
    (newContent: string) => {
      if (!activeFile) return;

      if (isLearningSandboxActive && learnActiveExercise && learnSandboxCode) {
        const key =
          activeFile.id === 'learn-html'
            ? 'html'
            : activeFile.id === 'learn-css'
            ? 'css'
            : 'js';
        const nextCode = { ...learnSandboxCode, [key]: newContent };
        setLearnSandboxCode(nextCode);
        setLearnJustCompleted(false);
        persistLearnSandboxCode(learnActiveExercise.id, nextCode);
        return;
      }

      setUnsavedFileIds((prev) => new Set(prev).add(activeFile.id));
      setFiles((prev) => {
        const updated = prev.map((f) =>
          f.id === activeFile.id
            ? { ...f, content: newContent, size: new Blob([newContent]).size, updatedAt: Date.now() }
            : f
        );
        triggerDebouncedSave(updated, activeFile.id);
        return updated;
      });
    },
    [
      activeFile,
      isLearningSandboxActive,
      learnActiveExercise,
      learnSandboxCode,
      persistLearnSandboxCode,
      triggerDebouncedSave,
    ]
  );

  // Format active document using lazy-loaded Prettier
  const formatActiveDocument = useCallback(async () => {
    if (!activeFile || activeFile.kind !== 'text') return;
    try {
      const { formatCodeWithPrettier } = await import('./utils/formatter');
      const currentText = activeFile.content || '';
      const formatted = await formatCodeWithPrettier(
        currentText,
        activeFile.language || 'html',
        settings.tabSize || 2
      );
      if (formatted !== currentText) {
        editorRef.current?.replaceDocumentContent(formatted);
        handleContentChange(formatted);
        showToast(language === 'ar' ? 'تم تنسيق الكود (Prettier)' : 'Formatted with Prettier');
      } else {
        showToast(language === 'ar' ? 'الكود منسق بالفعل' : 'Already formatted');
      }
    } catch (err) {
      console.error('Format error:', err);
      showToast(language === 'ar' ? 'تعذر التنسيق: راجع الأخطاء' : 'Format failed: check syntax errors');
    }
  }, [activeFile, settings.tabSize, handleContentChange, showToast, language]);

  // Manual save trigger (with optional Format on Save)
  const handleManualSave = useCallback(async () => {
    if (isLearningSandboxActive && learnActiveExercise && learnSandboxCode) {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      setIsSaving(true);
      const updatedProgress: LearningProgress = {
        ...learnProgress,
        currentExerciseId: learnActiveExercise.id,
        sandboxCodeByExercise: {
          ...learnProgress.sandboxCodeByExercise,
          [learnActiveExercise.id]: learnSandboxCode,
        },
      };
      setLearnProgress(updatedProgress);
      await saveLearningProgress(updatedProgress);
      setIsSaving(false);
      showToast(t(language, 'saved'));
      return;
    }

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    let nextFiles = files;

    if (settings.formatOnSave && activeFile && activeFile.kind === 'text') {
      try {
        const { formatCodeWithPrettier } = await import('./utils/formatter');
        const currentText = activeFile.content || '';
        const formatted = await formatCodeWithPrettier(
          currentText,
          activeFile.language || 'html',
          settings.tabSize || 2
        );
        if (formatted !== currentText) {
          editorRef.current?.replaceDocumentContent(formatted);
          nextFiles = files.map((f) =>
            f.id === activeFile.id
              ? { ...f, content: formatted, size: new Blob([formatted]).size, updatedAt: Date.now() }
              : f
          );
          setFiles(nextFiles);
        }
      } catch {
        // Keep saving unformatted if syntax prevents Prettier parse
      }
    }

    setIsSaving(true);
    await saveFiles(nextFiles);
    if (linkedDirHandleRef.current && activeFile) {
      const target = nextFiles.find((f) => f.id === activeFile.id);
      if (target) {
        writeFileToDirectory(linkedDirHandleRef.current, target).catch(() => {});
      }
    }
    setUnsavedFileIds(new Set());
    setIsSaving(false);
    showToast(t(language, 'saved'));
  }, [
    isLearningSandboxActive,
    learnActiveExercise,
    learnSandboxCode,
    learnProgress,
    files,
    activeFile,
    settings.formatOnSave,
    settings.tabSize,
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
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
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
  }, [handleManualSave, formatActiveDocument]);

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

      const nextProg: LearningProgress = {
        ...learnProgress,
        currentExerciseId: exercise.id,
      };
      setLearnProgress(nextProg);
      saveLearningProgress(nextProg).catch(() => {});
    },
    [learnProgress]
  );

  const handleLearnExitExercise = useCallback(() => {
    setLearnActiveExercise(null);
    setLearnSandboxCode(null);
    setLearnCheckResults(null);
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
    setLearnCheckResults(null);
    setLearnJustCompleted(false);
    const nextMap = { ...learnProgress.sandboxCodeByExercise };
    delete nextMap[learnActiveExercise.id];
    const nextProg: LearningProgress = {
      ...learnProgress,
      sandboxCodeByExercise: nextMap,
    };
    setLearnProgress(nextProg);
    await saveLearningProgress(nextProg);
    showToast(language === 'ar' ? 'تمت إعادة التمرين للوضع الابتدائي' : 'Exercise reset to starter');
  }, [learnActiveExercise, learnProgress, showToast, language]);

  const handleLearnCheckSolution = useCallback(async () => {
    if (!learnActiveExercise || !learnSandboxCode) return;
    setLearnIsChecking(true);
    try {
      const outcome = await runExerciseChecksInIframe(learnSandboxCode, learnActiveExercise);
      setLearnCheckResults(outcome.results);

      if (outcome.passed) {
        setLearnJustCompleted(true);
        const alreadyCompleted = learnProgress.completedIds.includes(learnActiveExercise.id);
        const nextCompleted = alreadyCompleted
          ? learnProgress.completedIds
          : [...learnProgress.completedIds, learnActiveExercise.id];
        const nextStars = alreadyCompleted ? learnProgress.stars : learnProgress.stars + 1;

        const nextProg: LearningProgress = {
          ...learnProgress,
          stars: nextStars,
          completedIds: nextCompleted,
          sandboxCodeByExercise: {
            ...learnProgress.sandboxCodeByExercise,
            [learnActiveExercise.id]: learnSandboxCode,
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
        showToast(language === 'ar' ? 'أحسنت! +1 نجمة ⭐' : 'Exercise Passed! +1 Star ⭐');
      } else {
        setLearnJustCompleted(false);
      }
    } finally {
      setLearnIsChecking(false);
    }
  }, [learnActiveExercise, learnSandboxCode, learnProgress, showToast, language]);

  const handleLearnNextExercise = useCallback(() => {
    if (!learnActiveExercise) return;
    const idx = LEARNING_EXERCISES.findIndex((e) => e.id === learnActiveExercise.id);
    if (idx >= 0 && idx + 1 < LEARNING_EXERCISES.length) {
      handleLearnSelectExercise(LEARNING_EXERCISES[idx + 1]);
    }
  }, [learnActiveExercise, handleLearnSelectExercise]);

  // --- Project Management ---
  const handleSelectProject = async (projectId: string) => {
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
      const indexFile = visible.find((f) => f.name === 'index.html');
      setActiveFileId(indexFile ? indexFile.id : fileIds[0] || null);
      if (indexFile) setEntryHtmlPath(indexFile.path || indexFile.name);

      const handleRec = await getFolderHandle(projectId);
      if (handleRec) {
        linkedDirHandleRef.current = handleRec.handle;
        setLinkedFolderName(handleRec.folderName);
      } else {
        linkedDirHandleRef.current = null;
        setLinkedFolderName(null);
      }

      warmImageDataUrls(projFiles);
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
      await renameProject(projectId, newName);
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, name: newName.trim(), updatedAt: Date.now() } : p))
      );
    } catch (err) {
      console.error('Error renaming project:', err);
    }
  };

  const handleDuplicateProject = async (projectId: string) => {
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
    } catch (err) {
      console.error('Error duplicating project:', err);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (projects.length <= 1) return;
    try {
      await deleteProject(projectId);
      await clearFolderHandle(projectId);
      const remaining = projects.filter((p) => p.id !== projectId);
      setProjects(remaining);
      const nextProj = remaining[0];
      await handleSelectProject(nextProj.id);
    } catch (err) {
      console.error('Error deleting project:', err);
    }
  };

  const handleExportProjectZip = async () => {
    try {
      const { exportProjectToZip } = await import('./utils/zipEngine');
      const zipBlob = await exportProjectToZip(displayedFiles);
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
  };

  const handleResetProject = async () => {
    if (!activeProjectId) return;
    setLearnActiveExercise(null);
    setLearnSandboxCode(null);
    try {
      const starterFiles = await resetProjectFiles(activeProjectId);
      setFiles(starterFiles);
      const fileIds = starterFiles.map((f) => f.id);
      setOpenFileIds(fileIds);
      setActiveFileId(fileIds[0] || null);
      setUnsavedFileIds(new Set());
      setEntryHtmlPath('index.html');
      if (linkedDirHandleRef.current) {
        syncAllFilesToDirectory(linkedDirHandleRef.current, starterFiles).catch(() => {});
      }
      showToast(language === 'ar' ? 'تمت استعادة ملفات البداية' : 'Starter files restored');
    } catch (err) {
      console.error('Reset project failed:', err);
    }
  };

  // --- 2-Way Local Folder Sync Actions ---
  const handleOpenLocalFolder = async () => {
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

  const handlePullFromLocalFolder = async () => {
    if (!linkedDirHandleRef.current || !activeProjectId) return;
    try {
      const diskFiles = await pullFilesFromDirectory(linkedDirHandleRef.current, activeProjectId);
      // Clear current IDB files for this project and save diskFiles cleanly
      const oldIds = files.map((f) => f.id);
      for (const id of oldIds) {
        await deleteFile(id);
      }
      await saveFiles(diskFiles);
      setFiles(diskFiles);
      const visible = diskFiles.filter((f) => f.name !== '.keep');
      const nextIds = visible.map((f) => f.id);
      setOpenFileIds(nextIds);
      const indexHtml = visible.find((f) => f.name.toLowerCase() === 'index.html');
      setActiveFileId(indexHtml ? indexHtml.id : nextIds[0] || null);
      warmImageDataUrls(diskFiles);
      showToast(language === 'ar' ? 'تمت المزامنة من القرص' : 'Synced from disk folder');
    } catch (err) {
      console.error('Pull from folder error:', err);
      showToast(language === 'ar' ? 'يرجى منح صلاحية القراءة للمجلد' : 'Folder permission denied');
    }
  };

  const handlePushToLocalFolder = async () => {
    if (!linkedDirHandleRef.current) return;
    try {
      const count = await syncAllFilesToDirectory(linkedDirHandleRef.current, files);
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
    const targetProjectId = isLearningSandboxActive && learnActiveExercise
      ? `sandbox-${learnActiveExercise.id}`
      : activeProjectId;
    if (isLearningSandboxActive) {
      // Save sandbox virtual files temporarily under sandbox projectId so SW serves them cleanly too!
      await saveFiles(displayedFiles).catch(() => {});
    }
    const res = await openLiveProjectInBrowser({
      projectId: targetProjectId,
      files: displayedFiles,
      entryHtmlPath,
    });
    if (res.mode === 'live-sw') {
      showToast(
        language === 'ar'
          ? 'تم الفتح! أعد تحميل Chrome لتحديث التغييرات'
          : 'Opened live URL! Refresh Chrome after edits'
      );
    }
  }, [isLearningSandboxActive, learnActiveExercise, activeProjectId, displayedFiles, entryHtmlPath, showToast, language]);

  const handleShareStandaloneHtml = useCallback(async () => {
    const result = await shareOrDownloadStandaloneHtml({
      files: displayedFiles,
      entryHtmlPath,
      projectName: isLearningSandboxActive && learnActiveExercise ? learnActiveExercise.title : activeProject.name,
    });
    if (result === 'downloaded') {
      showToast(language === 'ar' ? 'تم تنزيل ملف HTML' : 'Downloaded standalone HTML');
    }
  }, [displayedFiles, entryHtmlPath, isLearningSandboxActive, learnActiveExercise, activeProject.name, showToast, language]);

  // --- File & Folder Operations ---
  const handleCreateFile = async (
    targetPath: string,
    kind: 'text' | 'image',
    initialContent?: string,
    blob?: Blob
  ) => {
    const cleanPath = normalizePath(targetPath);
    const baseName = getBaseName(cleanPath);

    const defaultContent =
      initialContent !== undefined
        ? initialContent
        : baseName.endsWith('.html')
        ? '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <title>New Document</title>\n</head>\n<body>\n  \n</body>\n</html>'
        : baseName.endsWith('.css')
        ? '/* Stylesheet */\n'
        : baseName.endsWith('.json')
        ? '{\n  \n}'
        : '// JavaScript\n';

    const newFile: ProjectFile = {
      id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: activeProjectId,
      path: cleanPath,
      name: baseName,
      kind,
      content: kind === 'text' ? defaultContent : undefined,
      blob: kind === 'image' ? blob : undefined,
      size: kind === 'image' && blob ? blob.size : defaultContent.length,
      updatedAt: Date.now(),
      language: detectLanguageFromName(baseName),
    };

    const nextFiles = [...files, newFile];
    setFiles(nextFiles);
    await saveFile(newFile);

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
    const oldFile = files.find((f) => f.id === fileId);
    const cleanPath = normalizePath(newPath);
    const baseName = getBaseName(cleanPath);

    setFiles((prev) =>
      prev.map((f) => {
        if (f.id === fileId) {
          const updated: ProjectFile = {
            ...f,
            path: cleanPath,
            name: baseName,
            language: detectLanguageFromName(baseName),
            updatedAt: Date.now(),
          };
          saveFile(updated);
          if (linkedDirHandleRef.current) {
            if (oldFile) {
              deletePathFromDirectory(linkedDirHandleRef.current, oldFile.path || oldFile.name).catch(() => {});
            }
            writeFileToDirectory(linkedDirHandleRef.current, updated).catch(() => {});
          }
          return updated;
        }
        return f;
      })
    );
  };

  const handleDeleteFile = async (fileId: string) => {
    const target = files.find((f) => f.id === fileId);
    await deleteFile(fileId);
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    setOpenFileIds((prev) => prev.filter((id) => id !== fileId));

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

    setFiles((prev) => prev.filter((f) => !deletedSet.has(f.id)));
    const nextOpen = openFileIds.filter((id) => !deletedSet.has(id));
    setOpenFileIds(nextOpen);
    if (activeFileId && deletedSet.has(activeFileId)) {
      setActiveFileId(nextOpen[0] || null);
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

    if (linkedDirHandleRef.current) {
      deletePathFromDirectory(linkedDirHandleRef.current, oldFolderPath).catch(() => {});
      syncAllFilesToDirectory(linkedDirHandleRef.current, updatedFiles).catch(() => {});
    }
    showToast(language === 'ar' ? 'تم تغيير اسم المجلد' : 'Folder renamed');
  };

  const handleDuplicateFile = async (fileId: string) => {
    const original = files.find((f) => f.id === fileId);
    if (!original) return;

    const ext = original.name.includes('.') ? `.${original.name.split('.').pop()}` : '';
    const nameWithoutExt = original.name.replace(new RegExp(`${ext}$`), '');
    const newName = `${nameWithoutExt}-copy${ext}`;
    const parentFolder = getParentPath(original.path || original.name);
    const newPath = parentFolder ? `${parentFolder}/${newName}` : newName;

    const duplicated: ProjectFile = {
      ...original,
      id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      path: newPath,
      name: newName,
      updatedAt: Date.now(),
    };

    setFiles((prev) => [...prev, duplicated]);
    await saveFile(duplicated);
    if (linkedDirHandleRef.current) {
      writeFileToDirectory(linkedDirHandleRef.current, duplicated).catch(() => {});
    }
    setOpenFileIds((prev) => [...prev, duplicated.id]);
    setActiveFileId(duplicated.id);
  };

  const handleMoveFile = async (fileId: string, targetFolderPath: string) => {
    const targetFile = files.find((f) => f.id === fileId);
    if (!targetFile) return;

    const newPath = targetFolderPath ? `${targetFolderPath}/${targetFile.name}` : targetFile.name;
    const clean = normalizePath(newPath);

    const updated: ProjectFile = {
      ...targetFile,
      path: clean,
      updatedAt: Date.now(),
    };

    setFiles((prev) => prev.map((f) => (f.id === fileId ? updated : f)));
    await saveFile(updated);
    if (linkedDirHandleRef.current) {
      deletePathFromDirectory(linkedDirHandleRef.current, targetFile.path || targetFile.name).catch(() => {});
      writeFileToDirectory(linkedDirHandleRef.current, updated).catch(() => {});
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
    const isImage = isImageFile(item.file.name);
    let finalPath = item.targetPath;

    if (resolution === 'rename' && item.isDuplicate) {
      const ext = item.file.name.includes('.') ? `.${item.file.name.split('.').pop()}` : '';
      const base = item.file.name.replace(new RegExp(`${ext}$`), '');
      const parent = getParentPath(item.targetPath);
      let count = 1;
      let candidate = parent ? `${parent}/${base}-${count}${ext}` : `${base}-${count}${ext}`;
      while (files.some((f) => normalizePath(f.path || f.name) === candidate)) {
        count++;
        candidate = parent ? `${parent}/${base}-${count}${ext}` : `${base}-${count}${ext}`;
      }
      finalPath = candidate;
    }

    const baseName = getBaseName(finalPath);

    if (isImage) {
      const newFile: ProjectFile = {
        id:
          item.existingFileId && resolution === 'overwrite'
            ? item.existingFileId
            : `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: activeProjectId,
        path: finalPath,
        name: baseName,
        kind: 'image',
        blob: item.file,
        mime: item.file.type || 'image/png',
        size: item.file.size,
        updatedAt: Date.now(),
      };

      setFiles((prev) => {
        const remaining = prev.filter((f) => f.id !== newFile.id);
        const next = [...remaining, newFile];
        warmImageDataUrls(next);
        return next;
      });
      await saveFile(newFile);
      if (linkedDirHandleRef.current) {
        writeFileToDirectory(linkedDirHandleRef.current, newFile).catch(() => {});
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
  const handleSelectTab = (id: string) => {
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
    const nextOpen = openFileIds.filter((tabId) => tabId !== id);
    setOpenFileIds(nextOpen);
    if (activeFileId === id) {
      setActiveFileId(nextOpen[nextOpen.length - 1] || null);
    }
  };

  const handleCloseOtherTabs = (id: string) => {
    if (isLearningSandboxActive) return;
    setOpenFileIds([id]);
    setActiveFileId(id);
  };

  const handleCloseAllTabs = () => {
    if (isLearningSandboxActive) return;
    setOpenFileIds([]);
    setActiveFileId(null);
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

  // Cross-file replace handlers
  const handleReplaceInFile = async (fileId: string, nextContent: string) => {
    if (fileId === displayedActiveFileId) {
      editorRef.current?.replaceDocumentContent(nextContent);
      handleContentChange(nextContent);
      return;
    }
    if (isLearningSandboxActive) return;
    setFiles((prev) => {
      const updated = prev.map((f) =>
        f.id === fileId
          ? { ...f, content: nextContent, size: new Blob([nextContent]).size, updatedAt: Date.now() }
          : f
      );
      triggerDebouncedSave(updated, fileId);
      return updated;
    });
  };

  const handleReplaceAllAcrossProject = async (updates: Array<{ fileId: string; content: string }>) => {
    const updateMap = new Map(updates.map((u) => [u.fileId, u.content]));
    if (displayedActiveFileId && updateMap.has(displayedActiveFileId)) {
      editorRef.current?.replaceDocumentContent(updateMap.get(displayedActiveFileId)!);
    }
    if (isLearningSandboxActive) return;
    setFiles((prev) => {
      const next = prev.map((f) => {
        const nextText = updateMap.get(f.id);
        if (nextText !== undefined) {
          return { ...f, content: nextText, size: new Blob([nextText]).size, updatedAt: Date.now() };
        }
        return f;
      });
      triggerDebouncedSave(next);
      return next;
    });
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
        id: 'cmd-search-project',
        label: t(language, 'searchProject'),
        category: 'Search',
        shortcut: 'Ctrl+Shift+F',
        action: () => setIsProjectSearchOpen(true),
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
      settings.aiEnabled,
      handleOpenLiveChrome,
      fsSupported,
      handleManualSave,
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
        onOpenProjectSearch={() => setIsProjectSearchOpen(true)}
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
        aiEnabled={settings.aiEnabled}
        onOpenAiAssistant={() => setAiModalState({ isOpen: true, mode: 'explain' })}
      />

      {/* Top Unified Controls, PWA Status & Extended Value Suggestions Bar */}
      <QuickAccessoryBar
        showBar={settings.showAccessoryBar}
        hasEditableFile={Boolean(activeFile && (activeFile.kind !== 'image' || isCurrentFileSvgCode))}
        isCollapsed={accessoryCollapsed}
        onToggleCollapse={() => setAccessoryCollapsed((v) => !v)}
        onInsertText={handleInsertText}
        onApplyContextualValue={(suggestion: AutocompleteSuggestion, replaceLength: number) =>
          editorRef.current?.applyContextualValue(suggestion, replaceLength)
        }
        contextualValues={contextualValues}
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
            language={language}
            isDark={isDark}
          />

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
              ) : (
                <CodeEditor
                  key={activeFile.id + (learnActiveExercise ? `-${learnActiveExercise.id}` : '')}
                  ref={editorRef}
                  file={activeFile}
                  allFiles={displayedFiles}
                  onChangeContent={handleContentChange}
                  onContextualValuesChange={setContextualValues}
                  effectiveTheme={effectiveTheme}
                  settings={settings}
                />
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
          {toastMessage && (
            <div className="absolute top-12 end-4 z-40 bg-emerald-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-lg flex items-center gap-1.5 animate-in fade-in">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{toastMessage}</span>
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
        onSelectFile={handleSelectTab}
        onGoToLine={(line) => editorRef.current?.goToLine(line)}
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
        isDark={isDark}
      />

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
          aiEnabled={settings.aiEnabled}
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

      {/* Optional Gemini AI Assistant Modal (only active if user explicitly enables in Settings) */}
      <AiAssistantModal
        isOpen={aiModalState.isOpen}
        onClose={() => setAiModalState((s) => ({ ...s, isOpen: false }))}
        apiKey={settings.aiApiKey || ''}
        model={settings.aiModel || 'gemini-4-hydrogen'}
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
          editorRef.current?.replaceDocumentContent(code);
          handleContentChange(code);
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
