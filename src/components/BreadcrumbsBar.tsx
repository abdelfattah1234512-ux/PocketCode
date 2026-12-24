import React, { useMemo } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  FileCode2,
  Folder,
  Braces,
  Box,
  FunctionSquare,
  Hash,
  Heading,
  Sparkles,
  Code2,
  Palette,
  History,
  Columns2,
} from 'lucide-react';
import { ProjectFile, UILanguage } from '../types/editor';
import {
  DocumentSymbol,
  DocumentSymbolKind,
  extractDocumentSymbols,
  findEnclosingSymbol,
} from '../utils/codeNavigation';
import { useCursorStatus } from '../utils/editorStores';

interface BreadcrumbsBarProps {
  file: ProjectFile;
  onOpenQuickOpen: () => void;
  onOpenGoToSymbol: () => void;
  onOpenTimeline?: () => void;
  isSplitOpen?: boolean;
  onToggleSplit?: () => void;
  isDark: boolean;
  language: UILanguage;
}

function getSymbolIcon(kind: DocumentSymbolKind) {
  switch (kind) {
    case 'function':
    case 'method':
      return <FunctionSquare className="w-3 h-3 text-purple-400 shrink-0" />;
    case 'class':
      return <Box className="w-3 h-3 text-amber-400 shrink-0" />;
    case 'selector':
      return <Palette className="w-3 h-3 text-sky-400 shrink-0" />;
    case 'media':
    case 'keyframe':
      return <Sparkles className="w-3 h-3 text-pink-400 shrink-0" />;
    case 'heading':
      return <Heading className="w-3 h-3 text-orange-400 shrink-0" />;
    case 'element':
      return <Code2 className="w-3 h-3 text-emerald-400 shrink-0" />;
    case 'script':
    case 'style':
      return <FileCode2 className="w-3 h-3 text-cyan-400 shrink-0" />;
    case 'property':
    case 'variable':
    default:
      return <Braces className="w-3 h-3 text-blue-400 shrink-0" />;
  }
}

const CurrentSymbolSegment: React.FC<{
  symbols: DocumentSymbol[];
  onOpenGoToSymbol: () => void;
  isDark: boolean;
  isRtl: boolean;
  language: UILanguage;
}> = React.memo(({ symbols, onOpenGoToSymbol, isDark, isRtl, language }) => {
  const cursor = useCursorStatus();
  const enclosing = useMemo(
    () => findEnclosingSymbol(symbols, cursor.line),
    [symbols, cursor.line]
  );

  const Sep = isRtl ? ChevronLeft : ChevronRight;

  if (!enclosing) {
    return (
      <>
        <Sep className="w-3 h-3 opacity-40 shrink-0" />
        <button
          type="button"
          onClick={onOpenGoToSymbol}
          className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition shrink-0 ${
            isDark ? 'text-slate-500 hover:text-slate-200 hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
          }`}
          title={language === 'ar' ? 'الانتقال إلى رمز (Ctrl+Shift+O)' : 'Go to Symbol (Ctrl+Shift+O)'}
        >
          <Hash className="w-3 h-3 opacity-70" />
          <span>{language === 'ar' ? 'الرموز' : 'Symbols'}</span>
        </button>
      </>
    );
  }

  return (
    <>
      <Sep className="w-3 h-3 opacity-40 shrink-0" />
      <button
        type="button"
        onClick={onOpenGoToSymbol}
        className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition min-w-0 max-w-[220px] ${
          isDark
            ? 'text-slate-200 hover:bg-slate-800'
            : 'text-slate-800 hover:bg-slate-200'
        }`}
        title={language === 'ar' ? 'الانتقال إلى رمز (Ctrl+Shift+O)' : 'Go to Symbol (Ctrl+Shift+O)'}
      >
        {getSymbolIcon(enclosing.kind)}
        <span className="truncate font-mono">{enclosing.name}</span>
      </button>
    </>
  );
});
CurrentSymbolSegment.displayName = 'CurrentSymbolSegment';

