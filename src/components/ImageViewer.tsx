import React, { useState, useEffect, useRef } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Code,
  Trash2,
  Download,
  AlertTriangle,
  Info,
  X,
  FileImage,
} from 'lucide-react';
import { ProjectFile, formatBytes } from '../types/editor';
import { findReferencesToImage } from '../utils/previewRewriter';

interface ImageViewerProps {
  file: ProjectFile;
  allFiles: ProjectFile[];
  onDeleteFile: (fileId: string) => void;
  onEditAsCode?: (file: ProjectFile) => void;
  onClose?: () => void;
}

export const ImageViewer: React.FC<ImageViewerProps> = ({
  file,
  allFiles,
  onDeleteFile,
  onEditAsCode,
  onClose,
}) => {
  const [zoom, setZoom] = useState<number>(1);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [imageUrl, setImageUrl] = useState<string>('');
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [warningReferences, setWarningReferences] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  // Generate object URL for image blob or svg text
  useEffect(() => {
    let url = '';
    if (file.blob) {
      url = URL.createObjectURL(file.blob);
    } else if (file.mime === 'image/svg+xml' && file.content) {
      const blob = new Blob([file.content], { type: 'image/svg+xml' });
      url = URL.createObjectURL(blob);
    }
    setImageUrl(url);

    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.blob, file.content, file.mime]);

  // Load natural dimensions
  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    setDimensions({ width: img.naturalWidth, height: img.naturalHeight });
  };

  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.25, 4));
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.25, 0.25));
  const handleResetZoom = () => setZoom(1);

  const handleDownload = () => {
    if (!imageUrl) return;
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDeleteClick = () => {
    // Check references in HTML/CSS files
    const refs = findReferencesToImage(file, allFiles);
    setWarningReferences(refs);
    setIsDeleting(true);
  };

  const confirmDelete = () => {
    onDeleteFile(file.id);
    setIsDeleting(false);
  };

  const isSvg = file.name.toLowerCase().endsWith('.svg') || file.mime === 'image/svg+xml';

  return (
    <div className="relative flex flex-col h-full w-full bg-slate-950 text-slate-100 select-none overflow-hidden">
      {/* Top toolbar */}
      <div className="h-11 border-b border-slate-800 bg-slate-900/90 px-4 flex items-center justify-between gap-3 text-xs z-10 shrink-0">
        <div className="flex items-center gap-2 overflow-hidden">
          <FileImage className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="font-medium text-slate-200 truncate">{file.path || file.name}</span>
          {dimensions && (
            <span className="hidden sm:inline-block text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded text-[11px]">
              {dimensions.width} × {dimensions.height} px
            </span>
          )}
          <span className="hidden sm:inline-block text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded text-[11px]">
            {formatBytes(file.size)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Zoom controls */}
          <div className="flex items-center bg-slate-800/80 rounded-lg p-0.5 mr-1">
            <button
              onClick={handleZoomOut}
              disabled={zoom <= 0.25}
              className="p-1.5 hover:bg-slate-700/60 rounded text-slate-300 disabled:opacity-30 disabled:pointer-events-none transition"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono text-[11px] text-slate-300 min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={handleZoomIn}
              disabled={zoom >= 4}
              className="p-1.5 hover:bg-slate-700/60 rounded text-slate-300 disabled:opacity-30 disabled:pointer-events-none transition"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleResetZoom}
              className="p-1.5 hover:bg-slate-700/60 rounded text-slate-400 hover:text-slate-200 transition"
              title="Reset Zoom (100%)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* SVG Code toggle */}
          {isSvg && onEditAsCode && (
            <button
              onClick={() => onEditAsCode(file)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 rounded-lg transition"
              title="Edit SVG as code"
            >
              <Code className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Edit as code</span>
            </button>
          )}

          {/* Download */}
          <button
            onClick={handleDownload}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition"
            title="Download image"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Delete */}
          <button
            onClick={handleDeleteClick}
            className="p-1.5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 rounded-lg transition"
            title="Delete image"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main image preview canvas with transparency checkerboard pattern */}
      <div
        ref={containerRef}
        className="flex-1 w-full relative overflow-auto flex items-center justify-center p-6"
        style={{
          backgroundColor: '#0a0f1d',
          backgroundImage: `
            linear-gradient(45deg, #131b2e 25%, transparent 25%),
            linear-gradient(-45deg, #131b2e 25%, transparent 25%),
            linear-gradient(45deg, transparent 75%, #131b2e 75%),
            linear-gradient(-45deg, transparent 75%, #131b2e 75%)
          `,
          backgroundSize: '24px 24px',
          backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0px',
        }}
      >
        {imageUrl ? (
          <div
            className="transition-transform duration-100 ease-out flex items-center justify-center shadow-2xl rounded"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
            <img
              src={imageUrl}
              alt={file.name}
              onLoad={onImageLoad}
              className="max-w-[85vw] max-h-[70vh] object-contain rounded border border-slate-700/60 bg-transparent select-none pointer-events-none"
            />
          </div>
        ) : (
          <div className="text-center text-slate-400">
            <FileImage className="w-12 h-12 mx-auto mb-2 opacity-40 text-slate-500" />
            <p className="text-sm">Image cannot be previewed</p>
          </div>
        )}
      </div>

      {/* Footer details */}
      <div className="h-7 border-t border-slate-800 bg-slate-900/90 px-4 flex items-center justify-between text-[11px] text-slate-400">
        <div className="flex items-center gap-3">
          <span>{file.mime || 'image'}</span>
          <span>•</span>
          <span>{file.path || file.name}</span>
        </div>
        <div>
          {dimensions && (
            <span>
              {dimensions.width}w × {dimensions.height}h
            </span>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal with Reference Warning */}
      {isDeleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-400 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>Delete Image</span>
              </div>
              <button
                onClick={() => setIsDeleting(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-sm text-slate-200">
                Are you sure you want to permanently delete{' '}
                <strong className="text-white">{file.name}</strong>?
              </p>

              {warningReferences.length > 0 && (
                <div className="bg-amber-950/40 border border-amber-600/40 rounded-lg p-3 text-xs text-amber-200 space-y-2">
                  <div className="flex items-center gap-1.5 font-medium text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>This image is referenced in {warningReferences.length} file(s):</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 pl-1 text-amber-300/90 font-mono text-[11px] max-h-32 overflow-y-auto">
                    {warningReferences.map((refPath, idx) => (
                      <li key={idx}>
                        <span className="font-semibold text-white">{refPath}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-amber-400/80">
                    Deleting it will break these image links in your preview!
                  </p>
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                onClick={() => setIsDeleting(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white shadow transition"
              >
                Delete File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
