import { ProjectFile } from '../types/editor';
import { saveFiles } from './db';
import { normalizePath } from './pathUtils';
import { buildVirtualPreviewDocument } from './previewRewriter';

/**
 * Escapes text for safe insertion inside double-quoted HTML attributes (e.g., srcdoc)
 * and text nodes (e.g., <title>).
 */
export function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Wraps user-authored HTML inside a minimal trusted page whose only interactive
 * element is a full-screen sandboxed iframe with NO allow-same-origin.
 * User code never runs as a top-level document on the app origin.
 */
export function buildSandboxedPreviewWrapperHtml(
  userHtml: string,
  title = 'PocketCode Preview'
): string {
  const safeTitle = escapeHtmlAttribute(title);
  const safeSrcdoc = escapeHtmlAttribute(userHtml);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="referrer" content="no-referrer">
<title>${safeTitle}</title>
<style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;display:block;overflow:hidden;background:#fff}</style>
</head>
<body>
<iframe title="${safeTitle}" sandbox="allow-scripts allow-modals allow-forms" referrerpolicy="no-referrer" srcdoc="${safeSrcdoc}"></iframe>
</body>
</html>`;
}

export async function openLiveProjectInBrowser(options: {
  projectId: string;
  files: ProjectFile[];
  entryHtmlPath?: string;
  title?: string;
}): Promise<{ mode: 'sandboxed-blob'; url: string }> {
  const { files, entryHtmlPath = 'index.html', title } = options;

  // Flush latest memory edits to IndexedDB first so work is persisted
  try {
    await saveFiles(files);
  } catch {
    // Non-fatal; preview still renders from in-memory files
  }

  const { html } = await buildVirtualPreviewDocument({
    files,
    entryHtmlPath,
    includeBridge: false,
  });

  const cleanEntry = normalizePath(entryHtmlPath || 'index.html') || 'index.html';
  const wrapperHtml = buildSandboxedPreviewWrapperHtml(html, title || cleanEntry);
  const blob = new Blob([wrapperHtml], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  openExternalLink(blobUrl);
  return { mode: 'sandboxed-blob', url: blobUrl };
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
