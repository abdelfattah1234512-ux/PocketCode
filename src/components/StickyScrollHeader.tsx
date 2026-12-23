import React, { useMemo } from 'react';
import { extractDocumentSymbols } from '../utils/codeNavigation';
import { getStickyScrollScopes } from '../utils/stickyScroll';
import { useEditorTopLine } from '../utils/editorStores';
import type { ResolvedEditorTheme } from '../utils/editorThemes';
import type { ProjectFile } from '../types/editor';

interface StickyScrollHeaderProps {
  enabled: boolean;
  file: ProjectFile;
  resolvedTheme: ResolvedEditorTheme;
  fontSize: number;
  fontStack: string;
  getLineText: (lineNumber: number) => string;
  onJumpToLine: (lineNumber: number, column?: number) => void;
}

export const StickyScrollHeader: React.FC<StickyScrollHeaderProps> = React.memo(
  ({ enabled, file, resolvedTheme, fontSize, fontStack, getLineText, onJumpToLine }) => {
    const topLine = useEditorTopLine();

    const symbols = useMemo(() => {
      if (!enabled || (file.kind !== 'text' && file.language !== 'html')) return [];
      return extractDocumentSymbols(file.content || '', file.language);
    }, [enabled, file.id, file.content, file.kind, file.language]);

    const scopes = useMemo(() => {
      if (!enabled || symbols.length === 0) return [];
      return getStickyScrollScopes(symbols, topLine, 3);
    }, [enabled, symbols, topLine]);

    if (!enabled || scopes.length === 0) return null;

    const lineFontSize = Math.max(11, fontSize - 1);

    return (
      <div
        dir="ltr"
        aria-label="Sticky scroll context"
        style={{
          backgroundColor: resolvedTheme.stickyBg,
          borderColor: resolvedTheme.border,
          color: resolvedTheme.stickyText,
          fontFamily: fontStack,
          fontSize: `${lineFontSize}px`,
        }}
        className="absolute top-0 left-0 right-0 z-10 border-b shadow-sm select-none overflow-hidden"
      >
        {scopes.map((scope, idx) => {
          const rawText = getLineText(scope.line);
          const displayText = rawText.trim() || scope.name;
          return (
            <button
              key={`${scope.line}-${scope.name}`}
              type="button"
              onClick={() => onJumpToLine(scope.line, scope.column)}
              style={{
                borderBottomColor: idx < scopes.length - 1 ? resolvedTheme.border : 'transparent',
                paddingLeft: `${8 + idx * 10}px`,
              }}
              className="w-full px-2 py-0.5 flex items-center gap-2.5 text-left border-b transition-opacity hover:opacity-100 opacity-95 cursor-pointer"
              title={`Jump to line ${scope.line}`}
            >
              <span
                style={{ color: resolvedTheme.gutterFg }}
                className="w-8 shrink-0 text-right tabular-nums text-[10px]"
              >
                {scope.line}
              </span>
              <span className="truncate flex-1 leading-snug">{displayText}</span>
            </button>
          );
        })}
      </div>
    );
  }
);
StickyScrollHeader.displayName = 'StickyScrollHeader';
