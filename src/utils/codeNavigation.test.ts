import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDocumentSymbols,
  findEnclosingSymbol,
  resolveDefinition,
} from './codeNavigation';
import type { ProjectFile } from '../types/editor';

function makeFile(overrides: Partial<ProjectFile> & { id: string; name: string; content: string }): ProjectFile {
  return {
    path: overrides.path || overrides.name,
    kind: 'text',
    language: 'js',
    size: overrides.content.length,
    updatedAt: 0,
    ...overrides,
  };
}

test('extractDocumentSymbols extracts JS classes, functions, arrow functions, methods, and variables', () => {
  const code = [
    'const API_URL = "local";',
    'export class Store {',
    '  load() {',
    '    return 1;',
    '  }',
    '}',
    'export async function fetchItems(id) {',
    '  return id;',
    '}',
    'const render = (items) => {',
    '  return items.length;',
    '};',
  ].join('\n');

  const symbols = extractDocumentSymbols(code, 'js');
  const names = symbols.map((s) => `${s.kind}:${s.name}@${s.line}`);
  assert.deepEqual(names, [
    'variable:API_URL@1',
    'class:Store@2',
    'method:load@3',
    'function:fetchItems@7',
    'function:render@10',
  ]);

  assert.equal(findEnclosingSymbol(symbols, 4)?.name, 'load');
  assert.equal(findEnclosingSymbol(symbols, 5)?.name, 'load');
  assert.equal(findEnclosingSymbol(symbols, 6)?.name, 'Store');
  assert.equal(findEnclosingSymbol(symbols, 8)?.name, 'fetchItems');
  assert.equal(findEnclosingSymbol(symbols, 11)?.name, 'render');
});

test('extractDocumentSymbols extracts CSS selectors, media queries, keyframes, and custom vars', () => {
  const css = [
    ':root {',
    '  --primary-color: #0ea5e9;',
    '}',
    '.card {',
    '  color: var(--primary-color);',
    '}',
    '@keyframes pulse {',
    '  0% { opacity: 1; }',
    '  100% { opacity: 0.5; }',
    '}',
    '@media (max-width: 600px) {',
    '  .card { padding: 8px; }',
    '}',
  ].join('\n');

  const symbols = extractDocumentSymbols(css, 'css');
  assert.ok(symbols.some((s) => s.kind === 'variable' && s.name === '--primary-color' && s.line === 2));
  assert.ok(symbols.some((s) => s.kind === 'selector' && s.name === '.card' && s.line === 4));
  assert.ok(symbols.some((s) => s.kind === 'keyframe' && s.name === '@keyframes pulse' && s.line === 7));
  assert.ok(symbols.some((s) => s.kind === 'media' && s.name === '@media (max-width: 600px)' && s.line === 11));
  assert.ok(!symbols.some((s) => s.name === '0%' || s.name === '100%'));
});

test('extractDocumentSymbols extracts HTML headings, landmarks, ids, and script/style tags', () => {
  const html = [
    '<!doctype html>',
    '<html><head>',
    '  <link rel="stylesheet" href="style.css">',
    '</head><body>',
    '  <header id="top">',
    '    <h1>Welcome Home</h1>',
    '  </header>',
    '  <main class="content">',
    '    <script src="app.js"></script>',
    '  </main>',
    '</body></html>',
  ].join('\n');

  const symbols = extractDocumentSymbols(html, 'html');
  assert.ok(symbols.some((s) => s.kind === 'element' && s.name === 'header#top' && s.line === 5));
  assert.ok(symbols.some((s) => s.kind === 'heading' && s.name === 'H1: Welcome Home' && s.line === 6));
  assert.ok(symbols.some((s) => s.kind === 'element' && s.name === 'main.content' && s.line === 8));
  assert.ok(symbols.some((s) => s.kind === 'script' && s.name === '<script> app.js' && s.line === 9));
});

