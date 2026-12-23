/**
 * HTML, CSS, and Multi-File Virtual Project rewriting for live preview in sandboxed iframes.
 * Resolves relative HTML pages, CSS stylesheets, JS scripts, images, and fonts via Data URLs.
 */

import { ProjectFile, isBinaryFileKind } from '../types/editor';
import { findFileByPath, cleanUrlReference, getBaseName, resolveRelativePath } from './pathUtils';

const dataUrlCache = new Map<string, string>();
const FONT_EXT_REGEX = /\.(woff2?|ttf|otf|eot)$/i;
const MAX_INLINE_MEDIA_BYTES = 15 * 1024 * 1024; // Avoid blowing RAM with huge Data URLs

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function getImageDataUrl(file: ProjectFile): string | undefined {
  if (!isBinaryFileKind(file.kind) && !FONT_EXT_REGEX.test(file.name)) return undefined;
  const cacheKey = `${file.id}:${file.updatedAt}`;
  return dataUrlCache.get(cacheKey);
}

export function setImageDataUrlCache(file: ProjectFile, dataUrl: string): void {
  const cacheKey = `${file.id}:${file.updatedAt}`;
  dataUrlCache.set(cacheKey, dataUrl);
}

export async function warmImageDataUrls(files: ProjectFile[]): Promise<Map<string, string>> {
  const assetFiles = files.filter(
    (f) =>
      (isBinaryFileKind(f.kind) || FONT_EXT_REGEX.test(f.name)) &&
      f.blob &&
      (f.kind === 'image' || f.blob.size <= MAX_INLINE_MEDIA_BYTES)
  );

  await Promise.all(
    assetFiles.map(async (file) => {
      const cacheKey = `${file.id}:${file.updatedAt}`;
      if (!dataUrlCache.has(cacheKey) && file.blob) {
        try {
          const url = await blobToDataUrl(file.blob);
          dataUrlCache.set(cacheKey, url);
        } catch {
          // Ignore conversion error
        }
      }
    })
  );

  return dataUrlCache;
}

export function rewriteCssUrls(
  cssContent: string,
  cssFilePath: string,
  files: ProjectFile[],
  dataUrls?: Map<string, string>
): string {
  const urlRegex = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;

  return cssContent.replace(urlRegex, (fullMatch, _quote, rawUrl) => {
    const cleaned = cleanUrlReference(rawUrl);
    if (cleaned.isExternal) {
      return fullMatch;
    }

    const matchedFile = findFileByPath(files, rawUrl, cssFilePath);
    if (matchedFile && (matchedFile.kind === 'image' || FONT_EXT_REGEX.test(matchedFile.name))) {
      const cacheKey = `${matchedFile.id}:${matchedFile.updatedAt}`;
      const dataUrl = (dataUrls && dataUrls.get(cacheKey)) || dataUrlCache.get(cacheKey);
      if (dataUrl) {
        return `url('${dataUrl}')`;
      }
    }

    return fullMatch;
  });
}

