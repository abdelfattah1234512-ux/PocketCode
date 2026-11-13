import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchAcrossProjectFiles, replaceInText } from './projectSearch';
import { ProjectFile } from '../types/editor';

const mockFiles: ProjectFile[] = [
  {
    id: '1',
    path: 'index.html',
    name: 'index.html',
    kind: 'text',
    content: '<div class="btnPrimary">Click</div>\n<span>btnPrimary</span>',
    size: 50,
    updatedAt: 1,
  },
  {
    id: '2',
    path: 'css/style.css',
    name: 'style.css',
    kind: 'text',
    content: '.btnPrimary { color: red; }\n.BTNPRIMARY { color: blue; }',
    size: 50,
    updatedAt: 1,
  },
  {
    id: '3',
    path: 'images/pic.png',
    name: 'pic.png',
    kind: 'image',
    size: 50,
    updatedAt: 1,
  },
];

test('searchAcrossProjectFiles finds case-sensitive and case-insensitive matches', () => {
  const ci = searchAcrossProjectFiles(mockFiles, {
    query: 'btnPrimary',
    matchCase: false,
    useRegex: false,
  });
  assert.equal(ci.totalMatches, 4);
  assert.equal(ci.groups.length, 2);

  const cs = searchAcrossProjectFiles(mockFiles, {
    query: 'btnPrimary',
    matchCase: true,
    useRegex: false,
  });
  assert.equal(cs.totalMatches, 3);
});

test('searchAcrossProjectFiles supports regular expressions and catches invalid regex', () => {
  const rx = searchAcrossProjectFiles(mockFiles, {
    query: 'color:\\s*(red|blue)',
    matchCase: false,
    useRegex: true,
  });
  assert.equal(rx.totalMatches, 2);

  const bad = searchAcrossProjectFiles(mockFiles, {
    query: '[unclosed',
    matchCase: false,
    useRegex: true,
  });
  assert.ok(bad.error);
  assert.equal(bad.totalMatches, 0);
});

test('replaceInText replaces matches and reports accurate count', () => {
  const res = replaceInText(
    '.btnPrimary { color: red; } .btnPrimary:hover {}',
    { query: 'btnPrimary', matchCase: true, useRegex: false },
    'btnSecondary'
  );
  assert.equal(res.count, 2);
  assert.equal(res.nextText, '.btnSecondary { color: red; } .btnSecondary:hover {}');
});
