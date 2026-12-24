import React, { useState, useEffect, useRef, useImperativeHandle, forwardRef, useCallback, useMemo } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
  highlightActiveLine,
} from '@codemirror/view';
import {
  defaultHighlightStyle,
  syntaxHighlighting,
  indentOnInput,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentUnit,
  foldCode,
  unfoldCode,
  foldAll,
  unfoldAll,
} from '@codemirror/language';
import {
  defaultKeymap,
  history,
  historyKeymap,
  undo,
  redo,
  indentLess,
  indentMore,
  addCursorAbove,
  addCursorBelow,
  copyLineDown,
  copyLineUp,
  moveLineUp,
  moveLineDown,
  deleteLine,
  selectLine,
  toggleComment,
} from '@codemirror/commands';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  completionStatus,
  acceptCompletion,
  startCompletion,
  closeCompletion,
} from '@codemirror/autocomplete';
import { linter, lintGutter } from '@codemirror/lint';
import {
  highlightSelectionMatches,
  selectNextOccurrence,
  searchKeymap,
} from '@codemirror/search';

import {
  EditorSettings,
  ProjectFile,
  getFontFamilyStack,
} from '../types/editor';
import { validateCode, toCodeMirrorDiagnostics } from '../utils/codeValidator';
import {
  createPocketCodeCompletionSource,
  pocketCodeCompletionOptionRenderer,
} from '../utils/cmCompletionSource';
import {
  AutocompleteSuggestion,
  ContextualValuesState,
  LanguageMode,
  getContextualValuesForCursor,
  recordUsage,
} from '../utils/autocompleteEngine';
import { parseSnippetText } from '../utils/snippets';
import { cssColorPickerExtension } from '../utils/colorPickerExtension';
import { autoRenameHtmlTagExtension } from '../utils/tagAutoRenameExtension';
import { bracketColorizationExtension } from '../utils/bracketColorizationExtension';
import { buildSearchRegex } from '../utils/projectSearch';
import {
  createDebouncedTextSync,
  computeMinimalDiffChange,
  DebouncedTextSyncController,
} from '../utils/editorPerformance';
import {
  setContextualValuesSnapshot,
  setCursorStatusSnapshot,
  setEditorTopLineSnapshot,
  hasContextualValueSubscribers,
  hasCursorStatusSubscribers,
  hasEditorTopLineSubscribers,
} from '../utils/editorStores';
import { resolveEditorTheme, type ResolvedEditorTheme } from '../utils/editorThemes';
import { StickyScrollHeader } from './StickyScrollHeader';
import { EditorMinimap } from './EditorMinimap';

export interface CodeEditorHandle {
  insertText: (text: string, cursorOffsetDelta?: number) => void;
  replaceDocument: (newContent: string) => void;
  applyFormatted: (formattedContent: string, cursorOffset?: number) => void;
  flush: () => void;
  getContent: () => string;
  getCursorOffset: () => number;
  handleTab: () => void;
  handleUndo: () => boolean;
  handleRedo: () => boolean;
  handleToggleComment: () => void;
  handleIndent: () => void;
  handleOutdent: () => void;
  duplicateLine: () => boolean;
  duplicateLineUp: () => boolean;
  moveLineUp: () => boolean;
  moveLineDown: () => boolean;
  deleteLine: () => boolean;
  selectLine: () => boolean;
  selectNextOccurrence: () => boolean;
  foldAll: () => boolean;
  unfoldAll: () => boolean;
  triggerAutocomplete: () => boolean;
  applyContextualValue: (suggestion: AutocompleteSuggestion, replaceLength: number) => void;
  findNext: (query: string, matchCase: boolean, useRegex?: boolean) => { current: number; total: number };
  findPrev: (query: string, matchCase: boolean, useRegex?: boolean) => { current: number; total: number };
  replaceCurrent: (query: string, replacement: string, matchCase: boolean, useRegex?: boolean) => void;
  replaceAll: (query: string, replacement: string, matchCase: boolean, useRegex?: boolean) => void;
  goToLine: (lineNumber: number, column?: number) => void;
  addCursorAbove: () => boolean;
  addCursorBelow: () => boolean;
  focus: () => void;
}

interface CodeEditorProps {
  file: ProjectFile;
  allFiles: ProjectFile[];
  onChangeContent: (fileId: string, content: string) => void;
  onGoToDefinition?: () => void;
  effectiveTheme: 'dark' | 'light';
  settings: EditorSettings;
  cacheKey?: string;
  isSecondaryPane?: boolean;
}

// Module-level caches keep per-file EditorState (undo/redo history, folds, selection)
// and scroll offsets alive even if CodeEditor unmounts temporarily (e.g., viewing an image or closing tabs).
const MAX_CACHED_EDITOR_STATES = 80;
const persistentEditorStateCache = new Map<string, EditorState>();
const persistentEditorScrollCache = new Map<string, { top: number; left: number }>();

function setCachedEditorState(key: string, state: EditorState) {
  if (persistentEditorStateCache.has(key)) {
    persistentEditorStateCache.delete(key);
  }
  persistentEditorStateCache.set(key, state);
  if (persistentEditorStateCache.size > MAX_CACHED_EDITOR_STATES) {
    const oldestKey = persistentEditorStateCache.keys().next().value;
    if (oldestKey !== undefined) {
      persistentEditorStateCache.delete(oldestKey);
      persistentEditorScrollCache.delete(oldestKey);
    }
  }
}

