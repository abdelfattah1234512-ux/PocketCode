import 'fake-indexeddb/auto';
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLineDiff,
  filterChangedDiffLines,
  recordHistorySnapshot,
  getHistorySnapshots,
  deleteHistorySnapshot,
  clearHistoryForFile,
  formatRelativeTime,
  resetHistoryDbCache,
  MAX_SNAPSHOTS_PER_FILE,
  MAX_DIFF_WINDOW,
  HISTORY_DB_NAME,
} from './localHistory';

async function resetDb() {
  await resetHistoryDbCache();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(HISTORY_DB_NAME);
    const done = () => resolve();
    req.onsuccess = done;
    req.onerror = done;
    req.onblocked = done;
  });
}

describe('computeLineDiff', () => {
  it('handles empty and identical inputs', () => {
    const empty = computeLineDiff('', '');
    assert.equal(empty.lines.length, 0);
    assert.equal(empty.added, 0);
    assert.equal(empty.removed, 0);

    const same = computeLineDiff('a\nb\nc', 'a\nb\nc');
    assert.equal(same.added, 0);
    assert.equal(same.removed, 0);
    assert.equal(same.lines.length, 3);
    assert.ok(same.lines.every((l) => l.type === 'equal'));
  });

  it('tracks additions, deletions, line numbers, and Arabic text accurately', () => {
    const oldText = 'line 1\nمرحباً\nline 3\nline 4';
    const newText = 'line 1\nأهلاً\nline 2.5\nline 3\nline 4';
    const res = computeLineDiff(oldText, newText);

    assert.equal(res.truncated, false);
    assert.equal(res.removed, 1);
    assert.equal(res.added, 2);

    const delLine = res.lines.find((l) => l.type === 'del');
    assert.ok(delLine);
    assert.equal(delLine.text, 'مرحباً');
    assert.equal(delLine.oldLine, 2);

    const addLines = res.lines.filter((l) => l.type === 'add');
    assert.deepEqual(
      addLines.map((l) => ({ text: l.text, newLine: l.newLine })),
      [
        { text: 'أهلاً', newLine: 2 },
        { text: 'line 2.5', newLine: 3 },
      ]
    );
  });

  it('filters unchanged sections with gap markers', () => {
    const base = Array.from({ length: 12 }, (_, i) => `row ${i + 1}`);
    const next = [...base];
    next[5] = 'row 6 changed';
    const res = computeLineDiff(base.join('\n'), next.join('\n'));
    const filtered = filterChangedDiffLines(res.lines, 1);

    assert.ok(filtered.some((item) => 'skipped' in item));
    assert.ok(filtered.some((item) => item.type === 'add' && item.text === 'row 6 changed'));
  });

  it('falls back to compact hunk when changed window exceeds MAX_DIFF_WINDOW', () => {
    const count = MAX_DIFF_WINDOW + 10;
    const oldLines = Array.from({ length: count }, (_, i) => `old-${i}`);
    const newLines = Array.from({ length: count }, (_, i) => `new-${i}`);
    const res = computeLineDiff(oldLines.join('\n'), newLines.join('\n'));

    assert.equal(res.truncated, true);
    assert.equal(res.removed, count);
    assert.equal(res.added, count);
  });
});

describe('localHistory IndexedDB storage', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('deduplicates identical content and throttles autosave snapshots', async () => {
    const t0 = 1_700_000_000_000;
    const first = await recordHistorySnapshot({
      projectId: 'p1',
      fileId: 'f1',
      filePath: 'index.html',
      content: '<h1>v1</h1>',
      source: 'autosave',
      now: t0,
    });
    assert.ok(first);

    // Exact duplicate skipped
    const dup = await recordHistorySnapshot({
      projectId: 'p1',
      fileId: 'f1',
      filePath: 'index.html',
      content: '<h1>v1</h1>',
      source: 'autosave',
      now: t0 + 120_000,
    });
    assert.equal(dup, null);

    // Different content within 60s throttle window skipped for autosave
    const throttled = await recordHistorySnapshot({
      projectId: 'p1',
      fileId: 'f1',
      filePath: 'index.html',
      content: '<h1>v2</h1>',
      source: 'autosave',
      now: t0 + 10_000,
    });
    assert.equal(throttled, null);

    // Manual save bypasses throttle immediately
    const manual = await recordHistorySnapshot({
      projectId: 'p1',
      fileId: 'f1',
      filePath: 'index.html',
      content: '<h1>v2</h1>',
      source: 'manual',
      now: t0 + 15_000,
    });
    assert.ok(manual);

    // Autosave allowed after interval expires
    const afterInterval = await recordHistorySnapshot({
      projectId: 'p1',
      fileId: 'f1',
      filePath: 'index.html',
      content: '<h1>v3</h1>',
      source: 'autosave',
      now: t0 + 80_000,
    });
    assert.ok(afterInterval);

    const list = await getHistorySnapshots('f1');
    assert.equal(list.length, 3);
    assert.equal(list[0].content, '<h1>v3</h1>');
    assert.equal(list[2].content, '<h1>v1</h1>');
  });

  it('prunes oldest snapshots beyond MAX_SNAPSHOTS_PER_FILE', async () => {
    const t0 = 1_700_000_000_000;
    const total = MAX_SNAPSHOTS_PER_FILE + 5;
    for (let i = 0; i < total; i++) {
      await recordHistorySnapshot({
        projectId: 'p1',
        fileId: 'f-cap',
        filePath: 'app.js',
        content: `const v = ${i};`,
        source: 'manual',
        now: t0 + i * 1000,
      });
    }

    const list = await getHistorySnapshots('f-cap');
    assert.equal(list.length, MAX_SNAPSHOTS_PER_FILE);
    assert.equal(list[0].content, `const v = ${total - 1};`);
    assert.equal(list[list.length - 1].content, `const v = ${total - MAX_SNAPSHOTS_PER_FILE};`);
  });

  it('supports deleting a single snapshot and clearing all for a file', async () => {
    const t0 = 1_700_000_000_000;
    const s1 = await recordHistorySnapshot({
      projectId: 'p1',
      fileId: 'f-del',
      filePath: 'style.css',
      content: 'body { color: red; }',
      source: 'manual',
      now: t0,
    });
    await recordHistorySnapshot({
      projectId: 'p1',
      fileId: 'f-del',
      filePath: 'style.css',
      content: 'body { color: blue; }',
      source: 'manual',
      now: t0 + 1000,
    });
    await recordHistorySnapshot({
      projectId: 'p1',
      fileId: 'f-other',
      filePath: 'other.css',
      content: 'h1 { margin: 0; }',
      source: 'manual',
      now: t0 + 2000,
    });

    assert.ok(s1);
    await deleteHistorySnapshot(s1.id);
    assert.equal((await getHistorySnapshots('f-del')).length, 1);

    await clearHistoryForFile('f-del');
    assert.equal((await getHistorySnapshots('f-del')).length, 0);
    // Does not affect other files
    assert.equal((await getHistorySnapshots('f-other')).length, 1);
  });

  it('formats relative time in English and Arabic', () => {
    const now = 1_700_000_000_000;
    assert.equal(formatRelativeTime(now - 2_000, 'en', now), 'just now');
    assert.equal(formatRelativeTime(now - 2_000, 'ar', now), 'الآن');
    assert.equal(formatRelativeTime(now - 120_000, 'en', now), '2m ago');
    assert.equal(formatRelativeTime(now - 120_000, 'ar', now), 'منذ 2 د');
  });
});