export const BreadcrumbsBar: React.FC<BreadcrumbsBarProps> = ({
  file,
  onOpenQuickOpen,
  onOpenGoToSymbol,
  onOpenTimeline,
  isSplitOpen,
  onToggleSplit,
  isDark,
  language,
}) => {
  const isRtl = language === 'ar';
  const normalizedPath = (file.path || file.name).replace(/^\/+/, '');
  const parts = normalizedPath.split('/').filter(Boolean);
  const folders = parts.slice(0, -1);
  const fileName = parts[parts.length - 1] || file.name;

  // Re-extract symbols only when file content/id/language changes (never on every cursor move!)
  const symbols = useMemo(() => {
    if (file.kind !== 'text' && file.language !== 'html') return [];
    return extractDocumentSymbols(file.content || '', file.language);
  }, [file.id, file.content, file.kind, file.language]);

  const Sep = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div
      dir="ltr"
      aria-label={language === 'ar' ? 'شريط المسار والرموز' : 'Breadcrumbs'}
      className={`h-7 px-2.5 flex items-center gap-0.5 border-b text-[11px] select-none overflow-x-auto no-scrollbar shrink-0 ${
        isDark
          ? 'bg-slate-900/90 border-slate-800/90 text-slate-400'
          : 'bg-slate-50 border-slate-200 text-slate-600'
      }`}
    >
      {folders.map((folder, idx) => (
        <React.Fragment key={`${folder}-${idx}`}>
          <button
            type="button"
            onClick={onOpenQuickOpen}
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition shrink-0 ${
              isDark ? 'hover:bg-slate-800 hover:text-slate-200' : 'hover:bg-slate-200 hover:text-slate-900'
            }`}
            title={language === 'ar' ? 'فتح ملف سريع (Ctrl+P)' : 'Quick Open (Ctrl+P)'}
          >
            <Folder className="w-3 h-3 opacity-70" />
            <span>{folder}</span>
          </button>
          <Sep className="w-3 h-3 opacity-40 shrink-0" />
        </React.Fragment>
      ))}

      <button
        type="button"
        onClick={onOpenGoToSymbol}
        className={`flex items-center gap-1 px-1.5 py-0.5 rounded font-mono font-medium transition shrink-0 ${
          isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-800 hover:bg-slate-200'
        }`}
        title={language === 'ar' ? 'الانتقال إلى رمز (Ctrl+Shift+O)' : 'Go to Symbol (Ctrl+Shift+O)'}
      >
        <FileCode2 className="w-3 h-3 text-cyan-500 shrink-0" />
        <span>{fileName}</span>
      </button>

      {file.kind === 'text' && (
        <CurrentSymbolSegment
          symbols={symbols}
          onOpenGoToSymbol={onOpenGoToSymbol}
          isDark={isDark}
          isRtl={false}
          language={language}
        />
      )}

      {(onToggleSplit || onOpenTimeline) && file.kind === 'text' && (
        <div className="ml-auto flex items-center gap-0.5 shrink-0">
          {onToggleSplit && (
            <button
              type="button"
              onClick={onToggleSplit}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition shrink-0 ${
                isSplitOpen
                  ? isDark
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'bg-sky-100 text-sky-800'
                  : isDark
                  ? 'text-slate-400 hover:text-cyan-300 hover:bg-slate-800'
                  : 'text-slate-500 hover:text-cyan-700 hover:bg-slate-200'
              }`}
              title={
                language === 'ar'
                  ? isSplitOpen
                    ? 'إغلاق تقسيم المحرر'
                    : 'تقسيم المحرر (ملفان جنباً إلى جنب)'
                  : isSplitOpen
                  ? 'Close Split Editor'
                  : 'Split Editor (Side by Side)'
              }
              aria-label={language === 'ar' ? 'تقسيم المحرر' : 'Toggle Split Editor'}
            >
              <Columns2 className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">{language === 'ar' ? 'تقسيم' : 'Split'}</span>
            </button>
          )}
          {onOpenTimeline && (
            <button
              type="button"
              onClick={onOpenTimeline}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition shrink-0 ${
                isDark
                  ? 'text-slate-400 hover:text-cyan-300 hover:bg-slate-800'
                  : 'text-slate-500 hover:text-cyan-700 hover:bg-slate-200'
              }`}
              title={language === 'ar' ? 'سجل التعديلات المحلي (Timeline)' : 'Local History Timeline'}
              aria-label={language === 'ar' ? 'سجل التعديلات المحلي' : 'Local History Timeline'}
            >
              <History className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">{language === 'ar' ? 'السجل' : 'History'}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
