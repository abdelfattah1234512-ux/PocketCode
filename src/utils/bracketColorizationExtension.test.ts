import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanBracketDepths, BRACKET_COLOR_COUNT } from './bracketColorizationExtension';

test('assigns matching nesting depths for (), {}, []', () => {
  const code = 'function f(a) { return [({ x: 1 })]; }';
  const tokens = scanBracketDepths(code);
  const summary = tokens.map((t) => `${t.char}:${t.depth}`);
  assert.deepEqual(summary, [
    '(:0',
    '):0',
    '{:0',
    '[:1',
    '(:2',
    '{:3',
    '}:3',
    '):2',
    ']:1',
    '}:0',
  ]);
});

test('depths cycle cleanly modulo BRACKET_COLOR_COUNT', () => {
  const code = '((((((()))))))';
  const tokens = scanBracketDepths(code);
  assert.equal(tokens.length, 14);
  assert.equal(tokens[0].depth, 0);
  assert.equal(tokens[5].depth, 5);
  assert.equal(tokens[6].depth, 6);
  assert.equal(tokens[6].depth % BRACKET_COLOR_COUNT, 0);
  assert.equal(tokens[7].depth, 6);
  assert.equal(tokens[13].depth, 0);
});

test('skips brackets inside single, double, and template strings with escapes', () => {
  const code = `const a = '([{'; const b = ")]\\"{("; const c = \`([{\${fn([1])}}]\`;`;
  const tokens = scanBracketDepths(code);
  const summary = tokens.map((t) => `${t.char}:${t.depth}`);
  assert.deepEqual(summary, [
    '{:0',
    '(:1',
    '[:2',
    ']:2',
    '):1',
    '}:0',
  ]);
});

test('handles template literal interpolation without leaking string brackets', () => {
  const code = 'const msg = `hello ${arr.map((x) => ({ x }))}!`;';
  const tokens = scanBracketDepths(code);
  assert.deepEqual(
    tokens.map((t) => `${t.char}:${t.depth}`),
    ['{:0', '(:1', '(:2', '):2', '(:2', '{:3', '}:3', '):2', '):1', '}:0']
  );
  assert.ok(tokens.every((t) => !t.unmatched));
});

test('skips brackets inside line comments and block comments', () => {
  const code = [
    'const x = (1 + 2); // ((( unmatched comment brackets',
    '/* [ { ( ignored block comment ) } ] */',
    'const y = { ok: [x] };',
  ].join('\n');
  const tokens = scanBracketDepths(code);
  assert.deepEqual(
    tokens.map((t) => `${t.char}:${t.depth}`),
    ['(:0', '):0', '{:0', '[:1', ']:1', '}:0']
  );
});

test('marks extra closing brackets as unmatched without negative nesting stack', () => {
  const code = '))) (a) ] {b}';
  const tokens = scanBracketDepths(code);
  assert.deepEqual(
    tokens.map((t) => ({ char: t.char, depth: t.depth, unmatched: Boolean(t.unmatched) })),
    [
      { char: ')', depth: -1, unmatched: true },
      { char: ')', depth: -1, unmatched: true },
      { char: ')', depth: -1, unmatched: true },
      { char: '(', depth: 0, unmatched: false },
      { char: ')', depth: 0, unmatched: false },
      { char: ']', depth: -1, unmatched: true },
      { char: '{', depth: 0, unmatched: false },
      { char: '}', depth: 0, unmatched: false },
    ]
  );
});

test('respects bounded [from, to) window while preserving outer nesting depth', () => {
  const prefix = 'function outer() { return [';
  const middle = '({ a: 1 })';
  const suffix = ']; }';
  const code = prefix + middle + suffix;
  const tokens = scanBracketDepths(code, {
    from: prefix.length,
    to: prefix.length + middle.length,
  });
  assert.deepEqual(
    tokens.map((t) => `${t.char}:${t.depth}`),
    ['(:2', '{:3', '}:3', '):2']
  );
  assert.ok(tokens.every((t) => t.pos >= prefix.length && t.pos < prefix.length + middle.length));
});
