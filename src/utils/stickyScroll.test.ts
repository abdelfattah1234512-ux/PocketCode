import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getStickyScrollScopes } from './stickyScroll';
import { extractDocumentSymbols } from './codeNavigation';

test('getStickyScrollScopes returns empty at line 1 or outside blocks', () => {
  const code = 'function a() {\n  const x = 1;\n}\nconst top = 2;';
  const symbols = extractDocumentSymbols(code, 'js');
  assert.deepEqual(getStickyScrollScopes(symbols, 1), []);
  assert.deepEqual(getStickyScrollScopes(symbols, 4), []);
});

test('getStickyScrollScopes returns nested scopes outermost-to-innermost and caps at maxLines', () => {
  const code = [
    'class App {',
    '  render() {',
    '    const inner = () => {',
    '      const deep = () => {',
    '        return 1;',
    '      };',
    '    };',
    '  }',
    '}',
  ].join('\n');
  const symbols = extractDocumentSymbols(code, 'js');
  assert.deepEqual(getStickyScrollScopes(symbols, 5, 3).map((s) => s.name), ['render', 'inner', 'deep']);
  assert.deepEqual(getStickyScrollScopes(symbols, 5, 5).map((s) => s.name), ['App', 'render', 'inner', 'deep']);
});

test('extractDocumentSymbols computes endLine for HTML semantic blocks', () => {
  const html = [
    '<main id="page">',
    '  <section class="hero">',
    '    <h1>Title</h1>',
    '    <p>Text</p>',
    '  </section>',
    '</main>',
  ].join('\n');
  const symbols = extractDocumentSymbols(html, 'html');
  assert.deepEqual(getStickyScrollScopes(symbols, 4, 3).map((s) => s.name), ['main#page', 'section.hero']);
});
