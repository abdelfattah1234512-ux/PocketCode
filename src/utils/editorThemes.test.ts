import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EDITOR_THEMES, resolveEditorTheme } from './editorThemes';

test('EDITOR_THEMES lists auto plus all 7 built-in offline themes with 4 swatches each', () => {
  const ids = EDITOR_THEMES.map((t) => t.id);
  assert.deepEqual(ids, [
    'auto',
    'one-dark',
    'github-dark',
    'dracula',
    'monokai',
    'solarized-dark',
    'github-light',
    'solarized-light',
  ]);
  for (const meta of EDITOR_THEMES) {
    assert.equal(meta.swatches.length, 4);
  }
});

test('resolveEditorTheme follows UI mode when set to auto or undefined', () => {
  assert.equal(resolveEditorTheme('auto', 'dark').id, 'one-dark');
  assert.equal(resolveEditorTheme('auto', 'light').id, 'default-light');
});

test('resolveEditorTheme respects explicit light/dark syntax theme regardless of UI mode', () => {
  assert.equal(resolveEditorTheme('dracula', 'light').background, '#282a36');
  assert.equal(resolveEditorTheme('github-light', 'dark').background, '#ffffff');
  assert.equal(resolveEditorTheme('monokai', 'dark').background, '#272822');
  assert.equal(resolveEditorTheme('solarized-dark', 'light').background, '#002b36');
  assert.equal(resolveEditorTheme('solarized-light', 'dark').background, '#fdf6e3');
});