export function rewriteHtmlAssets(
  htmlContent: string,
  htmlFilePath: string,
  files: ProjectFile[],
  dataUrls?: Map<string, string>
): string {
  let rewritten = htmlContent;

  const replaceUrlInAttr = (
    content: string,
    tagRegex: RegExp,
    attrName: string
  ): string => {
    return content.replace(tagRegex, (tagMatch) => {
      const attrRegex = new RegExp(`(${attrName}\\s*=\\s*["'])([^"']+)(["'])`, 'i');
      return tagMatch.replace(attrRegex, (_match, prefix, rawUrl, suffix) => {
        const cleaned = cleanUrlReference(rawUrl);
        if (cleaned.isExternal) {
          return `${prefix}${rawUrl}${suffix}`;
        }

        const matchedFile = findFileByPath(files, rawUrl, htmlFilePath);
        if (matchedFile && isBinaryFileKind(matchedFile.kind)) {
          const cacheKey = `${matchedFile.id}:${matchedFile.updatedAt}`;
          const dataUrl = (dataUrls && dataUrls.get(cacheKey)) || dataUrlCache.get(cacheKey);
          if (dataUrl) {
            return `${prefix}${dataUrl}${suffix}`;
          }
        }
        return `${prefix}${rawUrl}${suffix}`;
      });
    });
  };

  rewritten = replaceUrlInAttr(rewritten, /<img\b[^>]*>/gi, 'src');
  rewritten = replaceUrlInAttr(rewritten, /<audio\b[^>]*>/gi, 'src');
  rewritten = replaceUrlInAttr(rewritten, /<video\b[^>]*>/gi, 'src');
  rewritten = replaceUrlInAttr(rewritten, /<source\b[^>]*>/gi, 'src');
  rewritten = replaceUrlInAttr(rewritten, /<video\b[^>]*>/gi, 'poster');

  rewritten = rewritten.replace(/<link\b[^>]*>/gi, (linkTag) => {
    if (/rel\s*=\s*["'](?:shortcut\s+)?icon["']/i.test(linkTag)) {
      const hrefRegex = /(href\s*=\s*["'])([^"']+)(["'])/i;
      return linkTag.replace(hrefRegex, (_m, prefix, rawUrl, suffix) => {
        const cleaned = cleanUrlReference(rawUrl);
        if (cleaned.isExternal) return `${prefix}${rawUrl}${suffix}`;
        const matched = findFileByPath(files, rawUrl, htmlFilePath);
        if (matched && matched.kind === 'image') {
          const cacheKey = `${matched.id}:${matched.updatedAt}`;
          const dataUrl = (dataUrls && dataUrls.get(cacheKey)) || dataUrlCache.get(cacheKey);
          if (dataUrl) return `${prefix}${dataUrl}${suffix}`;
        }
        return `${prefix}${rawUrl}${suffix}`;
      });
    }
    return linkTag;
  });

  rewritten = rewritten.replace(/\bstyle\s*=\s*(["'])([\s\S]*?)\1/gi, (_styleAttr, quote, styleContent) => {
    const newStyle = rewriteCssUrls(styleContent, htmlFilePath, files, dataUrls);
    return `style=${quote}${newStyle}${quote}`;
  });

  rewritten = rewritten.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, openTag, cssCode, closeTag) => {
    const newCss = rewriteCssUrls(cssCode, htmlFilePath, files, dataUrls);
    return `${openTag}${newCss}${closeTag}`;
  });

  return rewritten;
}

export function findReferencesToImage(
  arg1: ProjectFile[] | ProjectFile,
  arg2: ProjectFile | ProjectFile[]
): string[] {
  let files: ProjectFile[];
  let imageFile: ProjectFile;

  if (Array.isArray(arg1)) {
    files = arg1;
    imageFile = arg2 as ProjectFile;
  } else {
    imageFile = arg1;
    files = arg2 as ProjectFile[];
  }

  const referencedIn: string[] = [];
  const imagePath = imageFile.path || imageFile.name;
  const imageBase = getBaseName(imagePath);

  for (const file of files) {
    if (file.kind !== 'text' || !file.content) continue;
    if (file.content.includes(imagePath) || file.content.includes(imageBase)) {
      referencedIn.push(file.path || file.name);
    }
  }

  return referencedIn;
}

/**
 * Lists all HTML entry candidate paths in the project.
 */
export function getHtmlEntryFiles(files: ProjectFile[]): ProjectFile[] {
  return files
    .filter(
      (f) =>
        f.kind === 'text' &&
        f.name !== '.keep' &&
        (f.name.toLowerCase().endsWith('.html') || f.name.toLowerCase().endsWith('.htm'))
    )
    .sort((a, b) => {
      const aRoot = (a.path || a.name).toLowerCase() === 'index.html' ? -1 : 0;
      const bRoot = (b.path || b.name).toLowerCase() === 'index.html' ? -1 : 0;
      if (aRoot !== bRoot) return aRoot - bRoot;
      return (a.path || a.name).localeCompare(b.path || b.name);
    });
}

/**
 * Resolves a clicked relative <a href="..."> path from `currentHtmlPath` to a project HTML file.
 */
export function resolveHtmlNavigationTarget(
  files: ProjectFile[],
  href: string,
  currentHtmlPath: string
): ProjectFile | undefined {
  const cleaned = cleanUrlReference(href);
  if (cleaned.isExternal) return undefined;
  const resolved = resolveRelativePath(currentHtmlPath, cleaned.cleanPath);
  const direct = findFileByPath(files, resolved, currentHtmlPath);
  if (direct && (direct.language === 'html' || direct.name.toLowerCase().endsWith('.html'))) {
    return direct;
  }
  return undefined;
}

