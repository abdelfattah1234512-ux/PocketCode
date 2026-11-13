import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCssColor,
  colorsMatch,
  evaluateExerciseDocument,
} from './learningChecker';
import { LEARNING_EXERCISES } from '../data/learningExercises';

test('normalizeCssColor matches named, short hex, full hex, rgb, rgba, and hsl equivalents', () => {
  assert.equal(normalizeCssColor('red'), 'rgb(255, 0, 0)');
  assert.equal(normalizeCssColor('#f00'), 'rgb(255, 0, 0)');
  assert.equal(normalizeCssColor('#FF0000'), 'rgb(255, 0, 0)');
  assert.equal(normalizeCssColor('rgb(255,0,0)'), 'rgb(255, 0, 0)');
  assert.equal(normalizeCssColor('rgba(255, 0, 0, 1)'), 'rgb(255, 0, 0)');
  assert.equal(normalizeCssColor('hsl(0, 100%, 50%)'), 'rgb(255, 0, 0)');

  assert.ok(colorsMatch('red', '#f00'));
  assert.ok(colorsMatch('#f00', 'rgb(255, 0, 0)'));
  assert.ok(colorsMatch('#0f172a', 'rgb(15, 23, 42)'));
  assert.equal(colorsMatch('#0f172a', '#ffffff'), false);
  assert.equal(normalizeCssColor('transparent'), 'rgba(0, 0, 0, 0)');
});

test('ships at least 20 exercises across all 6 core web development topics', () => {
  assert.ok(LEARNING_EXERCISES.length >= 20);
  const topics = new Set(LEARNING_EXERCISES.map((ex) => ex.topic));
  assert.deepEqual(
    topics,
    new Set(['html-basics', 'css-basics', 'flexbox', 'grid', 'js-basics', 'dom'])
  );
  for (const ex of LEARNING_EXERCISES) {
    assert.ok(ex.title.length > 0);
    assert.ok(ex.instructions.length > 0);
    assert.ok(ex.hint.length > 0);
    assert.ok(ex.checks.length > 0);
  }
});

test('evaluateExerciseDocument evaluates HTML exercise checks with pass and fail results', () => {
  const htmlEx = LEARNING_EXERCISES.find((e) => e.id === 'html-1')!;
  const failingDoc = {
    querySelector: (selector: string) => {
      if (selector === 'h1') return { textContent: 'Wrong title' };
      return null;
    },
  } as unknown as Document;

  const failRes = evaluateExerciseDocument(failingDoc, {} as Window, htmlEx);
  assert.equal(failRes.passed, false);
  assert.equal(failRes.results[0].passed, false);
  assert.ok(failRes.results[0].explanation);

  const passingDoc = {
    querySelector: (selector: string) => {
      if (selector === 'h1') return { textContent: 'Welcome to PocketCode!' };
      if (selector === 'p') return { textContent: 'This is an offline web editor.' };
      return null;
    },
  } as unknown as Document;

  const passRes = evaluateExerciseDocument(passingDoc, {} as Window, htmlEx);
  assert.equal(passRes.passed, true);
  assert.equal(passRes.results.every((r) => r.passed), true);
});

test('evaluateExerciseDocument evaluates interactive DOM click check (dom-1)', () => {
  const domEx = LEARNING_EXERCISES.find((e) => e.id === 'dom-1')!;
  let clicks = 0;
  const countEl = { textContent: '0' };
  const btnEl = {
    click() {
      clicks++;
      countEl.textContent = String(clicks);
    },
  };
  const mockDoc = {
    getElementById: (id: string) => {
      if (id === 'inc-btn') return btnEl;
      if (id === 'count') return countEl;
      return null;
    },
  } as unknown as Document;

  const res = evaluateExerciseDocument(mockDoc, {} as Window, domEx);
  assert.equal(res.passed, true);
  assert.equal(countEl.textContent, '2');
});
