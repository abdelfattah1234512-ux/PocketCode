import { ProjectFile } from '../types/editor';
import { saveFiles } from './db';
import { normalizePath } from './pathUtils';
import { buildVirtualPreviewDocument } from './previewRewriter';

/**
 * Ensures the live preview service worker handler is registered so
 * /__preview__/<projectId>/<file> always serves fresh IndexedDB files even in dev.
 */
export async function ensurePreviewServiceWorker(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }

  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    const existing = regs.find(
      (r) =>
        (r.active || r.waiting || r.installing) &&
        (r.scope.endsWith('/__preview__/') || r.scope === `${window.location.origin}/`)
    );

    if (existing?.active) {
      return true;
    }

    const reg = await navigator.serviceWorker.register('/preview-sw-handler.js', {
      scope: '/__preview__/',
    });

    if (reg.active) return true;

    const worker = reg.installing || reg.waiting;
    if (!worker) return Boolean(reg.active);

    return await new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => resolve(Boolean(reg.active)), 900);
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') {
          clearTimeout(timeout);
          resolve(true);
        } else if (worker.state === 'redundant') {
          clearTimeout(timeout);
          resolve(false);
        }
      });
    });
  } catch {
    return false;
  }
}

export function getLivePreviewUrl(projectId: string, entryHtmlPath = 'index.html'): string {
  const cleanEntry = normalizePath(entryHtmlPath || 'index.html') || 'index.html';
  return `/__preview__/${encodeURIComponent(projectId)}/${cleanEntry}`;
}

export async function openLiveProjectInBrowser(options: {
  projectId: string;
  files: ProjectFile[];
  entryHtmlPath?: string;
}): Promise<{ mode: 'live-sw' | 'blob-fallback'; url: string }> {
  const { projectId, files, entryHtmlPath = 'index.html' } = options;

  // Flush latest memory edits to IndexedDB first so Chrome immediately reads fresh code
  try {
    await saveFiles(files);
  } catch {
    // Non-fatal; fallback below handles failures
  }

  const swReady = await ensurePreviewServiceWorker();
  if (swReady) {
    const url = getLivePreviewUrl(projectId, entryHtmlPath);
    openExternalLink(url);
    return { mode: 'live-sw', url };
  }

  // Fallback for sandboxed/headless environments without SW support
  const { html } = await buildVirtualPreviewDocument({
    files,
    entryHtmlPath,
    includeBridge: false,
  });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  openExternalLink(blobUrl);
  return { mode: 'blob-fallback', url: blobUrl };
}

function openExternalLink(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Shares or downloads the project as a single self-contained HTML file.
 */
export async function shareOrDownloadStandaloneHtml(options: {
  files: ProjectFile[];
  entryHtmlPath?: string;
  projectName: string;
}): Promise<'shared' | 'downloaded'> {
  const { files, entryHtmlPath = 'index.html', projectName } = options;
  const { html } = await buildVirtualPreviewDocument({
    files,
    entryHtmlPath,
    includeBridge: false,
  });
  const safeName = projectName.toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'pocketcode-app';
  const file = new File([html], `${safeName}.html`, { type: 'text/html;charset=utf-8' });

  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({
        title: projectName,
        text: `${projectName} (PocketCode)`,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return 'shared';
      }
      // Fall through to download
    }
  }

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return 'downloaded';
}
