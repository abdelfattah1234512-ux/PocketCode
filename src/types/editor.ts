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

export interface EditorSettings {
  theme: 'dark' | 'light';
  fontSize: number; // e.g. 14, 16
  autoCloseBrackets: boolean;
  autoCloseTags: boolean;
  wordWrap: boolean;
  showShortcutsBar?: boolean;
  explorerWidth?: number; // width in px for desktop/tablet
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
