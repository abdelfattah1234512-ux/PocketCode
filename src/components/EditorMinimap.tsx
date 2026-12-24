import React, { useEffect, useRef, useCallback } from 'react';
import type { ResolvedEditorTheme } from '../utils/editorThemes';

interface EditorMinimapProps {
  lines: string[];
  scrollRatio: number; // 0..1
  viewportRatio: number; // 0..1 fraction of doc height visible
  resolvedTheme: ResolvedEditorTheme;
  onJumpRatio: (ratio: number) => void;
}

const MAX_SAMPLED_LINES = 1800;

function pickLineColor(line: string, isDark: boolean): string {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('<!--')) {
    return isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(100, 116, 139, 0.30)';
  }
  if (/^(export|import|function|class|const|let|var|return|if|for|while)\b/.test(trimmed)) {
    return isDark ? 'rgba(56, 189, 248, 0.58)' : 'rgba(2, 132, 199, 0.55)';
  }
  if (trimmed.startsWith('<') || trimmed.startsWith('#')) {
    return isDark ? 'rgba(251, 146, 60, 0.52)' : 'rgba(234, 88, 12, 0.48)';
  }
  if (/^([.#@][a-zA-Z_-]|[a-z-]+:)/.test(trimmed)) {
    return isDark ? 'rgba(167, 139, 250, 0.52)' : 'rgba(124, 58, 237, 0.48)';
  }
  return isDark ? 'rgba(203, 213, 225, 0.42)' : 'rgba(51, 65, 85, 0.38)';
}

export const EditorMinimap: React.FC<EditorMinimapProps> = React.memo(
  ({ lines, scrollRatio, viewportRatio, resolvedTheme, onJumpRatio }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const draggingRef = useRef(false);

    const draw = useCallback(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width <= 0 || height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const total = lines.length;
      if (total === 0) return;

      const rowPitch = 3;
      const maxFitRows = Math.max(1, Math.floor(height / rowPitch));
      const sampleCount = Math.min(total, MAX_SAMPLED_LINES, maxFitRows);
      const scaleY = sampleCount < total ? total / sampleCount : 1;
      const usableW = Math.max(12, width - 8);

      for (let i = 0; i < sampleCount; i++) {
        const lineIdx = Math.min(total - 1, Math.floor(i * scaleY));
        const text = lines[lineIdx];
        if (!text || !text.trim()) continue;

        const leadingSpaces = text.length - text.trimStart().length;
        const startX = 4 + Math.min(usableW * 0.45, leadingSpaces * 1.1);
        const contentLen = Math.min(100, text.trim().length);
        const barW = Math.max(4, Math.min(usableW - (startX - 4), (contentLen / 85) * usableW));

        ctx.fillStyle = pickLineColor(text, resolvedTheme.isDark);
        ctx.fillRect(startX, i * rowPitch + 2, barW, 1.75);
      }
    }, [lines, resolvedTheme.isDark]);

    useEffect(() => {
      const raf = requestAnimationFrame(draw);
      return () => cancelAnimationFrame(raf);
    }, [draw]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(() => requestAnimationFrame(draw));
      ro.observe(container);
      return () => ro.disconnect();
    }, [draw]);

    const jumpFromClientY = useCallback(
      (clientY: number) => {
        const container = containerRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        if (rect.height <= 0) return;
        const raw = (clientY - rect.top) / rect.height;
        const clamped = Math.max(0, Math.min(1, raw));
        onJumpRatio(clamped);
      },
      [onJumpRatio]
    );

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      draggingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      jumpFromClientY(e.clientY);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      jumpFromClientY(e.clientY);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      draggingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    };

    const clampedViewport = Math.max(0.06, Math.min(1, viewportRatio));
    const maxTop = 1 - clampedViewport;
    const sliderTopPct = Math.max(0, Math.min(maxTop, scrollRatio * maxTop)) * 100;
    const sliderHeightPct = clampedViewport * 100;

    return (
      <div
        ref={containerRef}
        dir="ltr"
        aria-label="Code minimap"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-14 sm:w-20 h-full shrink-0 border-l select-none cursor-pointer overflow-hidden ${
          resolvedTheme.isDark
            ? 'border-slate-800/80 bg-black/15'
            : 'border-slate-300/80 bg-black/[0.03]'
        }`}
        style={{ touchAction: 'none' }}
      >
        <canvas ref={canvasRef} className="w-full h-full block pointer-events-none" />
        <div
          className={`absolute left-0 right-0 pointer-events-none transition-[top] duration-75 ${
            resolvedTheme.isDark
              ? 'bg-cyan-400/12 border-y border-cyan-400/35'
              : 'bg-cyan-600/12 border-y border-cyan-600/35'
          }`}
          style={{
            top: `${sliderTopPct}%`,
            height: `${sliderHeightPct}%`,
          }}
        />
      </div>
    );
  }
);
EditorMinimap.displayName = 'EditorMinimap';
