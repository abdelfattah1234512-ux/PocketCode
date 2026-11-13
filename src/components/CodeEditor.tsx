import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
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
  toggleComment,
} from '@codemirror/commands';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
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
import { buildSearchRegex } from '../utils/projectSearch';

export interface CodeEditorHandle {
  insertText: (text: string, cursorOffsetDelta?: number) => void;
  replaceDocumentContent: (newContent: string) => void;
  handleTab: () => void;
  handleUndo: () => boolean;
  handleRedo: () => boolean;
  handleToggleComment: () => void;
  handleIndent: () => void;
  handleOutdent: () => void;
  duplicateLine: () => boolean;
  moveLineUp: () => boolean;
  moveLineDown: () => boolean;
  deleteLine: () => boolean;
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
  onChangeContent: (content: string) => void;
  onContextualValuesChange?: (state: ContextualValuesState) => void;
  effectiveTheme: 'dark' | 'light';
  settings: EditorSettings;
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  ({ file, allFiles, onChangeContent, onContextualValuesChange, effectiveTheme, settings }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);

    // Live refs so CodeMirror closures never go stale without re-mounting
    const fileRef = useRef(file);
    fileRef.current = file;
    const allFilesRef = useRef(allFiles);
    allFilesRef.current = allFiles;
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const onChangeRef = useRef(onChangeContent);
    onChangeRef.current = onChangeContent;
    const onContextualValuesChangeRef = useRef(onContextualValuesChange);
    onContextualValuesChangeRef.current = onContextualValuesChange;
    const placeholdersRef = useRef<number[]>([]);
    const dismissedPosRef = useRef<number | null>(null);
    const navCompletionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const computeContextualState = (view: EditorView): ContextualValuesState => {
      const pos = view.state.selection.main.head;
      const line = view.state.doc.lineAt(pos);
      const lineBefore = line.text.slice(0, pos - line.from);
      const wordMatch = lineBefore.match(/([a-zA-Z0-9_\-:#\.\>\*\+!@\/]+)$/);
      const wordBefore = wordMatch ? wordMatch[1] : '';
      const textBeforeStart = Math.max(0, pos - 16_000);
      const fullTextBefore = view.state.doc.sliceString(textBeforeStart, pos);
      const fullText = view.state.doc.length <= 60_000 ? view.state.doc.toString() : fullTextBefore;
      const lang = fileRef.current.language;
      const languageMode: LanguageMode = lang === 'css' ? 'css' : lang === 'html' ? 'html' : 'js';

      return getContextualValuesForCursor({
        language: languageMode,
        lineBefore,
        wordBefore,
        fullTextBefore,
        fullText,
        files: allFilesRef.current,
        currentFilePath: fileRef.current.path || fileRef.current.name,
        maxItems: 24,
      });
    };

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
        case 'js':
        default:
          return javascript({ jsx: true, typescript: true });
      }
    };

    const getVisualTheme = (
      size: number,
      fontFamily: EditorSettings['fontFamily'],
      isDarkMode: boolean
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
          caretColor: isDarkMode ? '#38bdf8' : '#0284c7',
        },
        '.cm-gutters': {
          backgroundColor: isDarkMode ? '#18181b' : '#f4f4f5',
          color: isDarkMode ? '#71717a' : '#a1a1aa',
          borderRight: isDarkMode ? '1px solid #27272a' : '1px solid #e4e4e7',
          userSelect: 'none',
        },
        '.cm-activeLine': {
          backgroundColor: isDarkMode ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.03)',
        },
        '.cm-activeLineGutter': {
          backgroundColor: isDarkMode ? '#27272a' : '#e4e4e7',
          color: isDarkMode ? '#f4f4f5' : '#18181b',
        },
        '.cm-selectionMatch': {
          backgroundColor: isDarkMode ? 'rgba(56, 189, 248, 0.2)' : 'rgba(2, 132, 199, 0.16)',
        },
      });
    };

    const buildAutocompleteExtension = (s: EditorSettings) => {
      if (!s.autocompleteEnabled) return [];
      const completionSource = createPocketCodeCompletionSource({
        getLanguage: () => {
          const lang = fileRef.current.language;
          return lang === 'css' ? 'css' : lang === 'html' ? 'html' : 'js';
        },
        getFiles: () => allFilesRef.current,
        getCurrentFilePath: () => fileRef.current.path || fileRef.current.name,
        getMaxItems: () => settingsRef.current.autocompleteMaxItems || 50,
        getEnabled: () => settingsRef.current.autocompleteEnabled,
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
            const leftShift = list.right > window.innerWidth - 16 ? 'right: 0; left: auto;' : 'left: 0; right: auto;';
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

    // Mount CodeMirror once
    useEffect(() => {
      if (!containerRef.current) return;
      const s = settingsRef.current;

      const lintExtension = linter(
        (view) => {
          const currentFile = fileRef.current;
          if (currentFile.kind !== 'text' && currentFile.language !== 'html') {
            return [];
          }
          const docText = view.state.doc.toString();
          const res = validateCode(docText, currentFile.language || 'html');
          return toCodeMirrorDiagnostics(view.state.doc, res.errors);
        },
        { delay: 350 }
      );

      const startState = EditorState.create({
        doc: file.content || '',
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
          highlightSelectionMatches(),
          lintGutter(),
          lintExtension,
          closeBracketsConf.current.of(s.autoCloseBrackets ? closeBrackets() : []),
          tabSizeConf.current.of([
            EditorState.tabSize.of(s.tabSize),
            indentUnit.of(' '.repeat(s.tabSize)),
          ]),
          EditorState.allowMultipleSelections.of(true),
          wordWrapConf.current.of(s.wordWrap ? EditorView.lineWrapping : []),
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          languageConf.current.of(getLanguageExtension(file.language, s.autoCloseTags)),
          themeConf.current.of(effectiveTheme === 'dark' ? oneDark : []),
          fontConf.current.of(getVisualTheme(s.fontSize, s.fontFamily, effectiveTheme === 'dark')),
          autocompleteConf.current.of(buildAutocompleteExtension(s)),
          tagRenameConf.current.of(
            file.language === 'html' && s.autoCloseTags ? autoRenameHtmlTagExtension : []
          ),
          colorPickerConf.current.of(
            file.language === 'css' || file.language === 'html' ? cssColorPickerExtension : []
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
            { key: 'Mod-/', run: toggleComment, preventDefault: true },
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
                const spaces = ' '.repeat(settingsRef.current.tabSize || 2);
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
              onChangeRef.current(update.state.doc.toString());
            }
            if (update.docChanged || update.selectionSet) {
              const head = update.state.selection.main.head;
              if (update.selectionSet && dismissedPosRef.current !== null && head !== dismissedPosRef.current) {
                dismissedPosRef.current = null;
              }
              const ctxState = computeContextualState(update.view);
              onContextualValuesChangeRef.current?.(ctxState);

              // Auto-show compatible value popup when cursor navigates into an empty value slot (e.g. `text-align: |;`)
              if (
                update.selectionSet &&
                !update.docChanged &&
                ctxState.isValuePosition &&
                ctxState.isEmptySlot &&
                ctxState.values.length > 0 &&
                update.view.hasFocus &&
                settingsRef.current.autocompleteEnabled &&
                settingsRef.current.autocompleteAutoShow &&
                dismissedPosRef.current !== head &&
                completionStatus(update.state) !== 'active'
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
            }
          }),
        ],
      });

      const view = new EditorView({
        state: startState,
        parent: containerRef.current,
      });

      viewRef.current = view;
      onContextualValuesChangeRef.current?.(computeContextualState(view));

      return () => {
        if (navCompletionTimerRef.current) clearTimeout(navCompletionTimerRef.current);
        view.destroy();
        viewRef.current = null;
      };
    }, []);

    // Sync active file changes & language extensions
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const s = settingsRef.current;
      const currentDoc = view.state.doc.toString();
      const targetContent = file.content || '';

      const effects = [
        languageConf.current.reconfigure(getLanguageExtension(file.language, s.autoCloseTags)),
        tagRenameConf.current.reconfigure(
          file.language === 'html' && s.autoCloseTags ? autoRenameHtmlTagExtension : []
        ),
        colorPickerConf.current.reconfigure(
          file.language === 'css' || file.language === 'html' ? cssColorPickerExtension : []
        ),
      ];

      if (currentDoc !== targetContent) {
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: targetContent },
          effects,
        });
        placeholdersRef.current = [];
      } else {
        view.dispatch({ effects });
      }
      onContextualValuesChangeRef.current?.(computeContextualState(view));
    }, [file.id, file.language]);

    // Sync theme, font size, font family
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: [
          themeConf.current.reconfigure(effectiveTheme === 'dark' ? oneDark : []),
          fontConf.current.reconfigure(
            getVisualTheme(settings.fontSize, settings.fontFamily, effectiveTheme === 'dark')
          ),
        ],
      });
    }, [effectiveTheme, settings.fontSize, settings.fontFamily]);

    // Sync wordWrap, lineNumbers, tabSize, autoClose, autocomplete settings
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

      replaceDocumentContent: (newContent: string) => {
        const view = viewRef.current;
        if (!view) return;
        const currentDoc = view.state.doc.toString();
        if (currentDoc === newContent) return;
        const head = Math.min(view.state.selection.main.head, newContent.length);
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: newContent },
          selection: { anchor: head, head },
        });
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
        const spaces = ' '.repeat(settingsRef.current.tabSize || 2);
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: spaces },
          selection: { anchor: from + spaces.length, head: from + spaces.length },
          scrollIntoView: true,
        });
        view.focus();
      },

      handleUndo: () => (viewRef.current ? undo(viewRef.current) : false),
      handleRedo: () => (viewRef.current ? redo(viewRef.current) : false),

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
      moveLineUp: () => (viewRef.current ? moveLineUp(viewRef.current) : false),
      moveLineDown: () => (viewRef.current ? moveLineDown(viewRef.current) : false),
      deleteLine: () => (viewRef.current ? deleteLine(viewRef.current) : false),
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
        const newText = docText.replace(regex, replacement);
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

    return (
      <div
        ref={containerRef}
        className="w-full h-full overflow-hidden flex-1 relative"
        style={{ touchAction: 'pan-x pan-y' }}
      />
    );
  }
);
CodeEditor.displayName = 'CodeEditor';
