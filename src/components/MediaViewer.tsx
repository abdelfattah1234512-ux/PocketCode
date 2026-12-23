import React, { useState, useEffect, useRef } from 'react';
import {
  Music,
  Film,
  Download,
  Trash2,
  AlertTriangle,
  Copy,
  Check,
  Repeat,
  X,
} from 'lucide-react';
import { ProjectFile, UILanguage, formatBytes } from '../types/editor';
import { findReferencesToImage } from '../utils/previewRewriter';

interface MediaViewerProps {
  file: ProjectFile;
  allFiles: ProjectFile[];
  onDeleteFile: (fileId: string) => void;
  language: UILanguage;
  isDark: boolean;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const MediaViewer: React.FC<MediaViewerProps> = ({
  file,
  allFiles,
  onDeleteFile,
  language,
  isDark,
}) => {
  const isVideo = file.kind === 'video';
  const [mediaUrl, setMediaUrl] = useState('');
  const [duration, setDuration] = useState<number | null>(null);
  const [videoDims, setVideoDims] = useState<{ w: number; h: number } | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [warningReferences, setWarningReferences] = useState<string[]>([]);
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  useEffect(() => {
    setDuration(null);
    setVideoDims(null);
    setPlaybackRate(1);
    setLoop(false);
    setCopiedSnippet(false);

    if (!file.blob) {
      setMediaUrl('');
      return;
    }
    const url = URL.createObjectURL(file.blob);
    setMediaUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file.id, file.blob]);

  useEffect(() => {
    if (mediaRef.current) {
      mediaRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, mediaUrl]);

  const handleLoadedMetadata = (e: React.SyntheticEvent<HTMLMediaElement>) => {
    const el = e.currentTarget;
    if (Number.isFinite(el.duration)) {
      setDuration(el.duration);
    }
    if (isVideo && el instanceof HTMLVideoElement && el.videoWidth > 0) {
      setVideoDims({ w: el.videoWidth, h: el.videoHeight });
    }
  };

  const handleDownload = () => {
    if (!mediaUrl) return;
    const a = document.createElement('a');
    a.href = mediaUrl;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyHtmlSnippet = async () => {
    const src = file.path || file.name;
    const snippet = isVideo
      ? `<video controls width="640" src="${src}"></video>`
      : `<audio controls src="${src}"></audio>`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleDeleteClick = () => {
    const refs = findReferencesToImage(file, allFiles);
    setWarningReferences(refs);
    setIsDeleting(true);
  };

  const confirmDelete = () => {
    onDeleteFile(file.id);
    setIsDeleting(false);
  };

  return (
    <div
      className={`relative flex flex-col h-full w-full select-none overflow-hidden ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Top toolbar */}
      <div
        className={`h-11 border-b px-3 sm:px-4 flex items-center justify-between gap-2 text-xs z-10 shrink-0 ${
          isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-300 bg-white/95'
        }`}
      >
        <div className="flex items-center gap-2 overflow-hidden">
          {isVideo ? (
            <Film className="w-4 h-4 text-violet-400 shrink-0" />
          ) : (
            <Music className="w-4 h-4 text-pink-400 shrink-0" />
          )}
          <span dir="ltr" className="font-mono font-medium truncate">
            {file.path || file.name}
          </span>
          <span
            className={`hidden sm:inline-block px-2 py-0.5 rounded text-[11px] font-mono ${
              isDark ? 'text-slate-300 bg-slate-800/80' : 'text-slate-700 bg-slate-200'
            }`}
          >
            {formatBytes(file.size)}
          </span>
          {duration !== null && (
            <span
              className={`hidden sm:inline-block px-2 py-0.5 rounded text-[11px] font-mono ${
                isDark ? 'text-slate-300 bg-slate-800/80' : 'text-slate-700 bg-slate-200'
              }`}
            >
              {formatDuration(duration)}
            </span>
          )}
          {videoDims && (
            <span
              className={`hidden md:inline-block px-2 py-0.5 rounded text-[11px] font-mono ${
                isDark ? 'text-slate-300 bg-slate-800/80' : 'text-slate-700 bg-slate-200'
              }`}
            >
              {videoDims.w}×{videoDims.h}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleCopyHtmlSnippet}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
              isDark
                ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/30'
                : 'bg-sky-100 hover:bg-sky-200 text-sky-900 border-sky-300'
            }`}
            title={
              language === 'ar'
                ? 'نسخ وسم HTML لتضمين الملف'
                : 'Copy HTML embed snippet'
            }
          >
            {copiedSnippet ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {copiedSnippet
                ? language === 'ar'
                  ? 'تم النسخ'
                  : 'Copied'
                : language === 'ar'
                ? 'نسخ وسم HTML'
                : 'Copy HTML'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className={`p-1.5 rounded-lg transition ${
              isDark ? 'hover:bg-slate-800 text-slate-300 hover:text-white' : 'hover:bg-slate-200 text-slate-700'
            }`}
            title={language === 'ar' ? 'تنزيل الملف' : 'Download'}
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleDeleteClick}
            className="p-1.5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 rounded-lg transition"
            title={language === 'ar' ? 'حذف الملف' : 'Delete file'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Media Stage */}
      <div className="flex-1 overflow-auto flex flex-col items-center justify-center p-4 sm:p-8 gap-5">
        {!mediaUrl ? (
          <div className="text-center opacity-70 space-y-2">
            {isVideo ? <Film className="w-12 h-12 mx-auto" /> : <Music className="w-12 h-12 mx-auto" />}
            <p className="text-sm">
              {language === 'ar' ? 'تعذّر عرض ملف الوسائط محلياً' : 'Media file cannot be previewed'}
            </p>
          </div>
        ) : isVideo ? (
          <video
            ref={(el) => {
              mediaRef.current = el;
            }}
            src={mediaUrl}
            controls
            playsInline
            loop={loop}
            preload="metadata"
            onLoadedMetadata={handleLoadedMetadata}
            className="max-w-full max-h-[65vh] rounded-2xl border border-slate-700/60 bg-black shadow-2xl"
          />
        ) : (
          <div
            className={`w-full max-w-md rounded-2xl border p-6 shadow-xl flex flex-col items-center gap-5 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-pink-500/25 via-violet-500/25 to-cyan-500/25 border border-pink-500/30 flex items-center justify-center shadow-inner">
              <Music className="w-11 h-11 text-pink-400" />
            </div>
            <div className="text-center min-w-0 w-full">
              <div dir="ltr" className="text-sm font-bold font-mono truncate">
                {file.name}
              </div>
              <div className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {file.mime || 'audio'} • {formatBytes(file.size)}
                {duration !== null ? ` • ${formatDuration(duration)}` : ''}
              </div>
            </div>
            <audio
              ref={(el) => {
                mediaRef.current = el;
              }}
              src={mediaUrl}
              controls
              loop={loop}
              preload="metadata"
              onLoadedMetadata={handleLoadedMetadata}
              className="w-full"
            />
          </div>
        )}

        {/* Playback Speed & Loop Controls */}
        {mediaUrl && (
          <div
            dir="ltr"
            className={`flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs ${
              isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <span className={`px-1 text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Speed
            </span>
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setPlaybackRate(rate)}
                className={`min-h-[30px] px-2.5 rounded-lg font-mono text-[11px] font-semibold transition ${
                  playbackRate === rate
                    ? isDark
                      ? 'bg-sky-500/25 text-sky-300 border border-sky-400/50'
                      : 'bg-sky-100 text-sky-900 border border-sky-400'
                    : isDark
                    ? 'hover:bg-slate-800 text-slate-300 border border-transparent'
                    : 'hover:bg-slate-100 text-slate-700 border border-transparent'
                }`}
              >
                {rate}×
              </button>
            ))}
            <button
              type="button"
              onClick={() => setLoop((v) => !v)}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition border ${
                loop
                  ? isDark
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-emerald-100 text-emerald-900 border-emerald-400'
                  : isDark
                  ? 'hover:bg-slate-800 text-slate-400 border-transparent'
                  : 'hover:bg-slate-100 text-slate-600 border-transparent'
              }`}
              title="Toggle Loop"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop</span>
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        dir="ltr"
        className={`h-7 border-t px-4 flex items-center justify-between text-[11px] ${
          isDark ? 'border-slate-800 bg-slate-900/90 text-slate-400' : 'border-slate-300 bg-white text-slate-600'
        }`}
      >
        <span>
          {file.mime || file.kind} • {file.path || file.name}
        </span>
        <span>{formatBytes(file.size)}</span>
      </div>

      {/* Delete Confirmation Modal */}
      {isDeleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-w-md w-full overflow-hidden text-slate-100">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-400 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>{language === 'ar' ? 'حذف ملف الوسائط' : 'Delete Media File'}</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleting(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-sm">
              <p>
                {language === 'ar' ? 'هل تريد حذف الملف نهائياً؟ ' : 'Permanently delete '}
                <strong className="font-mono">{file.name}</strong>?
              </p>
              {warningReferences.length > 0 && (
                <div className="bg-amber-950/40 border border-amber-600/40 rounded-lg p-3 text-xs text-amber-200 space-y-2">
                  <div className="flex items-center gap-1.5 font-medium text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {language === 'ar'
                        ? `هذا الملف مستخدم في ${warningReferences.length} ملف:`
                        : `Referenced in ${warningReferences.length} file(s):`}
                    </span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 font-mono text-[11px] max-h-32 overflow-y-auto">
                    {warningReferences.map((refPath, idx) => (
                      <li key={idx}>{refPath}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDeleting(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition"
              >
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition"
              >
                {language === 'ar' ? 'حذف الملف' : 'Delete File'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
