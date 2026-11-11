export type LanguageMode = 'html' | 'css' | 'js' | 'jsx' | 'tsx' | 'json';

export interface ProjectFile {
  id: string;
  name: string;
  language: LanguageMode;
  content: string;
  updatedAt: number;
}

export interface EditorSettings {
  theme: 'dark' | 'light';
  fontSize: number; // e.g. 14, 16
  autoCloseBrackets: boolean;
  autoCloseTags: boolean;
  wordWrap: boolean;
  showShortcutsBar?: boolean;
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
