import { CompletionItemData } from '../data/htmlData';

export const CODE_SNIPPETS: Record<'html' | 'css' | 'js', CompletionItemData[]> = {
  html: [
    {
      label: 'html:5',
      type: 'snippet',
      popularity: 100,
      detail: 'Complete HTML5 starter template',
      snippet: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>$1</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  $0
  <script src="script.js"></script>
</body>
</html>`
    },
    {
      label: '!',
      type: 'snippet',
      popularity: 100,
      detail: 'HTML5 starter boilerplate',
      snippet: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>$1</title>
</head>
<body>
  $0
</body>
</html>`
    },
    {
      label: 'img',
      type: 'snippet',
      popularity: 96,
      detail: 'Image tag with src & alt',
      snippet: '<img src="$1" alt="$2">'
    },
    {
      label: 'a',
      type: 'snippet',
      popularity: 97,
      detail: 'Anchor tag with href',
      snippet: '<a href="$1">$2</a>'
    },
    {
      label: 'link',
      type: 'snippet',
      popularity: 95,
      detail: 'Link stylesheet tag',
      snippet: '<link rel="stylesheet" href="$1">'
    },
    {
      label: 'script',
      type: 'snippet',
      popularity: 94,
      detail: 'Script tag with src',
      snippet: '<script src="$1"></script>'
    },
    {
      label: 'input',
      type: 'snippet',
      popularity: 93,
      detail: 'Input field with type, name & id',
      snippet: '<input type="$1" name="$2" id="$3">'
    },
    {
      label: 'button',
      type: 'snippet',
      popularity: 92,
      detail: 'Button with type & label',
      snippet: '<button type="$1">$2</button>'
    },
    {
      label: 'form',
      type: 'snippet',
      popularity: 90,
      detail: 'Form with action & method',
      snippet: '<form action="$1" method="$2">\n  $0\n</form>'
    },
    {
      label: 'meta:vp',
      type: 'snippet',
      popularity: 88,
      detail: 'Responsive viewport meta tag',
      snippet: '<meta name="viewport" content="width=device-width, initial-scale=1.0">'
    }
  ],
  css: [
    {
      label: 'flex-center',
      type: 'snippet',
      popularity: 100,
      detail: 'Flexbox center vertically & horizontally',
      snippet: `display: flex;
justify-content: center;
align-items: center;`
    },
    {
      label: 'grid-center',
      type: 'snippet',
      popularity: 95,
      detail: 'Grid place items center',
      snippet: `display: grid;
place-items: center;`
    },
    {
      label: 'reset',
      type: 'snippet',
      popularity: 96,
      detail: 'Basic CSS reset',
      snippet: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}`
    },
    {
      label: 'media-mobile',
      type: 'snippet',
      popularity: 92,
      detail: 'Media query for mobile screens',
      snippet: `@media (max-width: 640px) {
  $0
}`
    },
    {
      label: 'box-shadow',
      type: 'snippet',
      popularity: 90,
      detail: 'Smooth drop shadow',
      snippet: 'box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1);'
    },
    {
      label: 'transition-smooth',
      type: 'snippet',
      popularity: 89,
      detail: 'Smooth cubic-bezier transition',
      snippet: 'transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);'
    }
  ],
  js: [
    {
      label: 'clg',
      type: 'snippet',
      popularity: 100,
      detail: 'console.log() snippet',
      snippet: 'console.log($1);'
    },
    {
      label: 'afn',
      type: 'snippet',
      popularity: 96,
      detail: 'Arrow function expression',
      snippet: '($1) => {\n  $0\n}'
    },
    {
      label: 'fn',
      type: 'snippet',
      popularity: 95,
      detail: 'Function statement',
      snippet: 'function $1($2) {\n  $0\n}'
    },
    {
      label: 'qs',
      type: 'snippet',
      popularity: 97,
      detail: 'document.querySelector',
      snippet: "document.querySelector('$1')"
    },
    {
      label: 'qsa',
      type: 'snippet',
      popularity: 94,
      detail: 'document.querySelectorAll',
      snippet: "document.querySelectorAll('$1')"
    },
    {
      label: 'ael',
      type: 'snippet',
      popularity: 95,
      detail: 'addEventListener with callback',
      snippet: "$1.addEventListener('$2', (e) => {\n  $0\n});"
    },
    {
      label: 'trycatch',
      type: 'snippet',
      popularity: 93,
      detail: 'try / catch block',
      snippet: `try {
  $0
} catch (error) {
  console.error(error);
}`
    },
    {
      label: 'fetch-json',
      type: 'snippet',
      popularity: 92,
      detail: 'Async fetch JSON request',
      snippet: `const res = await fetch('$1');
const data = await res.json();
$0`
    },
    {
      label: 'dcl',
      type: 'snippet',
      popularity: 89,
      detail: 'DOMContentLoaded event listener',
      snippet: `document.addEventListener('DOMContentLoaded', () => {
  $0
});`
    }
  ]
};

/**
 * Parses snippet template with placeholders ($0, $1, $2)
 * Returns template with placeholders replaced or active placeholder locations
 */
export interface ParsedSnippet {
  text: string;
  cursorOffset: number;
  placeholders: Array<{ index: number; start: number; end: number }>;
}

export function parseSnippetText(template: string): ParsedSnippet {
  const placeholders: Array<{ index: number; start: number; end: number }> = [];
  let result = '';
  let cursorOffset = -1;

  // Regex to match $0, $1, $2...
  let i = 0;
  while (i < template.length) {
    if (template[i] === '$' && i + 1 < template.length && /\d/.test(template[i + 1])) {
      const num = parseInt(template[i + 1], 10);
      const start = result.length;
      placeholders.push({ index: num, start, end: start });
      if (num === 0 || (cursorOffset === -1 && num === 1)) {
        cursorOffset = start;
      }
      i += 2;
    } else {
      result += template[i];
      i++;
    }
  }

  // If no placeholder, cursor at end
  if (cursorOffset === -1) {
    cursorOffset = result.length;
  }

  return {
    text: result,
    cursorOffset,
    placeholders: placeholders.sort((a, b) => (a.index === 0 ? 999 : a.index) - (b.index === 0 ? 999 : b.index))
  };
}
