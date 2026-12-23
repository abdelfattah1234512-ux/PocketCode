/**
 * Lightweight external reactive stores for high-frequency cursor telemetry
 * (contextual values bar & cursor Ln/Col indicator).
 * Uses React 19's useSyncExternalStore so typing or moving the cursor
 * NEVER re-renders App.tsx, ExplorerSidebar, Header, or Preview.
 */

import { useSyncExternalStore } from 'react';
import type { ContextualValuesState } from './autocompleteEngine';

export interface CursorStatusState {
  line: number;
  column: number;
  selectionLength: number;
}

const DEFAULT_CURSOR_STATUS: CursorStatusState = {
  line: 1,
  column: 1,
  selectionLength: 0,
};

let contextualSnapshot: ContextualValuesState | null = null;
const contextualListeners = new Set<() => void>();

let cursorSnapshot: CursorStatusState = DEFAULT_CURSOR_STATUS;
const cursorListeners = new Set<() => void>();

export function hasContextualValueSubscribers(): boolean {
  return contextualListeners.size > 0;
}

export function hasCursorStatusSubscribers(): boolean {
  return cursorListeners.size > 0;
}

function shallowContextualEqual(
  a: ContextualValuesState | null,
  b: ContextualValuesState | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (
    a.isValuePosition !== b.isValuePosition ||
    a.isEmptySlot !== b.isEmptySlot ||
    a.subMode !== b.subMode ||
    a.contextLabel !== b.contextLabel ||
    a.replaceLength !== b.replaceLength ||
    a.values.length !== b.values.length
  ) {
    return false;
  }
  for (let i = 0; i < a.values.length; i++) {
    if (a.values[i].label !== b.values[i].label) return false;
  }
  return true;
}

export function setContextualValuesSnapshot(next: ContextualValuesState | null): void {
  if (shallowContextualEqual(contextualSnapshot, next)) return;
  contextualSnapshot = next;
  for (const listener of contextualListeners) {
    listener();
  }
}

export function getContextualValuesSnapshot(): ContextualValuesState | null {
  return contextualSnapshot;
}

function subscribeContextualValues(listener: () => void): () => void {
  contextualListeners.add(listener);
  return () => {
    contextualListeners.delete(listener);
  };
}

export function useContextualValues(): ContextualValuesState | null {
  return useSyncExternalStore(
    subscribeContextualValues,
    getContextualValuesSnapshot,
    getContextualValuesSnapshot
  );
}

export function setCursorStatusSnapshot(next: CursorStatusState): void {
  if (
    cursorSnapshot.line === next.line &&
    cursorSnapshot.column === next.column &&
    cursorSnapshot.selectionLength === next.selectionLength
  ) {
    return;
  }
  cursorSnapshot = next;
  for (const listener of cursorListeners) {
    listener();
  }
}

export function getCursorStatusSnapshot(): CursorStatusState {
  return cursorSnapshot;
}

function subscribeCursorStatus(listener: () => void): () => void {
  cursorListeners.add(listener);
  return () => {
    cursorListeners.delete(listener);
  };
}

export function useCursorStatus(): CursorStatusState {
  return useSyncExternalStore(
    subscribeCursorStatus,
    getCursorStatusSnapshot,
    getCursorStatusSnapshot
  );
}

let topLineSnapshot = 1;
const topLineListeners = new Set<() => void>();

export function hasEditorTopLineSubscribers(): boolean {
  return topLineListeners.size > 0;
}

export function setEditorTopLineSnapshot(nextLine: number): void {
  if (topLineSnapshot === nextLine) return;
  topLineSnapshot = nextLine;
  for (const listener of topLineListeners) {
    listener();
  }
}

export function getEditorTopLineSnapshot(): number {
  return topLineSnapshot;
}

function subscribeEditorTopLine(listener: () => void): () => void {
  topLineListeners.add(listener);
  return () => {
    topLineListeners.delete(listener);
  };
}

export function useEditorTopLine(): number {
  return useSyncExternalStore(
    subscribeEditorTopLine,
    getEditorTopLineSnapshot,
    getEditorTopLineSnapshot
  );
}

