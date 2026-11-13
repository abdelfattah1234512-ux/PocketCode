import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findOpenHtmlTags,
  detectContext,
  getSuggestions,
  rankSuggestion,
  fuzzyMatchPositions,
  getContextualValuesForCursor,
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

test('typing "d" in HTML suggests div, details, dialog, dd, del and ranks prefix before fuzzy', () => {
  const ctx = {
    language: 'html' as const,
    lineBefore: '  d',
    wordBefore: 'd',
    fullTextBefore: '<body>\n  d',
  };
  const suggestions = getSuggestions(ctx);
  const labels = suggestions.map((s) => s.label);
  assert.ok(labels.includes('div'));
  assert.ok(labels.includes('details'));
  assert.ok(labels.includes('dialog'));
  assert.ok(labels.includes('dd'));
  assert.ok(labels.includes('del'));
  assert.ok(suggestions.length <= 50);
  assert.ok(suggestions[0].label.startsWith('d'));
});

test('cross-file class/ID and path completions work in HTML, CSS, and JS', () => {
  const files = [
    {
      id: 'css1',
      path: 'css/style.css',
      name: 'style.css',
      kind: 'text' as const,
      content: '.hero-banner { color: red; } #main-nav { display: flex; }',
      size: 60,
      updatedAt: 1,
    },
    {
      id: 'img1',
      path: 'images/logo.png',
      name: 'logo.png',
      kind: 'image' as const,
      size: 120,
      updatedAt: 1,
    },
  ];

  // HTML class attribute gets .hero-banner
  const classSugs = getSuggestions({
    language: 'html',
    lineBefore: '<div class="he',
    wordBefore: 'he',
    fullTextBefore: '<div class="he',
    files,
    currentFilePath: 'index.html',
  });
  assert.ok(classSugs.some((s) => s.label === 'hero-banner'));

  // HTML src path gets images/logo.png
  const pathSugs = getSuggestions({
    language: 'html',
    lineBefore: '<img src="im',
    wordBefore: 'im',
    fullTextBefore: '<img src="im',
    files,
    currentFilePath: 'index.html',
  });
  assert.ok(pathSugs.some((s) => s.label === 'images/logo.png'));

  // CSS url() from css/style.css suggests ../images/logo.png
  const cssUrlSugs = getSuggestions({
    language: 'css',
    lineBefore: '  background: url("../im',
    wordBefore: '../im',
    fullTextBefore: '.a {\n  background: url("../im',
    files,
    currentFilePath: 'css/style.css',
  });
  assert.ok(cssUrlSugs.some((s) => s.label === '../images/logo.png'));

  // JS local identifier extraction
  const jsSugs = getSuggestions({
    language: 'js',
    lineBefore: 'renderC',
    wordBefore: 'renderC',
    fullTextBefore: 'function renderCards() {}\nrenderC',
    fullText: 'function renderCards() {}\nrenderC',
  });
  assert.ok(jsSugs.some((s) => s.label === 'renderCards'));
});

test('fuzzyMatchPositions returns character indices for prefix, substring, and subsequence', () => {
  assert.deepEqual(fuzzyMatchPositions('di', 'dialog'), [0, 1]);
  assert.deepEqual(fuzzyMatchPositions('log', 'dialog'), [3, 4, 5]);
  assert.deepEqual(fuzzyMatchPositions('dlg', 'dialog'), [0, 3, 5]);
  assert.equal(fuzzyMatchPositions('xyz', 'dialog'), null);
});

test('CSS value autocomplete works for border shorthand tokens, text-align, and color values', () => {
  const borderPartial = getSuggestions({
    language: 'css',
    lineBefore: '  border: 2px s',
    wordBefore: 's',
    fullTextBefore: '.card {\n  border: 2px s',
  });
  assert.equal(borderPartial[0].label, 'solid');

  const borderEmptyAfterSpace = getSuggestions({
    language: 'css',
    lineBefore: '  border: 2px ',
    wordBefore: '',
    fullTextBefore: '.card {\n  border: 2px ',
  });
  const borderLabels = borderEmptyAfterSpace.map((s) => s.label);
  assert.ok(borderLabels.includes('solid'));
  assert.ok(borderLabels.includes('dashed'));
  assert.ok(borderLabels.includes('red'));

  const textAlign = getSuggestions({
    language: 'css',
    lineBefore: '  text-align: ',
    wordBefore: '',
    fullTextBefore: '.title {\n  text-align: ',
  });
  const alignLabels = textAlign.map((s) => s.label);
  assert.ok(alignLabels.includes('center'));
  assert.ok(alignLabels.includes('start'));
  assert.ok(alignLabels.includes('justify'));
});

test('getContextualValuesForCursor returns compatible values for bottom bar when cursor is in value slot', () => {
  const alignCtx = getContextualValuesForCursor({
    language: 'css',
    lineBefore: '  text-align: ',
    wordBefore: '',
    fullTextBefore: '.hero {\n  text-align: ',
  });
  assert.equal(alignCtx.isValuePosition, true);
  assert.equal(alignCtx.isEmptySlot, true);
  assert.equal(alignCtx.contextLabel, 'text-align');
  assert.equal(alignCtx.replaceLength, 0);
  const alignLabels = alignCtx.values.map((v) => v.label);
  assert.ok(alignLabels.includes('center'));
  assert.ok(alignLabels.includes('left'));
  assert.ok(alignLabels.includes('right'));

  const alignPartial = getContextualValuesForCursor({
    language: 'css',
    lineBefore: '  text-align: ce',
    wordBefore: 'ce',
    fullTextBefore: '.hero {\n  text-align: ce',
  });
  assert.equal(alignPartial.isValuePosition, true);
  assert.equal(alignPartial.isEmptySlot, false);
  assert.equal(alignPartial.replaceLength, 2);
  assert.equal(alignPartial.values[0].label, 'center');

  // Inline HTML style attribute also exposes CSS values
  const inlineStyleCtx = getContextualValuesForCursor({
    language: 'html',
    lineBefore: '<h1 style="text-align: ',
    wordBefore: '',
    fullTextBefore: '<body>\n  <h1 style="text-align: ',
  });
  assert.equal(inlineStyleCtx.isValuePosition, true);
  assert.equal(inlineStyleCtx.contextLabel, 'text-align');
  assert.ok(inlineStyleCtx.values.some((v) => v.label === 'center'));

  // HTML attribute value slot
  const htmlAttrCtx = getContextualValuesForCursor({
    language: 'html',
    lineBefore: '<input type="',
    wordBefore: '',
    fullTextBefore: '<form>\n  <input type="',
  });
  assert.equal(htmlAttrCtx.isValuePosition, true);
  assert.equal(htmlAttrCtx.contextLabel, 'type');
  assert.ok(htmlAttrCtx.values.some((v) => v.label === 'email'));

  // Outside value slot (CSS property position) -> normal symbol keys mode
  const propSlot = getContextualValuesForCursor({
    language: 'css',
    lineBefore: '  ',
    wordBefore: '',
    fullTextBefore: '.hero {\n  ',
  });
  assert.equal(propSlot.isValuePosition, false);
  assert.equal(propSlot.values.length, 0);
});



