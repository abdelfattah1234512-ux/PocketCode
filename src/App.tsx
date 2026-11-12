/**
 * PocketCode - Offline Code Editor
 * Fast, touch-friendly, keyboard-friendly offline web editor for HTML, CSS, JavaScript, and React.
 * Multi-cursor support, Word Wrap toggle, VS Code-style Explorer sidebar, Image viewer & live rewriting.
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
import { ErrorFinderModal } from './components/ErrorFinderModal';
import { ImportExportModal } from './components/ImportExportModal';
import { Project, ProjectFile, EditorSettings, detectLanguageFromName, formatBytes } from './types/editor';
import {
  initializeStorage,
  getProjects,
  createProject,
  duplicateProject,
  renameProject,
  deleteProject,
  getFilesForProject,
  saveFile,
  saveFiles,
  deleteFile,
  saveSettings,
  DEFAULT_SETTINGS,
} from './utils/db';
import {
  normalizePath,
  getBaseName,
  getParentPath,
  isImageFile,
} from './utils/pathUtils';
import { exportProjectToZip, importProjectFromZip } from './utils/zipEngine';
import { warmImageDataUrls } from './utils/previewRewriter';
import { AutocompleteSuggestion } from './utils/autocompleteEngine';
import { validateCode, ValidationResult } from './utils/codeValidator';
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

  // SVG Edit as code toggle override
  const [svgCodeModeIds, setSvgCodeModeIds] = useState<Set<string>>(new Set());

  // UI Panels
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [showExplorer, setShowExplorer] = useState(true);
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [matchCount, setMatchCount] = useState<{ current: number; total: number }>({ current: 0, total: 0 });

  // Modals
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isErrorFinderOpen, setIsErrorFinderOpen] = useState(false);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Upload warning & duplicate modal state
  const [uploadPrompt, setUploadPrompt] = useState<{
    items: PendingUploadItem[];
    currentIndex: number;
  } | null>(null);

  const editorRef = useRef<CodeEditorHandle>(null);
  const saveTimeoutRef = useRef<any>(null);

  // 1. Initialize IndexedDB & load projects/files on startup
  useEffect(() => {
    async function init() {
      try {
        const data = await initializeStorage();
        setProjects(data.projects);
        setActiveProjectId(data.activeProjectId);
        setFiles(data.files);
        setSettings(data.settings);

        // Open existing files in tabs
        const fileIds = data.files.map((f) => f.id);
        setOpenFileIds(fileIds);
        const indexHtml = data.files.find((f) => f.name === 'index.html');
        setActiveFileId(indexHtml ? indexHtml.id : fileIds[0] || null);
        setIsInitialized(true);

        // Warm up image cache in background
        warmImageDataUrls(data.files);
      } catch (err) {
        console.error('Initialization error:', err);
      }
    }
    init();
  }, []);

  // 2. Connectivity listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 3. Persist settings
  useEffect(() => {
    if (!isInitialized) return;
    saveSettings(settings);
    if (settings.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings, isInitialized]);

  // Active project object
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

  // Active file object
  const activeFile = useMemo(() => {
    if (!activeFileId) return null;
    return files.find((f) => f.id === activeFileId) || null;
  }, [files, activeFileId]);

  // Auto-save files with debounce
  const triggerDebouncedSave = useCallback(
    (newFiles: ProjectFile[]) => {
      setIsSaving(true);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

      saveTimeoutRef.current = setTimeout(async () => {
        try {
          await saveFiles(newFiles);
          setUnsavedFileIds(new Set());
          setIsSaving(false);
        } catch (err) {
          console.error('Auto-save error:', err);
          setIsSaving(false);
        }
      }, 500);
    },
    []
  );

  // Content change handler
  const handleContentChange = useCallback(
    (newContent: string) => {
      if (!activeFile) return;

      setUnsavedFileIds((prev) => new Set(prev).add(activeFile.id));
      setFiles((prev) => {
        const updated = prev.map((f) =>
          f.id === activeFile.id
            ? { ...f, content: newContent, size: new Blob([newContent]).size, updatedAt: Date.now() }
            : f
        );
        triggerDebouncedSave(updated);
        return updated;
      });
    },
    [activeFile, triggerDebouncedSave]
  );

  // Manual save trigger
  const handleManualSave = async () => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    setIsSaving(true);
    await saveFiles(files);
    setUnsavedFileIds(new Set());
    setIsSaving(false);
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 1500);
  };

  // --- Project Management ---
  const handleSelectProject = async (projectId: string) => {
    if (projectId === activeProjectId) return;
    try {
      const projFiles = await getFilesForProject(projectId);
      setActiveProjectId(projectId);
      localStorage.setItem('pocketcode_active_project_id', projectId);
      setFiles(projFiles);
      const fileIds = projFiles.map((f) => f.id);
      setOpenFileIds(fileIds);
      const indexFile = projFiles.find((f) => f.name === 'index.html');
      setActiveFileId(indexFile ? indexFile.id : fileIds[0] || null);
      warmImageDataUrls(projFiles);
    } catch (err) {
      console.error('Error switching project:', err);
    }
  };

  const handleCreateProject = async (name: string) => {
    try {
      const res = await createProject(name);
      setProjects((prev) => [res.project, ...prev]);
      setActiveProjectId(res.project.id);
      localStorage.setItem('pocketcode_active_project_id', res.project.id);
      setFiles(res.files);
      const fileIds = res.files.map((f) => f.id);
      setOpenFileIds(fileIds);
      setActiveFileId(fileIds[0] || null);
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
    try {
      const res = await duplicateProject(projectId);
      setProjects((prev) => [res.project, ...prev]);
      setActiveProjectId(res.project.id);
      localStorage.setItem('pocketcode_active_project_id', res.project.id);
      setFiles(res.files);
      const fileIds = res.files.map((f) => f.id);
      setOpenFileIds(fileIds);
      setActiveFileId(fileIds[0] || null);
    } catch (err) {
      console.error('Error duplicating project:', err);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (projects.length <= 1) return;
    try {
      await deleteProject(projectId);
      const remaining = projects.filter((p) => p.id !== projectId);
      setProjects(remaining);
      const nextProj = remaining[0];
      await handleSelectProject(nextProj.id);
    } catch (err) {
      console.error('Error deleting project:', err);
    }
  };

  // Export Project to ZIP using fflate
  const handleExportProjectZip = async () => {
    try {
      const zipBlob = await exportProjectToZip(files);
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

    // Open in tabs if not a directory .keep marker
    if (baseName !== '.keep') {
      if (!openFileIds.includes(newFile.id)) {
        setOpenFileIds((prev) => [...prev, newFile.id]);
      }
      setActiveFileId(newFile.id);
    }
  };

  const handleRenameFile = async (fileId: string, newPath: string) => {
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
          return updated;
        }
        return f;
      })
    );
  };

  const handleDeleteFile = async (fileId: string) => {
    await deleteFile(fileId);
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    setOpenFileIds((prev) => prev.filter((id) => id !== fileId));

    if (activeFileId === fileId) {
      const remainingOpen = openFileIds.filter((id) => id !== fileId);
      setActiveFileId(remainingOpen[0] || null);
    }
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
  };

  // --- Upload Files with >5MB check and Duplicate prompt ---
  const handleUploadFiles = async (fileList: FileList, targetFolder = '') => {
    const pendingItems: PendingUploadItem[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (file.name.startsWith('.')) continue;

      const path = targetFolder ? `${targetFolder}/${file.name}` : file.name;
      const cleanPath = normalizePath(path);
      const isLarge = file.size > 5 * 1024 * 1024; // > 5MB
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

    // Check if any file needs confirmation (>5MB or duplicate)
    const needsPrompt = pendingItems.some((item) => item.isLarge || item.isDuplicate);

    if (needsPrompt) {
      setUploadPrompt({
        items: pendingItems,
        currentIndex: 0,
      });
    } else {
      // Process all directly
      for (const item of pendingItems) {
        await processSingleUpload(item, 'overwrite');
      }
    }
  };

  // Execute single file upload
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
      // NEVER read as text! Keep as Blob!
      const newFile: ProjectFile = {
        id: item.existingFileId && resolution === 'overwrite'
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

      setOpenFileIds((prev) => (prev.includes(newFile.id) ? prev : [...prev, newFile.id]));
      setActiveFileId(newFile.id);
    } else {
      // Text file
      const text = await item.file.text();
      const newFile: ProjectFile = {
        id: item.existingFileId && resolution === 'overwrite'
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
    setActiveFileId(id);
    if (!openFileIds.includes(id)) {
      setOpenFileIds((prev) => [...prev, id]);
    }
  };

  const handleCloseTab = (id: string) => {
    const nextOpen = openFileIds.filter((tabId) => tabId !== id);
    setOpenFileIds(nextOpen);
    if (activeFileId === id) {
      setActiveFileId(nextOpen[nextOpen.length - 1] || null);
    }
  };

  const handleCloseOtherTabs = (id: string) => {
    setOpenFileIds([id]);
    setActiveFileId(id);
  };

  const handleCloseAllTabs = () => {
    setOpenFileIds([]);
    setActiveFileId(null);
  };

  // Code validation
  const validationResult: ValidationResult = useMemo(() => {
    if (!activeFile || activeFile.kind !== 'text' || !activeFile.content) {
      return { isValid: true, errors: [] };
    }
    return validateCode(activeFile.content, activeFile.language || 'html');
  }, [activeFile]);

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
  const handleFindNext = (query: string, matchCase: boolean) => {
    if (editorRef.current) {
      const res = editorRef.current.findNext(query, matchCase);
      setMatchCount(res);
    }
  };

  const handleFindPrev = (query: string, matchCase: boolean) => {
    if (editorRef.current) {
      const res = editorRef.current.findPrev(query, matchCase);
      setMatchCount(res);
    }
  };

  const handleReplace = (query: string, replacement: string, matchCase: boolean) => {
    editorRef.current?.replaceCurrent(query, replacement, matchCase);
  };

  const handleReplaceAll = (query: string, replacement: string, matchCase: boolean) => {
    editorRef.current?.replaceAll(query, replacement, matchCase);
  };

  const handleToggleWordWrap = () => {
    setSettings((s) => ({ ...s, wordWrap: !s.wordWrap }));
  };

  const isDark = settings.theme === 'dark';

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
      className={`fixed inset-0 flex flex-col overflow-hidden select-none ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* App Header with Brand, Explorer Toggle, Shortcuts Strip, and Overflow Menu */}
      <Header
        onToggleExplorer={() => setShowExplorer(!showExplorer)}
        showExplorer={showExplorer}
        onOpenPreview={() => setIsPreviewOpen(true)}
        onToggleFind={() => setIsFindOpen(!isFindOpen)}
        isFindOpen={isFindOpen}
        theme={settings.theme}
        onToggleTheme={() =>
          setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
        }
        fontSize={settings.fontSize}
        onChangeFontSize={(delta) =>
          setSettings((s) => ({ ...s, fontSize: Math.min(22, Math.max(12, s.fontSize + delta)) }))
        }
        onOpenGuide={() => setIsGuideOpen(true)}
        onExportProject={handleExportProjectZip}
        onResetProject={() => {}}
        isOnline={isOnline}
        errorCount={validationResult.errors.length}
        onOpenErrorFinder={() => setIsErrorFinderOpen(true)}
        wordWrap={settings.wordWrap}
        onToggleWordWrap={handleToggleWordWrap}
        onInsertText={handleInsertText}
        onTab={handleTab}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleComment={handleToggleComment}
        onIndent={handleIndent}
        onOutdent={handleOutdent}
        showLivePreview={showLivePreview}
        onToggleLivePreview={() => setShowLivePreview(!showLivePreview)}
        showLeftSuggestions={false}
        onToggleLeftSuggestions={() => {}}
        onOpenImportExport={() => setIsImportExportOpen(true)}
      />

      {/* Main 3-Section Workspace Area */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left: VS Code-Style Explorer Sidebar */}
        <ExplorerSidebar
          isOpen={showExplorer}
          onClose={() => setShowExplorer(false)}
          projects={projects}
          activeProject={activeProject}
          onSelectProject={handleSelectProject}
          onCreateProject={handleCreateProject}
          onRenameProject={handleRenameProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onExportProjectZip={handleExportProjectZip}
          files={files}
          activeFileId={activeFileId}
          onSelectFile={handleSelectTab}
          onCreateFile={handleCreateFile}
          onRenameFile={handleRenameFile}
          onDeleteFile={handleDeleteFile}
          onDuplicateFile={handleDuplicateFile}
          onMoveFile={handleMoveFile}
          onUploadFiles={handleUploadFiles}
          width={settings.explorerWidth || 230}
          onWidthChange={(w) => setSettings((s) => ({ ...s, explorerWidth: w }))}
          suggestions={suggestions}
          onSelectSuggestion={(s) => editorRef.current?.insertSuggestion(s)}
          activeLanguage={activeFile?.language || 'html'}
          isDark={isDark}
        />

        {/* Center: File Tabs & CodeEditor / ImageViewer */}
        <main className="flex-1 min-w-0 relative flex flex-col overflow-hidden">
          {/* File Tabs Bar */}
          <FileTabs
            files={files}
            openFileIds={openFileIds}
            activeFileId={activeFileId}
            unsavedFileIds={unsavedFileIds}
            isSaving={isSaving}
            onSelectFile={handleSelectTab}
            onCloseTab={handleCloseTab}
            onCloseOtherTabs={handleCloseOtherTabs}
            onCloseAllTabs={handleCloseAllTabs}
            isDark={isDark}
          />

          {/* Floating Find & Replace */}
          <FindReplaceModal
            isOpen={isFindOpen}
            onClose={() => setIsFindOpen(false)}
            onFindNext={handleFindNext}
            onFindPrev={handleFindPrev}
            onReplace={handleReplace}
            onReplaceAll={handleReplaceAll}
            matchCount={matchCount}
          />

          {/* Editor Canvas or Image Viewer */}
          <div className="flex-1 relative flex flex-col overflow-hidden">
            {activeFile ? (
              activeFile.kind === 'image' && !isCurrentFileSvgCode ? (
                <ImageViewer
                  file={activeFile}
                  allFiles={files}
                  onDeleteFile={handleDeleteFile}
                  onEditAsCode={handleEditSvgAsCode}
                  onClose={() => handleCloseTab(activeFile.id)}
                />
              ) : (
                <CodeEditor
                  key={activeFile.id}
                  ref={editorRef}
                  file={activeFile}
                  onChangeContent={handleContentChange}
                  onSuggestionsChange={setSuggestions}
                  theme={settings.theme}
                  fontSize={settings.fontSize}
                  wordWrap={settings.wordWrap}
                />
              )
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-slate-500 text-xs">
                <p>No file is currently open</p>
                <p className="mt-1 text-slate-600">Select a file from the explorer on the left to edit</p>
              </div>
            )}
          </div>

          {/* Saved Toast */}
          {saveToast && (
            <div className="absolute top-12 right-4 z-40 bg-emerald-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-lg flex items-center gap-1.5 animate-in fade-in">
              <Check className="w-3.5 h-3.5" />
              Saved
            </div>
          )}
        </main>

        {/* Right: Live Sandbox Preview Panel with Data URL image rewriter */}
        {showLivePreview && (
          <LivePreviewPanel
            files={files}
            onOpenFullPreview={() => setIsPreviewOpen(true)}
            onClose={() => setShowLivePreview(false)}
            isDark={isDark}
          />
        )}
      </div>

      {/* Fullscreen Sandbox Preview Modal */}
      <PreviewDrawer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        files={files}
      />

      {/* Offline & PWA Installation Guide Modal */}
      <OfflineGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />

      {/* Error Finder Modal */}
      {activeFile && (
        <ErrorFinderModal
          isOpen={isErrorFinderOpen}
          onClose={() => setIsErrorFinderOpen(false)}
          fileName={activeFile.name}
          errors={validationResult.errors}
          onGoToLine={(line) => editorRef.current?.goToLine(line)}
          onRecheck={() => {}}
          isDark={isDark}
        />
      )}

      {/* Import / Export Project Modal */}
      <ImportExportModal
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        files={files}
        activeFile={activeFile || files[0]}
        onImportFiles={(imported) => {
          for (const item of imported) {
            handleCreateFile(item.name, 'text', item.content);
          }
        }}
        isDark={isDark}
      />

      {/* Upload Confirmation Modal (>5MB or Duplicate File) */}
      {uploadPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>Upload Confirmation</span>
              </div>
              <button
                onClick={() => setUploadPrompt(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="text-xs text-slate-300">
                File: <strong className="text-white font-mono">{uploadPrompt.items[uploadPrompt.currentIndex].file.name}</strong>
                <span className="ml-2 text-slate-400">
                  ({formatBytes(uploadPrompt.items[uploadPrompt.currentIndex].file.size)})
                </span>
              </div>

              {uploadPrompt.items[uploadPrompt.currentIndex].isLarge && (
                <div className="bg-amber-950/40 border border-amber-600/40 rounded-lg p-2.5 text-xs text-amber-200">
                  <strong>Warning:</strong> This file is larger than 5MB. Large binary files in IndexedDB may impact memory on low-end mobile devices.
                </div>
              )}

              {uploadPrompt.items[uploadPrompt.currentIndex].isDuplicate && (
                <div className="bg-sky-950/40 border border-sky-600/40 rounded-lg p-2.5 text-xs text-sky-200">
                  A file with this name already exists in this folder. What would you like to do?
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2 text-xs">
              <button
                onClick={() => handleResolvePrompt('skip')}
                className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                Skip File
              </button>
              {uploadPrompt.items[uploadPrompt.currentIndex].isDuplicate ? (
                <>
                  <button
                    onClick={() => handleResolvePrompt('rename')}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium transition"
                  >
                    Auto-Rename
                  </button>
                  <button
                    onClick={() => handleResolvePrompt('overwrite')}
                    className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold shadow transition"
                  >
                    Overwrite Existing
                  </button>
                </>
              ) : (
                <button
                  onClick={() => handleResolvePrompt('overwrite')}
                  className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold shadow transition"
                >
                  Proceed with Upload
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
