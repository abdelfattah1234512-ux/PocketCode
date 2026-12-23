import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectLanguageFromName,
  isMarkdownFile,
  getMediaMimeType,
} from '../types/editor';
import { extractDocumentSymbols } from './codeNavigation';
import { validateCode } from './codeValidator';
import {
  parseMarkdown,
  parseInlineMarkdown,
  sanitizeMarkdownUrl,
  slugifyHeading,
} from './markdownParser';
import {
  upsertUserSnippet,
  deleteUserSnippet,
  getUserSnippetsForLanguage,
  userSnippetsToCompletionItems,
  exportUserSnippetsJson,
  importUserSnippetsJson,
  saveUserSnippets,
} from './userSnippets';
import { getSuggestions } from './autocompleteEngine';

test('markdown language detection, mime type, symbols, and zero false lint errors', () => {
  assert.equal(isMarkdownFile('README.md'), true);
  assert.equal(isMarkdownFile('docs/guide.MARKDOWN'), true);
  assert.equal(isMarkdownFile('notes.mdx'), true);
  assert.equal(isMarkdownFile('index.html'), false);

  assert.equal(detectLanguageFromName('README.md'), 'markdown');
  assert.equal(detectLanguageFromName('notes.markdown'), 'markdown');
  assert.equal(getMediaMimeType('README.md'), 'text/markdown');

  const md = [
    '# Title One',
    'Some text with <div>raw</div>',
    '```bash',
    '# not a heading',
    '```',
    '## Sub Section',
  ].join('\n');

  const syms = extractDocumentSymbols(md, 'markdown');
  assert.equal(syms.length, 2);
  assert.equal(syms[0].name, 'Title One');
  assert.equal(syms[0].detail, 'H1');
  assert.equal(syms[0].line, 1);
  assert.equal(syms[1].name, 'Sub Section');
  assert.equal(syms[1].detail, 'H2');
  assert.equal(syms[1].line, 6);

  const lint = validateCode(md, 'markdown');
  assert.equal(lint.isValid, true);
  assert.equal(lint.errors.length, 0);
});

test('markdownParser handles blocks, task lists, tables, inline formatting, and Arabic slugs', () => {
  const md = [
    '# مرحباً بالعالم',
    '',
    'This has **bold**, *italic*, ~~strike~~, and `code`.',
    '',
    '> Quote line',
    '',
    '- [x] Done task',
    '- [ ] Open task',
    '',
    '1. First',
    '2. Second',
    '',
    '| Name | Role |',
    '| :--- | ---: |',
    '| Ali | Dev |',
    '',
    '---',
    '',
    '```js',
    'const x = 1;',
    '```',
  ].join('\n');

  const blocks = parseMarkdown(md);
  assert.equal(blocks[0].type, 'heading');
  if (blocks[0].type === 'heading') {
    assert.equal(blocks[0].level, 1);
    assert.equal(blocks[0].id, 'مرحبا-بالعالم');
  }

  assert.equal(blocks[1].type, 'paragraph');
  if (blocks[1].type === 'paragraph') {
    const types = blocks[1].children.map((t) => t.type);
    assert.ok(types.includes('strong'));
    assert.ok(types.includes('em'));
    assert.ok(types.includes('del'));
    assert.ok(types.includes('code'));
  }

  assert.equal(blocks[2].type, 'blockquote');

  assert.equal(blocks[3].type, 'list');
  if (blocks[3].type === 'list') {
    assert.equal(blocks[3].ordered, false);
    assert.equal(blocks[3].items[0].checked, true);
    assert.equal(blocks[3].items[1].checked, false);
  }

  assert.equal(blocks[4].type, 'list');
  if (blocks[4].type === 'list') {
    assert.equal(blocks[4].ordered, true);
    assert.equal(blocks[4].start, 1);
  }

  assert.equal(blocks[5].type, 'table');
  if (blocks[5].type === 'table') {
    assert.deepEqual(blocks[5].alignments, ['left', 'right']);
    assert.equal(blocks[5].rows.length, 1);
  }

  assert.equal(blocks[6].type, 'hr');
  assert.equal(blocks[7].type, 'code');
  if (blocks[7].type === 'code') {
    assert.equal(blocks[7].lang, 'js');
    assert.equal(blocks[7].value, 'const x = 1;');
  }

  assert.equal(slugifyHeading('Hello, World! 2026'), 'hello-world-2026');
});

