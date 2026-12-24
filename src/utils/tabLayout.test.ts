import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectFile } from '../types/editor';
import {
  sortTabsWithPinned,
  togglePinnedId,
  getCloseOthersResult,
  getCloseAllResult,
  pickDefaultSplitFileId,
  loadPinnedTabsMap,
  savePinnedTabsMap,
  PINNED_TABS_STORAGE_KEY,
} from './tabLayout';

function makeFile(id: string, name: string, kind: ProjectFile['kind'] = 'text'): ProjectFile {
  return {
    id,
    projectId: 'p1',
    path: name,
    name,
    kind,
    content: '',
    size: 0,
    updatedAt: 0,
  };
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('tabLayout helpers', () => {
  beforeEach(() => {
    const ls = createMemoryStorage();
    (globalThis as unknown as { window?: { localStorage: ReturnType<typeof createMemoryStorage> } }).window = {
      localStorage: ls,
    };
  });

  it('sorts pinned tabs first while preserving relative order in each group', () => {
    const open = ['a', 'b', 'c', 'd', 'e'];
    const pinned = ['d', 'b'];
    assert.deepEqual(sortTabsWithPinned(open, pinned), ['b', 'd', 'a', 'c', 'e']);
  });

  it('toggles pinned IDs cleanly without duplicates', () => {
    let pinned: string[] = [];
    pinned = togglePinnedId(pinned, 'index.html');
    assert.deepEqual(pinned, ['index.html']);
    pinned = togglePinnedId(pinned, 'style.css');
    assert.deepEqual(pinned, ['index.html', 'style.css']);
    pinned = togglePinnedId(pinned, 'index.html');
    assert.deepEqual(pinned, ['style.css']);
  });

  it('preserves pinned tabs on Close Others and Close Unpinned', () => {
    const open = ['a', 'b', 'c', 'd'];
    const pinned = new Set(['a', 'd']);

    assert.deepEqual(getCloseOthersResult(open, 'b', pinned), ['a', 'b', 'd']);
    assert.deepEqual(getCloseOthersResult(open, 'a', pinned), ['a', 'd']);
    assert.deepEqual(getCloseAllResult(open, pinned), ['a', 'd']);
  });

  it('picks a sensible default text file for split editor pane', () => {
    const files = [
      makeFile('1', 'index.html', 'text'),
      makeFile('2', 'logo.png', 'image'),
      makeFile('3', 'style.css', 'text'),
      makeFile('4', 'app.js', 'text'),
    ];

    assert.equal(pickDefaultSplitFileId(files, ['1', '2', '4'], '1'), '4');
    assert.equal(pickDefaultSplitFileId(files, ['1', '2'], '1'), '3');
    assert.equal(pickDefaultSplitFileId([makeFile('1', 'only.html')], ['1'], '1'), null);
  });

  it('round-trips pinned tabs map through localStorage safely', () => {
    savePinnedTabsMap({ proj1: ['a', 'b'], proj2: ['x'] });
    const loaded = loadPinnedTabsMap();
    assert.deepEqual(loaded, { proj1: ['a', 'b'], proj2: ['x'] });

    // Corrupted JSON falls back to empty object
    window.localStorage.setItem(PINNED_TABS_STORAGE_KEY, '{not-json');
    assert.deepEqual(loadPinnedTabsMap(), {});
  });
});
