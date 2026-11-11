import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCode } from './codeValidator';

test('HTML validation detects mismatched and unclosed tags', () => {
  const badHtml = '<div class="card"><p>Hello</span>';
  const result = validateCode(badHtml, 'html');
  assert.equal(result.isValid, false);
  assert.ok(result.errors.length > 0);
  assert.ok(result.errors.some((e) => e.message.includes('span') || e.message.includes('Mismatched')));

  const goodHtml = '<div class="card"><p>Hello</p><img src="pic.jpg"></div>';
  const goodResult = validateCode(goodHtml, 'html');
  assert.equal(goodResult.isValid, true);
  assert.equal(goodResult.errors.length, 0);
});

test('JavaScript validation detects syntax errors', () => {
  const badJs = 'function test() { const x = ; }';
  const result = validateCode(badJs, 'js');
  assert.equal(result.isValid, false);
  assert.ok(result.errors.length > 0);
  assert.ok(result.errors[0].message.includes('Syntax'));

  const goodJs = 'const x = 10; function add(a, b) { return a + b; } console.log(add(x, 2));';
  const goodResult = validateCode(goodJs, 'js');
  assert.equal(goodResult.isValid, true);
  assert.equal(goodResult.errors.length, 0);
});

test('CSS validation detects unclosed braces and comments', () => {
  const badCss = '.card { color: red; display: flex;';
  const result = validateCode(badCss, 'css');
  assert.equal(result.isValid, false);
  assert.ok(result.errors.some((e) => e.message.includes('brace')));

  const goodCss = '.card { color: red; display: flex; } /* comment */ body { margin: 0; }';
  const goodResult = validateCode(goodCss, 'css');
  assert.equal(goodResult.isValid, true);
  assert.equal(goodResult.errors.length, 0);
});
