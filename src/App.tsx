/**
 * PocketCode - Mobile-First Offline Code Editor
 * Fast, clean code editor with smart autocomplete, syntax highlighting, and live sandbox preview
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { FileTabs } from './components/FileTabs';
import { CodeEditor, CodeEditorHandle } from './components/CodeEditor';
import { SuggestionBar } from './components/SuggestionBar';
import { QuickAccessoryBar } from './components/QuickAccessoryBar';
import { PreviewDrawer } from './components/PreviewDrawer';
import { FindReplaceModal } from './components/FindReplaceModal';
import { OfflineGuideModal } from './components/OfflineGuideModal';
import { ErrorFinderModal } from './components/ErrorFinderModal';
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
import { Check, WifiOff, Keyboard, ChevronUp } from 'lucide-react';

export default function App() {
  const [files, setFiles] = useState<ProjectFile[]>(loadFilesFromStorage);
  const [activeFileId, setActiveFileId] = useState<string>(loadActiveFileId);
  const [settings, setSettings] = useState(loadSettingsFromStorage);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(() => settings.showShortcutsBar ?? true);
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isErrorFinderOpen, setIsErrorFinderOpen] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const [matchCount, setMatchCount] = useState<{ current: number; total: number }>({ current: 0, total: 0 });
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const editorRef = useRef<CodeEditorHandle>(null);

  const handleToggleShortcuts = () => {
    setShowShortcuts((prev) => {
      const next = !prev;
      setSettings((s) => ({ ...s, showShortcutsBar: next }));
      return next;
    });
  };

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
    // Export single combined HTML file or trigger download
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Accessory Bar Shortcuts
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
      {/* App Header */}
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
        showShortcuts={showShortcuts}
        onToggleShortcuts={handleToggleShortcuts}
        errorCount={validationResult.errors.length}
        onOpenErrorFinder={() => setIsErrorFinderOpen(true)}
        wordWrap={settings.wordWrap}
        onToggleWordWrap={handleToggleWordWrap}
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
        isDark={isDark}
      />

      {/* Editor Center Container */}
      <main className="flex-1 relative flex flex-col overflow-hidden">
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

      {/* Bottom Input Area: Suggestions + Keyboard Accessory Bar */}
      {showShortcuts && (
        <footer className="shrink-0 flex flex-col z-30 animate-in slide-in-from-bottom-2 duration-150">
          {/* Suggestion Bar */}
          <SuggestionBar
            suggestions={suggestions}
            onSelectSuggestion={(s) => editorRef.current?.insertSuggestion(s)}
            isDark={isDark}
          />

          {/* Quick Accessory Bar */}
          <QuickAccessoryBar
            onInsertText={handleInsertText}
            onTab={handleTab}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onToggleComment={handleToggleComment}
            onIndent={handleIndent}
            onOutdent={handleOutdent}
            onToggleHide={handleToggleShortcuts}
            isDark={isDark}
          />
        </footer>
      )}

      {/* Floating Restore Shortcuts Button when shortcuts bar is hidden (Gives maximum space to type) */}
      {!showShortcuts && (
        <button
          onClick={handleToggleShortcuts}
          className={`fixed bottom-3 right-3 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-full border shadow-2xl backdrop-blur-md text-xs font-mono transition-all duration-200 active:scale-95 animate-in fade-in slide-in-from-bottom-2 ${
            isDark
              ? 'bg-neutral-900/95 hover:bg-neutral-800 text-sky-400 border-neutral-700/80 shadow-[0_4px_20px_rgba(0,0,0,0.6)]'
              : 'bg-white/95 hover:bg-neutral-100 text-sky-600 border-neutral-300 shadow-[0_4px_20px_rgba(0,0,0,0.12)]'
          }`}
          title="Show keyboard shortcuts"
          aria-label="Show keyboard shortcuts"
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span className="font-semibold">Shortcuts</span>
          <ChevronUp className="w-3.5 h-3.5 opacity-80" />
        </button>
      )}

      {/* Live Sandbox Preview Drawer */}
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
        onRecheck={() => {
          // re-evaluates validationResult
        }}
        isDark={isDark}
      />

      {/* Airplane Mode / Offline Non-intrusive Toast */}
      {!isOnline && (
        <div className="fixed bottom-24 left-3 z-50 flex items-center gap-2 rounded-xl bg-neutral-900/90 border border-amber-500/40 text-amber-300 px-3 py-1.5 text-xs font-medium shadow-xl backdrop-blur-md">
          <WifiOff className="w-3.5 h-3.5 text-amber-400" />
          Offline Mode — Airplane Mode Active
        </div>
      )}
    </div>
  );
}
