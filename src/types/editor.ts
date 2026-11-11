export type LanguageMode = 'html' | 'css' | 'js';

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

export function detectLanguageFromName(name: string): 'html' | 'css' | 'js' {
  const lower = name.toLowerCase();
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.ts')) return 'js';
  return 'html';
}
