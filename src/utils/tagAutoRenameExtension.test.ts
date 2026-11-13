import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { html } from '@codemirror/lang-html';
import { history, undo, redo } from '@codemirror/commands';
import { autoRenameHtmlTagExtension } from './tagAutoRenameExtension';

function createHtmlState(doc: string) {
  return EditorState.create({
    doc,
    extensions: [history(), html({ autoCloseTags: true }), autoRenameHtmlTagExtension],
  });
}

test('deleting or backspacing inside a closing tag does NOT delete or shrink the opening tag', () => {
  const initialDoc = '<div>hello</div>';
  let state = createHtmlState(initialDoc);

  // Backspace one character at a time inside </div> (offsets 12..15 are "div")
  // Delete 'v' in </div> -> </di>
  const tr1 = state.update({
    changes: { from: 14, to: 15, insert: '' },
    selection: { anchor: 14 },
  });
  state = tr1.state;
  assert.equal(state.doc.toString(), '<div>hello</di>');

  // Delete 'i' -> </d>
  const tr2 = state.update({
    changes: { from: 13, to: 14, insert: '' },
    selection: { anchor: 13 },
  });
  state = tr2.state;
  assert.equal(state.doc.toString(), '<div>hello</d>');

  // Delete 'd' -> </>
  const tr3 = state.update({
    changes: { from: 12, to: 13, insert: '' },
    selection: { anchor: 12 },
  });
  state = tr3.state;
  assert.equal(state.doc.toString(), '<div>hello</>');

  // Opening <div> must still be completely intact
  assert.ok(state.doc.toString().startsWith('<div>hello'));
});

test('deleting an entire closing tag leaves the opening tag untouched', () => {
  const initialDoc = '<section class="card"><p>Hi</p></section>';
  const state = createHtmlState(initialDoc);

  // Delete </p>
  const tr = state.update({
    changes: { from: 27, to: 31, insert: '' },
    selection: { anchor: 27 },
  });
  assert.equal(tr.state.doc.toString(), '<section class="card"><p>Hi</section>');
  assert.ok(tr.state.doc.toString().includes('<p>Hi'));
});

test('editing an opening tag still auto-renames the matching closing tag', () => {
  const initialDoc = '<div>hello</div>';
  let state = createHtmlState(initialDoc);

  // Replace "div" (1..4) in <div> with "section"
  const tr = state.update({
    changes: { from: 1, to: 4, insert: 'section' },
    selection: { anchor: 8 },
  });
  state = tr.state;
  assert.equal(state.doc.toString(), '<section>hello</section>');
});

test('per-file EditorState preserves undo and redo across simulated tab switches', () => {
  let htmlState = createHtmlState('<h1>Title</h1>');
  let cssState = EditorState.create({
    doc: 'body { color: black; }',
    extensions: [history()],
  });

  // Edit HTML
  htmlState = htmlState.update({
    changes: { from: 4, to: 9, insert: 'PocketCode' },
    selection: { anchor: 14 },
  }).state;
  assert.equal(htmlState.doc.toString(), '<h1>PocketCode</h1>');

  // Switch to CSS and edit CSS
  cssState = cssState.update({
    changes: { from: 14, to: 19, insert: 'navy' },
    selection: { anchor: 18 },
  }).state;
  assert.equal(cssState.doc.toString(), 'body { color: navy; }');

  // Switch back to HTML and run CodeMirror undo/redo on the cached EditorState
  let undoneHtml = false;
  undo({
    state: htmlState,
    dispatch: (tr) => {
      htmlState = tr.state;
      undoneHtml = true;
    },
  });
  assert.equal(undoneHtml, true);
  assert.equal(htmlState.doc.toString(), '<h1>Title</h1>');

  let redoneHtml = false;
  redo({
    state: htmlState,
    dispatch: (tr) => {
      htmlState = tr.state;
      redoneHtml = true;
    },
  });
  assert.equal(redoneHtml, true);
  assert.equal(htmlState.doc.toString(), '<h1>PocketCode</h1>');

  // Switch back to CSS and undo CSS
  let undoneCss = false;
  undo({
    state: cssState,
    dispatch: (tr) => {
      cssState = tr.state;
      undoneCss = true;
    },
  });
  assert.equal(undoneCss, true);
  assert.equal(cssState.doc.toString(), 'body { color: black; }');
});
