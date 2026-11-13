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

test('CSS validation reports unknown property, duplicate property, and empty ruleset warnings', () => {
  const css = '.a { colr: red; margin: 1px; margin: 2px; } .empty {}';
  const res = validateCode(css, 'css');
  assert.ok(res.errors.some((e) => e.ruleId === 'property-no-unknown'));
  assert.ok(res.errors.some((e) => e.ruleId === 'declaration-no-duplicate'));
  assert.ok(res.errors.some((e) => e.ruleId === 'no-empty-rule'));
});

test('JS validation reports semantic issues: no-undef, no-var, eqeqeq, no-dupe-keys, no-unreachable', () => {
  const code = `
    var count = 1;
    const obj = { a: 1, a: 2 };
    function demo(unusedParam) {
      if (count == 2) {
        return unknownVar;
        const dead = 5;
      }
      return obj.a;
    }
    demo(count);
  `;
  const res = validateCode(code, 'js');
  const rules = new Set(res.errors.map((e) => e.ruleId));
  assert.ok(rules.has('no-var'));
  assert.ok(rules.has('no-dupe-keys'));
  assert.ok(rules.has('eqeqeq'));
  assert.ok(rules.has('no-undef'));
  assert.ok(rules.has('no-unreachable'));
  assert.ok(rules.has('no-unused-vars'));
});

test('JSON validation detects malformed JSON', () => {
  const res = validateCode('{ "name": "PocketCode", }', 'json');
  assert.equal(res.isValid, false);
  assert.ok(res.errors.length > 0);
});