test('resolveDefinition resolves HTML href/src, class -> CSS selector, and anchor links', () => {
  const html = makeFile({
    id: 'h1',
    name: 'index.html',
    language: 'html',
    content: [
      '<link rel="stylesheet" href="styles/main.css">',
      '<div class="hero-card"></div>',
      '<a href="#footer">Jump</a>',
      '<footer id="footer"></footer>',
    ].join('\n'),
  });
  const css = makeFile({
    id: 'c1',
    name: 'main.css',
    path: 'styles/main.css',
    language: 'css',
    content: 'body {}\n.hero-card {\n  --brand: #fff;\n  color: var(--brand);\n}',
  });
  const all = [html, css];

  // href="styles/main.css"
  const fileDef = resolveDefinition({
    file: html,
    allFiles: all,
    content: html.content!,
    cursorOffset: html.content!.indexOf('styles/main.css') + 2,
  });
  assert.equal(fileDef?.fileId, 'c1');
  assert.equal(fileDef?.kind, 'file');

  // class="hero-card" -> CSS rule
  const cssDef = resolveDefinition({
    file: html,
    allFiles: all,
    content: html.content!,
    cursorOffset: html.content!.indexOf('hero-card') + 2,
  });
  assert.equal(cssDef?.fileId, 'c1');
  assert.equal(cssDef?.line, 2);
  assert.equal(cssDef?.kind, 'css-selector');

  // href="#footer" -> id="footer"
  const anchorDef = resolveDefinition({
    file: html,
    allFiles: all,
    content: html.content!,
    cursorOffset: html.content!.indexOf('#footer') + 2,
  });
  assert.equal(anchorDef?.fileId, 'h1');
  assert.equal(anchorDef?.line, 4);
  assert.equal(anchorDef?.kind, 'html-id');

  // CSS var(--brand) -> --brand: #fff
  const varDef = resolveDefinition({
    file: css,
    allFiles: all,
    content: css.content!,
    cursorOffset: css.content!.indexOf('var(--brand)') + 6,
  });
  assert.equal(varDef?.fileId, 'c1');
  assert.equal(varDef?.line, 3);
  assert.equal(varDef?.kind, 'css-var');
});

test('resolveDefinition resolves JS local symbol, cross-file symbol, import path, and DOM id', () => {
  const html = makeFile({
    id: 'h1',
    name: 'index.html',
    language: 'html',
    content: '<div id="app"></div>',
  });
  const helper = makeFile({
    id: 'j2',
    name: 'helper.js',
    path: 'utils/helper.js',
    language: 'js',
    content: 'export function formatTitle(s) {\n  return s;\n}',
  });
  const app = makeFile({
    id: 'j1',
    name: 'app.js',
    language: 'js',
    content: [
      "import { formatTitle } from './utils/helper';",
      'function greet() { return "hi"; }',
      'const root = document.getElementById("app");',
      'greet();',
      'formatTitle("ok");',
    ].join('\n'),
  });
  const all = [html, helper, app];

  // Extensionless import
  const impDef = resolveDefinition({
    file: app,
    allFiles: all,
    content: app.content!,
    cursorOffset: app.content!.indexOf('./utils/helper') + 4,
  });
  assert.equal(impDef?.fileId, 'j2');
  assert.equal(impDef?.kind, 'file');

  // getElementById("app") -> index.html
  const domDef = resolveDefinition({
    file: app,
    allFiles: all,
    content: app.content!,
    cursorOffset: app.content!.indexOf('"app"') + 2,
  });
  assert.equal(domDef?.fileId, 'h1');
  assert.equal(domDef?.kind, 'html-id');

  // Local call greet() -> line 2
  const localDef = resolveDefinition({
    file: app,
    allFiles: all,
    content: app.content!,
    cursorOffset: app.content!.lastIndexOf('greet') + 1,
  });
  assert.equal(localDef?.fileId, 'j1');
  assert.equal(localDef?.line, 2);

  // Cross-file call formatTitle() -> helper.js line 1
  const crossDef = resolveDefinition({
    file: app,
    allFiles: all,
    content: app.content!,
    cursorOffset: app.content!.lastIndexOf('formatTitle') + 2,
  });
  assert.equal(crossDef?.fileId, 'j2');
  assert.equal(crossDef?.line, 1);
});
