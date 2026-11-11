import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findOpenHtmlTags,
  detectContext,
  getSuggestions,
  rankSuggestion,
} from './autocompleteEngine';

test('findOpenHtmlTags correctly identifies unclosed HTML tags in reverse order', () => {
  const html = '<html><head><title>Test</title></head><body><div class="container"><main><p>Hello ';
  const openTags = findOpenHtmlTags(html);
  // Expected open tags from innermost to outermost: p, main, div, body, html
  assert.deepEqual(openTags, ['p', 'main', 'div', 'body', 'html']);
});

test('findOpenHtmlTags ignores self-closing and void tags', () => {
  const html = '<div><img src="pic.jpg"><br><input type="text"><span>';
  const openTags = findOpenHtmlTags(html);
  assert.deepEqual(openTags, ['span', 'div']);
});

test('detectContext detects HTML tag closer </', () => {
  const context = {
    language: 'html' as const,
    lineBefore: '<div><section></',
    wordBefore: '</',
    fullTextBefore: '<div><section></',
  };
  const detection = detectContext(context);
  assert.equal(detection.subMode, 'html-close-tag');

  const suggestions = getSuggestions(context);
  assert.ok(suggestions.length > 0);
  assert.equal(suggestions[0].label, 'section>');
});

test('detectContext detects HTML attributes inside tag', () => {
  const context = {
    language: 'html' as const,
    lineBefore: '<button type="button" c',
    wordBefore: 'c',
    fullTextBefore: '<button type="button" c',
  };
  const detection = detectContext(context);
  assert.equal(detection.subMode, 'html-attr');
  assert.equal(detection.query, 'c');

  const suggestions = getSuggestions(context);
  assert.ok(suggestions.some((s) => s.label === 'class'));
});

test('detectContext detects attribute value context', () => {
  const context = {
    language: 'html' as const,
    lineBefore: '<input type="p',
    wordBefore: 'p',
    fullTextBefore: '<input type="p',
  };
  const detection = detectContext(context);
  assert.equal(detection.subMode, 'html-attr-val');
  assert.equal(detection.activeAttr, 'type');
  assert.equal(detection.query, 'p');

  const suggestions = getSuggestions(context);
  assert.ok(suggestions.some((s) => s.label === 'password'));
});

test('detectContext detects CSS properties and values', () => {
  // CSS Property
  const propCtx = {
    language: 'css' as const,
    lineBefore: '  disp',
    wordBefore: 'disp',
    fullTextBefore: '.box {\n  disp',
  };
  assert.equal(detectContext(propCtx).subMode, 'css-prop');
  const propSuggestions = getSuggestions(propCtx);
  assert.equal(propSuggestions[0].label, 'display');

  // CSS Value
  const valCtx = {
    language: 'css' as const,
    lineBefore: '  display: fl',
    wordBefore: 'fl',
    fullTextBefore: '.box {\n  display: fl',
  };
  assert.equal(detectContext(valCtx).subMode, 'css-val');
  const valSuggestions = getSuggestions(valCtx);
  assert.equal(valSuggestions[0].label, 'flex');
});

test('detectContext detects JavaScript keywords and methods', () => {
  const jsCtx = {
    language: 'js' as const,
    lineBefore: 'conso',
    wordBefore: 'conso',
    fullTextBefore: 'conso',
  };
  assert.equal(detectContext(jsCtx).subMode, 'js');
  const suggestions = getSuggestions(jsCtx);
  assert.ok(suggestions.some((s) => s.label === 'console.log'));
});

test('typing "h" ranks high popularity tags like h1, header, html', () => {
  const htmlCtx = {
    language: 'html' as const,
    lineBefore: 'h',
    wordBefore: 'h',
    fullTextBefore: 'h',
  };
  const suggestions = getSuggestions(htmlCtx);
  const labels = suggestions.map((s) => s.label);
  assert.ok(labels.includes('h1'));
  assert.ok(labels.includes('header'));
  assert.ok(labels.includes('html'));
});

test('typing "i" shows img, input, iframe, i, id', () => {
  const htmlCtx = {
    language: 'html' as const,
    lineBefore: 'i',
    wordBefore: 'i',
    fullTextBefore: 'i',
  };
  const suggestions = getSuggestions(htmlCtx);
  const labels = suggestions.map((s) => s.label);
  assert.ok(labels.includes('img'));
  assert.ok(labels.includes('input'));
  assert.ok(labels.includes('i'));
});

test('expands Emmet in HTML body like ul>li*3', () => {
  const emmetCtx = {
    language: 'html' as const,
    lineBefore: 'ul>li*3',
    wordBefore: 'ul>li*3',
    fullTextBefore: 'ul>li*3',
  };
  const suggestions = getSuggestions(emmetCtx);
  assert.ok(suggestions.length > 0);
  assert.equal(suggestions[0].label, 'ul>li*3');
  assert.ok(suggestions[0].insertText.includes('<li></li>'));
});
