import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
} from '@codemirror/view';
import {
  defaultHighlightStyle,
  syntaxHighlighting,
  indentOnInput,
  bracketMatching,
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
} from '@codemirror/commands';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { closeBrackets } from '@codemirror/autocomplete';

import { ProjectFile } from '../types/editor';
import {
  AutocompleteContext,
  AutocompleteSuggestion,
  getSuggestions,
} from '../utils/autocompleteEngine';
import { parseSnippetText } from '../utils/snippets';

export interface CodeEditorHandle {
  insertText: (text: string, cursorOffsetDelta?: number) => void;
  insertSuggestion: (suggestion: AutocompleteSuggestion) => void;
  handleTab: () => void;
  handleUndo: () => boolean;
  handleRedo: () => boolean;
  handleToggleComment: () => void;
  handleIndent: () => void;
  handleOutdent: () => void;
  findNext: (query: string, matchCase: boolean) => { current: number; total: number };
  findPrev: (query: string, matchCase: boolean) => { current: number; total: number };
  replaceCurrent: (query: string, replacement: string, matchCase: boolean) => void;
  replaceAll: (query: string, replacement: string, matchCase: boolean) => void;
  goToLine: (lineNumber: number) => void;
  addCursorAbove: () => boolean;
  addCursorBelow: () => boolean;
  focus: () => void;
}

interface CodeEditorProps {
  file: ProjectFile;
  onChangeContent: (content: string) => void;
  onSuggestionsChange: (suggestions: AutocompleteSuggestion[]) => void;
  theme: 'dark' | 'light';
  fontSize: number;
  wordWrap: boolean;
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  ({ file, onChangeContent, onSuggestionsChange, theme, fontSize, wordWrap }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);

    // Dynamic compartments for switching language, theme, font size, word wrap
    const languageConf = useRef(new Compartment());
    const themeConf = useRef(new Compartment());
    const fontConf = useRef(new Compartment());
    const wordWrapConf = useRef(new Compartment());

    // Placeholders stack for snippet Tab-jumping
    const placeholdersRef = useRef<number[]>([]);

