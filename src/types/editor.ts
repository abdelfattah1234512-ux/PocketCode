export type LanguageMode = 'html' | 'css' | 'js' | 'jsx' | 'tsx' | 'json' | 'markdown';
export type FileKind = 'text' | 'image' | 'audio' | 'video';

export interface ProjectFile {
  id: string;
  projectId?: string;
  path: string; // relative e.g. "index.html", "css/style.css", "images/logo.png", "media/song.mp3"
  name: string; // display name e.g. "style.css", "logo.png", "song.mp3"
  kind: FileKind;
  content?: string; // for text files
  blob?: Blob; // for binary assets (images, audio, video)
  mime?: string; // e.g. "image/png", "audio/mpeg", "video/mp4"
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
export type EditorThemeId =
  | 'auto'
  | 'one-dark'
  | 'github-dark'
  | 'github-light'
  | 'dracula'
  | 'monokai'
  | 'solarized-dark'
  | 'solarized-light';
export type FontFamilyOption = 'system-mono' | 'jetbrains' | 'fira';
export type UILanguage = 'en' | 'ar';
export type AiModelOption = string;
export const DEFAULT_AI_MODEL = 'gemini-3.5-flash-lite';

export interface EditorSettings {
  theme: ThemePreference;
  editorTheme?: EditorThemeId;
  stickyScroll?: boolean;
  showMinimap?: boolean;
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
  code: string;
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
export const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'weba']);
export const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'ogv', 'm4v', 'mkv']);

export function isImageFile(pathOrName: string): boolean {
  const ext = pathOrName.split('.').pop()?.toLowerCase() || '';
  return IMAGE_EXTENSIONS.has(ext);
}

export function isAudioFile(pathOrName: string): boolean {
  const ext = pathOrName.split('.').pop()?.toLowerCase() || '';
  return AUDIO_EXTENSIONS.has(ext);
}

export function isVideoFile(pathOrName: string): boolean {
  const ext = pathOrName.split('.').pop()?.toLowerCase() || '';
  return VIDEO_EXTENSIONS.has(ext);
}

export function isMarkdownFile(pathOrName: string): boolean {
  const ext = pathOrName.split('.').pop()?.toLowerCase() || '';
  return ext === 'md' || ext === 'markdown' || ext === 'mdx';
}

export function isBinaryFileKind(kind?: FileKind): boolean {
  return kind === 'image' || kind === 'audio' || kind === 'video';
}

export function detectFileKind(pathOrName: string): FileKind {
  if (isImageFile(pathOrName)) return 'image';
  if (isAudioFile(pathOrName)) return 'audio';
  if (isVideoFile(pathOrName)) return 'video';
  return 'text';
}

export function getMediaMimeType(pathOrName: string): string {
  const ext = pathOrName.split('.').pop()?.toLowerCase() || '';
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'svg':
      return 'image/svg+xml';
    case 'ico':
      return 'image/x-icon';
    case 'avif':
      return 'image/avif';
    case 'bmp':
      return 'image/bmp';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
    case 'opus':
      return 'audio/ogg';
    case 'm4a':
    case 'aac':
      return 'audio/mp4';
    case 'flac':
      return 'audio/flac';
    case 'weba':
      return 'audio/webm';
    case 'mp4':
    case 'm4v':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'ogv':
      return 'video/ogg';
    case 'mkv':
      return 'video/x-matroska';
    case 'html':
    case 'htm':
      return 'text/html';
    case 'css':
      return 'text/css';
    case 'js':
    case 'mjs':
      return 'application/javascript';
    case 'json':
      return 'application/json';
    case 'md':
    case 'markdown':
    case 'mdx':
      return 'text/markdown';
    default:
      return 'application/octet-stream';
  }
}

export function detectLanguageFromName(name: string): LanguageMode {
  const lower = name.toLowerCase();
  if (lower.endsWith('.css') || lower.endsWith('.scss')) return 'css';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.mdx')) return 'markdown';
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
export interface DeletionTombstone {
  id: string;
  type: TombstoneEntityType;
  projectId: string;
  fileId?: string;
  folderPath?: string;
  deletedAt: number;
  synced?: boolean;
}

export type TombstoneEntityType = 'file' | 'folder' | 'project';
