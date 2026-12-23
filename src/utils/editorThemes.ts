import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { oneDark } from '@codemirror/theme-one-dark';
import type { EditorThemeId } from '../types/editor';

export interface EditorThemeMeta {
  id: EditorThemeId;
  label: string;
  labelAr: string;
  mode: 'auto' | 'dark' | 'light';
  swatches: [string, string, string, string];
}

export interface ResolvedEditorTheme {
  id: Exclude<EditorThemeId, 'auto'> | 'default-light';
  isDark: boolean;
  background: string;
  gutterBg: string;
  gutterFg: string;
  activeLine: string;
  activeGutterBg: string;
  activeGutterFg: string;
  border: string;
  caret: string;
  selection: string;
  selectionMatch: string;
  stickyBg: string;
  stickyText: string;
  stickyHoverBg: string;
  extension: Extension;
}

export const EDITOR_THEMES: EditorThemeMeta[] = [
  {
    id: 'auto',
    label: 'Auto (Follow UI)',
    labelAr: 'تلقائي (يتبع المظهر)',
    mode: 'auto',
    swatches: ['#282c34', '#61afef', '#e5e7eb', '#0284c7'],
  },
  {
    id: 'one-dark',
    label: 'One Dark',
    labelAr: 'One Dark',
    mode: 'dark',
    swatches: ['#282c34', '#c678dd', '#98c379', '#61afef'],
  },
  {
    id: 'github-dark',
    label: 'GitHub Dark',
    labelAr: 'GitHub Dark',
    mode: 'dark',
    swatches: ['#0d1117', '#ff7b72', '#a5d6ff', '#d2a8ff'],
  },
  {
    id: 'dracula',
    label: 'Dracula',
    labelAr: 'Dracula',
    mode: 'dark',
    swatches: ['#282a36', '#ff79c6', '#50fa7b', '#f1fa8c'],
  },
  {
    id: 'monokai',
    label: 'Monokai',
    labelAr: 'Monokai',
    mode: 'dark',
    swatches: ['#272822', '#f92672', '#a6e22e', '#e6db74'],
  },
  {
    id: 'solarized-dark',
    label: 'Solarized Dark',
    labelAr: 'Solarized Dark',
    mode: 'dark',
    swatches: ['#002b36', '#268bd2', '#2aa198', '#859900'],
  },
  {
    id: 'github-light',
    label: 'GitHub Light',
    labelAr: 'GitHub Light',
    mode: 'light',
    swatches: ['#ffffff', '#cf222e', '#0550ae', '#8250df'],
  },
  {
    id: 'solarized-light',
    label: 'Solarized Light',
    labelAr: 'Solarized Light',
    mode: 'light',
    swatches: ['#fdf6e3', '#268bd2', '#2aa198', '#859900'],
  },
];

interface ThemeColors {
  bg: string;
  fg: string;
  gutterBg: string;
  gutterFg: string;
  activeLine: string;
  activeGutterBg: string;
  activeGutterFg: string;
  border: string;
  caret: string;
  selection: string;
  selectionMatch: string;
  stickyBg: string;
  stickyText: string;
  stickyHoverBg: string;
  keyword: string;
  string: string;
  comment: string;
  variable: string;
  fn: string;
  number: string;
  type: string;
  tag: string;
  attr: string;
  operator: string;
  invalid: string;
}

function buildCustomTheme(isDark: boolean, c: ThemeColors): ResolvedEditorTheme {
  const editorTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: c.bg,
        color: c.fg,
      },
      '.cm-content': {
        caretColor: c.caret,
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: c.caret,
      },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
        {
          backgroundColor: c.selection,
        },
      '.cm-gutters': {
        backgroundColor: c.gutterBg,
        color: c.gutterFg,
        borderRight: `1px solid ${c.border}`,
      },
      '.cm-activeLine': {
        backgroundColor: c.activeLine,
      },
      '.cm-activeLineGutter': {
        backgroundColor: c.activeGutterBg,
        color: c.activeGutterFg,
      },
      '.cm-selectionMatch': {
        backgroundColor: c.selectionMatch,
      },
      '.cm-matchingBracket, .cm-nonmatchingBracket': {
        backgroundColor: isDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(15, 23, 42, 0.14)',
        outline: isDark ? '1px solid rgba(148, 163, 184, 0.4)' : '1px solid rgba(15, 23, 42, 0.25)',
      },
    },
    { dark: isDark }
  );

  const highlightStyle = HighlightStyle.define([
    { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.moduleKeyword, t.definitionKeyword], color: c.keyword },
    { tag: [t.string, t.special(t.string), t.regexp], color: c.string },
    { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: c.comment, fontStyle: 'italic' },
    { tag: [t.variableName, t.propertyName], color: c.variable },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: c.fn },
    { tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom], color: c.number },
    { tag: [t.typeName, t.className, t.namespace, t.macroName], color: c.type },
    { tag: [t.tagName], color: c.tag },
    { tag: [t.attributeName], color: c.attr },
    { tag: [t.operator, t.punctuation, t.separator], color: c.operator },
    { tag: [t.meta, t.processingInstruction], color: c.keyword },
    { tag: [t.heading], color: c.fn, fontWeight: 'bold' },
    { tag: [t.link], color: c.string, textDecoration: 'underline' },
    { tag: [t.invalid], color: c.invalid },
  ]);

  return {
    id: 'one-dark',
    isDark,
    background: c.bg,
    gutterBg: c.gutterBg,
    gutterFg: c.gutterFg,
    activeLine: c.activeLine,
    activeGutterBg: c.activeGutterBg,
    activeGutterFg: c.activeGutterFg,
    border: c.border,
    caret: c.caret,
    selection: c.selection,
    selectionMatch: c.selectionMatch,
    stickyBg: c.stickyBg,
    stickyText: c.stickyText,
    stickyHoverBg: c.stickyHoverBg,
    extension: [editorTheme, syntaxHighlighting(highlightStyle)],
  };
}