/**
 * Builds a complete offline-ready virtual HTML document for the preview iframe or external browser:
 * - Resolves relative <link rel="stylesheet" href="..."> to matching project CSS files (with url() rewritten)
 * - Resolves relative <script src="..."> to matching project JS files
 * - Resolves local images & fonts to Data URLs
 * - Injects a secure token-authenticated console, error-line, navigation, and REPL eval bridge
 */
export async function buildVirtualPreviewDocument(options: {
  files: ProjectFile[];
  entryHtmlPath?: string;
  bridgeToken?: string;
  includeBridge?: boolean;
}): Promise<{ html: string; activeEntryPath: string }> {
  const { files, entryHtmlPath, bridgeToken = 'pc-preview', includeBridge = true } = options;

  await warmImageDataUrls(files);

  const htmlFiles = getHtmlEntryFiles(files);
  const selectedHtml =
    (entryHtmlPath && findFileByPath(files, entryHtmlPath)) ||
    htmlFiles[0] ||
    files.find((f) => f.kind === 'text') ||
    files[0];

  const activeEntryPath = selectedHtml ? selectedHtml.path || selectedHtml.name : 'index.html';
  let rawHtml =
    selectedHtml && selectedHtml.content
      ? selectedHtml.content
      : '<!DOCTYPE html><html><body><h1>PocketCode Preview</h1></body></html>';

  let baseHtml = rewriteHtmlAssets(rawHtml, activeEntryPath, files);

  const inlinedCssIds = new Set<string>();
  const inlinedJsIds = new Set<string>();

  // Inline linked stylesheets relative to activeEntryPath
  baseHtml = baseHtml.replace(/<link\b([^>]*)>/gi, (fullTag, attrs) => {
    if (!/rel\s*=\s*["']stylesheet["']/i.test(attrs)) return fullTag;
    const hrefMatch = attrs.match(/href\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) return fullTag;
    const rawHref = hrefMatch[1];
    const cleaned = cleanUrlReference(rawHref);
    if (cleaned.isExternal) return fullTag;

    const matchedCss = findFileByPath(files, rawHref, activeEntryPath);
    if (matchedCss && matchedCss.kind === 'text') {
      inlinedCssIds.add(matchedCss.id);
      const rewrittenCss = rewriteCssUrls(matchedCss.content || '', matchedCss.path || matchedCss.name, files);
      return `<style data-pocketcode-file="${matchedCss.path || matchedCss.name}">\n${rewrittenCss}\n</style>`;
    }
    return '';
  });

  // Inline linked scripts relative to activeEntryPath
  baseHtml = baseHtml.replace(/<script\b([^>]*)>\s*<\/script>/gi, (fullTag, attrs) => {
    const srcMatch = attrs.match(/src\s*=\s*["']([^"']+)["']/i);
    if (!srcMatch) return fullTag;
    const rawSrc = srcMatch[1];
    const cleaned = cleanUrlReference(rawSrc);
    if (cleaned.isExternal) return fullTag;

    const matchedJs = findFileByPath(files, rawSrc, activeEntryPath);
    if (matchedJs && matchedJs.kind === 'text') {
      inlinedJsIds.add(matchedJs.id);
      return `<script data-pocketcode-file="${matchedJs.path || matchedJs.name}">\n${matchedJs.content || ''}\n</script>`;
    }
    return '';
  });

  // Fallback for single-page snippets that didn't include explicit <link>/<script> tags
  const hasExplicitLinks = inlinedCssIds.size > 0 || /<link\b[^>]+stylesheet/i.test(rawHtml);
  const hasExplicitScripts = inlinedJsIds.size > 0 || /<script\b[^>]+src=/i.test(rawHtml);

  let extraCss = '';
  if (!hasExplicitLinks) {
    const cssFiles = files.filter((f) => f.kind === 'text' && (f.language === 'css' || f.name.endsWith('.css')));
    if (cssFiles.length > 0) {
      const combined = cssFiles
        .map((f) => `/* ${f.path || f.name} */\n${rewriteCssUrls(f.content || '', f.path || f.name, files)}`)
        .join('\n\n');
      extraCss = `<style id="pocketcode-live-css">\n${combined}\n</style>`;
    }
  }

  let extraJs = '';
  if (!hasExplicitScripts) {
    const jsFiles = files.filter((f) => f.kind === 'text' && (f.language === 'js' || f.name.endsWith('.js')));
    if (jsFiles.length > 0) {
      const combined = jsFiles.map((f) => `// ${f.path || f.name}\n${f.content || ''}`).join('\n\n');
      extraJs = `<script id="pocketcode-live-js">\n${combined}\n</script>`;
    }
  }

  const bridgeScript = includeBridge
    ? `<script id="pocketcode-bridge">
(function() {
  var TOKEN = ${JSON.stringify(bridgeToken)};
  var ENTRY_PATH = ${JSON.stringify(activeEntryPath)};
  function safeFormat(args) {
    return args.map(function(arg) {
      if (arg instanceof Error) return arg.name + ': ' + arg.message;
      if (typeof arg === 'object' && arg !== null) {
        try { return JSON.stringify(arg, null, 2); } catch (e) { return String(arg); }
      }
      return String(arg);
    }).join(' ');
  }
  function post(payload) {
    try {
      payload.token = TOKEN;
      window.parent.postMessage(payload, '*');
    } catch (e) {}
  }
  var origLog = console.log, origWarn = console.warn, origErr = console.error, origInfo = console.info, origClear = console.clear;
  console.log = function() {
    post({ type: 'POCKETCODE_PREVIEW_LOG', level: 'log', message: safeFormat(Array.prototype.slice.call(arguments)), source: ENTRY_PATH });
    origLog.apply(console, arguments);
  };
  console.info = function() {
    post({ type: 'POCKETCODE_PREVIEW_LOG', level: 'log', message: safeFormat(Array.prototype.slice.call(arguments)), source: ENTRY_PATH });
    origInfo.apply(console, arguments);
  };
  console.warn = function() {
    post({ type: 'POCKETCODE_PREVIEW_LOG', level: 'warn', message: safeFormat(Array.prototype.slice.call(arguments)), source: ENTRY_PATH });
    origWarn.apply(console, arguments);
  };
  console.error = function() {
    post({ type: 'POCKETCODE_PREVIEW_LOG', level: 'error', message: safeFormat(Array.prototype.slice.call(arguments)), source: ENTRY_PATH });
    origErr.apply(console, arguments);
  };
  console.clear = function() {
    post({ type: 'POCKETCODE_PREVIEW_CLEAR' });
    if (origClear) origClear.apply(console);
  };
  window.addEventListener('error', function(e) {
    post({
      type: 'POCKETCODE_PREVIEW_LOG',
      level: 'error',
      message: e.message || 'Runtime error',
      line: e.lineno || undefined,
      column: e.colno || undefined,
      source: e.filename || ENTRY_PATH
    });
  });
  window.addEventListener('unhandledrejection', function(e) {
    var reason = e.reason instanceof Error ? (e.reason.name + ': ' + e.reason.message) : String(e.reason);
    post({ type: 'POCKETCODE_PREVIEW_LOG', level: 'error', message: 'Unhandled Promise Rejection: ' + reason, source: ENTRY_PATH });
  });
  document.addEventListener('click', function(e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href || href.startsWith('#') || /^(https?:|mailto:|tel:|javascript:)/i.test(href)) return;
    e.preventDefault();
    post({ type: 'POCKETCODE_PREVIEW_NAVIGATE', href: href, fromPath: ENTRY_PATH });
  });
  window.addEventListener('message', function(e) {
    if (e.source !== window.parent) return;
    var data = e.data;
    if (!data || data.token !== TOKEN || data.type !== 'POCKETCODE_EVAL') return;
    try {
      var res = (0, eval)(data.code);
      post({ type: 'POCKETCODE_EVAL_RESULT', id: data.id, result: res === undefined ? 'undefined' : safeFormat([res]), isError: false });
    } catch (err) {
      post({ type: 'POCKETCODE_EVAL_RESULT', id: data.id, result: err instanceof Error ? (err.name + ': ' + err.message) : String(err), isError: true });
    }
  });
})();
</script>`
    : '';

  if (baseHtml.includes('</head>')) {
    baseHtml = baseHtml.replace('</head>', () => `${bridgeScript}\n${extraCss}\n</head>`);
  } else {
    baseHtml = `${bridgeScript}\n${extraCss}\n${baseHtml}`;
  }

  if (extraJs) {
    if (baseHtml.includes('</body>')) {
      baseHtml = baseHtml.replace('</body>', () => `${extraJs}\n</body>`);
    } else {
      baseHtml = `${baseHtml}\n${extraJs}`;
    }
  }

  return { html: baseHtml, activeEntryPath };
}
