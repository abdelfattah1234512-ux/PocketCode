/**
 * Paired HTML tag auto-rename extension for CodeMirror 6.
 * When editing an opening tag name (e.g. <div> -> <section>), automatically updates its matching closing tag (</div> -> </section>), and vice versa.
 */

import { EditorState, Transaction } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';

export const autoRenameHtmlTagExtension = EditorState.transactionFilter.of((tr: Transaction) => {
  if (!tr.docChanged || tr.isUserEvent('undo') || tr.isUserEvent('redo')) {
    return tr;
  }

  // Only handle single-range small edits inside a tag name
  let changeCount = 0;
  let changeFrom = 0;
  let changeTo = 0;
  let inserted = '';

  tr.changes.iterChanges((fromA, toA, _fromB, _toB, text) => {
    changeCount++;
    changeFrom = fromA;
    changeTo = toA;
    inserted = text.toString();
  });

  if (changeCount !== 1 || inserted.includes('\n') || inserted.includes('<') || inserted.includes('>')) {
    return tr;
  }

  // Check if the cursor before edit was inside a TagName syntax node
  const tree = syntaxTree(tr.startState);
  const nodeBefore = tree.resolveInner(changeFrom, -1);
  const nodeAfter = tree.resolveInner(changeFrom, 1);
  const tagNameNode =
    nodeBefore.name === 'TagName'
      ? nodeBefore
      : nodeAfter.name === 'TagName'
      ? nodeAfter
      : null;

  if (!tagNameNode) return tr;

  const parentTag = tagNameNode.parent;
  if (!parentTag) return tr;

  // Parent element wraps OpenTag ... CloseTag
  const elementNode = parentTag.parent;
  if (!elementNode || elementNode.name !== 'Element') return tr;

  let openTagName: any = null;
  let closeTagName: any = null;

  for (let child = elementNode.firstChild; child; child = child.nextSibling) {
    if (child.name === 'OpenTag') {
      openTagName = child.getChild('TagName');
    } else if (child.name === 'CloseTag') {
      closeTagName = child.getChild('TagName');
    }
  }

  if (!openTagName || !closeTagName) return tr;

  // Never modify or shrink the opening tag when the user edits or deletes the closing tag
  if (parentTag.name !== 'OpenTag') return tr;

  // Ensure the edit falls cleanly within the active TagName bounds
  if (changeFrom < tagNameNode.from || changeTo > tagNameNode.to) {
    return tr;
  }

  const newTagName =
    tr.startState.doc.sliceString(tagNameNode.from, changeFrom) +
    inserted +
    tr.startState.doc.sliceString(changeTo, tagNameNode.to);

  if (!/^[a-zA-Z0-9\-]*$/.test(newTagName) || newTagName.length === 0) {
    return tr;
  }

  const currentPartnerName = tr.startState.doc.sliceString(closeTagName.from, closeTagName.to);
  if (currentPartnerName === newTagName) {
    return tr;
  }

  return [
    tr,
    {
      changes: {
        from: tr.changes.mapPos(closeTagName.from),
        to: tr.changes.mapPos(closeTagName.to),
        insert: newTagName,
      },
      sequential: true,
    },
  ];
});
