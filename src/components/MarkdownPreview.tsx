import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Copy, Check, ExternalLink, FileCode2 } from 'lucide-react';
import { ProjectFile, UILanguage } from '../types/editor';
import {
  MarkdownBlock,
  MarkdownInline,
  parseMarkdown,
  sanitizeMarkdownUrl,
} from '../utils/markdownParser';
import { findFileByPath, cleanUrlReference } from '../utils/pathUtils';
import { getImageDataUrl } from '../utils/previewRewriter';

interface MarkdownPreviewProps {
  file: ProjectFile;
  content: string;
  allFiles: ProjectFile[];
  onOpenFile?: (fileId: string) => void;
  language: UILanguage;
  isDark: boolean;
}

const CodeBlockView: React.FC<{
  lang: string;
  value: string;
  isDark: boolean;
  language: UILanguage;
}> = ({ lang, value, isDark, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div
      dir="ltr"
      className={`my-4 rounded-xl border overflow-hidden ${
        isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-900 border-slate-700'
      }`}
    >
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/90 border-b border-slate-800 text-[11px] font-mono text-slate-400">
        <span className="flex items-center gap-1.5">
          <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>{lang || 'text'}</span>
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-slate-800 text-slate-300 transition"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? (language === 'ar' ? 'تم النسخ' : 'Copied') : language === 'ar' ? 'نسخ' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs leading-relaxed font-mono text-slate-100">
        <code>{value}</code>
      </pre>
    </div>
  );
};

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  file,
  content,
  allFiles,
  onOpenFile,
  language,
  isDark,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [blobUrls, setBlobUrls] = useState<Map<string, string>>(new Map());

  // Build temporary object URLs for local image blobs so offline Markdown images render reliably
  useEffect(() => {
    const created: string[] = [];
    const next = new Map<string, string>();
    for (const f of allFiles) {
      if (f.kind === 'image' && f.blob) {
        const cached = getImageDataUrl(f);
        if (cached) {
          next.set(f.id, cached);
        } else {
          const url = URL.createObjectURL(f.blob);
          created.push(url);
          next.set(f.id, url);
        }
      }
    }
    setBlobUrls(next);
    return () => {
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [allFiles]);

  const blocks = useMemo(() => parseMarkdown(content || ''), [content]);
  const currentPath = file.path || file.name;

  const resolveImageSrc = (rawSrc: string): string | null => {
    const cleaned = cleanUrlReference(rawSrc);
    if (!cleaned.isExternal) {
      const matched = findFileByPath(allFiles, rawSrc, currentPath);
      if (matched && matched.kind === 'image') {
        const localUrl = blobUrls.get(matched.id) || getImageDataUrl(matched);
        if (localUrl) return localUrl;
      }
    }
    return sanitizeMarkdownUrl(rawSrc, true);
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith('#')) {
      e.preventDefault();
      const targetId = decodeURIComponent(href.slice(1));
      const root = containerRef.current;
      if (root) {
        const el = root.querySelector(`[id="${CSS.escape ? CSS.escape(targetId) : targetId}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    const cleaned = cleanUrlReference(href);
    if (!cleaned.isExternal && onOpenFile) {
      const matched = findFileByPath(allFiles, href, currentPath);
      if (matched) {
        e.preventDefault();
        onOpenFile(matched.id);
      }
    }
  };

  const renderInline = (nodes: MarkdownInline[], keyPrefix: string): React.ReactNode[] =>
    nodes.map((node, idx) => {
      const key = `${keyPrefix}-${idx}`;
      switch (node.type) {
        case 'text':
          return <React.Fragment key={key}>{node.value}</React.Fragment>;
        case 'break':
          return <br key={key} />;
        case 'code':
          return (
            <code
              key={key}
              dir="ltr"
              className={`px-1.5 py-0.5 rounded font-mono text-[0.88em] ${
                isDark
                  ? 'bg-slate-800 text-cyan-300 border border-slate-700/80'
                  : 'bg-slate-100 text-sky-900 border border-slate-200'
              }`}
            >
              {node.value}
            </code>
          );
        case 'strong':
          return (
            <strong key={key} className="font-bold">
              {renderInline(node.children, key)}
            </strong>
          );
        case 'em':
          return (
            <em key={key} className="italic">
              {renderInline(node.children, key)}
            </em>
          );
        case 'strongEm':
          return (
            <strong key={key} className="font-bold italic">
              {renderInline(node.children, key)}
            </strong>
          );
        case 'del':
          return (
            <del key={key} className="line-through opacity-75">
              {renderInline(node.children, key)}
            </del>
          );
        case 'image': {
          const resolvedSrc = resolveImageSrc(node.src);
          if (!resolvedSrc) {
            return (
              <span
                key={key}
                className="inline-block px-2 py-0.5 rounded text-xs font-mono bg-amber-500/15 text-amber-400"
              >
                {node.alt || node.src}
              </span>
            );
          }
          return (
            <img
              key={key}
              src={resolvedSrc}
              alt={node.alt}
              className="my-2 max-w-full rounded-xl border border-slate-700/40 shadow-sm"
            />
          );
        }
        case 'link': {
          const isExternal = /^https?:\/\//i.test(node.href);
          return (
            <a
              key={key}
              href={node.href}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              onClick={(e) => handleLinkClick(e, node.href)}
              className={`inline-flex items-center gap-0.5 underline decoration-1 underline-offset-2 transition ${
                isDark
                  ? 'text-cyan-400 hover:text-cyan-300'
                  : 'text-sky-700 hover:text-sky-900'
              }`}
            >
              <span>{renderInline(node.children, key)}</span>
              {isExternal && <ExternalLink className="w-3 h-3 inline shrink-0 opacity-75" />}
            </a>
          );
        }
      }
    });

  const renderBlocks = (list: MarkdownBlock[], keyPrefix: string): React.ReactNode[] =>
    list.map((block, idx) => {
      const key = `${keyPrefix}-${idx}`;
      switch (block.type) {
        case 'heading': {
          const headingClasses: Record<number, string> = {
            1: 'text-2xl font-extrabold mt-2 mb-4 pb-2 border-b',
            2: 'text-xl font-bold mt-6 mb-3 pb-1.5 border-b',
            3: 'text-lg font-bold mt-5 mb-2',
            4: 'text-base font-semibold mt-4 mb-2',
            5: 'text-sm font-semibold mt-3 mb-1.5 uppercase tracking-wide opacity-90',
            6: 'text-xs font-semibold mt-3 mb-1.5 uppercase tracking-wider opacity-75',
          };
          const borderClass =
            block.level <= 2
              ? isDark
                ? 'border-slate-800'
                : 'border-slate-200'
              : '';
          const className = `${headingClasses[block.level]} ${borderClass}`;
          const children = renderInline(block.children, key);
          if (block.level === 1) return <h1 key={key} id={block.id} dir="auto" className={className}>{children}</h1>;
          if (block.level === 2) return <h2 key={key} id={block.id} dir="auto" className={className}>{children}</h2>;
          if (block.level === 3) return <h3 key={key} id={block.id} dir="auto" className={className}>{children}</h3>;
          if (block.level === 4) return <h4 key={key} id={block.id} dir="auto" className={className}>{children}</h4>;
          if (block.level === 5) return <h5 key={key} id={block.id} dir="auto" className={className}>{children}</h5>;
          return <h6 key={key} id={block.id} dir="auto" className={className}>{children}</h6>;
        }
        case 'paragraph':
          return (
            <p key={key} dir="auto" className="my-3 text-sm leading-7">
              {renderInline(block.children, key)}
            </p>
          );
        case 'code':
          return (
            <CodeBlockView
              key={key}
              lang={block.lang}
              value={block.value}
              isDark={isDark}
              language={language}
            />
          );
        case 'hr':
          return (
            <hr
              key={key}
              className={`my-6 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}
            />
          );
        case 'blockquote':
          return (
            <blockquote
              key={key}
              dir="auto"
              className={`my-4 ps-4 py-1 border-s-4 rounded-e-lg text-sm italic ${
                isDark
                  ? 'border-cyan-500/70 bg-slate-900/60 text-slate-300'
                  : 'border-sky-500/70 bg-sky-50/70 text-slate-700'
              }`}
            >
              {renderBlocks(block.blocks, key)}
            </blockquote>
          );
        case 'list': {
          const Tag = block.ordered ? 'ol' : 'ul';
          const listStyle = block.ordered ? 'list-decimal' : 'list-disc';
          return (
            <Tag
              key={key}
              start={block.ordered ? block.start : undefined}
              className={`my-3 ps-6 space-y-1.5 text-sm leading-6 ${listStyle}`}
            >
              {block.items.map((item, iIdx) => {
                const iKey = `${key}-item-${iIdx}`;
                if (item.checked !== null) {
                  return (
                    <li key={iKey} dir="auto" className="list-none -ms-5 flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={item.checked}
                        readOnly
                        className="mt-1 accent-cyan-500 shrink-0"
                      />
                      <span className={item.checked ? 'line-through opacity-65' : ''}>
                        {renderInline(item.children, iKey)}
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={iKey} dir="auto">
                    {renderInline(item.children, iKey)}
                  </li>
                );
              })}
            </Tag>
          );
        }
        case 'table':
          return (
            <div
              key={key}
              className={`my-4 overflow-x-auto rounded-xl border ${
                isDark ? 'border-slate-800' : 'border-slate-200'
              }`}
            >
              <table className="w-full text-sm border-collapse">
                <thead className={isDark ? 'bg-slate-900/90' : 'bg-slate-100'}>
                  <tr>
                    {block.headers.map((hCells, hIdx) => {
                      const align = block.alignments[hIdx];
                      const alignCls =
                        align === 'center'
                          ? 'text-center'
                          : align === 'right'
                          ? 'text-right'
                          : 'text-start';
                      return (
                        <th
                          key={`${key}-h-${hIdx}`}
                          className={`px-3 py-2 font-semibold border-b ${alignCls} ${
                            isDark ? 'border-slate-800 text-slate-200' : 'border-slate-200 text-slate-900'
                          }`}
                        >
                          {renderInline(hCells, `${key}-h-${hIdx}`)}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={`${key}-r-${rIdx}`}
                      className={
                        rIdx % 2 === 1
                          ? isDark
                            ? 'bg-slate-900/35'
                            : 'bg-slate-50/80'
                          : ''
                      }
                    >
                      {row.map((cell, cIdx) => {
                        const align = block.alignments[cIdx];
                        const alignCls =
                          align === 'center'
                            ? 'text-center'
                            : align === 'right'
                            ? 'text-right'
                            : 'text-start';
                        return (
                          <td
                            key={`${key}-r-${rIdx}-c-${cIdx}`}
                            className={`px-3 py-2 border-t ${alignCls} ${
                              isDark ? 'border-slate-800/70' : 'border-slate-200/80'
                            }`}
                          >
                            {renderInline(cell, `${key}-r-${rIdx}-c-${cIdx}`)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
      }
    });

  return (
    <div
      ref={containerRef}
      className={`h-full w-full overflow-y-auto px-5 py-6 sm:px-8 ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-white text-slate-900'
      }`}
    >
      <article className="max-w-3xl mx-auto">
        {blocks.length === 0 ? (
          <p className={`text-sm italic ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            {language === 'ar'
              ? 'ملف Markdown فارغ — ابدأ الكتابة لترى المعاينة مباشرة.'
              : 'Empty Markdown document — start typing to see a live preview.'}
          </p>
        ) : (
          renderBlocks(blocks, 'md')
        )}
      </article>
    </div>
  );
};
