import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rewriteCssUrls,
  rewriteHtmlAssets,
  findReferencesToImage,
  setImageDataUrlCache,
  buildVirtualPreviewDocument,
  resolveHtmlNavigationTarget,
  getHtmlEntryFiles,
} from './previewRewriter';
import { ProjectFile } from '../types/editor';

const FAKE_PNG_DATA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const sampleFiles: ProjectFile[] = [
  {
    id: 'img-1',
    path: 'images/logo.png',
    name: 'logo.png',
    kind: 'image',
    size: 100,
    updatedAt: 1000,
  },
  {
    id: 'img-2',
    path: 'icons/favicon.ico',
    name: 'favicon.ico',
    kind: 'image',
    size: 50,
    updatedAt: 1000,
  },
  {
    id: 'css-1',
    path: 'css/style.css',
    name: 'style.css',
    kind: 'text',
    content: '.hero { background-image: url("../images/logo.png"); }',
    size: 50,
    updatedAt: 1000,
  },
  {
    id: 'html-1',
    path: 'index.html',
    name: 'index.html',
    kind: 'text',
    content: `
      <!DOCTYPE html>
      <html>
        <head>
          <link rel="icon" href="./icons/favicon.ico">
        </head>
        <body>
          <img src="images/logo.png" alt="Logo">
          <img src="https://cdn.example.com/external.png" alt="External">
          <div style="background: url('images/logo.png');"></div>
        </body>
      </html>
    `,
    size: 200,
    updatedAt: 1000,
  },
];

// Pre-fill memory cache
setImageDataUrlCache(sampleFiles[0], FAKE_PNG_DATA);
setImageDataUrlCache(sampleFiles[1], FAKE_PNG_DATA);

test('rewriteCssUrls replaces relative image URLs with Data URLs', () => {
  const css = '.hero { background-image: url("../images/logo.png"); color: red; }';
  const rewritten = rewriteCssUrls(css, 'css/style.css', sampleFiles);

  assert.ok(rewritten.includes(`url('${FAKE_PNG_DATA}')`));
  assert.ok(!rewritten.includes('../images/logo.png'));
  assert.ok(rewritten.includes('color: red'));
});

test('rewriteHtmlAssets replaces img src, link icon, and inline style with Data URLs', () => {
  const html = sampleFiles[3].content!;
  const rewritten = rewriteHtmlAssets(html, 'index.html', sampleFiles);

  // Replaced local img
  assert.ok(rewritten.includes(`src="${FAKE_PNG_DATA}"`));
  // Preserved external img
  assert.ok(rewritten.includes('src="https://cdn.example.com/external.png"'));
  // Replaced link icon
  assert.ok(rewritten.includes(`href="${FAKE_PNG_DATA}"`));
  // Replaced inline style
  assert.ok(rewritten.includes(`url('${FAKE_PNG_DATA}')`));
});

test('findReferencesToImage correctly locates references in HTML and CSS', () => {
  const refs = findReferencesToImage(sampleFiles, sampleFiles[0]);
  assert.ok(refs.includes('css/style.css'));
  assert.ok(refs.includes('index.html'));

  const iconRefs = findReferencesToImage(sampleFiles, sampleFiles[1]);
  assert.ok(iconRefs.includes('index.html'));
  assert.strictEqual(iconRefs.includes('css/style.css'), false);
});

test('buildVirtualPreviewDocument inlines relative CSS, JS, and navigation script cleanly', async () => {
  const multiFiles: ProjectFile[] = [
    ...sampleFiles,
    {
      id: 'js-1',
      path: 'js/app.js',
      name: 'app.js',
      kind: 'text',
      language: 'js',
      content: 'console.log("app loaded");',
      size: 26,
      updatedAt: 1000,
    },
    {
      id: 'html-2',
      path: 'pages/about.html',
      name: 'about.html',
      kind: 'text',
      language: 'html',
      content: '<!DOCTYPE html><html><head><link rel="stylesheet" href="../css/style.css"></head><body><script src="../js/app.js"></script><a href="../index.html">Home</a></body></html>',
      size: 160,
      updatedAt: 1000,
    },
  ];

  const entries = getHtmlEntryFiles(multiFiles);
  assert.equal(entries[0].path, 'index.html');
  assert.equal(entries[1].path, 'pages/about.html');

  const { html, activeEntryPath } = await buildVirtualPreviewDocument({
    files: multiFiles,
    entryHtmlPath: 'pages/about.html',
    bridgeToken: 'tok-test',
    includeBridge: true,
  });

  assert.equal(activeEntryPath, 'pages/about.html');
  assert.ok(html.includes(FAKE_PNG_DATA));
  assert.ok(html.includes('console.log("app loaded")'));
  assert.ok(html.includes('"tok-test"'));

  const navTarget = resolveHtmlNavigationTarget(multiFiles, '../index.html', 'pages/about.html');
  assert.equal(navTarget?.path, 'index.html');
});

test('buildVirtualPreviewDocument preserves $, $\', $$, $&, and $` patterns byte-for-byte unchanged', async () => {
  const trickyScript = [
    "const price = 'Price: $' + 5;",
    'const patterns = "$\\\' $$ $& $`";',
    "console.log(price, patterns, `Price: $' $$ $& $`);",
  ].join('\n');

  const trickyCss = `/* comment with $' $$ $& $\` */
.price::before { content: "$' $$ $& $\`"; color: #38bdf8; }`;

  const files: ProjectFile[] = [
    {
      id: 'html-dollar',
      path: 'index.html',
      name: 'index.html',
      kind: 'text',
      language: 'html',
      content: '<!DOCTYPE html><html><head><title>Dollar Test</title></head><body><h1>Shop</h1></body></html>',
      size: 92,
      updatedAt: 1000,
    },
    {
      id: 'css-dollar',
      path: 'styles.css',
      name: 'styles.css',
      kind: 'text',
      language: 'css',
      content: trickyCss,
      size: trickyCss.length,
      updatedAt: 1000,
    },
    {
      id: 'js-dollar',
      path: 'app.js',
      name: 'app.js',
      kind: 'text',
      language: 'js',
      content: trickyScript,
      size: trickyScript.length,
      updatedAt: 1000,
    },
  ];

  const { html } = await buildVirtualPreviewDocument({
    files,
    entryHtmlPath: 'index.html',
    bridgeToken: 'tok-dollar',
    includeBridge: true,
  });

  assert.ok(html.includes(trickyScript), 'Script with $ patterns must appear byte-for-byte unchanged');
  assert.ok(html.includes(trickyCss), 'CSS with $ patterns must appear byte-for-byte unchanged');
  assert.ok(html.includes('</head>'), 'Closing </head> tag must remain intact');
  assert.ok(html.includes('</body>'), 'Closing </body> tag must remain intact');
});


