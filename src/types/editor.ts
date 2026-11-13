export type LanguageMode = 'html' | 'css' | 'js' | 'jsx' | 'tsx' | 'json';
export type FileKind = 'text' | 'image';

export interface ProjectFile {
  id: string;
  projectId?: string;
  path: string; // relative e.g. "index.html", "css/style.css", "images/logo.png"
  name: string; // display name e.g. "style.css", "logo.png"
  kind: FileKind;
  content?: string; // for text files
  blob?: Blob; // for images
  mime?: string; // e.g. "image/png"
  size: number;
  updatedAt: number;
  language?: LanguageMode;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export type ThemePreference = 'dark' | 'light' | 'system';
export type FontFamilyOption = 'system-mono' | 'jetbrains' | 'fira';
export type UILanguage = 'en' | 'ar';
export type AiModelOption = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export interface EditorSettings {
  theme: ThemePreference;
  language: UILanguage;
  fontSize: number; // e.g. 14, 16
  fontFamily: FontFamilyOption;
  tabSize: 2 | 4;
  lineNumbers: boolean;
  autoCloseBrackets: boolean;
  autoCloseTags: boolean;
  wordWrap: boolean;
  autosaveDelay: number; // ms e.g. 500
  formatOnSave: boolean;
  autocompleteEnabled: boolean;
  autocompleteAutoShow: boolean;
  autocompleteMaxItems: number;
  showAccessoryBar: boolean;
  showShortcutsBar?: boolean;
  explorerWidth?: number; // width in px for desktop/tablet
  aiEnabled?: boolean;
  aiApiKey?: string;
  aiModel?: AiModelOption;
}

export type ExerciseTopic =
  | 'html-basics'
  | 'css-basics'
  | 'flexbox'
  | 'grid'
  | 'js-basics'
  | 'dom';

export interface ExerciseCheck {
  label: string;
  explanation?: string;
  test: (doc: Document, win: Window) => boolean;
}

export interface LearningExercise {
  id: string;
  topic: ExerciseTopic;
  order: number;
  title: string;
  instructions: string;
  hint: string;
  starter: {
    html: string;
    css: string;
    js: string;
  };
  checks: ExerciseCheck[];
}

export interface ExerciseCheckResult {
  label: string;
  passed: boolean;
  explanation?: string;
}

export interface LearningProgress {
  stars: number;
  completedIds: string[];
  currentExerciseId: string | null;
  sandboxCodeByExercise: Record<string, { html: string; css: string; js: string }>;
}

export function resolveEffectiveTheme(
  theme: ThemePreference,
  systemDark?: boolean
): 'dark' | 'light' {
  if (theme === 'system') {
    if (typeof systemDark === 'boolean') {
      return systemDark ? 'dark' : 'light';
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  }
  return theme;
}

export function getFontFamilyStack(fontFamily: FontFamilyOption): string {
  switch (fontFamily) {
    case 'jetbrains':
      return "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    case 'fira':
      return "'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    case 'system-mono':
    default:
      return "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";
  }
}

export const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'ico', 'avif', 'bmp']);

export function isImageFile(pathOrName: string): boolean {
  const ext = pathOrName.split('.').pop()?.toLowerCase() || '';
  return IMAGE_EXTENSIONS.has(ext);
}

export function detectLanguageFromName(name: string): LanguageMode {
  const lower = name.toLowerCase();
  if (lower.endsWith('.css') || lower.endsWith('.scss')) return 'css';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.ts')) return 'js';
  return 'html';
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
