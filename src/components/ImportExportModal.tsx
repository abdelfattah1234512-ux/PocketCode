import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  Download,
  FolderUp,
  FileCode2,
  ExternalLink,
  Archive,
  HardDrive,
  Check,
  FilePlus,
  Atom,
  Globe,
  FolderArchive,
  Share2,
} from 'lucide-react';
import { ProjectFile, UILanguage } from '../types/editor';
import { buildVirtualPreviewDocument } from '../utils/previewRewriter';
import { getLivePreviewUrl } from '../utils/previewBridge';
import { t } from '../utils/i18n';

interface ImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  files: ProjectFile[];
  activeFile: ProjectFile | null;
  projectName: string;
  entryHtmlPath?: string;
  onUploadFiles: (fileList: FileList, targetFolder?: string) => void;
  onImportZipAsProject: (zipFile: File) => Promise<void>;
  fsSupported: boolean;
  linkedFolderName: string | null;
  onOpenLocalFolder: () => void;
  onPushToLocalFolder: () => void;
  onOpenLiveChrome: () => void;
  onShareHtml: () => void;
  language: UILanguage;
  isDark: boolean;
}

export const ImportExportModal: React.FC<ImportExportModalProps> = ({
  isOpen,
  onClose,
  projectId,
  files,
  activeFile,
  projectName,
  entryHtmlPath,
  onUploadFiles,
  onImportZipAsProject,
  fsSupported,
  linkedFolderName,
  onOpenLocalFolder,
  onPushToLocalFolder,
  onOpenLiveChrome,
  onShareHtml,
  language,
  isDark,
}) => {
  const [activeTab, setActiveTab] = useState<'import' | 'export'>('import');
  const [dragOver, setDragOver] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const isAr = language === 'ar';
  const liveUrl = getLivePreviewUrl(projectId, entryHtmlPath || 'index.html');

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  // Process FileList from file input or drag-and-drop
  const processFiles = async (fileList: FileList) => {
    if (fileList.length === 1 && fileList[0].name.toLowerCase().endsWith('.zip')) {
      setIsBusy(true);
      try {
        await onImportZipAsProject(fileList[0]);
        showStatus(isAr ? `تم استيراد "${fileList[0].name}" كمشروع جديد!` : `Imported "${fileList[0].name}" as a new project!`);
      } catch (err) {
        console.error(err);
        showStatus(isAr ? 'فشل استيراد ملف ZIP.' : 'Failed to import ZIP archive.');
      } finally {
        setIsBusy(false);
      }
      return;
    }

    onUploadFiles(fileList, '');
    showStatus(isAr ? `تمت معالجة ${fileList.length} ملف(ات).` : `Processed ${fileList.length} selected file(s).`);
  };

  const handleZipSelect = async (file: File) => {
    setIsBusy(true);
    try {
      await onImportZipAsProject(file);
      showStatus(isAr ? `تم استيراد "${file.name}" كمشروع جديد!` : `Imported "${file.name}" as a new project!`);
    } catch (err) {
      console.error(err);
      showStatus(isAr ? 'فشل استيراد ملف ZIP.' : 'Failed to import ZIP archive.');
    } finally {
      setIsBusy(false);
    }
  };

  const generateStandaloneHtml = async (): Promise<string> => {
    const { html } = await buildVirtualPreviewDocument({
      files,
      entryHtmlPath,
      includeBridge: false,
    });
    return html;
  };

  // Download Standalone index.html
  const handleDownloadStandaloneHtml = async () => {
    const standaloneHtml = await generateStandaloneHtml();
    const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showStatus(isAr ? 'تم تنزيل index.html على جهازك!' : 'Downloaded index.html to device!');
  };

  // Export Project as ZIP (lazy-loaded fflate)
  const handleExportZip = async () => {
    setIsBusy(true);
    try {
      const { exportProjectToZip } = await import('../utils/zipEngine');
      const zipBlob = await exportProjectToZip(files);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'pocketcode-project';
      a.download = `${safeName}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showStatus(isAr ? `تم تصدير ${safeName}.zip!` : `Exported ${safeName}.zip to Downloads!`);
    } catch (err) {
      console.error('Export zip failed:', err);
      showStatus(isAr ? 'فشل إنشاء ملف ZIP' : 'Failed to generate ZIP');
    } finally {
      setIsBusy(false);
    }
  };

  // Download Active File
  const handleDownloadActiveFile = () => {
    if (!activeFile) return;
    const blob =
      activeFile.blob ||
      new Blob([activeFile.content || ''], {
        type: activeFile.mime || 'text/plain;charset=utf-8',
      });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showStatus(isAr ? `تم تنزيل ${activeFile.name}!` : `Downloaded ${activeFile.name}!`);
  };

  const visibleFileCount = files.filter((f) => f.name !== '.keep').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className={`w-full max-w-lg rounded-2xl shadow-2xl border flex flex-col max-h-[90vh] overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 border-b shrink-0 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-500 flex items-center justify-center">
              <FolderUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-sm">
                {t(language, 'importExport')}
              </h2>
              <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {isAr
                  ? 'استيراد ملفات أو مجلدات أو ZIP أو العرض الحي في Chrome'
                  : 'Import files, local folders, ZIP projects, or launch live in Chrome'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(language, 'close')}
            className={`p-1.5 rounded-lg transition ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className={`flex border-b shrink-0 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'import'
                ? 'border-sky-500 text-sky-500 bg-sky-500/10'
                : isDark
                ? 'border-transparent text-slate-400 hover:text-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            {isAr ? 'استيراد ملفات / مجلد / ZIP' : 'Import Files / Folder / ZIP'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'export'
                ? 'border-sky-500 text-sky-500 bg-sky-500/10'
                : isDark
                ? 'border-transparent text-slate-400 hover:text-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            {isAr ? 'تصدير وتشغيل في Chrome' : 'Export & Chrome Live'}
          </button>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div
            className={`mx-4 mt-3 py-2 px-3 rounded-lg border text-xs flex items-center gap-2 animate-in fade-in ${
              isDark
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-emerald-50 border-emerald-300 text-emerald-800'
            }`}
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'import' ? (
            <>
              {/* 2-Way Real Device Folder Sync (Chrome / Android / Desktop) */}
              {fsSupported && (
                <div
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isDark ? 'bg-indigo-950/30 border-indigo-500/30' : 'bg-indigo-50 border-indigo-200'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-500 flex items-center justify-center shrink-0">
                      <HardDrive className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className={`text-xs font-bold ${isDark ? 'text-indigo-300' : 'text-indigo-900'}`}>
                        {t(language, 'openDeviceFolder')}
                      </h4>
                      <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        {linkedFolderName
                          ? `${t(language, 'folderLinked')}: ${linkedFolderName}`
                          : isAr
                          ? 'افتح مجلد مشروع حقيقي من جهازك مع مزامنة التغييرات ثنائية الاتجاه.'
                          : 'Open a real project folder from disk with automatic 2-way sync.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLocalFolder();
                      onClose();
                    }}
                    className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shrink-0 transition"
                  >
                    {isAr ? 'اختيار مجلد' : 'Pick Folder'}
                  </button>
                </div>
              )}

              {/* Drag and Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  if (e.dataTransfer.files) {
                    processFiles(e.dataTransfer.files);
                  }
                }}
                className={`p-5 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-center transition ${
                  dragOver
                    ? 'border-sky-500 bg-sky-500/10'
                    : isDark
                    ? 'border-slate-700 bg-slate-800/40 hover:border-slate-600'
                    : 'border-slate-300 bg-slate-50 hover:border-slate-400'
                }`}
              >
                <Upload className="w-8 h-8 text-sky-500 mb-2" />
                <p className="text-xs font-bold mb-1">
                  {isAr ? 'اسحب وأفلت الملفات أو الصور أو مشروع .zip' : 'Drag & drop files, images, or a .zip project'}
                </p>
                <p className={`text-[11px] mb-3 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isAr
                    ? 'يدعم HTML, CSS, JS, React (.jsx/.tsx), JSON, الصور, الصوت والفيديو (MP3/WAV/OGG/MP4/WebM) وملفات .zip'
                    : 'Supports HTML, CSS, JS, React (.jsx/.tsx), JSON, images, audio/video (MP3, WAV, OGG, MP4, WebM), and .zip'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {/* Single / Multiple Files & Images Input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".html,.css,.js,.jsx,.tsx,.ts,.json,.md,.markdown,.svg,.txt,.png,.jpg,.jpeg,.webp,.gif,.ico,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus,.weba,.mp4,.webm,.mov,.ogv,.m4v,.mkv"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        processFiles(e.target.files);
                        e.target.value = '';
                      }
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 shadow-xs disabled:opacity-50"
                  >
                    <FilePlus className="w-3.5 h-3.5" />
                    {isAr ? 'اختيار ملفات / صور' : 'Select File(s) / Images'}
                  </button>

                  {/* Entire Folder Input */}
                  <input
                    ref={folderInputRef}
                    type="file"
                    // @ts-expect-error webkitdirectory attribute is supported by browsers
                    webkitdirectory=""
                    directory=""
                    multiple
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        processFiles(e.target.files);
                        e.target.value = '';
                      }
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => folderInputRef.current?.click()}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 border disabled:opacity-50 ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100 shadow-2xs'
                    }`}
                  >
                    <FolderUp className="w-3.5 h-3.5 text-amber-500" />
                    {isAr ? 'استيراد مجلد' : 'Import Folder'}
                  </button>
                </div>
              </div>

              {/* Import ZIP as New Project */}
              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                  isDark ? 'bg-slate-800/60 border-slate-700/80' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-500 flex items-center justify-center shrink-0">
                    <FolderArchive className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className={`text-xs font-bold ${isDark ? 'text-cyan-300' : 'text-cyan-800'}`}>
                      {isAr ? 'استيراد ZIP كمشروع جديد' : 'Import ZIP as New Project'}
                    </h4>
                    <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isAr
                        ? 'فك ضغط المجلدات الفرعية والصور في مشروع مستقل.'
                        : 'Extracts nested folders and images cleanly into a new workspace project.'}
                    </p>
                  </div>
                </div>
                <input
                  ref={zipInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      handleZipSelect(f);
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => zipInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs shrink-0 transition disabled:opacity-50"
                >
                  {isAr ? 'اختيار .zip' : 'Choose .zip'}
                </button>
              </div>

              {/* React Support Info Card */}
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                  isDark ? 'bg-slate-800/60 border-slate-700/80' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-500 flex items-center justify-center shrink-0 mt-0.5">
                  <Atom className="w-4 h-4" />
                </div>
                <div>
                  <h4 className={`text-xs font-bold mb-0.5 ${isDark ? 'text-sky-400' : 'text-sky-800'}`}>
                    {isAr ? 'دعم ملفات React والصور الثنائية' : 'Full React & Binary Asset Support'}
                  </h4>
                  <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isAr
                      ? 'تُحفظ الصور محلياً في IndexedDB وتُربط تلقائياً بالمعاينة، كما تدعم ملفات React (.jsx و .tsx) التلوين والإكمال التلقائي.'
                      : 'Images are stored natively in IndexedDB and wired into the live preview. React (.jsx, .tsx) files include syntax highlighting and snippets.'}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Option 1: Open Live URL in External Chrome Browser / New Tab */}
              <div
                className={`p-3.5 rounded-xl border transition ${
                  isDark ? 'bg-slate-800/60 border-slate-700/80' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-500" />
                    <span className="text-xs font-bold">{t(language, 'openInChrome')}</span>
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                      isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    Live SW URL
                  </span>
                </div>
                <p className={`text-[11px] mb-2 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isAr
                    ? 'يفتح رابطاً حياً من IndexedDB — عدّل الكود هنا ثم اعمل Refresh فقط في تبويب المتصفح الخارجي!'
                    : 'Opens a live project URL backed by IndexedDB — edit here, then hit Refresh in Chrome to see updates immediately.'}
                </p>
                <div
                  dir="ltr"
                  className={`mb-3 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono truncate ${
                    isDark
                      ? 'bg-slate-950 border-slate-800 text-emerald-300'
                      : 'bg-white border-slate-300 text-emerald-800'
                  }`}
                >
                  {liveUrl}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onOpenLiveChrome}
                    className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {t(language, 'openInChrome')}
                  </button>
                  <button
                    type="button"
                    onClick={onShareHtml}
                    className={`py-2 px-3 rounded-lg border font-bold text-xs flex items-center justify-center gap-1.5 transition ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                    }`}
                    title={t(language, 'shareStandalone')}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Option 2: Download ZIP Project */}
              <div
                className={`p-3.5 rounded-xl border transition ${
                  isDark ? 'bg-slate-800/60 border-slate-700/80' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Archive className="w-4 h-4 text-sky-500" />
                    <span className="text-xs font-bold">{t(language, 'exportZip')}</span>
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                      isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    .zip ({visibleFileCount})
                  </span>
                </div>
                <p className={`text-[11px] mb-3 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {isAr
                    ? 'تنزيل أرشيف ZIP يحافظ على جميع المجلدات الفرعية والصور.'
                    : 'Downloads a ZIP archive preserving nested folders and binary images.'}
                </p>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleExportZip}
                  className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-xs disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t(language, 'exportZip')}
                </button>
              </div>

              {/* Option 3: Download Standalone HTML or Save to Folder */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadStandaloneHtml}
                  className={`p-3 rounded-xl border text-start flex flex-col justify-between transition ${
                    isDark ? 'bg-slate-800/40 border-slate-700 hover:bg-slate-800' : 'bg-white border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <FileCode2 className="w-4 h-4 text-orange-500 mb-1.5" />
                  <span className="text-xs font-bold mb-0.5">
                    {isAr ? 'ملف index.html مستقل' : 'Standalone index.html'}
                  </span>
                  <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {isAr ? 'حزمة كاملة في ملف واحد' : 'Complete bundle in one file'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (linkedFolderName) {
                      onPushToLocalFolder();
                      showStatus(isAr ? 'تمت كتابة جميع الملفات في المجلد!' : 'Wrote all files to linked folder!');
                    } else if (fsSupported) {
                      onOpenLocalFolder();
                      onClose();
                    } else {
                      handleExportZip();
                    }
                  }}
                  className={`p-3 rounded-xl border text-start flex flex-col justify-between transition ${
                    isDark ? 'bg-slate-800/40 border-slate-700 hover:bg-slate-800' : 'bg-white border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <HardDrive className="w-4 h-4 text-indigo-500 mb-1.5" />
                  <span className="text-xs font-bold mb-0.5">
                    {linkedFolderName
                      ? t(language, 'syncToDisk')
                      : isAr
                      ? 'حفظ في مجلد الجهاز'
                      : 'Save to Local Folder'}
                  </span>
                  <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {linkedFolderName
                      ? linkedFolderName
                      : fsSupported
                      ? isAr
                        ? 'مزامنة مباشرة مع القرص'
                        : 'Direct nested folder sync'
                      : isAr
                      ? 'تصدير ZIP (المتصفح لا يدعم القرص)'
                      : 'Falls back to ZIP export'}
                  </span>
                </button>
              </div>

              {/* Option 4: Download Active File */}
              {activeFile && (
                <button
                  type="button"
                  onClick={handleDownloadActiveFile}
                  className={`w-full py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                    isDark
                      ? 'border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
                      : 'border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  {isAr ? `تنزيل الملف الحالي: ${activeFile.name}` : `Download Current File: ${activeFile.name}`}
                </button>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-4 py-2.5 border-t flex items-center justify-between text-xs shrink-0 ${
            isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          <span>
            {projectName} • {visibleFileCount} {isAr ? 'ملفات' : 'files'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`px-3 py-1 rounded-lg font-medium transition ${
              isDark ? 'bg-slate-800 hover:bg-slate-700 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-900'
            }`}
          >
            {t(language, 'done')}
          </button>
        </div>
      </div>
    </div>
  );
};
