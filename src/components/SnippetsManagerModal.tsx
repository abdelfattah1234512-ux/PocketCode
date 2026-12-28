import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Plus,
  Search,
  Edit2,
  Trash2,
  Download,
  Upload,
  Sparkles,
  CornerDownLeft,
  Save,
} from 'lucide-react';
import { UILanguage } from '../types/editor';
import {
  SnippetScope,
  UserSnippet,
  loadUserSnippets,
  saveUserSnippets,
  upsertUserSnippet,
  deleteUserSnippet,
  exportUserSnippetsJson,
  importUserSnippetsJson,
} from '../utils/userSnippets';

interface SnippetsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertSnippet?: (body: string) => void;
  hasActiveEditableFile: boolean;
  language: UILanguage;
  isDark: boolean;
}

const SCOPE_OPTIONS: Array<{ id: SnippetScope; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'js', label: 'JS / React' },
  { id: 'markdown', label: 'Markdown' },
];

const SCOPE_COLORS: Record<SnippetScope, string> = {
  all: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  html: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  css: 'bg-sky-500/20 text-sky-400 border-sky-500/30',
  js: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  markdown: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
};

export const SnippetsManagerModal: React.FC<SnippetsManagerModalProps> = ({
  isOpen,
  onClose,
  onInsertSnippet,
  hasActiveEditableFile,
  language,
  isDark,
}) => {
  const isAr = language === 'ar';
  const [snippets, setSnippets] = useState<UserSnippet[]>([]);
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | SnippetScope>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [prefix, setPrefix] = useState('');
  const [name, setName] = useState('');
  const [scope, setScope] = useState<SnippetScope>('all');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSnippets(loadUserSnippets());
    setStatusMsg(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snippets.filter((s) => {
      if (scopeFilter !== 'all' && s.scope !== scopeFilter) return false;
      if (!q) return true;
      return (
        s.prefix.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        s.body.toLowerCase().includes(q)
      );
    });
  }, [snippets, search, scopeFilter]);

  if (!isOpen) return null;

  const flashStatus = (text: string, isError = false) => {
    setStatusMsg({ text, isError });
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const resetForm = () => {
    setEditingId(null);
    setPrefix('');
    setName('');
    setScope('all');
    setDescription('');
    setBody('');
    setShowForm(false);
  };

  const startCreate = () => {
    setEditingId(null);
    setPrefix('');
    setName('');
    setScope(scopeFilter === 'all' ? 'html' : scopeFilter);
    setDescription('');
    setBody('');
    setShowForm(true);
  };

  const startEdit = (item: UserSnippet) => {
    setEditingId(item.id);
    setPrefix(item.prefix);
    setName(item.name);
    setScope(item.scope);
    setDescription(item.description || '');
    setBody(item.body);
    setShowForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefix.trim() || !body.trim()) {
      flashStatus(
        isAr ? 'يرجى كتابة الاختصار ومحتوى المقطع.' : 'Prefix and snippet body are required.',
        true
      );
      return;
    }
    const next = upsertUserSnippet(snippets, {
      id: editingId || undefined,
      prefix,
      name: name || prefix,
      scope,
      description,
      body,
    });
    saveUserSnippets(next);
    setSnippets(next);
    flashStatus(
      editingId
        ? isAr
          ? 'تم تحديث المقطع بنجاح.'
          : 'Snippet updated.'
        : isAr
        ? 'تم حفظ المقطع الجديد وتفعيله في الإكمال التلقائي.'
        : 'Snippet saved and ready in autocomplete.'
    );
    resetForm();
  };

  const handleDelete = (id: string) => {
    const next = deleteUserSnippet(snippets, id);
    saveUserSnippets(next);
    setSnippets(next);
    if (editingId === id) resetForm();
    flashStatus(isAr ? 'تم حذف المقطع.' : 'Snippet deleted.');
  };

  const handleExport = () => {
    const json = exportUserSnippetsJson(snippets);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pocketcode-snippets.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flashStatus(isAr ? 'تم تصدير المقاطع إلى JSON.' : 'Exported snippets as JSON.');
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const result = importUserSnippetsJson(text, snippets);
      if (result.error) {
        flashStatus(result.error, true);
        return;
      }
      saveUserSnippets(result.snippets);
      setSnippets(result.snippets);
      flashStatus(
        isAr
          ? `تم استيراد ${result.added} مقطع جديد وتحديث ${result.updated}.`
          : `Imported ${result.added} new and updated ${result.updated} snippet(s).`
      );
    } catch {
      flashStatus(isAr ? 'تعذر قراءة ملف JSON.' : 'Failed to read JSON file.', true);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'مدير مقاطع الكود المخصصة' : 'User Snippets Manager'}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-neutral-900 border-neutral-700 text-neutral-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 border-b shrink-0 ${
            isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-400" />
            <div>
              <h2 className="text-sm font-bold">
                {isAr ? 'مدير مقاطع الكود المخصصة (User Snippets)' : 'User Snippets Manager'}
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-neutral-400' : 'text-slate-600'}`}>
                {isAr
                  ? 'تعمل محلياً بالكامل وتظهر فوراً في الإكمال التلقائي — تدعم $1 و $2 و $0'
                  : 'Stored 100% offline, instantly active in autocomplete — supports $1, $2, $0 tab-stops'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className={`p-1.5 rounded-lg transition ${
              isDark ? 'text-neutral-400 hover:text-white hover:bg-neutral-800' : 'text-slate-500 hover:text-black hover:bg-slate-200'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div
            className={`mx-4 mt-3 px-3 py-2 rounded-lg text-xs font-medium border ${
              statusMsg.isError
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Toolbar */}
        <div
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-slate-200'
          }`}
        >
          <div className="flex-1 min-w-[180px] relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              dir="auto"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAr ? 'بحث في المقاطع...' : 'Search snippets...'}
              className={`w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none ${
                isDark
                  ? 'bg-neutral-950 border-neutral-700 text-white placeholder-neutral-500'
                  : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
              }`}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  handleImportFile(f);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition ${
                isDark
                  ? 'bg-neutral-800 border-neutral-700 text-neutral-200 hover:bg-neutral-700'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
              title={isAr ? 'استيراد JSON' : 'Import JSON'}
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isAr ? 'استيراد' : 'Import'}</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={snippets.length === 0}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition disabled:opacity-40 ${
                isDark
                  ? 'bg-neutral-800 border-neutral-700 text-neutral-200 hover:bg-neutral-700'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
              title={isAr ? 'تصدير JSON' : 'Export JSON'}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isAr ? 'تصدير' : 'Export'}</span>
            </button>
            <button
              type="button"
              onClick={startCreate}
              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'مقطع جديد' : 'New Snippet'}</span>
            </button>
          </div>
        </div>

        {/* Scope Filter Pills */}
        <div
          className={`px-4 py-2 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 ${
            isDark ? 'border-neutral-800/80 bg-neutral-950/30' : 'border-slate-200 bg-slate-50/70'
          }`}
        >
          {SCOPE_OPTIONS.map((opt) => {
            const active = scopeFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScopeFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold shrink-0 transition border ${
                  active
                    ? isDark
                      ? 'bg-violet-500/20 border-violet-400 text-violet-300'
                      : 'bg-violet-100 border-violet-400 text-violet-900'
                    : isDark
                    ? 'border-transparent text-neutral-400 hover:text-white hover:bg-neutral-800'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
          <span className={`ms-auto text-[11px] font-mono ${isDark ? 'text-neutral-500' : 'text-slate-500'}`}>
            {filtered.length} / {snippets.length}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {showForm && (
            <form
              onSubmit={handleSave}
              className={`p-3.5 rounded-xl border space-y-3 ${
                isDark ? 'bg-neutral-950/70 border-violet-500/40' : 'bg-violet-50/40 border-violet-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-violet-400">
                  {editingId
                    ? isAr
                      ? 'تعديل مقطع الكود'
                      : 'Edit Snippet'
                    : isAr
                    ? 'إنشاء مقطع كود جديد'
                    : 'Create New Snippet'}
                </h3>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold opacity-80">
                    {isAr ? 'الاختصار (Prefix)' : 'Prefix (Trigger)'}
                  </label>
                  <input
                    type="text"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="card"
                    className={`pc-code-ltr w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none ${
                      isDark ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold opacity-80">
                    {isAr ? 'الاسم' : 'Name'}
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isAr ? 'بطاقة UI جاهزة' : 'UI Card'}
                    className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${
                      isDark ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold opacity-80">
                    {isAr ? 'اللغة' : 'Scope'}
                  </label>
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value as SnippetScope)}
                    className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${
                      isDark ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  >
                    {SCOPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold opacity-80">
                  {isAr ? 'وصف اختياري' : 'Description (optional)'}
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isAr ? 'يظهر في تلميح الإكمال التلقائي' : 'Shown in autocomplete info panel'}
                  className={`w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none ${
                    isDark ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-white border-slate-300'
                  }`}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold opacity-80">
                  {isAr ? 'الكود (استخدم $1 و $2 و $0 لموضع المؤشر)' : 'Body (use $1, $2, $0 for cursor stops)'}
                </label>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={5}
                  dir="ltr"
                  placeholder={'<div class="card">\n  <h2>$1</h2>\n  <p>$0</p>\n</div>'}
                  className={`w-full px-2.5 py-2 rounded-lg border text-xs font-mono outline-none resize-y ${
                    isDark ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-white border-slate-300'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    isDark ? 'hover:bg-neutral-800 text-neutral-300' : 'hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isAr ? 'حفظ المقطع' : 'Save Snippet'}</span>
                </button>
              </div>
            </form>
          )}

          {filtered.length === 0 ? (
            <div className="py-10 text-center space-y-2 opacity-75">
              <Sparkles className="w-8 h-8 mx-auto text-violet-400/70" />
              <p className="text-sm font-medium">
                {snippets.length === 0
                  ? isAr
                    ? 'لا توجد مقاطع كود مخصصة بعد'
                    : 'No custom snippets yet'
                  : isAr
                  ? 'لا توجد نتائج مطابقة للبحث'
                  : 'No snippets match your search'}
              </p>
              {snippets.length === 0 && !showForm && (
                <button
                  type="button"
                  onClick={startCreate}
                  className="mt-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                >
                  {isAr ? 'أنشئ أول مقطع كود' : 'Create your first snippet'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border transition ${
                    isDark
                      ? 'bg-neutral-800/50 border-neutral-800 hover:border-neutral-700'
                      : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <code
                          dir="ltr"
                          className="px-2 py-0.5 rounded bg-violet-500/20 text-violet-400 font-mono text-xs font-bold"
                        >
                          {item.prefix}
                        </code>
                        <span className="text-xs font-semibold truncate">{item.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase ${
                            SCOPE_COLORS[item.scope]
                          }`}
                        >
                          {item.scope}
                        </span>
                      </div>
                      {item.description && (
                        <p className={`text-[11px] mt-1 ${isDark ? 'text-neutral-400' : 'text-slate-600'}`}>
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {hasActiveEditableFile && onInsertSnippet && (
                        <button
                          type="button"
                          onClick={() => {
                            onInsertSnippet(item.body);
                            onClose();
                          }}
                          className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 text-[11px] font-semibold flex items-center gap-1 transition"
                          title={isAr ? 'إدراج في الملف الحالي' : 'Insert at cursor'}
                        >
                          <CornerDownLeft className="w-3 h-3" />
                          <span>{isAr ? 'إدراج' : 'Insert'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className={`p-1.5 rounded-lg transition ${
                          isDark ? 'hover:bg-neutral-700 text-neutral-300' : 'hover:bg-slate-200 text-slate-700'
                        }`}
                        title={isAr ? 'تعديل' : 'Edit'}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition"
                        title={isAr ? 'حذف' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <pre
                    dir="ltr"
                    className={`mt-2 p-2 rounded-lg text-[11px] font-mono overflow-x-auto max-h-28 ${
                      isDark ? 'bg-neutral-950 text-slate-300' : 'bg-slate-900 text-slate-100'
                    }`}
                  >
                    <code>{item.body}</code>
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
