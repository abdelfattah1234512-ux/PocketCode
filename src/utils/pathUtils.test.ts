import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePath,
  getParentPath,
  getBaseName,
  resolveRelativePath,
  cleanUrlReference,
  findFileByPath,
  sanitizeFolderName,
} from './pathUtils';
import { ProjectFile } from '../types/editor';

test('normalizePath cleans slashes, dots and double dots correctly', () => {
  assert.strictEqual(normalizePath('css/style.css'), 'css/style.css');
  assert.strictEqual(normalizePath('/css/style.css'), 'css/style.css');
  assert.strictEqual(normalizePath('./images/logo.png'), 'images/logo.png');
  assert.strictEqual(normalizePath('css/../images/logo.png'), 'images/logo.png');
  assert.strictEqual(normalizePath('a/b/c/../../d.js'), 'a/d.js');
  assert.strictEqual(normalizePath('//nested//folder//file.txt'), 'nested/folder/file.txt');
  assert.strictEqual(normalizePath('images/pic.png?v=123#thumb'), 'images/pic.png');
});

test('getParentPath and getBaseName extract directory and filename', () => {
  assert.strictEqual(getParentPath('images/icons/arrow.svg'), 'images/icons');
  assert.strictEqual(getParentPath('index.html'), '');
  assert.strictEqual(getBaseName('images/icons/arrow.svg'), 'arrow.svg');
  assert.strictEqual(getBaseName('style.css'), 'style.css');
});

test('resolveRelativePath resolves paths relative to context file', () => {
  assert.strictEqual(resolveRelativePath('css/style.css', '../images/logo.png'), 'images/logo.png');
  assert.strictEqual(resolveRelativePath('index.html', './images/hero.jpg'), 'images/hero.jpg');
  assert.strictEqual(resolveRelativePath('src/components/App.tsx', '../../assets/logo.png'), 'assets/logo.png');
});

test('cleanUrlReference ignores external URLs and cleans local references', () => {
  const ext1 = cleanUrlReference('https://example.com/image.png');
  assert.strictEqual(ext1.isExternal, true);

  const dataUrl = cleanUrlReference('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');
  assert.strictEqual(dataUrl.isExternal, true);

  const local = cleanUrlReference('./images/my%20photo.jpg?v=2#details');
  assert.strictEqual(local.isExternal, false);
  assert.strictEqual(local.cleanPath, 'images/my photo.jpg');
});

test('findFileByPath resolves exact, relative, case-insensitive, and unique basename matches', () => {
  const dummyFiles: ProjectFile[] = [
    {
      id: '1',
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      content: '',
      size: 0,
      updatedAt: 0,
    },
    {
      id: '2',
      path: 'css/style.css',
      name: 'style.css',
      kind: 'text',
      content: '',
      size: 0,
      updatedAt: 0,
    },
    {
      id: '3',
      path: 'images/LOGO.PNG',
      name: 'LOGO.PNG',
      kind: 'image',
      size: 100,
      updatedAt: 0,
    },
  ];

  // Exact relative from CSS file
  const found1 = findFileByPath(dummyFiles, '../images/LOGO.PNG', 'css/style.css');
  assert.strictEqual(found1?.id, '3');

  // Case-insensitive match from HTML
  const found2 = findFileByPath(dummyFiles, 'images/logo.png', 'index.html');
  assert.strictEqual(found2?.id, '3');

  // Basename fallback match
  const found3 = findFileByPath(dummyFiles, 'logo.png', 'index.html');
  assert.strictEqual(found3?.id, '3');
});

test('sanitizeFolderName normalizes invalid filesystem characters and fallbacks cleanly', () => {
  assert.strictEqual(sanitizeFolderName('My Portfolio'), 'My Portfolio');
  assert.strictEqual(sanitizeFolderName('App: v2/beta*'), 'App- v2-beta-');
  assert.strictEqual(sanitizeFolderName('  ...project...  '), 'project');
  assert.strictEqual(sanitizeFolderName('..'), 'PocketCode-Project');
  assert.strictEqual(sanitizeFolderName('   '), 'PocketCode-Project');
  assert.strictEqual(sanitizeFolderName('مشروع ويب 1'), 'مشروع ويب 1');
});

