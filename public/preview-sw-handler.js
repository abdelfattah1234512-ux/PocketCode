// PocketCode Live Preview Service Worker Handler
// Serves live files straight from IndexedDB ('pocketcode_db') under /__preview__/<projectId>/<path>
// Works both standalone during Vite dev (scope: '/__preview__/') and imported into Workbox SW.

const PC_PREVIEW_PREFIX = '/__preview__/';
const PC_DB_NAME = 'pocketcode_db';

function pcGetMimeType(path) {
  const lower = String(path || '').toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html; charset=utf-8';
  if (lower.endsWith('.css')) return 'text/css; charset=utf-8';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.jsx') || lower.endsWith('.ts') || lower.endsWith('.tsx')) {
    return 'application/javascript; charset=utf-8';
  }
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.ico')) return 'image/x-icon';
  if (lower.endsWith('.woff2')) return 'font/woff2';
  if (lower.endsWith('.woff')) return 'font/woff';
  if (lower.endsWith('.ttf')) return 'font/ttf';
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

function pcNormalizePath(p) {
  return String(p || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/');
}

function pcReadProjectFilesFromIdb(projectId) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PC_DB_NAME);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('files')) {
        db.close();
        resolve([]);
        return;
      }
      try {
        const tx = db.transaction('files', 'readonly');
        const store = tx.objectStore('files');
        const index = store.index('by_project');
        const getReq = index.getAll(projectId);
        getReq.onerror = () => {
          db.close();
          reject(getReq.error);
        };
        getReq.onsuccess = () => {
          db.close();
          resolve(getReq.result || []);
        };
      } catch (err) {
        db.close();
        reject(err);
      }
    };
  });
}

async function pcHandlePreviewRequest(request) {
  try {
    const url = new URL(request.url);
    const rest = url.pathname.slice(PC_PREVIEW_PREFIX.length);
    const slashIdx = rest.indexOf('/');
    const projectId = decodeURIComponent(slashIdx === -1 ? rest : rest.slice(0, slashIdx));
    let requestedPath = slashIdx === -1 ? 'index.html' : rest.slice(slashIdx + 1);
    if (!requestedPath || requestedPath.endsWith('/')) {
      requestedPath = `${requestedPath}index.html`;
    }
    requestedPath = pcNormalizePath(decodeURIComponent(requestedPath));

    const files = await pcReadProjectFilesFromIdb(projectId);
    const match =
      files.find((f) => pcNormalizePath(f.path || f.name) === requestedPath) ||
      files.find((f) => pcNormalizePath(f.path || f.name).toLowerCase() === requestedPath.toLowerCase()) ||
      (!requestedPath.includes('.') &&
        files.find((f) => pcNormalizePath(f.path || f.name).toLowerCase() === 'index.html'));

    if (!match) {
      return new Response(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>404 - File Not Found</title><style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;padding:32px;line-height:1.6}code{color:#38bdf8;background:#1e293b;padding:2px 6px;border-radius:4px}</style></head><body><h2>File not found in PocketCode project</h2><p>Requested: <code>${requestedPath}</code></p><p>Save your file in PocketCode and refresh this browser tab.</p></body></html>`,
        {
          status: 404,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    const mime = match.mime || pcGetMimeType(match.path || match.name);
    const body = match.blob ? match.blob : match.content || '';
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (err) {
    return new Response(`PocketCode Preview Error: ${err && err.message ? err.message : String(err)}`, {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

const PC_IS_STANDALONE_PREVIEW_SW =
  typeof self !== 'undefined' &&
  self.registration &&
  typeof self.registration.scope === 'string' &&
  self.registration.scope.includes(PC_PREVIEW_PREFIX);

if (PC_IS_STANDALONE_PREVIEW_SW) {
  self.addEventListener('install', () => {
    self.skipWaiting();
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
  });
}

self.addEventListener('fetch', (event) => {
  try {
    const url = new URL(event.request.url);
    if (url.origin === self.location.origin && url.pathname.startsWith(PC_PREVIEW_PREFIX)) {
      event.respondWith(pcHandlePreviewRequest(event.request));
    }
  } catch {
    // Ignore malformed URLs
  }
});