    const getLanguageExtension = (lang: ProjectFile['language']) => {
      switch (lang) {
        case 'html':
          return html({ autoCloseTags: true });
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

    const getFontSizeTheme = (size: number) => {
      return EditorView.theme({
        '&': {
          fontSize: `${size}px`,
          height: '100%',
        },
        '.cm-scroller': {
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
          lineHeight: '1.5',
          overflow: 'auto',
          paddingBottom: '120px', // Extra bottom scroll padding for mobile keyboard
        },
        '.cm-content': {
          caretColor: theme === 'dark' ? '#38bdf8' : '#0284c7',
        },
        '.cm-gutters': {
          backgroundColor: theme === 'dark' ? '#18181b' : '#f4f4f5',
          color: theme === 'dark' ? '#71717a' : '#a1a1aa',
          borderRight: theme === 'dark' ? '1px solid #27272a' : '1px solid #e4e4e7',
          userSelect: 'none',
        },
        '.cm-activeLine': {
          backgroundColor: theme === 'dark' ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.03)',
        },
        '.cm-activeLineGutter': {
          backgroundColor: theme === 'dark' ? '#27272a' : '#e4e4e7',
          color: theme === 'dark' ? '#f4f4f5' : '#18181b',
        },
      });
    };

    // Calculate suggestions based on cursor position
    const updateSuggestions = (view: EditorView) => {
      const state = view.state;
      const pos = state.selection.main.head;
      const line = state.doc.lineAt(pos);
      const lineBefore = line.text.slice(0, pos - line.from);
      const fullTextBefore = state.doc.sliceString(0, pos);

      // Match current word at cursor
      const wordMatch = lineBefore.match(/([a-zA-Z0-9_\-:#\.\>\*\+!]+)$/);
      const wordBefore = wordMatch ? wordMatch[1] : '';

      const context: AutocompleteContext = {
        language: file.language === 'css' ? 'css' : file.language === 'html' ? 'html' : 'js',
        lineBefore,
        wordBefore,
        fullTextBefore,
      };

      const suggestions = getSuggestions(context);
      onSuggestionsChange(suggestions);
    };

    // Initialize CodeMirror instance
    useEffect(() => {
      if (!containerRef.current) return;

      const startState = EditorState.create({
        doc: file.content,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          EditorState.allowMultipleSelections.of(true),
          wordWrapConf.current.of(wordWrap ? EditorView.lineWrapping : []),
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          languageConf.current.of(getLanguageExtension(file.language)),
          themeConf.current.of(theme === 'dark' ? oneDark : []),
          fontConf.current.of(getFontSizeTheme(fontSize)),
          keymap.of([
            ...defaultKeymap,
            ...historyKeymap,
            { key: 'Alt-ArrowUp', run: addCursorAbove },
            { key: 'Alt-ArrowDown', run: addCursorBelow },
            { key: 'Shift-Alt-ArrowUp', run: addCursorAbove },
            { key: 'Shift-Alt-ArrowDown', run: addCursorBelow },
            {
              key: 'Tab',
              run: (view) => {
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
                // Default indent
                view.dispatch(view.state.update(view.state.replaceSelection('  ')));
                return true;
              },
            },
          ]),
          EditorView.contentAttributes.of({
            autocorrect: 'off',
            autocapitalize: 'none',
            spellcheck: 'false',
            autocomplete: 'off',
            'data-enable-grammarly': 'false',
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              const newContent = update.state.doc.toString();
              onChangeContent(newContent);
            }
            if (update.docChanged || update.selectionSet) {
              updateSuggestions(update.view);
            }
          }),
        ],
      });

      const view = new EditorView({
        state: startState,
        parent: containerRef.current,
      });

      viewRef.current = view;

      // Initial suggestions
      updateSuggestions(view);

      return () => {
        view.destroy();
      };
    }, []); // Mount once

    // Sync file content when active file changes
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;

      const currentDoc = view.state.doc.toString();
      if (currentDoc !== file.content) {
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: file.content },
          effects: languageConf.current.reconfigure(getLanguageExtension(file.language)),
        });
        placeholdersRef.current = [];
        updateSuggestions(view);
      } else {
        view.dispatch({
          effects: languageConf.current.reconfigure(getLanguageExtension(file.language)),
        });
      }
    }, [file.id, file.language]);

    // Update theme and font size configuration
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: [
          themeConf.current.reconfigure(theme === 'dark' ? oneDark : []),
          fontConf.current.reconfigure(getFontSizeTheme(fontSize)),
        ],
      });
    }, [theme, fontSize]);

    // Update word wrap configuration
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: wordWrapConf.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
      });
    }, [wordWrap]);

    // Expose handles to parent for mobile accessory keys, suggestion clicks, find/replace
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

      insertSuggestion: (suggestion: AutocompleteSuggestion) => {
        const view = viewRef.current;
        if (!view) return;

        const pos = view.state.selection.main.head;
        const line = view.state.doc.lineAt(pos);
        const lineBefore = line.text.slice(0, pos - line.from);

        // Find the word / prefix currently being typed to replace
        let replaceFrom = pos;
        if (suggestion.isEmmet) {
          const emmetMatch = lineBefore.match(/([a-zA-Z0-9_\-:#\.\>\*\+!]+)$/);
          if (emmetMatch) {
            replaceFrom = line.from + emmetMatch.index!;
          }
        } else if (lineBefore.endsWith('</')) {
          replaceFrom = pos;
        } else if (lineBefore.endsWith('<')) {
          replaceFrom = pos;
        } else {
          const match = lineBefore.match(/([a-zA-Z0-9_\-:]+)$/);
          if (match) {
            replaceFrom = line.from + match.index!;
          }
        }

        // Parse snippet placeholders ($0, $1, $2...)
        const rawTemplate = suggestion.insertText;
        const parsed = parseSnippetText(rawTemplate);

        const insertText = parsed.text;
        const cursorAnchor = replaceFrom + parsed.cursorOffset;

        // Save subsequent placeholder positions for Tab jumping
        if (parsed.placeholders.length > 1) {
          placeholdersRef.current = parsed.placeholders.slice(1).map((p) => replaceFrom + p.start);
        } else {
          placeholdersRef.current = [];
        }

        view.dispatch({
          changes: { from: replaceFrom, to: pos, insert: insertText },
          selection: { anchor: cursorAnchor, head: cursorAnchor },
          scrollIntoView: true,
        });

        view.focus();
      },

      handleTab: () => {
        const view = viewRef.current;
        if (!view) return;

        if (placeholdersRef.current.length > 0) {
          const nextPos = placeholdersRef.current.shift()!;
          if (nextPos <= view.state.doc.length) {
            view.dispatch({
              selection: { anchor: nextPos, head: nextPos },
              scrollIntoView: true,
            });
            return;
          }
        }

        // Otherwise insert 2 spaces
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: '  ' },
          selection: { anchor: from + 2, head: from + 2 },
          scrollIntoView: true,
        });
      },

      handleUndo: () => {
        const view = viewRef.current;
        if (!view) return false;
        return undo(view);
      },

      handleRedo: () => {
        const view = viewRef.current;
        if (!view) return false;
        return redo(view);
      },

      handleToggleComment: () => {
        const view = viewRef.current;
        if (!view) return;

        const { from, to } = view.state.selection.main;
        const startLine = view.state.doc.lineAt(from);
        const endLine = view.state.doc.lineAt(to);
        const lang = file.language;

        // Toggle comments per language
        if (lang === 'html') {
          const lineText = startLine.text;
          if (lineText.trim().startsWith('<!--') && lineText.trim().endsWith('-->')) {
            const uncommented = lineText.replace(/^\s*<!--\s?/, '').replace(/\s?-->\s*$/, '');
            view.dispatch({
              changes: { from: startLine.from, to: startLine.to, insert: uncommented },
            });
          } else {
            const commented = `<!-- ${lineText} -->`;
            view.dispatch({
              changes: { from: startLine.from, to: startLine.to, insert: commented },
            });
          }
        } else if (lang === 'css') {
          const lineText = startLine.text;
          if (lineText.trim().startsWith('/*') && lineText.trim().endsWith('*/')) {
            const uncommented = lineText.replace(/^\s*\/\*\s?/, '').replace(/\s?\*\/\s*$/, '');
            view.dispatch({
              changes: { from: startLine.from, to: startLine.to, insert: uncommented },
            });
          } else {
            const commented = `/* ${lineText} */`;
            view.dispatch({
              changes: { from: startLine.from, to: startLine.to, insert: commented },
            });
          }
        } else {
          // JS: single line //
          const lineText = startLine.text;
          if (lineText.trim().startsWith('//')) {
            const uncommented = lineText.replace(/^(\s*)\/\/\s?/, '$1');
            view.dispatch({
              changes: { from: startLine.from, to: startLine.to, insert: uncommented },
            });
          } else {
            const commented = `// ${lineText}`;
            view.dispatch({
              changes: { from: startLine.from, to: startLine.to, insert: commented },
            });
          }
        }
      },

      handleIndent: () => {
        const view = viewRef.current;
        if (!view) return;
        indentMore(view);
      },

      handleOutdent: () => {
        const view = viewRef.current;
        if (!view) return;
        indentLess(view);
      },

      findNext: (query: string, matchCase: boolean) => {
        const view = viewRef.current;
        if (!view || !query) return { current: 0, total: 0 };

        const docText = view.state.doc.toString();
        const flags = matchCase ? 'g' : 'gi';
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const matches = [...docText.matchAll(new RegExp(escaped, flags))];

        if (matches.length === 0) return { current: 0, total: 0 };

        const currentPos = view.state.selection.main.head;
        let nextMatch = matches.find((m) => m.index! > currentPos);
        if (!nextMatch) nextMatch = matches[0];

        const matchIndex = matches.indexOf(nextMatch) + 1;
        const start = nextMatch.index!;
        const end = start + query.length;

        view.dispatch({
          selection: { anchor: start, head: end },
          scrollIntoView: true,
        });

        return { current: matchIndex, total: matches.length };
      },

      findPrev: (query: string, matchCase: boolean) => {
        const view = viewRef.current;
        if (!view || !query) return { current: 0, total: 0 };

        const docText = view.state.doc.toString();
        const flags = matchCase ? 'g' : 'gi';
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const matches = [...docText.matchAll(new RegExp(escaped, flags))];

        if (matches.length === 0) return { current: 0, total: 0 };

        const currentPos = view.state.selection.main.head;
        const prevMatches = matches.filter((m) => m.index! < currentPos);
        const prevMatch = prevMatches.length > 0 ? prevMatches[prevMatches.length - 1] : matches[matches.length - 1];

        const matchIndex = matches.indexOf(prevMatch) + 1;
        const start = prevMatch.index!;
        const end = start + query.length;

        view.dispatch({
          selection: { anchor: start, head: end },
          scrollIntoView: true,
        });

        return { current: matchIndex, total: matches.length };
      },

      replaceCurrent: (query: string, replacement: string, matchCase: boolean) => {
        const view = viewRef.current;
        if (!view || !query) return;

        const sel = view.state.selection.main;
        const selText = view.state.sliceDoc(sel.from, sel.to);
        const matches = matchCase ? selText === query : selText.toLowerCase() === query.toLowerCase();

        if (matches) {
          view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: replacement },
            selection: { anchor: sel.from + replacement.length, head: sel.from + replacement.length },
            scrollIntoView: true,
          });
        }
      },

      replaceAll: (query: string, replacement: string, matchCase: boolean) => {
        const view = viewRef.current;
        if (!view || !query) return;

        const docText = view.state.doc.toString();
        const flags = matchCase ? 'g' : 'gi';
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const newText = docText.replace(new RegExp(escaped, flags), replacement);

        if (newText !== docText) {
          view.dispatch({
            changes: { from: 0, to: docText.length, insert: newText },
            scrollIntoView: true,
          });
        }
      },

      goToLine: (lineNumber: number) => {
        const view = viewRef.current;
        if (!view) return;
        const lineCount = view.state.doc.lines;
        const targetLine = Math.min(Math.max(1, lineNumber), lineCount);
        const lineInfo = view.state.doc.line(targetLine);
        view.dispatch({
          selection: { anchor: lineInfo.from, head: lineInfo.to },
          scrollIntoView: true,
        });
        view.focus();
      },

      addCursorAbove: () => {
        const view = viewRef.current;
        if (!view) return false;
        return addCursorAbove(view);
      },

      addCursorBelow: () => {
        const view = viewRef.current;
        if (!view) return false;
        return addCursorBelow(view);
      },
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