export function clearPersistentEditorStateCache(prefix?: string) {
  if (!prefix) {
    persistentEditorStateCache.clear();
    persistentEditorScrollCache.clear();
    return;
  }
  for (const key of Array.from(persistentEditorStateCache.keys())) {
    if (key.startsWith(prefix)) {
      persistentEditorStateCache.delete(key);
      persistentEditorScrollCache.delete(key);
    }
  }
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  ({ file, allFiles, onChangeContent, onGoToDefinition, effectiveTheme, settings, cacheKey, isSecondaryPane = false }, ref) => {
    const resolvedCacheKey = cacheKey || `${file.projectId || 'default'}::${file.id}`;

    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const activeCacheKeyRef = useRef<string>(resolvedCacheKey);
    const [minimapState, setMinimapState] = useState<{
      lines: string[];
      scrollRatio: number;
      viewportRatio: number;
    }>({ lines: [], scrollRatio: 0, viewportRatio: 1 });

    // Keep latest props in one ref so long-lived CodeMirror closures never capture stale values
    const latestRef = useRef({
      file,
      allFiles,
      onChangeContent,
      onGoToDefinition,
      effectiveTheme,
      settings,
      cacheKey: resolvedCacheKey,
      isSecondaryPane,
    });
    latestRef.current = {
      file,
      allFiles,
      onChangeContent,
      onGoToDefinition,
      effectiveTheme,
      settings,
      cacheKey: resolvedCacheKey,
      isSecondaryPane,
    };

    const suppressOnChangeRef = useRef(false);
    const placeholdersRef = useRef<number[]>([]);
    const dismissedPosRef = useRef<number | null>(null);
    const navCompletionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const telemetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const textSyncRef = useRef<DebouncedTextSyncController | null>(null);

    // Compartments for hot-reconfiguring extensions cleanly
    const languageConf = useRef(new Compartment());
    const themeConf = useRef(new Compartment());
    const fontConf = useRef(new Compartment());
    const wordWrapConf = useRef(new Compartment());
    const lineNumbersConf = useRef(new Compartment());
    const tabSizeConf = useRef(new Compartment());
    const closeBracketsConf = useRef(new Compartment());
    const autocompleteConf = useRef(new Compartment());
    const tagRenameConf = useRef(new Compartment());
    const colorPickerConf = useRef(new Compartment());

    const getLanguageExtension = (lang: ProjectFile['language'], autoCloseTags: boolean) => {
      switch (lang) {
        case 'html':
          return html({ autoCloseTags });
        case 'css':
          return css();
        case 'jsx':
          return javascript({ jsx: true });
        case 'tsx':
          return javascript({ jsx: true, typescript: true });
        case 'json':
          return javascript();
        case 'markdown':
          return [];
        case 'js':
        default:
          return javascript({ jsx: true, typescript: true });
      }
    };

    const resolvedTheme = useMemo(
      () => resolveEditorTheme(settings.editorTheme, effectiveTheme),
      [settings.editorTheme, effectiveTheme]
    );
    const fontStack = useMemo(
      () => getFontFamilyStack(settings.fontFamily),
      [settings.fontFamily]
    );

    const getVisualTheme = (
      size: number,
      fontFamily: EditorSettings['fontFamily'],
      activeTheme: ResolvedEditorTheme
    ) => {
      const stack = getFontFamilyStack(fontFamily);
      return EditorView.theme({
        '&': {
          fontSize: `${size}px`,
          height: '100%',
        },
        '.cm-scroller': {
          fontFamily: stack,
          lineHeight: '1.55',
          overflow: 'auto',
          paddingBottom: '160px', // Keep bottom lines and completion popup clear of mobile keyboards
        },
        '.cm-content': {
          fontFamily: stack,
          caretColor: activeTheme.caret,
        },
        '.cm-gutters': {
          backgroundColor: activeTheme.gutterBg,
          color: activeTheme.gutterFg,
          borderRight: `1px solid ${activeTheme.border}`,
          userSelect: 'none',
        },
        '.cm-activeLine': {
          backgroundColor: activeTheme.activeLine,
        },
        '.cm-activeLineGutter': {
          backgroundColor: activeTheme.activeGutterBg,
          color: activeTheme.activeGutterFg,
        },
        '.cm-selectionMatch': {
          backgroundColor: activeTheme.selectionMatch,
        },
      });
    };

    const computeContextualState = (view: EditorView): ContextualValuesState => {
      const { file: curFile, allFiles: curFiles } = latestRef.current;
      const pos = view.state.selection.main.head;
      const line = view.state.doc.lineAt(pos);
      const lineBefore = line.text.slice(0, pos - line.from);
      const wordMatch = lineBefore.match(/([a-zA-Z0-9_\-:#\.\>\*\+!@\/]+)$/);
      const wordBefore = wordMatch ? wordMatch[1] : '';
      const textBeforeStart = Math.max(0, pos - 12_000);
      const fullTextBefore = view.state.doc.sliceString(textBeforeStart, pos);
      const lang = curFile.language;
      const languageMode: LanguageMode = lang === 'css' ? 'css' : lang === 'html' ? 'html' : 'js';

      // Never call doc.toString() here: slice a bounded window for JS locals only
      const fullText =
        languageMode === 'js'
          ? view.state.doc.sliceString(
              Math.max(0, pos - 12_000),
              Math.min(view.state.doc.length, pos + 6_000)
            )
          : fullTextBefore;

      return getContextualValuesForCursor({
        language: languageMode,
        lineBefore,
        wordBefore,
        fullTextBefore,
        fullText,
        files: curFiles,
        currentFilePath: curFile.path || curFile.name,
        maxItems: 24,
      });
    };

    const publishCursorTelemetry = (view: EditorView, maybeAutoPopup: boolean) => {
      if (latestRef.current.isSecondaryPane) return;
      if (hasCursorStatusSubscribers()) {
        const sel = view.state.selection.main;
        const line = view.state.doc.lineAt(sel.head);
        setCursorStatusSnapshot({
          line: line.number,
          column: sel.head - line.from + 1,
          selectionLength: Math.abs(sel.to - sel.from),
        });
      }

      if (!hasContextualValueSubscribers() && !maybeAutoPopup) return;

      const ctxState = computeContextualState(view);
      setContextualValuesSnapshot(ctxState);

      const head = view.state.selection.main.head;
      const curSettings = latestRef.current.settings;
      if (
        maybeAutoPopup &&
        ctxState.isValuePosition &&
        ctxState.isEmptySlot &&
        ctxState.values.length > 0 &&
        view.hasFocus &&
        curSettings.autocompleteEnabled &&
        curSettings.autocompleteAutoShow &&
        dismissedPosRef.current !== head &&
        completionStatus(view.state) !== 'active'
      ) {
        if (navCompletionTimerRef.current) clearTimeout(navCompletionTimerRef.current);
        navCompletionTimerRef.current = setTimeout(() => {
          const v = viewRef.current;
          if (!v || !v.hasFocus) return;
          if (
            v.state.selection.main.head === head &&
            dismissedPosRef.current !== head &&
            completionStatus(v.state) !== 'active'
          ) {
            startCompletion(v);
          }
        }, 40);
      }
    };

    const scheduleTelemetryUpdate = (view: EditorView, maybeAutoPopup: boolean) => {
      if (latestRef.current.isSecondaryPane) return;
      // Update lightweight Ln/Col immediately via O(log n) lineAt (zero string copy)
      if (hasCursorStatusSubscribers()) {
        const sel = view.state.selection.main;
        const line = view.state.doc.lineAt(sel.head);
        setCursorStatusSnapshot({
          line: line.number,
          column: sel.head - line.from + 1,
          selectionLength: Math.abs(sel.to - sel.from),
        });
      }

      if (telemetryTimerRef.current) clearTimeout(telemetryTimerRef.current);
      telemetryTimerRef.current = setTimeout(() => {
        telemetryTimerRef.current = null;
        const v = viewRef.current;
        if (v) publishCursorTelemetry(v, maybeAutoPopup);
      }, 120);
    };

    const syncMinimapFromView = useCallback((view: EditorView | null, includeLines: boolean) => {
      if (!view || !latestRef.current.settings.showMinimap) return;
      const scroller = view.scrollDOM;
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const scrollRatio = maxScroll > 0 ? scroller.scrollTop / maxScroll : 0;
      const viewportRatio =
        scroller.scrollHeight > 0 ? scroller.clientHeight / scroller.scrollHeight : 1;
      setMinimapState((prev) => ({
        lines: includeLines ? view.state.doc.toJSON() : prev.lines,
        scrollRatio,
        viewportRatio,
      }));
    }, []);

    const buildAutocompleteExtension = (s: EditorSettings) => {
      if (!s.autocompleteEnabled) return [];
      const completionSource = createPocketCodeCompletionSource({
        getLanguage: () => {
          const lang = latestRef.current.file.language;
          return lang === 'css'
            ? 'css'
            : lang === 'html'
            ? 'html'
            : lang === 'markdown'
            ? 'markdown'
            : 'js';
        },
        getFiles: () => latestRef.current.allFiles,
        getCurrentFilePath: () =>
          latestRef.current.file.path || latestRef.current.file.name,
        getMaxItems: () => latestRef.current.settings.autocompleteMaxItems || 50,
        getEnabled: () => latestRef.current.settings.autocompleteEnabled,
        onPlaceholdersSet: (positions) => {
          placeholdersRef.current = positions;
        },
      });

      return autocompletion({
        override: [completionSource],
        activateOnTyping: s.autocompleteAutoShow,
        maxRenderedOptions: s.autocompleteMaxItems || 50,
        icons: false,
        addToOptions: pocketCodeCompletionOptionRenderer,
        interactionDelay: 75,
        positionInfo: (_view, list, option, _info, space) => {
          if (typeof window !== 'undefined' && window.innerWidth <= 640) {
            const spaceBelow = window.innerHeight - list.bottom;
            const placeBelow = spaceBelow >= 170 || list.top < 140;
            const leftShift =
              list.right > window.innerWidth - 16 ? 'right: 0; left: auto;' : 'left: 0; right: auto;';
            return {
              style: placeBelow
                ? `${leftShift} top: 100%; bottom: auto; margin-top: 6px;`
                : `${leftShift} bottom: 100%; top: auto; margin-bottom: 6px;`,
              class: placeBelow ? 'cm-completionInfo-bottom' : 'cm-completionInfo-top',
            };
          }
          const placeRight = space.right - list.right > 250 || list.left < 260;
          const offsetTop = Math.max(0, Math.round(option.top - list.top));
          return {
            style: placeRight
              ? `left: 100%; margin-left: 8px; top: ${offsetTop}px; width: 280px;`
              : `right: 100%; margin-right: 8px; top: ${offsetTop}px; width: 280px;`,
            class: placeRight ? 'cm-completionInfo-right' : 'cm-completionInfo-left',
          };
        },
      });
    };

    const createEditorStateForFile = (
      targetFile: ProjectFile,
      s: EditorSettings,
      themeMode: 'dark' | 'light'
    ): EditorState => {
      const lintExtension = linter(
        (view) => {
          const currentFile = latestRef.current.file;
          if (currentFile.kind !== 'text' && currentFile.language !== 'html') {
            return [];
          }
          const docText = view.state.doc.toString();
          const res = validateCode(docText, currentFile.language || 'html');
          return toCodeMirrorDiagnostics(view.state.doc, res.errors);
        },
        { delay: 450 }
      );

      return EditorState.create({
        doc: targetFile.content || '',
        extensions: [
          lineNumbersConf.current.of(s.lineNumbers ? lineNumbers() : []),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          highlightSpecialChars(),
          history(),
          foldGutter(),
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          bracketColorizationExtension,
          highlightSelectionMatches({
            highlightWordAroundCursor: true,
            minSelectionLength: 2,
            maxMatches: 120,
          }),
          lintGutter(),
          lintExtension,
          closeBracketsConf.current.of(s.autoCloseBrackets ? closeBrackets() : []),
          tabSizeConf.current.of([
            EditorState.tabSize.of(s.tabSize),
            indentUnit.of(' '.repeat(s.tabSize)),
          ]),
          EditorState.allowMultipleSelections.of(true),
          EditorView.clickAddsSelectionRange.of((event) => event.altKey),
          wordWrapConf.current.of(s.wordWrap ? EditorView.lineWrapping : []),
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          languageConf.current.of(
            getLanguageExtension(targetFile.language, s.autoCloseTags)
          ),
          themeConf.current.of(resolveEditorTheme(s.editorTheme, themeMode).extension),
          fontConf.current.of(
            getVisualTheme(s.fontSize, s.fontFamily, resolveEditorTheme(s.editorTheme, themeMode))
          ),
          autocompleteConf.current.of(buildAutocompleteExtension(s)),
          tagRenameConf.current.of(
            targetFile.language === 'html' && s.autoCloseTags ? autoRenameHtmlTagExtension : []
          ),
          colorPickerConf.current.of(
            targetFile.language === 'css' || targetFile.language === 'html'
              ? cssColorPickerExtension
              : []
          ),
          keymap.of([
            ...completionKeymap,
            ...closeBracketsKeymap,
            ...foldKeymap,
            ...searchKeymap,
            { key: 'Mod-d', run: selectNextOccurrence, preventDefault: true },
            { key: 'Shift-Alt-ArrowDown', run: copyLineDown, preventDefault: true },
            { key: 'Shift-Alt-ArrowUp', run: copyLineUp, preventDefault: true },
            { key: 'Alt-ArrowUp', run: moveLineUp, preventDefault: true },
            { key: 'Alt-ArrowDown', run: moveLineDown, preventDefault: true },
            { key: 'Mod-Alt-ArrowUp', run: addCursorAbove, preventDefault: true },
            { key: 'Mod-Alt-ArrowDown', run: addCursorBelow, preventDefault: true },
            { key: 'Mod-Shift-k', run: deleteLine, preventDefault: true },
            { key: 'Mod-l', run: selectLine, preventDefault: true },
            { key: 'Mod-/', run: toggleComment, preventDefault: true },
            {
              key: 'F12',
              run: () => {
                if (latestRef.current.onGoToDefinition) {
                  latestRef.current.onGoToDefinition();
                  return true;
                }
                return false;
              },
              preventDefault: true,
            },
            { key: 'Mod-Shift-[', run: foldCode, preventDefault: true },
            { key: 'Mod-Shift-]', run: unfoldCode, preventDefault: true },
            {
              key: 'Tab',
              run: (view) => {
                if (completionStatus(view.state) === 'active') {
                  return acceptCompletion(view);
                }
                if (placeholdersRef.current.length > 0) {
                  const nextPos = placeholdersRef.current.shift()!;
                  if (nextPos <= view.state.doc.length) {
                    view.dispatch({
                      selection: { anchor: nextPos, head: nextPos },
                      scrollIntoView: true,
                    });
                    return true;
                  }
                }
                const spaces = ' '.repeat(latestRef.current.settings.tabSize || 2);
                view.dispatch(view.state.update(view.state.replaceSelection(spaces)));
                return true;
              },
            },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.contentAttributes.of({
            autocorrect: 'off',
            autocapitalize: 'none',
            spellcheck: 'false',
            autocomplete: 'off',
            'data-enable-grammarly': 'false',
          }),
          EditorView.domEventHandlers({
            keydown: (e, view) => {
              if (e.key === 'Escape') {
                dismissedPosRef.current = view.state.selection.main.head;
              }
              return false;
            },
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              dismissedPosRef.current = null;
              if (!suppressOnChangeRef.current) {
                textSyncRef.current?.markDirty(latestRef.current.file.id, () =>
                  update.state.doc.toString()
                );
              }
            }

            if (update.docChanged || update.selectionSet) {
              const head = update.state.selection.main.head;
              if (
                update.selectionSet &&
                dismissedPosRef.current !== null &&
                head !== dismissedPosRef.current
              ) {
                dismissedPosRef.current = null;
              }
              scheduleTelemetryUpdate(update.view, update.selectionSet && !update.docChanged);
            }
          }),
        ],
      });
    };

    // Mount ONE persistent EditorView for the lifetime of CodeEditor
    useEffect(() => {
      if (!containerRef.current) return;

      const syncCtrl = createDebouncedTextSync({
        debounceMs: 250,
        maxWaitMs: 2000,
        onSync: (fileId, content) => {
          latestRef.current.onChangeContent(fileId, content);
        },
      });
      syncCtrl.setActiveFileId(latestRef.current.file.id);
      textSyncRef.current = syncCtrl;

      const mountKey = latestRef.current.cacheKey;
      const mountTargetContent = latestRef.current.file.content || '';
      let initialState = persistentEditorStateCache.get(mountKey);
      if (
        initialState &&
        (initialState.doc.length !== mountTargetContent.length ||
          initialState.doc.toString() !== mountTargetContent)
      ) {
        initialState = undefined;
        persistentEditorStateCache.delete(mountKey);
      }
      if (!initialState) {
        initialState = createEditorStateForFile(
          latestRef.current.file,
          latestRef.current.settings,
          latestRef.current.effectiveTheme
        );
      }
      setCachedEditorState(mountKey, initialState);
      activeCacheKeyRef.current = mountKey;

      const view = new EditorView({
        state: initialState,
        parent: containerRef.current,
      });
      viewRef.current = view;

      const publishTopLine = (v: EditorView) => {
        if (latestRef.current.isSecondaryPane) return;
        if (!hasEditorTopLineSubscribers()) return;
        try {
          const block = v.lineBlockAtHeight(Math.max(0, v.scrollDOM.scrollTop + 4));
          setEditorTopLineSnapshot(v.state.doc.lineAt(block.from).number);
        } catch {
          setEditorTopLineSnapshot(1);
        }
      };

      let scrollRafId = 0;
      const handleScrollerScroll = () => {
        if (scrollRafId) return;
        scrollRafId = requestAnimationFrame(() => {
          scrollRafId = 0;
          const v = viewRef.current;
          if (v) {
            publishTopLine(v);
            syncMinimapFromView(v, false);
          }
        });
      };
      view.scrollDOM.addEventListener('scroll', handleScrollerScroll, { passive: true });

      const mountScroll = persistentEditorScrollCache.get(mountKey);
      if (mountScroll) {
        requestAnimationFrame(() => {
          if (viewRef.current && activeCacheKeyRef.current === mountKey) {
            viewRef.current.scrollDOM.scrollTop = mountScroll.top;
            viewRef.current.scrollDOM.scrollLeft = mountScroll.left;
            publishTopLine(viewRef.current);
            syncMinimapFromView(viewRef.current, true);
          }
        });
      } else {
        syncMinimapFromView(view, true);
      }

      publishCursorTelemetry(view, false);
      publishTopLine(view);

      return () => {
        if (scrollRafId) cancelAnimationFrame(scrollRafId);
        view.scrollDOM.removeEventListener('scroll', handleScrollerScroll);
        syncCtrl.flush();
        syncCtrl.cancel();
        if (navCompletionTimerRef.current) clearTimeout(navCompletionTimerRef.current);
        if (telemetryTimerRef.current) clearTimeout(telemetryTimerRef.current);
        setCachedEditorState(activeCacheKeyRef.current, view.state);
        persistentEditorScrollCache.set(activeCacheKeyRef.current, {
          top: view.scrollDOM.scrollTop,
          left: view.scrollDOM.scrollLeft,
        });
        view.destroy();
        viewRef.current = null;
      };
    }, []);

    // Switch cached EditorState on file/tab switch WITHOUT destroying EditorView
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;

      const prevKey = activeCacheKeyRef.current;
      const nextKey = resolvedCacheKey;

      if (prevKey !== nextKey) {
        // Flush pending edits under the PREVIOUS fileId before switching
        textSyncRef.current?.flush();
        textSyncRef.current?.setActiveFileId(file.id);

        // Save previous tab's EditorState & scroll offsets
        setCachedEditorState(prevKey, view.state);
        persistentEditorScrollCache.set(prevKey, {
          top: view.scrollDOM.scrollTop,
          left: view.scrollDOM.scrollLeft,
        });

        activeCacheKeyRef.current = nextKey;
        placeholdersRef.current = [];
        dismissedPosRef.current = null;

        const targetContent = file.content || '';
        let nextState = persistentEditorStateCache.get(nextKey);

        if (
          nextState &&
          (nextState.doc.length !== targetContent.length ||
            nextState.doc.toString() !== targetContent)
        ) {
          // Document changed externally while tab was inactive — rebuild clean state
          nextState = undefined;
          persistentEditorStateCache.delete(nextKey);
        }

        if (!nextState) {
          nextState = createEditorStateForFile(file, latestRef.current.settings, effectiveTheme);
        }
        setCachedEditorState(nextKey, nextState);

        view.setState(nextState);

        const savedScroll = persistentEditorScrollCache.get(nextKey);
        if (savedScroll) {
          requestAnimationFrame(() => {
            if (viewRef.current && activeCacheKeyRef.current === nextKey) {
              viewRef.current.scrollDOM.scrollTop = savedScroll.top;
              viewRef.current.scrollDOM.scrollLeft = savedScroll.left;
              if (!latestRef.current.isSecondaryPane) {
                try {
                  const block = viewRef.current.lineBlockAtHeight(Math.max(0, savedScroll.top + 4));
                  setEditorTopLineSnapshot(viewRef.current.state.doc.lineAt(block.from).number);
                } catch {
                  setEditorTopLineSnapshot(1);
                }
              }
              syncMinimapFromView(viewRef.current, true);
            }
          });
        } else {
          if (!latestRef.current.isSecondaryPane) setEditorTopLineSnapshot(1);
          syncMinimapFromView(view, true);
        }
      }

      const s = latestRef.current.settings;
      const nextTheme = resolveEditorTheme(s.editorTheme, effectiveTheme);
      view.dispatch({
        effects: [
          wordWrapConf.current.reconfigure(s.wordWrap ? EditorView.lineWrapping : []),
          lineNumbersConf.current.reconfigure(s.lineNumbers ? lineNumbers() : []),
          tabSizeConf.current.reconfigure([
            EditorState.tabSize.of(s.tabSize),
            indentUnit.of(' '.repeat(s.tabSize)),
          ]),
          closeBracketsConf.current.reconfigure(s.autoCloseBrackets ? closeBrackets() : []),
          autocompleteConf.current.reconfigure(buildAutocompleteExtension(s)),
          languageConf.current.reconfigure(getLanguageExtension(file.language, s.autoCloseTags)),
          tagRenameConf.current.reconfigure(
            file.language === 'html' && s.autoCloseTags ? autoRenameHtmlTagExtension : []
          ),
          colorPickerConf.current.reconfigure(
            file.language === 'css' || file.language === 'html' ? cssColorPickerExtension : []
          ),
          themeConf.current.reconfigure(nextTheme.extension),
          fontConf.current.reconfigure(
            getVisualTheme(s.fontSize, s.fontFamily, nextTheme)
          ),
        ],
      });

      publishCursorTelemetry(view, false);
    }, [resolvedCacheKey, file.id, file.language]);

    // Sync theme, font size, font family cleanly via Compartments
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const nextTheme = resolveEditorTheme(settings.editorTheme, effectiveTheme);
      view.dispatch({
        effects: [
          themeConf.current.reconfigure(nextTheme.extension),
          fontConf.current.reconfigure(
            getVisualTheme(settings.fontSize, settings.fontFamily, nextTheme)
          ),
        ],
      });
    }, [effectiveTheme, settings.editorTheme, settings.fontSize, settings.fontFamily]);

    // Sync wordWrap, lineNumbers, tabSize, autoClose, autocomplete settings via Compartments
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: [
          wordWrapConf.current.reconfigure(settings.wordWrap ? EditorView.lineWrapping : []),
          lineNumbersConf.current.reconfigure(settings.lineNumbers ? lineNumbers() : []),
          tabSizeConf.current.reconfigure([
            EditorState.tabSize.of(settings.tabSize),
            indentUnit.of(' '.repeat(settings.tabSize)),
          ]),
          closeBracketsConf.current.reconfigure(settings.autoCloseBrackets ? closeBrackets() : []),
          languageConf.current.reconfigure(
            getLanguageExtension(file.language, settings.autoCloseTags)
          ),
          tagRenameConf.current.reconfigure(
            file.language === 'html' && settings.autoCloseTags ? autoRenameHtmlTagExtension : []
          ),
          colorPickerConf.current.reconfigure(
            file.language === 'css' || file.language === 'html' ? cssColorPickerExtension : []
          ),
          autocompleteConf.current.reconfigure(buildAutocompleteExtension(settings)),
        ],
      });
    }, [
      settings.wordWrap,
      settings.lineNumbers,
      settings.tabSize,
      settings.autoCloseBrackets,
      settings.autoCloseTags,
      settings.autocompleteEnabled,
      settings.autocompleteAutoShow,
      settings.autocompleteMaxItems,
      file.language,
    ]);

    useImperativeHandle(ref, () => ({
      focus: () => {
        viewRef.current?.focus();
      },

      flush: () => {
        textSyncRef.current?.flush();
      },

      getContent: () => {
        return viewRef.current ? viewRef.current.state.doc.toString() : latestRef.current.file.content || '';
      },

      getCursorOffset: () => {
        return viewRef.current ? viewRef.current.state.selection.main.head : 0;
      },

      insertText: (text: string, cursorOffsetDelta = 0) => {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        const newPos = from + text.length + cursorOffsetDelta;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: newPos, head: newPos },
          scrollIntoView: true,
        });
        view.focus();
      },

      // External replacement (must NOT echo back into onChangeContent)
      replaceDocument: (newContent: string) => {
        const view = viewRef.current;
        if (!view) return;
        const currentDoc = view.state.doc.toString();
        textSyncRef.current?.cancel();
        if (currentDoc === newContent) return;
        const head = Math.min(view.state.selection.main.head, newContent.length);
        suppressOnChangeRef.current = true;
        try {
          view.dispatch({
            changes: { from: 0, to: currentDoc.length, insert: newContent },
            selection: { anchor: head, head },
          });
        } finally {
          suppressOnChangeRef.current = false;
        }
      },

      // Normal undoable formatting diff edit replacing only the changed middle part
      applyFormatted: (formattedContent: string, cursorOffset?: number) => {
        const view = viewRef.current;
        if (!view) return;
        const currentDoc = view.state.doc.toString();
        const diff = computeMinimalDiffChange(currentDoc, formattedContent);
        if (!diff) return;
        const nextAnchor = Math.min(
          cursorOffset ?? view.state.selection.main.head,
          formattedContent.length
        );
        view.dispatch({
          changes: diff,
          selection: { anchor: nextAnchor, head: nextAnchor },
        });
        textSyncRef.current?.flush();
      },

      handleTab: () => {
        const view = viewRef.current;
        if (!view) return;
        if (completionStatus(view.state) === 'active') {
          acceptCompletion(view);
          view.focus();
          return;
        }
        if (placeholdersRef.current.length > 0) {
          const nextPos = placeholdersRef.current.shift()!;
          if (nextPos <= view.state.doc.length) {
            view.dispatch({
              selection: { anchor: nextPos, head: nextPos },
              scrollIntoView: true,
            });
            view.focus();
            return;
          }
        }
        const spaces = ' '.repeat(latestRef.current.settings.tabSize || 2);
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: spaces },
          selection: { anchor: from + spaces.length, head: from + spaces.length },
          scrollIntoView: true,
        });
        view.focus();
      },

      handleUndo: () => {
        const view = viewRef.current;
        if (!view) return false;
        const ok = undo(view);
        view.focus();
        return ok;
      },
      handleRedo: () => {
        const view = viewRef.current;
        if (!view) return false;
        const ok = redo(view);
        view.focus();
        return ok;
      },

      handleToggleComment: () => {
        const view = viewRef.current;
        if (!view) return;
        toggleComment(view);
        view.focus();
      },

      handleIndent: () => {
        if (viewRef.current) indentMore(viewRef.current);
      },

      handleOutdent: () => {
        if (viewRef.current) indentLess(viewRef.current);
      },

      duplicateLine: () => (viewRef.current ? copyLineDown(viewRef.current) : false),
      duplicateLineUp: () => (viewRef.current ? copyLineUp(viewRef.current) : false),
      moveLineUp: () => (viewRef.current ? moveLineUp(viewRef.current) : false),
      moveLineDown: () => (viewRef.current ? moveLineDown(viewRef.current) : false),
      deleteLine: () => (viewRef.current ? deleteLine(viewRef.current) : false),
      selectLine: () => (viewRef.current ? selectLine(viewRef.current) : false),
      selectNextOccurrence: () => (viewRef.current ? selectNextOccurrence(viewRef.current) : false),
      foldAll: () => (viewRef.current ? foldAll(viewRef.current) : false),
      unfoldAll: () => (viewRef.current ? unfoldAll(viewRef.current) : false),
      triggerAutocomplete: () => (viewRef.current ? startCompletion(viewRef.current) : false),

      applyContextualValue: (suggestion: AutocompleteSuggestion, replaceLength: number) => {
        const view = viewRef.current;
        if (!view) return;
        recordUsage(suggestion.label);
        const { head } = view.state.selection.main;
        const from = Math.max(0, head - Math.max(0, replaceLength));
        const parsed = parseSnippetText(suggestion.insertText);
        const cursorAnchor = from + parsed.cursorOffset;

        if (parsed.placeholders.length > 1) {
          placeholdersRef.current = parsed.placeholders.slice(1).map((p) => from + p.start);
        } else {
          placeholdersRef.current = [];
        }

        dismissedPosRef.current = cursorAnchor;
        closeCompletion(view);
        view.dispatch({
          changes: { from, to: head, insert: parsed.text },
          selection: { anchor: cursorAnchor, head: cursorAnchor },
          scrollIntoView: true,
        });
        view.focus();
      },

      findNext: (query: string, matchCase: boolean, useRegex = false) => {
        const view = viewRef.current;
        if (!view || !query) return { current: 0, total: 0 };
        const { regex, error } = buildSearchRegex({ query, matchCase, useRegex });
        if (error || !regex) return { current: 0, total: 0 };

        const docText = view.state.doc.toString();
        const matches = [...docText.matchAll(regex)].filter((m) => m[0].length > 0);
        if (matches.length === 0) return { current: 0, total: 0 };

        const currentPos = view.state.selection.main.head;
        let nextMatch = matches.find((m) => m.index! >= currentPos);
        if (!nextMatch) nextMatch = matches[0];

        const matchIndex = matches.indexOf(nextMatch) + 1;
        const start = nextMatch.index!;
        const end = start + nextMatch[0].length;

        view.dispatch({
          selection: { anchor: start, head: end },
          scrollIntoView: true,
        });
        return { current: matchIndex, total: matches.length };
      },

      findPrev: (query: string, matchCase: boolean, useRegex = false) => {
        const view = viewRef.current;
        if (!view || !query) return { current: 0, total: 0 };
        const { regex, error } = buildSearchRegex({ query, matchCase, useRegex });
        if (error || !regex) return { current: 0, total: 0 };

        const docText = view.state.doc.toString();
        const matches = [...docText.matchAll(regex)].filter((m) => m[0].length > 0);
        if (matches.length === 0) return { current: 0, total: 0 };

        const currentPos = view.state.selection.main.from;
        const prevMatches = matches.filter((m) => m.index! < currentPos);
        const prevMatch =
          prevMatches.length > 0 ? prevMatches[prevMatches.length - 1] : matches[matches.length - 1];

        const matchIndex = matches.indexOf(prevMatch) + 1;
        const start = prevMatch.index!;
        const end = start + prevMatch[0].length;

        view.dispatch({
          selection: { anchor: start, head: end },
          scrollIntoView: true,
        });
        return { current: matchIndex, total: matches.length };
      },

      replaceCurrent: (query: string, replacement: string, matchCase: boolean, useRegex = false) => {
        const view = viewRef.current;
        if (!view || !query) return;
        const { regex, error } = buildSearchRegex({ query, matchCase, useRegex });
        if (error || !regex) return;

        const sel = view.state.selection.main;
        const selText = view.state.sliceDoc(sel.from, sel.to);
        const singleRegex = new RegExp(`^(?:${regex.source})$`, matchCase ? '' : 'i');
        if (singleRegex.test(selText)) {
          const inserted = useRegex ? selText.replace(regex, replacement) : replacement;
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: inserted },
            selection: { anchor: sel.from + inserted.length, head: sel.from + inserted.length },
            scrollIntoView: true,
          });
        }
      },

      replaceAll: (query: string, replacement: string, matchCase: boolean, useRegex = false) => {
        const view = viewRef.current;
        if (!view || !query) return;
        const { regex, error } = buildSearchRegex({ query, matchCase, useRegex });
        if (error || !regex) return;

        const docText = view.state.doc.toString();
        const newText = useRegex
          ? docText.replace(regex, replacement)
          : docText.replace(regex, () => replacement);
        if (newText !== docText) {
          view.dispatch({
            changes: { from: 0, to: docText.length, insert: newText },
            scrollIntoView: true,
          });
        }
      },

      goToLine: (lineNumber: number, column = 1) => {
        const view = viewRef.current;
        if (!view) return;
        const lineCount = view.state.doc.lines;
        const targetLine = Math.min(Math.max(1, lineNumber), lineCount);
        const lineInfo = view.state.doc.line(targetLine);
        const targetPos = Math.min(lineInfo.to, lineInfo.from + Math.max(0, column - 1));
        view.dispatch({
          selection: { anchor: targetPos, head: targetPos },
          scrollIntoView: true,
        });
        view.focus();
      },

      addCursorAbove: () => (viewRef.current ? addCursorAbove(viewRef.current) : false),
      addCursorBelow: () => (viewRef.current ? addCursorBelow(viewRef.current) : false),
    }));

    const getLineText = useCallback((lineNumber: number) => {
      const view = viewRef.current;
      if (!view || lineNumber < 1 || lineNumber > view.state.doc.lines) return '';
      return view.state.doc.line(lineNumber).text;
    }, []);

    const handleStickyJump = useCallback((lineNumber: number, column = 1) => {
      const view = viewRef.current;
      if (!view) return;
      const targetLine = Math.min(Math.max(1, lineNumber), view.state.doc.lines);
      const lineInfo = view.state.doc.line(targetLine);
      const targetPos = Math.min(lineInfo.to, lineInfo.from + Math.max(0, column - 1));
      view.dispatch({
        selection: { anchor: targetPos, head: targetPos },
        effects: EditorView.scrollIntoView(targetPos, { y: 'start', yMargin: 12 }),
      });
      view.focus();
    }, []);

    useEffect(() => {
      if (!settings.showMinimap) return;
      const view = viewRef.current;
      if (!view) return;
      const raf = requestAnimationFrame(() => syncMinimapFromView(view, true));
      return () => cancelAnimationFrame(raf);
    }, [settings.showMinimap, file.id, file.content, syncMinimapFromView]);

    const handleMinimapJump = useCallback((ratio: number) => {
      const view = viewRef.current;
      if (!view) return;
      const scroller = view.scrollDOM;
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      scroller.scrollTop = ratio * maxScroll;
      syncMinimapFromView(view, false);
    }, [syncMinimapFromView]);

    return (
      <div
        className={`w-full h-full overflow-hidden flex-1 flex relative ${
          resolvedTheme.isDark ? 'pc-editor-dark' : 'pc-editor-light'
        }`}
        style={{ backgroundColor: resolvedTheme.background }}
      >
        <div className="flex-1 min-w-0 h-full overflow-hidden relative">
          <div
            ref={containerRef}
            className="w-full h-full overflow-hidden"
            style={{ touchAction: 'pan-x pan-y' }}
          />
          {!isSecondaryPane && (
            <StickyScrollHeader
              enabled={settings.stickyScroll !== false}
              file={file}
              resolvedTheme={resolvedTheme}
              fontSize={settings.fontSize}
              fontStack={fontStack}
              getLineText={getLineText}
              onJumpToLine={handleStickyJump}
            />
          )}
        </div>
        {settings.showMinimap && (
          <EditorMinimap
            lines={minimapState.lines}
            scrollRatio={minimapState.scrollRatio}
            viewportRatio={minimapState.viewportRatio}
            resolvedTheme={resolvedTheme}
            onJumpRatio={handleMinimapJump}
          />
        )}
      </div>
    );
  }
);
CodeEditor.displayName = 'CodeEditor';
