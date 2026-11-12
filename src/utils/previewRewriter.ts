/**
 * HTML and CSS rewriting for live preview in sandboxed iframes.
 * Replaces image and asset references with stored Data URLs.
 */

import { ProjectFile } from '../types/editor';
import { findFileByPath, cleanUrlReference, getBaseName } from './pathUtils';

// Memory cache for blob to Data URL conversions
const dataUrlCache = new Map<string, string>();

/**
 * Converts a Blob to a Data URL
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Synchronous or asynchronous cache lookup/warmup for image data URLs.
 * In React, we pre-warm cache when image files are loaded/updated.
 */
export function getImageDataUrl(file: ProjectFile): string | undefined {
  if (file.kind !== 'image') return undefined;
  const cacheKey = `${file.id}:${file.updatedAt}`;
  return dataUrlCache.get(cacheKey);
}

export function setImageDataUrlCache(file: ProjectFile, dataUrl: string): void {
  const cacheKey = `${file.id}:${file.updatedAt}`;
  dataUrlCache.set(cacheKey, dataUrl);
}

/**
 * Ensures all image files have their Data URLs cached.
 */
export async function warmImageDataUrls(files: ProjectFile[]): Promise<Map<string, string>> {
  const imageFiles = files.filter((f) => f.kind === 'image' && f.blob);

  await Promise.all(
    imageFiles.map(async (file) => {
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

/**
 * Rewrites CSS text replacing url(...) referencing local images with Data URLs.
 */
export function rewriteCssUrls(
  cssContent: string,
  cssFilePath: string,
  files: ProjectFile[],
  dataUrls?: Map<string, string>
): string {
  // Regex to match url(...) in CSS
  const urlRegex = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;

  return cssContent.replace(urlRegex, (fullMatch, quote, rawUrl) => {
    const cleaned = cleanUrlReference(rawUrl);
    if (cleaned.isExternal) {
      return fullMatch;
    }

    const matchedFile = findFileByPath(files, rawUrl, cssFilePath);
    if (matchedFile && matchedFile.kind === 'image') {
      const cacheKey = `${matchedFile.id}:${matchedFile.updatedAt}`;
      const dataUrl = (dataUrls && dataUrls.get(cacheKey)) || dataUrlCache.get(cacheKey);
      if (dataUrl) {
        return `url('${dataUrl}')`;
      }
    }

    return fullMatch;
  });
}

/**
 * Rewrites HTML text replacing:
 * - img src="..."
 * - source src="..."
 * - source srcset="..."
 * - video poster="..."
 * - link rel="icon" href="..."
 * - inline style="...url('...')..."
 * with stored Data URLs.
 */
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
        if (matchedFile && matchedFile.kind === 'image') {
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

  // 1. <img ... src="..." ...>
  rewritten = replaceUrlInAttr(rewritten, /<img\b[^>]*>/gi, 'src');

  // 2. <source ... src="..." ...>
  rewritten = replaceUrlInAttr(rewritten, /<source\b[^>]*>/gi, 'src');

  // 3. <video ... poster="..." ...>
  rewritten = replaceUrlInAttr(rewritten, /<video\b[^>]*>/gi, 'poster');

  // 4. <link ... rel="icon" ... href="..." ...> or rel="shortcut icon"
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

  // 5. Inline styles with url(...) inside tags
  rewritten = rewritten.replace(/\bstyle\s*=\s*(["'])([\s\S]*?)\1/gi, (_styleAttr, quote, styleContent) => {
    const newStyle = rewriteCssUrls(styleContent, htmlFilePath, files, dataUrls);
    return `style=${quote}${newStyle}${quote}`;
  });

  // 6. Embedded <style>...</style> blocks
  rewritten = rewritten.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, openTag, cssCode, closeTag) => {
    const newCss = rewriteCssUrls(cssCode, htmlFilePath, files, dataUrls);
    return `${openTag}${newCss}${closeTag}`;
  });

  return rewritten;
}

/**
 * Scans all HTML and CSS files to check if a specific image file is referenced.
 * Returns array of file paths/names where this image is referenced.
 */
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

    // Check if filename or path appears in file content
    if (file.content.includes(imagePath) || file.content.includes(imageBase)) {
      referencedIn.push(file.path || file.name);
    }
  }

  return referencedIn;
}
