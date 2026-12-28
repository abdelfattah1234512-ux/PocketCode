import { ProjectFile, EditorSettings, detectLanguageFromName } from '../types/editor';

const STORAGE_FILES_KEY = 'pocketcode_files_v1';
const STORAGE_ACTIVE_FILE_KEY = 'pocketcode_active_file_id';
const STORAGE_SETTINGS_KEY = 'pocketcode_settings_v1';

const DEFAULT_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>PocketCode Playground</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <div class="card">
    <div class="badge">Offline Ready</div>
    <h1>Hello World</h1>
    <p>PocketCode running 100% offline on your device.</p>
    
    <div class="counter-box">
      <span class="count-label">Taps:</span>
      <span id="counter" class="count-value">0</span>
    </div>

    <div class="actions">
      <button id="btn-tap" class="primary-btn">Tap Me</button>
      <button id="btn-reset" class="secondary-btn">Reset</button>
    </div>
  </div>

  <script src="script.js"></script>
</body>
</html>`;

const DEFAULT_CSS = `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%);
  color: #f8fafc;
  padding: 20px;
}

.card {
  background: rgba(30, 41, 59, 0.7);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 20px;
  padding: 28px;
  max-width: 380px;
  width: 100%;
  text-align: center;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3);
}

.badge {
  display: inline-block;
  background: #38bdf8;
  color: #0f172a;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  padding: 4px 10px;
  border-radius: 9999px;
  margin-bottom: 16px;
}

h1 {
  font-size: 26px;
  font-weight: 800;
  margin-bottom: 8px;
  background: linear-gradient(90deg, #38bdf8, #818cf8);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

p {
  color: #94a3b8;
  font-size: 14px;
  line-height: 1.5;
  margin-bottom: 24px;
}

.counter-box {
  background: rgba(15, 23, 42, 0.6);
  border-radius: 12px;
  padding: 12px;
  margin-bottom: 24px;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
}

.count-label {
  font-size: 13px;
  color: #64748b;
  text-transform: uppercase;
  font-weight: 600;
}

.count-value {
  font-size: 28px;
  font-weight: 800;
  color: #38bdf8;
}

.actions {
  display: flex;
  gap: 12px;
}

button {
  flex: 1;
  padding: 12px;
  border-radius: 12px;
  border: none;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.1s ease, opacity 0.2s;
}

button:active {
  transform: scale(0.97);
}

.primary-btn {
  background: linear-gradient(135deg, #0284c7, #6366f1);
  color: #ffffff;
}

.secondary-btn {
  background: rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
}`;

const DEFAULT_JS = `// Interactive code executed offline
let count = 0;
const counter = document.getElementById('counter');
const btnTap = document.getElementById('btn-tap');
const btnReset = document.getElementById('btn-reset');

btnTap.addEventListener('click', () => {
  count++;
  counter.textContent = count;
  console.log('Count updated to:', count);
});

btnReset.addEventListener('click', () => {
  count = 0;
  counter.textContent = count;
  console.log('Counter reset');
});

console.log('PocketCode script initialized successfully!');`;

export const INITIAL_FILES: ProjectFile[] = [
  {
    id: 'f-html',
    path: 'index.html',
    name: 'index.html',
    kind: 'text',
    language: 'html',
    content: DEFAULT_HTML,
    size: DEFAULT_HTML.length,
    updatedAt: Date.now(),
  },
  {
    id: 'f-css',
    path: 'styles.css',
    name: 'styles.css',
    kind: 'text',
    language: 'css',
    content: DEFAULT_CSS,
    size: DEFAULT_CSS.length,
    updatedAt: Date.now(),
  },
  {
    id: 'f-js',
    path: 'script.js',
    name: 'script.js',
    kind: 'text',
    language: 'js',
    content: DEFAULT_JS,
    size: DEFAULT_JS.length,
    updatedAt: Date.now(),
  },
];

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'dark',
  editorTheme: 'auto',
  stickyScroll: true,
  showMinimap: false,
  language: 'en',
  fontSize: 14,
  fontFamily: 'system-mono',
  tabSize: 2,
  lineNumbers: true,
  autoCloseBrackets: true,
  autoCloseTags: true,
  wordWrap: true,
  autosaveDelay: 500,
  formatOnSave: false,
  autocompleteEnabled: true,
  autocompleteAutoShow: true,
  autocompleteMaxItems: 50,
  showAccessoryBar: true,
  showShortcutsBar: true,
  aiEnabled: false,
  aiModel: 'gemini-3.5-flash-lite',
};

export function loadFilesFromStorage(): ProjectFile[] {
  if (typeof window === 'undefined' || !window.localStorage) return INITIAL_FILES;
  try {
    const raw = localStorage.getItem(STORAGE_FILES_KEY);
    if (!raw) return INITIAL_FILES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_FILES;
  } catch {
    return INITIAL_FILES;
  }
}

export function saveFilesToStorage(files: ProjectFile[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(files));
  } catch {
    // Ignore storage quota
  }
}

export function loadActiveFileId(): string {
  if (typeof window === 'undefined' || !window.localStorage) return 'f-html';
  try {
    return localStorage.getItem(STORAGE_ACTIVE_FILE_KEY) || 'f-html';
  } catch {
    return 'f-html';
  }
}

export function saveActiveFileId(id: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(STORAGE_ACTIVE_FILE_KEY, id);
  } catch {
    // Ignore
  }
}

export function loadSettingsFromStorage(): EditorSettings {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    const merged: EditorSettings = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    if (!merged.aiModel || merged.aiModel === 'gemini-4-hydrogen') {
      merged.aiModel = DEFAULT_SETTINGS.aiModel;
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettingsToStorage(settings: EditorSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}
