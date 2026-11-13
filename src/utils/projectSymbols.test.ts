import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRelativePath,
  extractProjectCssAndHtmlSymbols,
  extractLocalJsIdentifiers,
  getRelativeProjectPathCandidates,
} from './projectSymbols';
import { ProjectFile } from '../types/editor';

test('computeRelativePath resolves sibling, nested, and parent paths accurately', () => {
  assert.equal(computeRelativePath('index.html', 'images/logo.png'), 'images/logo.png');
  assert.equal(computeRelativePath('css/style.css', 'images/logo.png'), '../images/logo.png');
  assert.equal(computeRelativePath('pages/sub/about.html', 'css/style.css'), '../../css/style.css');
  assert.equal(computeRelativePath('css/style.css', 'css/theme.css'), 'theme.css');
});

test('extractProjectCssAndHtmlSymbols collects classes and IDs across HTML and CSS files', () => {
  const files: ProjectFile[] = [
    {
      id: '1',
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      language: 'html',
      content: '<div id="hero" class="card primary-btn"></div>',
      size: 40,
      updatedAt: 1,
    },
    {
      id: '2',
      path: 'css/main.css',
      name: 'main.css',
      kind: 'text',
      language: 'css',
      content: '.nav-link { color: #333; } #footer { padding: 8px; }',
      size: 40,
      updatedAt: 1,
    },
  ];
  const symbols = extractProjectCssAndHtmlSymbols(files);
  assert.ok(symbols.classes.some((c) => c.name === 'card'));
  assert.ok(symbols.classes.some((c) => c.name === 'primary-btn'));
  assert.ok(symbols.classes.some((c) => c.name === 'nav-link'));
  assert.ok(symbols.ids.some((i) => i.name === 'hero'));
  assert.ok(symbols.ids.some((i) => i.name === 'footer'));
});

test('extractLocalJsIdentifiers collects functions, variables, and params', () => {
  const code = `
    const userCount = 5;
    function updateProfile(userName) {
      return userName;
    }
    const formatTitle = () => {};
  `;
  const ids = extractLocalJsIdentifiers(code);
  assert.ok(ids.includes('userCount'));
  assert.ok(ids.includes('updateProfile'));
  assert.ok(ids.includes('formatTitle'));
  assert.ok(ids.includes('userName'));
});

test('getRelativeProjectPathCandidates excludes current file and .keep markers', () => {
  const files: ProjectFile[] = [
    { id: '1', path: 'index.html', name: 'index.html', kind: 'text', size: 10, updatedAt: 1 },
    { id: '2', path: 'assets/.keep', name: '.keep', kind: 'text', size: 0, updatedAt: 1 },
    { id: '3', path: 'images/bg.png', name: 'bg.png', kind: 'image', size: 100, updatedAt: 1 },
  ];
  const candidates = getRelativeProjectPathCandidates(files, 'css/style.css', new Set(['png']));
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].relativePath, '../images/bg.png');
  assert.equal(candidates[0].isImage, true);
});
