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
} from 'lucide-react';
import { ProjectFile, detectLanguageFromName } from '../types/editor';
import { exportProjectToZip, importProjectFromZip } from '../utils/zipEngine';

interface ImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  files: ProjectFile[];
  activeFile: ProjectFile;
  onImportFiles: (imported: { name: string; content: string }[]) => void;
  isDark: boolean;
}

export const ImportExportModal: React.FC<ImportExportModalProps> = ({
  isOpen,
  onClose,
  files,
  activeFile,
  onImportFiles,
  isDark,
}) => {
  const [activeTab, setActiveTab] = useState<'import' | 'export'>('import');
  const [dragOver, setDragOver] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // Process FileList from file input or drag-and-drop
  const processFiles = async (fileList: FileList) => {
    const loaded: { name: string; content: string }[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      // Skip hidden files or heavy binaries
      if (file.name.startsWith('.')) continue;

      try {
        const text = await file.text();
        loaded.push({
          name: file.name,
          content: text,
        });
      } catch {
        // Ignore unreadable binary files
      }
    }

    if (loaded.length > 0) {
      onImportFiles(loaded);
      showStatus(`Successfully imported ${loaded.length} file(s)!`);
    } else {
      showStatus('No readable text files found.');
    }
  };

  // Generate self-contained standalone HTML bundle for external Chrome browser
  const generateStandaloneHtml = (): string => {
    const htmlFile = files.find((f) => f.language === 'html') || files[0];
    const cssFiles = files.filter((f) => f.language === 'css');
    const jsFiles = files.filter((f) => f.language === 'js' || f.language === 'jsx');

    let html: string = htmlFile && htmlFile.content ? htmlFile.content : '<!DOCTYPE html><html><body><h1>Project</h1></body></html>';

    const combinedCss = cssFiles.map((f) => `/* ${f.name} */\n${f.content || ''}`).join('\n\n');
    const combinedJs = jsFiles.map((f) => `// ${f.name}\n${f.content || ''}`).join('\n\n');

    // Remove local references
    for (const css of cssFiles) {
      html = html.replace(new RegExp(`<link[^>]+href=["'](?:\\./)?${css.name}["'][^>]*>`, 'gi'), '');
    }
    for (const js of jsFiles) {
      html = html.replace(new RegExp(`<script[^>]+src=["'](?:\\./)?${js.name}["'][^>]*>\\s*</script>`, 'gi'), '');
    }

    if (combinedCss) {
      const styleTag = `<style id="inlined-styles">\n${combinedCss}\n</style>`;
      html = html.includes('</head>') ? html.replace('</head>', `${styleTag}\n</head>`) : `${styleTag}\n${html}`;
    }

    if (combinedJs) {
      const scriptTag = `<script id="inlined-scripts">\n${combinedJs}\n</script>`;
      html = html.includes('</body>') ? html.replace('</body>', `${scriptTag}\n</body>`) : `${html}\n${scriptTag}`;
    }

    return html;
  };

  // 1. Open index.html in External Chrome Browser / New Tab
  const handleOpenInExternalBrowser = () => {
    const standaloneHtml = generateStandaloneHtml();
    const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    // Create an explicit anchor and click to open in external tab / Chrome
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    showStatus('Opened index.html in external browser tab!');
  };

  // 2. Download Standalone index.html
  const handleDownloadStandaloneHtml = () => {
    const standaloneHtml = generateStandaloneHtml();
    const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showStatus('Downloaded index.html to device!');
  };

  // 3. Export Project as ZIP
  const handleExportZip = async () => {
    try {
      const zipBlob = await exportProjectToZip(files);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pocketcode-project.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showStatus('Exported pocketcode-project.zip to Downloads!');
    } catch (err) {
      console.error('Export zip failed:', err);
      showStatus('Failed to generate ZIP');
    }
  };

  // 4. Download Active File
  const handleDownloadActiveFile = () => {
    const blob = activeFile.blob || new Blob([activeFile.content || ''], { type: activeFile.mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showStatus(`Downloaded ${activeFile.name}!`);
  };

  // 5. File System Access API (Sync to Local Folder if supported)
  const handleSaveToDeviceFolder = async () => {
    if ('showDirectoryPicker' in window) {
      try {
        const dirHandle = await (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker();
        let savedCount = 0;
        for (const file of files) {
          const fileHandle = await dirHandle.getFileHandle(file.name, { create: true });
          const writable = await fileHandle.createWritable();
          if (file.blob) {
            await writable.write(file.blob);
          } else {
            await writable.write(file.content || '');
          }
          await writable.close();
          savedCount++;
        }
        showStatus(`Saved all ${savedCount} files directly to selected device folder!`);
      } catch (err: unknown) {
        if ((err as Error).name !== 'AbortError') {
          showStatus('Error saving to folder. Downloading ZIP instead.');
          handleExportZip();
        }
      }
    } else {
      // Fallback for browsers without File System Access API
      handleExportZip();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className={`w-full max-w-lg rounded-2xl shadow-2xl border flex flex-col max-h-[90vh] overflow-hidden ${
          isDark ? 'bg-neutral-900 border-neutral-800 text-white' : 'bg-white border-neutral-200 text-neutral-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 border-b shrink-0 ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center">
              <FolderUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-sm">Project Files & Memory Storage</h2>
              <p className="text-[11px] text-neutral-400">Import files, React components, and export to external browser</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-neutral-800 shrink-0">
          <button
            onClick={() => setActiveTab('import')}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'import'
                ? 'border-sky-500 text-sky-400 bg-sky-500/10'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Import Files & React (استيراد)
          </button>
          <button
            onClick={() => setActiveTab('export')}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition ${
              activeTab === 'export'
                ? 'border-sky-500 text-sky-400 bg-sky-500/10'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Export & Open in Chrome (تصدير وعرض)
          </button>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div className="mx-4 mt-3 py-2 px-3 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'import' ? (
            <>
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
                className={`p-6 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-center transition ${
                  dragOver
                    ? 'border-sky-500 bg-sky-500/10'
                    : isDark
                    ? 'border-neutral-700 bg-neutral-800/40 hover:border-neutral-600'
                    : 'border-neutral-300 bg-neutral-50 hover:border-neutral-400'
                }`}
              >
                <Upload className="w-8 h-8 text-sky-400 mb-2" />
                <p className="text-xs font-bold mb-1">Drag & drop files or folders here</p>
                <p className="text-[11px] text-neutral-400 mb-3">
                  Supports HTML, CSS, JavaScript, React (.jsx, .tsx), and JSON
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {/* Single / Multiple Files Input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".html,.css,.js,.jsx,.tsx,.ts,.json,.svg,.txt"
                    onChange={(e) => {
                      if (e.target.files) processFiles(e.target.files);
                    }}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-neutral-950 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 shadow-xs"
                  >
                    <FilePlus className="w-3.5 h-3.5" />
                    Select File(s)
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
                      if (e.target.files) processFiles(e.target.files);
                    }}
                    className="hidden"
                  />
                  <button
                    onClick={() => folderInputRef.current?.click()}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 border ${
                      isDark
                        ? 'bg-neutral-800 border-neutral-700 text-neutral-200 hover:bg-neutral-700'
                        : 'bg-white border-neutral-300 text-neutral-800 hover:bg-neutral-100 shadow-2xs'
                    }`}
                  >
                    <FolderUp className="w-3.5 h-3.5 text-amber-400" />
                    Select Entire Folder
                  </button>
                </div>
              </div>

              {/* React and Modern Framework Support Info Card */}
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                  isDark ? 'bg-neutral-800/60 border-neutral-700/80' : 'bg-neutral-100 border-neutral-200'
                }`}
              >
                <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Atom className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-sky-400 mb-0.5">Full React & JSX/TSX Support</h4>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    You can import existing React components (<code className="text-sky-300">.jsx</code>,{' '}
                    <code className="text-sky-300">.tsx</code>), hooks, or any source code from this app. PocketCode
                    provides full syntax highlighting, bracket matching, and React hook snippets.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Option 1: Open in External Chrome Browser / New Tab */}
              <div
                className={`p-3.5 rounded-xl border transition ${
                  isDark ? 'bg-neutral-800/60 border-neutral-700/80' : 'bg-neutral-50 border-neutral-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold">Open index.html in External Chrome</span>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                    Chrome / Safari
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400 mb-3">
                  Opens the compiled project with inlined CSS & JavaScript directly in a new browser tab in Google Chrome on your tablet or laptop.
                </p>
                <button
                  onClick={handleOpenInExternalBrowser}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-98 shadow-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Launch in External Browser Tab
                </button>
              </div>

              {/* Option 2: Download ZIP Project */}
              <div
                className={`p-3.5 rounded-xl border transition ${
                  isDark ? 'bg-neutral-800/60 border-neutral-700/80' : 'bg-neutral-50 border-neutral-200'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Archive className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold">Export Entire Project as ZIP</span>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono">
                    .zip (All {files.length} files)
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400 mb-3">
                  Downloads a standard uncompressed ZIP containing all project files (HTML, CSS, JS, React) to your device Downloads folder.
                </p>
                <button
                  onClick={handleExportZip}
                  className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-98 shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Project (.zip)
                </button>
              </div>

              {/* Option 3: Download Standalone HTML or Save to Folder */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  onClick={handleDownloadStandaloneHtml}
                  className={`p-3 rounded-xl border text-left flex flex-col justify-between transition ${
                    isDark ? 'bg-neutral-800/40 border-neutral-700 hover:bg-neutral-800' : 'bg-white border-neutral-200 hover:bg-neutral-100'
                  }`}
                >
                  <FileCode2 className="w-4 h-4 text-orange-400 mb-1.5" />
                  <span className="text-xs font-bold mb-0.5">Standalone index.html</span>
                  <span className="text-[10px] text-neutral-400">Complete bundle in one file</span>
                </button>

                <button
                  onClick={handleSaveToDeviceFolder}
                  className={`p-3 rounded-xl border text-left flex flex-col justify-between transition ${
                    isDark ? 'bg-neutral-800/40 border-neutral-700 hover:bg-neutral-800' : 'bg-white border-neutral-200 hover:bg-neutral-100'
                  }`}
                >
                  <HardDrive className="w-4 h-4 text-indigo-400 mb-1.5" />
                  <span className="text-xs font-bold mb-0.5">Save to Local Folder</span>
                  <span className="text-[10px] text-neutral-400">Direct disk folder sync</span>
                </button>
              </div>

              {/* Option 4: Download Active File */}
              <button
                onClick={handleDownloadActiveFile}
                className="w-full py-2 px-3 rounded-lg border border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-800 text-xs font-medium flex items-center justify-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Download Current File: {activeFile.name}
              </button>
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-4 py-2.5 border-t flex items-center justify-between text-xs shrink-0 ${
            isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-400' : 'bg-neutral-50 border-neutral-200 text-neutral-600'
          }`}
        >
          <span>Workspace has {files.length} active files</span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-medium"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
