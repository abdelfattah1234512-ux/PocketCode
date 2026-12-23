import type { DocumentSymbol } from './codeNavigation';

export function getStickyScrollScopes(
  symbols: DocumentSymbol[],
  topLine: number,
  maxLines = 3
): DocumentSymbol[] {
  if (topLine <= 1 || symbols.length === 0 || maxLines <= 0) {
    return [];
  }

  const enclosing = symbols.filter(
    (sym) =>
      sym.endLine !== undefined &&
      sym.endLine > sym.line + 1 &&
      sym.line < topLine &&
      topLine <= sym.endLine
  );

  if (enclosing.length === 0) return [];

  enclosing.sort((a, b) => {
    if (a.line !== b.line) return a.line - b.line;
    return (b.endLine || 0) - (a.endLine || 0);
  });

  const deduped: DocumentSymbol[] = [];
  let lastLine = -1;
  for (const sym of enclosing) {
    if (sym.line !== lastLine) {
      deduped.push(sym);
      lastLine = sym.line;
    }
  }

  return deduped.length > maxLines ? deduped.slice(deduped.length - maxLines) : deduped;
}
