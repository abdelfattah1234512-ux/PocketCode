import React, { useEffect } from 'react';
import { X, Sliders, RotateCcw, Sun, Moon, Monitor, Globe, Sparkles } from 'lucide-react';
import {
  EditorSettings,
  EditorThemeId,
  FontFamilyOption,
  ThemePreference,
  UILanguage,
} from '../types/editor';
import { EDITOR_THEMES } from '../utils/editorThemes';
import { t } from '../utils/i18n';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: EditorSettings;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onResetSettings: () => void;
  onOpenSnippetsManager?: () => void;
  isDark: boolean;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onResetSettings,
  onOpenSnippetsManager,
  isDark,
}) => {
  const lang: UILanguage = settings.language || 'en';

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const ToggleRow: React.FC<{
    label: string;
    description: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
  }> = ({ label, description, checked, onChange }) => (
    <label
      className={`min-h-[52px] px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition ${
        isDark
          ? 'bg-neutral-800/50 border-neutral-800 hover:border-neutral-700'
          : 'bg-slate-50 border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold">{label}</div>
        <div className={`text-[11px] ${isDark ? 'text-neutral-400' : 'text-slate-600'}`}>
          {description}
        </div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-5 h-5 accent-sky-500 rounded cursor-pointer shrink-0"
      />
    </label>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'إعدادات المحرر' : 'Editor Settings'}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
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
            <Sliders className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-bold">
              {lang === 'ar' ? 'إعدادات المحرر' : 'Editor Settings'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className={`p-1.5 rounded-lg transition ${
              isDark ? 'text-neutral-400 hover:text-white hover:bg-neutral-800' : 'text-slate-500 hover:text-black hover:bg-slate-200'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* UI Language */}
          <section className="space-y-2">
            <h3 className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-neutral-400' : 'text-slate-500'}`}>
              {t(lang, 'uiLanguageSetting')}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'en', label: 'English (LTR)' },
                  { id: 'ar', label: 'العربية (RTL)' },
                ] as Array<{ id: UILanguage; label: string }>
              ).map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ language: id })}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition ${
                    lang === id
                      ? isDark
                        ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                        : 'bg-sky-100 border-sky-500 text-sky-900'
                      : isDark
                      ? 'bg-neutral-800/50 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Theme */}
          <section className="space-y-2">
            <h3 className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-neutral-400' : 'text-slate-500'}`}>
              {lang === 'ar' ? 'المظهر والخط' : 'Appearance'}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'dark', label: t(lang, 'dark'), icon: Moon },
                  { id: 'light', label: t(lang, 'light'), icon: Sun },
                  { id: 'system', label: t(lang, 'system'), icon: Monitor },
                ] as Array<{ id: ThemePreference; label: string; icon: React.ComponentType<any> }>
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: id })}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                    settings.theme === id
                      ? isDark
                        ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                        : 'bg-sky-100 border-sky-500 text-sky-900'
                      : isDark
                      ? 'bg-neutral-800/50 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div
                className={`p-3 rounded-xl border space-y-1.5 ${
                  isDark ? 'bg-neutral-800/50 border-neutral-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <label className="text-xs font-semibold block">
                  {lang === 'ar' ? 'نوع الخط البرمجي' : 'Font Family'}
                </label>
                <select
                  value={settings.fontFamily}
                  onChange={(e) => onUpdateSettings({ fontFamily: e.target.value as FontFamilyOption })}
                  className={`w-full min-h-[38px] px-2.5 rounded-lg border text-xs outline-none ${
                    isDark
                      ? 'bg-neutral-900 border-neutral-700 text-white'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                >
                  <option value="system-mono">System Monospace</option>
                  <option value="jetbrains">JetBrains Mono</option>
                  <option value="fira">Fira Code</option>
                </select>
              </div>

              <div
                className={`p-3 rounded-xl border space-y-1.5 ${
                  isDark ? 'bg-neutral-800/50 border-neutral-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{t(lang, 'fontSize')}</span>
                  <span className="font-mono text-sky-500">{settings.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={11}
                  max={22}
                  value={settings.fontSize}
                  onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Editor Syntax Theme */}
            <div className="pt-1 space-y-1.5">
              <label className="text-xs font-semibold block">
                {lang === 'ar' ? 'ألوان الكود (ثيم المحرر)' : 'Editor Color Theme'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {EDITOR_THEMES.map((themeMeta) => {
                  const selected = (settings.editorTheme || 'auto') === themeMeta.id;
                  return (
                    <button
                      key={themeMeta.id}
                      type="button"
                      onClick={() => onUpdateSettings({ editorTheme: themeMeta.id as EditorThemeId })}
                      className={`min-h-[48px] p-2 rounded-xl border text-start transition flex flex-col justify-between gap-1.5 ${
                        selected
                          ? isDark
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-sky-100 border-sky-500 text-sky-950'
                          : isDark
                          ? 'bg-neutral-800/50 border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-1">
                        {themeMeta.swatches.map((hex, i) => (
                          <span
                            key={`${themeMeta.id}-${i}`}
                            style={{ backgroundColor: hex }}
                            className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                          />
                        ))}
                      </span>
                      <span className="text-[11px] font-semibold truncate w-full">
                        {lang === 'ar' ? themeMeta.labelAr : themeMeta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Editor Behavior */}
          <section className="space-y-2">
            <h3 className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-neutral-400' : 'text-slate-500'}`}>
              {lang === 'ar' ? 'سلوك المحرر والتنسيق' : 'Editor & Formatting'}
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <div
                className={`p-3 rounded-xl border space-y-1.5 ${
                  isDark ? 'bg-neutral-800/50 border-neutral-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <label className="text-xs font-semibold block">
                  {lang === 'ar' ? 'حجم المسافة البادئة (Tab)' : 'Tab Size'}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {([2, 4] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdateSettings({ tabSize: sz })}
                      className={`min-h-[36px] rounded-lg text-xs font-mono font-bold border transition ${
                        settings.tabSize === sz
                          ? isDark
                            ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                            : 'bg-sky-100 border-sky-500 text-sky-900'
                          : isDark
                          ? 'bg-neutral-900 border-neutral-700 text-neutral-400'
                          : 'bg-white border-slate-300 text-slate-700'
                      }`}
                    >
                      {sz} spaces
                    </button>
                  ))}
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border space-y-1.5 ${
                  isDark ? 'bg-neutral-800/50 border-neutral-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <label className="text-xs font-semibold block">
                  {lang === 'ar' ? 'تأخير الحفظ التلقائي' : 'Autosave Delay'}
                </label>
                <select
                  value={settings.autosaveDelay}
                  onChange={(e) => onUpdateSettings({ autosaveDelay: Number(e.target.value) })}
                  className={`w-full min-h-[36px] px-2.5 rounded-lg border text-xs outline-none font-mono ${
                    isDark
                      ? 'bg-neutral-900 border-neutral-700 text-white'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                >
                  <option value={300}>300 ms</option>
                  <option value={600}>600 ms</option>
                  <option value={1000}>1000 ms</option>
                  <option value={2000}>2000 ms</option>
                </select>
              </div>
            </div>

            <ToggleRow
              label={t(lang, 'wordWrap')}
              description={lang === 'ar' ? 'لف الأسطر الطويلة داخل الشاشة' : 'Wrap long lines inside the viewport'}
              checked={settings.wordWrap}
              onChange={(wordWrap) => onUpdateSettings({ wordWrap })}
            />
            <ToggleRow
              label={lang === 'ar' ? 'أرقام الأسطر' : 'Line Numbers'}
              description={lang === 'ar' ? 'إظهار الأرقام وأسهم الطي' : 'Display line numbers and fold arrows'}
              checked={settings.lineNumbers}
              onChange={(lineNumbers) => onUpdateSettings({ lineNumbers })}
            />
            <ToggleRow
              label={lang === 'ar' ? 'تثبيت النطاق أعلى الشاشة (Sticky Scroll)' : 'Sticky Scroll'}
              description={
                lang === 'ar'
                  ? 'عرض سطر الدالة أو القاعدة الحالية أعلى المحرر أثناء التمرير'
                  : 'Pin enclosing function, class, or CSS rule lines while scrolling'
              }
              checked={settings.stickyScroll !== false}
              onChange={(stickyScroll) => onUpdateSettings({ stickyScroll })}
            />
            <ToggleRow
              label={lang === 'ar' ? 'خريطة الكود المصغرة (Minimap)' : 'Code Minimap'}
              description={
                lang === 'ar'
                  ? 'عرض معاينة مصغرة للكود للتنقل السريع (اختياري)'
                  : 'Show a compact clickable overview strip on the right edge'
              }
              checked={Boolean(settings.showMinimap)}
              onChange={(showMinimap) => onUpdateSettings({ showMinimap })}
            />
            <ToggleRow
              label={lang === 'ar' ? 'إغلاق وتسمية وسوم HTML تلقائياً' : 'Auto-Close & Rename HTML Tags'}
              description={lang === 'ar' ? 'إغلاق وتعديل الوسم المقابل تلقائياً' : 'Automatically close and rename matching HTML tags'}
              checked={settings.autoCloseTags}
              onChange={(autoCloseTags) => onUpdateSettings({ autoCloseTags })}
            />
            <ToggleRow
              label={lang === 'ar' ? 'إغلاق الأقواس وعلامات التنصيص' : 'Auto-Close Brackets & Quotes'}
              description={lang === 'ar' ? 'إكمال (), [], {} تلقائياً' : 'Automatically insert closing brackets and quotes'}
              checked={settings.autoCloseBrackets}
              onChange={(autoCloseBrackets) => onUpdateSettings({ autoCloseBrackets })}
            />
            <ToggleRow
              label={lang === 'ar' ? 'تنسيق الكود عند الحفظ (Prettier)' : 'Format on Save (Prettier)'}
              description={lang === 'ar' ? 'تنسيق HTML/CSS/JS عند الضغط على Ctrl/Cmd+S' : 'Format active code on manual save'}
              checked={settings.formatOnSave}
              onChange={(formatOnSave) => onUpdateSettings({ formatOnSave })}
            />
          </section>

          {/* Autocomplete & Mobile */}
          <section className="space-y-2">
            <h3 className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-neutral-400' : 'text-slate-500'}`}>
              {lang === 'ar' ? 'الإكمال التلقائي وشريط اللمس' : 'Autocomplete & Touch Bar'}
            </h3>
            <ToggleRow
              label={lang === 'ar' ? 'الإكمال التلقائي عند المؤشر' : 'Inline Autocomplete'}
              description={lang === 'ar' ? 'اقتراحات مثل VS Code لـ HTML و CSS و JS و Emmet' : 'VS Code-style popup at cursor for HTML, CSS, JS & Emmet'}
              checked={settings.autocompleteEnabled}
              onChange={(autocompleteEnabled) => onUpdateSettings({ autocompleteEnabled })}
            />
            <ToggleRow
              label={lang === 'ar' ? 'فتح الاقتراحات تلقائياً أثناء الكتابة' : 'Auto-Show While Typing'}
              description={lang === 'ar' ? 'عرض القائمة بمجرد كتابة الحروف' : 'Open suggestions automatically as you type'}
              checked={settings.autocompleteAutoShow}
              onChange={(autocompleteAutoShow) => onUpdateSettings({ autocompleteAutoShow })}
            />
            <ToggleRow
              label={lang === 'ar' ? 'شريط الاختصارات والاقتراحات العلوي' : 'Top Quick Accessory & Values Bar'}
              description={lang === 'ar' ? 'أزرار الرموز السريعة والقيم المقترحة و Tab والتراجع أعلى المحرر' : 'Quick symbols, compatible values, Tab, and Undo bar above the editor'}
              checked={settings.showAccessoryBar}
              onChange={(showAccessoryBar) => onUpdateSettings({ showAccessoryBar })}
            />
            {onOpenSnippetsManager && (
              <div
                className={`min-h-[52px] px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 ${
                  isDark
                    ? 'bg-neutral-800/50 border-neutral-800'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">
                    {lang === 'ar' ? 'مقاطع الكود المخصصة (User Snippets)' : 'Custom User Snippets'}
                  </div>
                  <div className={`text-[11px] ${isDark ? 'text-neutral-400' : 'text-slate-600'}`}>
                    {lang === 'ar'
                      ? 'أنشئ اختصاراتك الخاصة مع دعم $1 و $2 و $0 واستيراد/تصدير JSON'
                      : 'Create reusable code triggers with $1, $2, $0 stops and JSON backup'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSnippetsManager();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shrink-0 transition"
                >
                  {lang === 'ar' ? 'إدارة' : 'Manage'}
                </button>
              </div>
            )}
          </section>

          {/* Optional AI Assistant (OFF by default) */}
          <section className="space-y-2">
            <h3 className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${isDark ? 'text-neutral-400' : 'text-slate-500'}`}>
              <Sparkles className="w-3.5 h-3.5 text-sky-500" />
              <span>{t(lang, 'aiSectionTitle')}</span>
            </h3>
            <ToggleRow
              label={t(lang, 'aiEnableLabel')}
              description={t(lang, 'aiEnableDesc')}
              checked={Boolean(settings.aiEnabled)}
              onChange={(aiEnabled) => onUpdateSettings({ aiEnabled })}
            />
            {settings.aiEnabled && (
              <div
                className={`p-3 rounded-xl border space-y-3 ${
                  isDark ? 'bg-neutral-800/40 border-neutral-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="space-y-1">
                  <label className="text-xs font-semibold block">{t(lang, 'aiApiKeyLabel')}</label>
                  <input
                    type="password"
                    value={settings.aiApiKey || ''}
                    onChange={(e) => onUpdateSettings({ aiApiKey: e.target.value })}
                    placeholder="AIza..."
                    className={`pc-code-ltr w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none ${
                      isDark
                        ? 'bg-neutral-900 border-neutral-700 text-white'
                        : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  />
                  {!(settings.aiApiKey || '').trim() && (
                    <p className={`text-[11px] ${isDark ? 'text-amber-300/90' : 'text-amber-700'}`}>
                      {t(lang, 'aiKeyMissingHint')}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <label htmlFor="pc-ai-model-input" className="text-xs font-semibold block">
                    {t(lang, 'aiModelLabel')}
                  </label>
                  <input
                    id="pc-ai-model-input"
                    type="text"
                    list="pc-ai-model-presets"
                    value={settings.aiModel ?? 'gemini-4-hydrogen'}
                    onChange={(e) => onUpdateSettings({ aiModel: e.target.value })}
                    placeholder="gemini-4-hydrogen"
                    className={`pc-code-ltr w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none ${
                      isDark
                        ? 'bg-neutral-900 border-neutral-700 text-white'
                        : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  />
                  <datalist id="pc-ai-model-presets">
                    <option value="gemini-4-hydrogen" />
                    <option value="gemini-3.1-flash-lite" />
                    <option value="gemini-4-argon" />
                    <option value="gemini-4-carbon" />
                  </datalist>
                  <p className={`text-[11px] ${isDark ? 'text-neutral-400' : 'text-slate-600'}`}>
                    {t(lang, 'aiModelHint')}
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div
          className={`px-4 py-2.5 border-t flex items-center justify-between shrink-0 ${
            isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={onResetSettings}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-amber-500 hover:bg-amber-500/15 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(lang, 'reset')}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
          >
            {t(lang, 'done')}
          </button>
        </div>
      </div>
    </div>
  );
};