const GITHUB_DARK = buildCustomTheme(true, {
  bg: '#0d1117',
  fg: '#e6edf3',
  gutterBg: '#0d1117',
  gutterFg: '#6e7681',
  activeLine: 'rgba(110, 118, 129, 0.14)',
  activeGutterBg: 'rgba(110, 118, 129, 0.16)',
  activeGutterFg: '#e6edf3',
  border: '#21262d',
  caret: '#58a6ff',
  selection: 'rgba(56, 139, 253, 0.3)',
  selectionMatch: 'rgba(56, 139, 253, 0.22)',
  stickyBg: '#161b22',
  stickyText: '#c9d1d9',
  stickyHoverBg: '#21262d',
  keyword: '#ff7b72',
  string: '#a5d6ff',
  comment: '#8b949e',
  variable: '#e6edf3',
  fn: '#d2a8ff',
  number: '#79c0ff',
  type: '#ffa657',
  tag: '#7ee787',
  attr: '#79c0ff',
  operator: '#c9d1d9',
  invalid: '#f85149',
});
GITHUB_DARK.id = 'github-dark';

const GITHUB_LIGHT = buildCustomTheme(false, {
  bg: '#ffffff',
  fg: '#24292f',
  gutterBg: '#f6f8fa',
  gutterFg: '#8c959f',
  activeLine: 'rgba(234, 238, 242, 0.6)',
  activeGutterBg: '#eaeef2',
  activeGutterFg: '#24292f',
  border: '#d0d7de',
  caret: '#0969da',
  selection: 'rgba(9, 105, 218, 0.2)',
  selectionMatch: 'rgba(9, 105, 218, 0.14)',
  stickyBg: '#f6f8fa',
  stickyText: '#24292f',
  stickyHoverBg: '#eaeef2',
  keyword: '#cf222e',
  string: '#0a3069',
  comment: '#6e7781',
  variable: '#24292f',
  fn: '#8250df',
  number: '#0550ae',
  type: '#953800',
  tag: '#116329',
  attr: '#0550ae',
  operator: '#24292f',
  invalid: '#a40e26',
});
GITHUB_LIGHT.id = 'github-light';

const DRACULA = buildCustomTheme(true, {
  bg: '#282a36',
  fg: '#f8f8f2',
  gutterBg: '#232530',
  gutterFg: '#6272a4',
  activeLine: 'rgba(68, 71, 90, 0.45)',
  activeGutterBg: '#44475a',
  activeGutterFg: '#f8f8f2',
  border: '#3b3e4f',
  caret: '#f8f8f2',
  selection: 'rgba(68, 71, 90, 0.85)',
  selectionMatch: 'rgba(139, 233, 253, 0.2)',
  stickyBg: '#21222c',
  stickyText: '#f8f8f2',
  stickyHoverBg: '#343746',
  keyword: '#ff79c6',
  string: '#f1fa8c',
  comment: '#6272a4',
  variable: '#f8f8f2',
  fn: '#50fa7b',
  number: '#bd93f9',
  type: '#8be9fd',
  tag: '#ff79c6',
  attr: '#50fa7b',
  operator: '#ff79c6',
  invalid: '#ff5555',
});
DRACULA.id = 'dracula';

const MONOKAI = buildCustomTheme(true, {
  bg: '#272822',
  fg: '#f8f8f2',
  gutterBg: '#21221d',
  gutterFg: '#75715e',
  activeLine: 'rgba(62, 61, 50, 0.65)',
  activeGutterBg: '#3e3d32',
  activeGutterFg: '#f8f8f2',
  border: '#3b3a32',
  caret: '#f8f8f0',
  selection: 'rgba(73, 72, 62, 0.9)',
  selectionMatch: 'rgba(102, 217, 239, 0.22)',
  stickyBg: '#1e1f1c',
  stickyText: '#f8f8f2',
  stickyHoverBg: '#353630',
  keyword: '#f92672',
  string: '#e6db74',
  comment: '#75715e',
  variable: '#f8f8f2',
  fn: '#a6e22e',
  number: '#ae81ff',
  type: '#66d9ef',
  tag: '#f92672',
  attr: '#a6e22e',
  operator: '#f92672',
  invalid: '#f44747',
});
MONOKAI.id = 'monokai';