test('sanitizeMarkdownUrl blocks XSS protocols and allows safe links and local paths', () => {
  assert.equal(sanitizeMarkdownUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeMarkdownUrl('java\nscript:alert(1)'), null);
  assert.equal(sanitizeMarkdownUrl('vbscript:msgbox(1)'), null);
  assert.equal(sanitizeMarkdownUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeMarkdownUrl('data:image/png;base64,iVBORw==', false), null);

  assert.equal(sanitizeMarkdownUrl('data:image/png;base64,iVBORw==', true), 'data:image/png;base64,iVBORw==');
  assert.equal(sanitizeMarkdownUrl('https://example.com'), 'https://example.com');
  assert.equal(sanitizeMarkdownUrl('mailto:dev@example.com'), 'mailto:dev@example.com');
  assert.equal(sanitizeMarkdownUrl('#section-1'), '#section-1');
  assert.equal(sanitizeMarkdownUrl('./docs/page.md'), './docs/page.md');

  const inline = parseInlineMarkdown('[bad](javascript:alert(1)) and [ok](https://example.com)');
  assert.equal(inline[0].type, 'text');
  assert.equal(inline[2].type, 'link');
});

test('userSnippets supports CRUD, scoping, JSON round-trip, and autocomplete integration', () => {
  let list = upsertUserSnippet([], {
    prefix: 'mycard',
    name: 'My Card',
    description: 'Reusable card component',
    scope: 'html',
    body: '<div class="card"><h2>$1</h2><p>$0</p></div>',
  }, 1000);

  list = upsertUserSnippet(list, {
    prefix: 'myfn',
    name: 'My Arrow Fn',
    scope: 'js',
    body: 'const $1 = () => {\n  $0\n};',
  }, 1001);

  assert.equal(list.length, 2);

  // Edit existing
  list = upsertUserSnippet(list, {
    id: list.find((s) => s.prefix === 'mycard')!.id,
    prefix: 'mycard',
    name: 'Updated Card',
    scope: 'html',
    body: '<article>$1</article>',
  }, 1002);
  assert.equal(list.find((s) => s.prefix === 'mycard')?.name, 'Updated Card');

  // Language scoping
  assert.equal(getUserSnippetsForLanguage(list, 'html').length, 1);
  assert.equal(getUserSnippetsForLanguage(list, 'jsx').length, 1);
  assert.equal(getUserSnippetsForLanguage(list, 'css').length, 0);

  // Completion items
  const htmlItems = userSnippetsToCompletionItems(list, 'html');
  assert.equal(htmlItems[0].label, 'mycard');
  assert.equal(htmlItems[0].type, 'snippet');

  // JSON export & import round-trip
  const exported = exportUserSnippetsJson(list);
  const imported = importUserSnippetsJson(exported, []);
  assert.equal(imported.error, undefined);
  assert.equal(imported.added, 2);
  assert.equal(imported.updated, 0);

  const badImport = importUserSnippetsJson('{invalid json', list);
  assert.ok(badImport.error);

  // Autocomplete engine integration
  saveUserSnippets(list);
  const htmlSuggestions = getSuggestions({
    language: 'html',
    lineBefore: 'myca',
    wordBefore: 'myca',
    fullTextBefore: 'myca',
  });
  assert.ok(htmlSuggestions.some((s) => s.label === 'mycard'));

  const cssSuggestions = getSuggestions({
    language: 'css',
    lineBefore: 'myca',
    wordBefore: 'myca',
    fullTextBefore: 'myca',
  });
  assert.equal(cssSuggestions.some((s) => s.label === 'mycard'), false);

  // Delete & clean up memory cache
  const afterDel = deleteUserSnippet(list, list[0].id);
  assert.equal(afterDel.length, 1);
  saveUserSnippets([]);
});
