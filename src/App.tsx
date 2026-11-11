/**
 * PocketCode - Mobile & Tablet Offline Code Editor
 * Fast, clean code editor with 3-column tablet view:
 * [ Left: Autocomplete Suggestions ] | [ Center: Code Editor ] | [ Right: Live Preview ]
 * Top Navbar with quick shortcut keys strip (Undo, Redo, Tab, symbols)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { FileTabs } from './components/FileTabs';
import { CodeEditor, CodeEditorHandle } from './components/CodeEditor';
import { LeftSuggestionsPanel } from './components/LeftSuggestionsPanel';
import { LivePreviewPanel } from './components/LivePreviewPanel';
import { PreviewDrawer } from './components/PreviewDrawer';
import { FindReplaceModal } from './components/FindReplaceModal';
import { OfflineGuideModal } from './components/OfflineGuideModal';
import { ErrorFinderModal } from './components/ErrorFinderModal';
import { ImportExportModal } from './components/ImportExportModal';
import { ProjectFile, detectLanguageFromName } from './types/editor';
import {
  loadFilesFromStorage,
  saveFilesToStorage,
  loadActiveFileId,
  saveActiveFileId,
  loadSettingsFromStorage,
  saveSettingsToStorage,
  INITIAL_FILES,
} from './utils/storage';
import { AutocompleteSuggestion } from './utils/autocompleteEngine';
import { validateCode, ValidationResult } from './utils/codeValidator';
import { Check } from 'lucide-react';

export default function App() {
  const [files, setFiles] = useState<ProjectFile[]>(loadFilesFromStorage);
  const [activeFileId, setActiveFileId] = useState<string>(loadActiveFileId);
  const [settings, setSettings] = useState(loadSettingsFromStorage);
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [showLeftSuggestions, setShowLeftSuggestions] = useState(true);
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isErrorFinderOpen, setIsErrorFinderOpen] = useState(false);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const [matchCount, setMatchCount] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const editorRef = useRef<CodeEditorHandle>(null);

  // Connectivity listener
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

  // Save active file id whenever it changes
  useEffect(() => {
    saveActiveFileId(activeFileId);
  }, [activeFileId]);

  // Persist settings whenever changed
  useEffect(() => {
    saveSettingsToStorage(settings);
    if (settings.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings]);

  // Auto-save files to local storage with debouncing
  useEffect(() => {
    const timer = setTimeout(() => {
      saveFilesToStorage(files);
    }, 600);
    return () => clearTimeout(timer);
  }, [files]);

  // Find active file
  const activeFile = files.find((f) => f.id === activeFileId) || files[0];

  // Content change handler
  const handleContentChange = useCallback((newContent: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === activeFile.id ? { ...f, content: newContent, updatedAt: Date.now() } : f
      )
    );
  }, [activeFile.id]);

  // Manual save
  const handleManualSave = () => {
    saveFilesToStorage(files);
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 1500);
  };

  // File management
  const handleNewFile = (name: string) => {
    const newFile: ProjectFile = {
      id: `f-${Date.now()}`,
      name,
      language: detectLanguageFromName(name),
      content: name.endsWith('.html')
        ? '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <title>New Page</title>\n</head>\n<body>\n  \n</body>\n</html>'
        : name.endsWith('.css')
        ? '/* Stylesheet */\n'
        : '// JavaScript code\n',
      updatedAt: Date.now(),
    };
    const updated = [...files, newFile];
    setFiles(updated);
    setActiveFileId(newFile.id);
    saveFilesToStorage(updated);
  };

  const handleRenameFile = (id: string, newName: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, name: newName, language: detectLanguageFromName(newName) } : f
      )
    );
  };

  const handleDeleteFile = (id: string) => {
    if (files.length <= 1) return;
    const remaining = files.filter((f) => f.id !== id);
    setFiles(remaining);
    saveFilesToStorage(remaining);
    if (activeFileId === id) {
      setActiveFileId(remaining[0].id);
    }
  };

  const handleResetProject = () => {
    setFiles(INITIAL_FILES);
    setActiveFileId('f-html');
    saveFilesToStorage(INITIAL_FILES);
  };

  const handleExportProject = () => {
    setIsImportExportOpen(true);
  };

  const handleImportFiles = (imported: { name: string; content: string }[]) => {
    if (imported.length === 0) return;

    setFiles((prev) => {
      const existingMap = new Map(prev.map((f) => [f.name.toLowerCase(), f]));
      const nextFiles = [...prev];

      for (const item of imported) {
        const key = item.name.toLowerCase();
        if (existingMap.has(key)) {
          const existing = existingMap.get(key)!;
          const idx = nextFiles.findIndex((f) => f.id === existing.id);
          if (idx !== -1) {
            nextFiles[idx] = {
              ...existing,
              content: item.content,
              updatedAt: Date.now(),
            };
          }
        } else {
          const newFile: ProjectFile = {
            id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: item.name,
            language: detectLanguageFromName(item.name),
            content: item.content,
            updatedAt: Date.now(),
          };
          nextFiles.push(newFile);
          existingMap.set(key, newFile);
        }
      }

      saveFilesToStorage(nextFiles);
      return nextFiles;
    });

    const targetFile = imported.find((f) => f.name.toLowerCase() === 'index.html') || imported[0];
    setTimeout(() => {
      setFiles((current) => {
        const found = current.find((f) => f.name.toLowerCase() === targetFile.name.toLowerCase());
        if (found) {
          setActiveFileId(found.id);
        }
        return current;
      });
    }, 50);

    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2000);
  };

  // Global Drag and Drop listener for files/folders
  useEffect(() => {
    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const handleDrop = async (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const loaded: { name: string; content: string }[] = [];
        for (let i = 0; i < e.dataTransfer.files.length; i++) {
          const file = e.dataTransfer.files[i];
          if (file.name.startsWith('.')) continue;
          try {
            const text = await file.text();
            loaded.push({ name: file.name, content: text });
          } catch {
            // Ignore unreadable binary files
          }
        }
        if (loaded.length > 0) {
          handleImportFiles(loaded);
        }
      }
    };

    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
    };
  }, []);

  // Top Navbar Shortcut Keys Handlers
  const handleInsertText = (text: string, delta?: number) => {
    editorRef.current?.insertText(text, delta);
  };

  const handleTab = () => {
    editorRef.current?.handleTab();
  };

  const handleUndo = () => {
    editorRef.current?.handleUndo();
  };

  const handleRedo = () => {
    editorRef.current?.handleRedo();
  };

  const handleToggleComment = () => {
    editorRef.current?.handleToggleComment();
  };

  const handleIndent = () => {
    editorRef.current?.handleIndent();
  };

  const handleOutdent = () => {
    editorRef.current?.handleOutdent();
  };

  // Find & Replace actions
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

  const validationResult: ValidationResult = React.useMemo(() => {
    return validateCode(activeFile.content, activeFile.language);
  }, [activeFile.content, activeFile.language]);

  const handleToggleWordWrap = () => {
    setSettings((s) => ({ ...s, wordWrap: !s.wordWrap }));
  };

  const isDark = settings.theme === 'dark';

  return (
    <div
      className={`fixed inset-0 flex flex-col overflow-hidden select-none ${
        isDark ? 'bg-neutral-950 text-neutral-100' : 'bg-neutral-100 text-neutral-900'
      }`}
    >
      {/* App Header with Navbar Shortcuts Strip and Action Buttons */}
      <Header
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
        onExportProject={handleExportProject}
        onResetProject={handleResetProject}
        isOnline={isOnline}
        errorCount={validationResult.errors.length}
        onOpenErrorFinder={() => setIsErrorFinderOpen(true)}
        wordWrap={settings.wordWrap}
        onToggleWordWrap={handleToggleWordWrap}
        // Navbar quick keys:
        onInsertText={handleInsertText}
        onTab={handleTab}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleComment={handleToggleComment}
        onIndent={handleIndent}
        onOutdent={handleOutdent}
        // Side panels toggles:
        showLivePreview={showLivePreview}
        onToggleLivePreview={() => setShowLivePreview(!showLivePreview)}
        showLeftSuggestions={showLeftSuggestions}
        onToggleLeftSuggestions={() => setShowLeftSuggestions(!showLeftSuggestions)}
        onOpenImportExport={() => setIsImportExportOpen(true)}
      />

      {/* File Tabs */}
      <FileTabs
        files={files}
        activeFileId={activeFile.id}
        onSelectFile={(id) => setActiveFileId(id)}
        onNewFile={handleNewFile}
        onRenameFile={handleRenameFile}
        onDeleteFile={handleDeleteFile}
        onSave={handleManualSave}
        onOpenImportExport={() => setIsImportExportOpen(true)}
        isDark={isDark}
      />

      {/* Main Workspace Area: 3-column split view (Left: Suggestions | Center: CodeEditor | Right: Live Preview) */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Box: Autocomplete / Suggestions Column */}
        {showLeftSuggestions && (
          <LeftSuggestionsPanel
            suggestions={suggestions}
            onSelectSuggestion={(s) => editorRef.current?.insertSuggestion(s)}
            language={activeFile.language}
            onClose={() => setShowLeftSuggestions(false)}
            isDark={isDark}
          />
        )}

        {/* Center: CodeMirror 6 Editor Container */}
        <main className="flex-1 min-w-0 relative flex flex-col overflow-hidden">
          {/* Floating Find & Replace Modal */}
          <FindReplaceModal
            isOpen={isFindOpen}
            onClose={() => setIsFindOpen(false)}
            onFindNext={handleFindNext}
            onFindPrev={handleFindPrev}
            onReplace={handleReplace}
            onReplaceAll={handleReplaceAll}
            matchCount={matchCount}
          />

          {/* CodeMirror 6 Editor */}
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

          {/* Saved Toast */}
          {saveToast && (
            <div className="absolute top-3 right-3 z-40 bg-emerald-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-lg flex items-center gap-1.5 animate-in fade-in">
              <Check className="w-3.5 h-3.5" />
              Saved locally
            </div>
          )}
        </main>

        {/* Right Box: Live Sandbox Preview Panel */}
        {showLivePreview && (
          <LivePreviewPanel
            files={files}
            onOpenFullPreview={() => setIsPreviewOpen(true)}
            onClose={() => setShowLivePreview(false)}
            isDark={isDark}
          />
        )}
      </div>

      {/* Live Sandbox Preview Fullscreen Modal (opened via Full Preview button) */}
      <PreviewDrawer
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        files={files}
      />

      {/* Offline & Installation Guide Modal */}
      <OfflineGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />

      {/* Error Finder Modal */}
      <ErrorFinderModal
        isOpen={isErrorFinderOpen}
        onClose={() => setIsErrorFinderOpen(false)}
        fileName={activeFile.name}
        errors={validationResult.errors}
        onGoToLine={(line) => editorRef.current?.goToLine(line)}
        onRecheck={() => {}}
        isDark={isDark}
      />

      {/* Import / Export & External Chrome Modal */}
      <ImportExportModal
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        files={files}
        activeFile={activeFile}
        onImportFiles={handleImportFiles}
        isDark={isDark}
      />
    </div>
  );
}