const SOLARIZED_DARK = buildCustomTheme(true, {
  bg: '#002b36',
  fg: '#839496',
  gutterBg: '#073642',
  gutterFg: '#586e75',
  activeLine: 'rgba(7, 54, 66, 0.75)',
  activeGutterBg: '#094352',
  activeGutterFg: '#93a1a1',
  border: '#0a4654',
  caret: '#d30102',
  selection: 'rgba(7, 54, 66, 0.95)',
  selectionMatch: 'rgba(42, 161, 152, 0.25)',
  stickyBg: '#073642',
  stickyText: '#93a1a1',
  stickyHoverBg: '#0a4654',
  keyword: '#859900',
  string: '#2aa198',
  comment: '#586e75',
  variable: '#839496',
  fn: '#268bd2',
  number: '#d33682',
  type: '#b58900',
  tag: '#268bd2',
  attr: '#93a1a1',
  operator: '#859900',
  invalid: '#dc322f',
});
SOLARIZED_DARK.id = 'solarized-dark';

const SOLARIZED_LIGHT = buildCustomTheme(false, {
  bg: '#fdf6e3',
  fg: '#657b83',
  gutterBg: '#eee8d5',
  gutterFg: '#93a1a1',
  activeLine: 'rgba(238, 232, 213, 0.75)',
  activeGutterBg: '#e4dec9',
  activeGutterFg: '#586e75',
  border: '#ddd6c1',
  caret: '#657b83',
  selection: 'rgba(238, 232, 213, 0.95)',
  selectionMatch: 'rgba(38, 139, 210, 0.16)',
  stickyBg: '#eee8d5',
  stickyText: '#586e75',
  stickyHoverBg: '#e4dec9',
  keyword: '#859900',
  string: '#2aa198',
  comment: '#93a1a1',
  variable: '#657b83',
  fn: '#268bd2',
  number: '#d33682',
  type: '#b58900',
  tag: '#268bd2',
  attr: '#586e75',
  operator: '#859900',
  invalid: '#dc322f',
});
SOLARIZED_LIGHT.id = 'solarized-light';

const ONE_DARK_RESOLVED: ResolvedEditorTheme = {
  id: 'one-dark',
  isDark: true,
  background: '#282c34',
  gutterBg: '#18181b',
  gutterFg: '#71717a',
  activeLine: 'rgba(255, 255, 255, 0.04)',
  activeGutterBg: '#27272a',
  activeGutterFg: '#f4f4f5',
  border: '#27272a',
  caret: '#38bdf8',
  selection: 'rgba(62, 68, 81, 0.8)',
  selectionMatch: 'rgba(56, 189, 248, 0.2)',
  stickyBg: '#21252b',
  stickyText: '#abb2bf',
  stickyHoverBg: '#2c313c',
  extension: oneDark,
};

const DEFAULT_LIGHT_RESOLVED: ResolvedEditorTheme = {
  id: 'default-light',
  isDark: false,
  background: '#ffffff',
  gutterBg: '#f4f4f5',
  gutterFg: '#a1a1aa',
  activeLine: 'rgba(0, 0, 0, 0.03)',
  activeGutterBg: '#e4e4e7',
  activeGutterFg: '#18181b',
  border: '#e4e4e7',
  caret: '#0284c7',
  selection: 'rgba(2, 132, 199, 0.16)',
  selectionMatch: 'rgba(2, 132, 199, 0.16)',
  stickyBg: '#f8fafc',
  stickyText: '#334155',
  stickyHoverBg: '#e2e8f0',
  extension: syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
};

export function resolveEditorTheme(
  themeId: EditorThemeId | undefined,
  effectiveTheme: 'dark' | 'light'
): ResolvedEditorTheme {
  const chosen = themeId && themeId !== 'auto' ? themeId : effectiveTheme === 'dark' ? 'one-dark' : 'default-light';
  switch (chosen) {
    case 'github-dark':
      return GITHUB_DARK;
    case 'github-light':
      return GITHUB_LIGHT;
    case 'dracula':
      return DRACULA;
    case 'monokai':
      return MONOKAI;
    case 'solarized-dark':
      return SOLARIZED_DARK;
    case 'solarized-light':
      return SOLARIZED_LIGHT;
    case 'one-dark':
      return ONE_DARK_RESOLVED;
    case 'default-light':
    default:
      return DEFAULT_LIGHT_RESOLVED;
  }
}
