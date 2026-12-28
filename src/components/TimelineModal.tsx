import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  History,
  RotateCcw,
  Trash2,
  Save,
  Clock,
  Check,
  AlertCircle,
  GitCompare,
  Plus,
} from 'lucide-react';
import { UILanguage } from '../types/editor';
import {
  HistorySnapshot,
  HistorySource,
  MAX_SNAPSHOTS_PER_FILE,
  getHistorySnapshots,
  recordHistorySnapshot,
  deleteHistorySnapshot,
  clearHistoryForFile,
  computeLineDiff,
  filterChangedDiffLines,
  formatSnapshotBytes,
  formatRelativeTime,
} from '../utils/localHistory';

interface TimelineModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  fileId: string;
  filePath: string;
  fileName: string;
  currentContent: string;
  onRestore: (content: string, snapshot: HistorySnapshot) => Promise<void> | void;
  language: UILanguage;
  isDark: boolean;
}

type DiffViewMode = 'changes' | 'all';

function getSourceBadge(
  source: HistorySource,
  language: UILanguage,
  isDark: boolean
): { label: string; cls: string } {
  if (source === 'manual') {
    return {
      label: language === 'ar' ? 'يدوي' : 'Manual',
      cls: isDark
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (source === 'restore') {
    return {
      label: language === 'ar' ? 'قبل الاستعادة' : 'Pre-Restore',
      cls: isDark
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-amber-50 text-amber-700 border-amber-200',
    };
  }
  return {
    label: language === 'ar' ? 'تلقائي' : 'Auto',
    cls: isDark
      ? 'bg-slate-700/70 text-slate-300 border-slate-600'
      : 'bg-slate-100 text-slate-600 border-slate-300',
  };
}

export const TimelineModal: React.FC<TimelineModalProps> = ({
  isOpen,
  onClose,
  projectId,
  fileId,
  filePath,
  fileName,
  currentContent,
  onRestore,
  language,
  isDark,
}) => {
  const isAr = language === 'ar';
  const [snapshots, setSnapshots] = useState<HistorySnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [diffMode, setDiffMode] = useState<DiffViewMode>('changes');
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSnapshots = useCallback(async () => {
    if (!fileId) {
      setSnapshots([]);
      setSelectedId(null);
      return;
    }
    setLoading(true);
    const list = await getHistorySnapshots(fileId);
    setSnapshots(list);
    setSelectedId((prev) => {
      if (prev && list.some((s) => s.id === prev)) return prev;
      return list[0]?.id ?? null;
    });
    setLoading(false);
  }, [fileId]);

  useEffect(() => {
    if (isOpen) {
      setConfirmClear(false);
      setNotice(null);
      setSnapshotLabel('');
      loadSnapshots();
    }
  }, [isOpen, loadSnapshots]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const showTempNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const selectedSnapshot = useMemo(
    () => snapshots.find((s) => s.id === selectedId) ?? null,
    [snapshots, selectedId]
  );

  const diff = useMemo(() => {
    if (!selectedSnapshot) return null;
    return computeLineDiff(selectedSnapshot.content, currentContent);
  }, [selectedSnapshot, currentContent]);

  const displayLines = useMemo(() => {
    if (!diff) return [];
    if (diffMode === 'all') return diff.lines;
    return filterChangedDiffLines(diff.lines, 2);
  }, [diff, diffMode]);

  const isIdenticalToCurrent = selectedSnapshot
    ? selectedSnapshot.content === currentContent
    : false;

  const handleSaveManualSnapshot = async () => {
    if (!fileId || saving) return;
    setSaving(true);
    const saved = await recordHistorySnapshot({
      projectId,
      fileId,
      filePath,
      content: currentContent,
      source: 'manual',
      label: snapshotLabel.trim() || undefined,
    });
    setSaving(false);
    if (saved) {
      setSnapshotLabel('');
      await loadSnapshots();
      setSelectedId(saved.id);
      showTempNotice(isAr ? 'تم حفظ نقطة استعادة جديدة' : 'Snapshot saved');
    } else {
      showTempNotice(
        isAr
          ? 'لا توجد تغييرات جديدة منذ آخر نسخة (أو الملف كبير جداً)'
          : 'No changes since last snapshot (or file too large)'
      );
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    await deleteHistorySnapshot(id);
    await loadSnapshots();
  };

  const handleClearAll = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    await clearHistoryForFile(fileId);
    setConfirmClear(false);
    await loadSnapshots();
    showTempNotice(isAr ? 'تم مسح سجل الملف' : 'File history cleared');
  };

  const handleRestore = async () => {
    if (!selectedSnapshot || restoring || isIdenticalToCurrent) return;
    setRestoring(true);
    try {
      await onRestore(selectedSnapshot.content, selectedSnapshot);
      await loadSnapshots();
      onClose();
    } finally {
      setRestoring(false);
    }
  };

  if (!isOpen) return null;

  const bgModal = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const borderSub = isDark ? 'border-slate-800' : 'border-slate-200';
  const panelMuted = isDark ? 'bg-slate-950/60' : 'bg-slate-50';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'سجل التعديلات المحلي' : 'Local History Timeline'}
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-5xl h-[88vh] sm:h-[82vh] rounded-xl border shadow-2xl flex flex-col overflow-hidden ${bgModal}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0 ${borderSub}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isDark ? 'bg-cyan-500/15 text-cyan-400' : 'bg-cyan-50 text-cyan-600'
              }`}
            >
              <History className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">
                {isAr ? 'سجل التعديلات المحلي (Timeline)' : 'Local History Timeline'}
              </h2>
              <p
                dir="ltr"
                className={`text-xs font-mono truncate ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                {filePath || fileName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notice && (
              <span
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border ${
                  isDark
                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <Check className="w-3 h-3" />
                {notice}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-lg transition ${
                isDark
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
              aria-label={isAr ? 'إغلاق' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Save Snapshot Bar */}
        <div
          className={`flex flex-wrap items-center gap-2 px-4 py-2.5 border-b shrink-0 ${borderSub} ${panelMuted}`}
        >
          <input
            type="text"
            dir="auto"
            value={snapshotLabel}
            onChange={(e) => setSnapshotLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveManualSnapshot();
            }}
            placeholder={
              isAr
                ? 'وصف اختياري للنسخة (مثلاً: قبل تعديل الهيدر)...'
                : 'Optional snapshot label (e.g. Before header refactor)...'
            }
            className={`flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-lg border outline-none transition ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-cyan-500'
                : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-cyan-500'
            }`}
          />
          <button
            type="button"
            onClick={handleSaveManualSnapshot}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition disabled:opacity-50 shrink-0"
          >
            {saving ? (
              <Clock className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>{isAr ? 'حفظ نسخة الآن' : 'Save Snapshot'}</span>
          </button>

          {snapshots.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition shrink-0 ${
                confirmClear
                  ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-600'
                  : isDark
                  ? 'border-slate-700 text-slate-300 hover:text-rose-300 hover:border-rose-500/40'
                  : 'border-slate-300 text-slate-600 hover:text-rose-600 hover:border-rose-300'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>
                {confirmClear
                  ? isAr
                    ? 'تأكيد المسح؟'
                    : 'Confirm Clear?'
                  : isAr
                  ? 'مسح الكل'
                  : 'Clear All'}
              </span>
            </button>
          )}
        </div>

        {/* Mobile inline notice */}
        {notice && (
          <div
            className={`sm:hidden px-4 py-1.5 text-xs border-b flex items-center gap-1.5 ${borderSub} ${
              isDark
                ? 'bg-emerald-500/10 text-emerald-300'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            {notice}
          </div>
        )}

        {/* Body: Left Snapshot List + Right Diff Viewer */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Snapshot List */}
          <div
            className={`w-full md:w-72 lg:w-80 max-h-[34%] md:max-h-none border-b md:border-b-0 ${
              isAr ? 'md:border-l' : 'md:border-r'
            } ${borderSub} overflow-y-auto shrink-0 ${panelMuted}`}
          >
            {loading ? (
              <div className="p-6 text-center text-xs opacity-60">
                {isAr ? 'جاري تحميل السجل...' : 'Loading history...'}
              </div>
            ) : snapshots.length === 0 ? (
              <div className="p-6 text-center flex flex-col items-center gap-2">
                <History className="w-7 h-7 opacity-30" />
                <p className="text-xs font-medium opacity-80">
                  {isAr ? 'لا توجد نسخ محفوظة بعد' : 'No snapshots yet'}
                </p>
                <p className="text-[11px] opacity-60 leading-relaxed max-w-[220px]">
                  {isAr
                    ? 'يتم حفظ النسخ محلياً بدون إنترنت عند الحفظ اليدوي أو التلقائي، أو اضغط "حفظ نسخة الآن".'
                    : 'Snapshots are stored 100% offline on manual/auto saves, or click "Save Snapshot".'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-500/10">
                {snapshots.map((snap) => {
                  const selected = snap.id === selectedId;
                  const badge = getSourceBadge(snap.source, language, isDark);
                  const timeStr = new Date(snap.createdAt).toLocaleTimeString(
                    isAr ? 'ar-EG' : 'en-US',
                    { hour: '2-digit', minute: '2-digit' }
                  );
                  return (
                    <li key={snap.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedId(snap.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId(snap.id);
                          }
                        }}
                        className={`group px-3 py-2.5 cursor-pointer transition border-l-2 ${
                          selected
                            ? isDark
                              ? 'bg-cyan-500/10 border-cyan-400'
                              : 'bg-cyan-50/90 border-cyan-500'
                            : 'border-transparent ' +
                              (isDark ? 'hover:bg-slate-800/70' : 'hover:bg-slate-100')
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded border ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                              <span className="text-[11px] font-medium opacity-90">
                                {formatRelativeTime(snap.createdAt, language)}
                              </span>
                            </div>
                            {snap.label && (
                              <p className="mt-1 text-xs font-medium truncate">
                                {snap.label}
                              </p>
                            )}
                            <div
                              className={`mt-1 flex items-center gap-2 text-[10px] ${
                                isDark ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            >
                              <span>{timeStr}</span>
                              <span>•</span>
                              <span>{formatSnapshotBytes(snap.size)}</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSnapshot(snap.id);
                            }}
                            className={`p-1 rounded opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition ${
                              isDark
                                ? 'text-slate-400 hover:text-rose-400 hover:bg-slate-800'
                                : 'text-slate-500 hover:text-rose-600 hover:bg-slate-200'
                            }`}
                            title={isAr ? 'حذف النسخة' : 'Delete snapshot'}
                            aria-label={isAr ? 'حذف النسخة' : 'Delete snapshot'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Diff Viewer Pane */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {!selectedSnapshot || !diff ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center opacity-60">
                <GitCompare className="w-8 h-8 mb-2 opacity-40" />
                <p className="text-xs">
                  {isAr
                    ? 'اختر نسخة من القائمة لمقارنتها بالملف الحالي'
                    : 'Select a snapshot to compare against the current file'}
                </p>
              </div>
            ) : (
              <>
                {/* Diff Toolbar */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b shrink-0 ${borderSub}`}
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium opacity-80">
                      {isAr ? 'مقارنة النسخة ← الحالي' : 'Snapshot → Current'}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-500">
                      +{diff.added}
                    </span>
                    <span className="font-mono text-[11px] text-rose-500">
                      -{diff.removed}
                    </span>
                    {diff.truncated && (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] text-amber-500"
                        title={
                          isAr
                            ? 'تعديل كبير — تم عرض ملخص الحذف والإضافة'
                            : 'Large change — showing compact hunk'
                        }
                      >
                        <AlertCircle className="w-3 h-3" />
                        {isAr ? 'ملخص' : 'Compact'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div
                      className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                        isDark
                          ? 'bg-slate-950 border-slate-700'
                          : 'bg-slate-100 border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setDiffMode('changes')}
                        className={`px-2 py-0.5 rounded-md transition ${
                          diffMode === 'changes'
                            ? isDark
                              ? 'bg-slate-800 text-cyan-300'
                              : 'bg-white text-cyan-700 shadow-xs'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                      >
                        {isAr ? 'التغييرات فقط' : 'Changes Only'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiffMode('all')}
                        className={`px-2 py-0.5 rounded-md transition ${
                          diffMode === 'all'
                            ? isDark
                              ? 'bg-slate-800 text-cyan-300'
                              : 'bg-white text-cyan-700 shadow-xs'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                      >
                        {isAr ? 'كل السطور' : 'All Lines'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleRestore}
                      disabled={restoring || isIdenticalToCurrent}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {isAr ? 'استعادة هذه النسخة' : 'Restore Version'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Diff Lines */}
                <div
                  dir="ltr"
                  className={`flex-1 overflow-auto font-mono text-[12px] leading-5 ${
                    isDark ? 'bg-slate-950 text-slate-200' : 'bg-white text-slate-800'
                  }`}
                >
                  {isIdenticalToCurrent ? (
                    <div className="h-full flex flex-col items-center justify-center p-6 text-center opacity-70 font-sans">
                      <Check className="w-6 h-6 text-emerald-500 mb-2" />
                      <p className="text-xs">
                        {isAr
                          ? 'هذه النسخة مطابقة تماماً للمحتوى الحالي'
                          : 'This snapshot is identical to the current file'}
                      </p>
                    </div>
                  ) : (
                    <table className="w-full border-collapse table-fixed min-w-[420px]">
                      <tbody>
                        {displayLines.map((item, idx) => {
                          if ('skipped' in item) {
                            return (
                              <tr
                                key={`gap-${idx}`}
                                className={
                                  isDark
                                    ? 'bg-slate-900/80 text-slate-500'
                                    : 'bg-slate-100 text-slate-500'
                                }
                              >
                                <td
                                  colSpan={4}
                                  className="px-3 py-1 text-[11px] font-sans text-center border-y border-slate-500/10"
                                >
                                  {isAr
                                    ? `⋯ ${item.skipped} سطر غير متغير ⋯`
                                    : `⋯ ${item.skipped} unchanged line${item.skipped === 1 ? '' : 's'} ⋯`}
                                </td>
                              </tr>
                            );
                          }

                          const isAdd = item.type === 'add';
                          const isDel = item.type === 'del';
                          const rowBg = isAdd
                            ? isDark
                              ? 'bg-emerald-500/12 text-emerald-200'
                              : 'bg-emerald-50 text-emerald-900'
                            : isDel
                            ? isDark
                              ? 'bg-rose-500/12 text-rose-200'
                              : 'bg-rose-50 text-rose-900'
                            : '';
                          const gutterBg = isAdd
                            ? isDark
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-emerald-100/70 text-emerald-700'
                            : isDel
                            ? isDark
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-rose-100/70 text-rose-700'
                            : isDark
                            ? 'text-slate-600'
                            : 'text-slate-400';

                          return (
                            <tr key={`line-${idx}`} className={rowBg}>
                              <td
                                className={`w-10 px-1.5 text-right select-none text-[10px] align-top ${gutterBg}`}
                              >
                                {item.oldLine ?? ''}
                              </td>
                              <td
                                className={`w-10 px-1.5 text-right select-none text-[10px] align-top border-r border-slate-500/10 ${gutterBg}`}
                              >
                                {item.newLine ?? ''}
                              </td>
                              <td
                                className={`w-5 text-center select-none font-bold align-top ${gutterBg}`}
                              >
                                {isAdd ? '+' : isDel ? '-' : ' '}
                              </td>
                              <td className="px-2 whitespace-pre-wrap break-all align-top">
                                {item.text.length === 0 ? ' ' : item.text}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Footer Hint */}
                <div
                  className={`px-3 py-1.5 border-t text-[11px] flex items-center justify-between gap-2 shrink-0 ${borderSub} ${panelMuted} ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Save className="w-3 h-3 opacity-70" />
                    {isAr
                      ? 'يتم حفظ نسخة احتياطية تلقائياً قبل أي استعادة (يعمل 100% بدون إنترنت).'
                      : 'A safety backup is created automatically before restoring (100% offline).'}
                  </span>
                  <span className="shrink-0">
                    {snapshots.length} / {MAX_SNAPSHOTS_PER_FILE}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
