export interface CompletionItemData {
  label: string;
  type: 'tag' | 'attribute' | 'value' | 'property' | 'keyword' | 'method' | 'snippet' | 'file' | 'color';
  popularity: number; // 1 - 100
  detail?: string;
  snippet?: string;
  documentation?: string;
  example?: string;
  colorValue?: string;
  thumbnailUrl?: string;
  filePath?: string;
}

export const HTML_TAGS: CompletionItemData[] = [
  { label: 'div', type: 'tag', popularity: 100, detail: 'Generic division container', snippet: '<div>$0</div>' },
  { label: 'span', type: 'tag', popularity: 98, detail: 'Inline generic container', snippet: '<span>$0</span>' },
  { label: 'a', type: 'tag', popularity: 97, detail: 'Hyperlink anchor', snippet: '<a href="$1">$0</a>' },
  { label: 'p', type: 'tag', popularity: 96, detail: 'Paragraph of text', snippet: '<p>$0</p>' },
  { label: 'img', type: 'tag', popularity: 95, detail: 'Embed image', snippet: '<img src="$1" alt="$2">' },
  { label: 'button', type: 'tag', popularity: 94, detail: 'Clickable button', snippet: '<button type="$1">$0</button>' },
  { label: 'input', type: 'tag', popularity: 93, detail: 'Form input field', snippet: '<input type="$1" name="$2" id="$3">' },
  { label: 'ul', type: 'tag', popularity: 92, detail: 'Unordered bulleted list', snippet: '<ul>\n  <li>$0</li>\n</ul>' },
  { label: 'li', type: 'tag', popularity: 91, detail: 'List item', snippet: '<li>$0</li>' },
  { label: 'ol', type: 'tag', popularity: 85, detail: 'Ordered numbered list', snippet: '<ol>\n  <li>$0</li>\n</ol>' },
  { label: 'h1', type: 'tag', popularity: 90, detail: 'Top heading level 1', snippet: '<h1>$0</h1>' },
  { label: 'h2', type: 'tag', popularity: 89, detail: 'Heading level 2', snippet: '<h2>$0</h2>' },
  { label: 'h3', type: 'tag', popularity: 88, detail: 'Heading level 3', snippet: '<h3>$0</h3>' },
  { label: 'h4', type: 'tag', popularity: 82, detail: 'Heading level 4', snippet: '<h4>$0</h4>' },
  { label: 'h5', type: 'tag', popularity: 80, detail: 'Heading level 5', snippet: '<h5>$0</h5>' },
  { label: 'h6', type: 'tag', popularity: 78, detail: 'Heading level 6', snippet: '<h6>$0</h6>' },
  { label: 'header', type: 'tag', popularity: 87, detail: 'Introductory or navigational header', snippet: '<header>\n  $0\n</header>' },
  { label: 'footer', type: 'tag', popularity: 86, detail: 'Footer of page or section', snippet: '<footer>\n  $0\n</footer>' },
  { label: 'nav', type: 'tag', popularity: 86, detail: 'Navigation links section', snippet: '<nav>\n  $0\n</nav>' },
  { label: 'main', type: 'tag', popularity: 85, detail: 'Dominant contents of body', snippet: '<main>\n  $0\n</main>' },
  { label: 'section', type: 'tag', popularity: 84, detail: 'Standalone thematic section', snippet: '<section>\n  $0\n</section>' },
  { label: 'article', type: 'tag', popularity: 83, detail: 'Self-contained composition', snippet: '<article>\n  $0\n</article>' },
  { label: 'aside', type: 'tag', popularity: 80, detail: 'Indirectly related sidebar content', snippet: '<aside>\n  $0\n</aside>' },
  { label: 'form', type: 'tag', popularity: 86, detail: 'Interactive form for inputs', snippet: '<form action="$1" method="$2">\n  $0\n</form>' },
  { label: 'label', type: 'tag', popularity: 84, detail: 'Caption for UI item', snippet: '<label for="$1">$0</label>' },
  { label: 'textarea', type: 'tag', popularity: 82, detail: 'Multi-line text input control', snippet: '<textarea name="$1" id="$2" rows="4">$0</textarea>' },
  { label: 'select', type: 'tag', popularity: 81, detail: 'Drop-down select control', snippet: '<select name="$1" id="$2">\n  <option value="$3">$0</option>\n</select>' },
  { label: 'option', type: 'tag', popularity: 80, detail: 'Item in a select dropdown', snippet: '<option value="$1">$0</option>' },
  { label: 'table', type: 'tag', popularity: 79, detail: 'Tabular data grid', snippet: '<table>\n  <thead>\n    <tr><th>$1</th></tr>\n  </thead>\n  <tbody>\n    <tr><td>$0</td></tr>\n  </tbody>\n</table>' },
  { label: 'tr', type: 'tag', popularity: 78, detail: 'Table row', snippet: '<tr>$0</tr>' },
  { label: 'td', type: 'tag', popularity: 77, detail: 'Table cell data', snippet: '<td>$0</td>' },
  { label: 'th', type: 'tag', popularity: 76, detail: 'Table header cell', snippet: '<th>$0</th>' },
  { label: 'script', type: 'tag', popularity: 87, detail: 'Embed or link executable script', snippet: '<script src="$1"></script>' },
  { label: 'link', type: 'tag', popularity: 86, detail: 'Link external resource (CSS/icon)', snippet: '<link rel="stylesheet" href="$1">' },
  { label: 'style', type: 'tag', popularity: 85, detail: 'Embedded CSS style sheet', snippet: '<style>\n  $0\n</style>' },
  { label: 'meta', type: 'tag', popularity: 84, detail: 'Document metadata', snippet: '<meta name="$1" content="$2">' },
  { label: 'head', type: 'tag', popularity: 83, detail: 'Document machine information', snippet: '<head>\n  $0\n</head>' },
  { label: 'body', type: 'tag', popularity: 83, detail: 'Document visible content', snippet: '<body>\n  $0\n</body>' },
  { label: 'html', type: 'tag', popularity: 82, detail: 'HTML root element', snippet: '<html lang="en">\n  $0\n</html>' },
  { label: 'hr', type: 'tag', popularity: 75, detail: 'Thematic horizontal break', snippet: '<hr>' },
  { label: 'br', type: 'tag', popularity: 76, detail: 'Line break', snippet: '<br>' },
  { label: 'strong', type: 'tag', popularity: 77, detail: 'Strong importance / bold', snippet: '<strong>$0</strong>' },
  { label: 'em', type: 'tag', popularity: 74, detail: 'Emphasized stress / italic', snippet: '<em>$0</em>' },
  { label: 'code', type: 'tag', popularity: 75, detail: 'Computer code fragment', snippet: '<code>$0</code>' },
  { label: 'pre', type: 'tag', popularity: 73, detail: 'Preformatted text block', snippet: '<pre>$0</pre>' },
  { label: 'blockquote', type: 'tag', popularity: 70, detail: 'Extended block quotation', snippet: '<blockquote>$0</blockquote>' },
  { label: 'video', type: 'tag', popularity: 72, detail: 'Video player', snippet: '<video src="$1" controls></video>' },
  { label: 'audio', type: 'tag', popularity: 71, detail: 'Audio player', snippet: '<audio src="$1" controls></audio>' },
  { label: 'canvas', type: 'tag', popularity: 72, detail: 'Bitmap canvas for graphics/scripting', snippet: '<canvas id="$1" width="400" height="300"></canvas>' },
  { label: 'svg', type: 'tag', popularity: 73, detail: 'Scalable Vector Graphics container', snippet: '<svg viewBox="0 0 24 24" width="24" height="24">\n  $0\n</svg>' },
  { label: 'path', type: 'tag', popularity: 68, detail: 'SVG path element', snippet: '<path d="$1" fill="currentColor" />' },
  { label: 'iframe', type: 'tag', popularity: 70, detail: 'Nested browsing context', snippet: '<iframe src="$1" title="$2"></iframe>' },
  { label: 'details', type: 'tag', popularity: 69, detail: 'Collapsible disclosure widget', snippet: '<details>\n  <summary>$1</summary>\n  $0\n</details>' },
  { label: 'summary', type: 'tag', popularity: 68, detail: 'Disclosure header / summary', snippet: '<summary>$0</summary>' },
  { label: 'dialog', type: 'tag', popularity: 67, detail: 'Modal or popup dialog', snippet: '<dialog id="$1">\n  $0\n</dialog>' },
  { label: 'template', type: 'tag', popularity: 60, detail: 'Inert HTML template for JS', snippet: '<template id="$1">\n  $0\n</template>' },
  { label: 'time', type: 'tag', popularity: 58, detail: 'Machine-readable date/time', snippet: '<time datetime="$1">$0</time>' },
  { label: 'figure', type: 'tag', popularity: 62, detail: 'Self-contained visual figure', snippet: '<figure>\n  $0\n</figure>' },
  { label: 'figcaption', type: 'tag', popularity: 61, detail: 'Caption for figure', snippet: '<figcaption>$0</figcaption>' },
  { label: 'picture', type: 'tag', popularity: 63, detail: 'Responsive image sources container', snippet: '<picture>\n  <source srcset="$1" media="$2">\n  <img src="$3" alt="$4">\n</picture>' },
  { label: 'source', type: 'tag', popularity: 62, detail: 'Media resource for audio/video/picture', snippet: '<source src="$1" type="$2">' },
  { label: 'i', type: 'tag', popularity: 65, detail: 'Idiomatic text / icon', snippet: '<i>$0</i>' },
  { label: 'b', type: 'tag', popularity: 60, detail: 'Stylistically bold offset text', snippet: '<b>$0</b>' },
  { label: 'u', type: 'tag', popularity: 50, detail: 'Unarticulated annotation / underline', snippet: '<u>$0</u>' },
  { label: 'mark', type: 'tag', popularity: 52, detail: 'Highlighted reference text', snippet: '<mark>$0</mark>' },
  { label: 'small', type: 'tag', popularity: 55, detail: 'Side comments / small print', snippet: '<small>$0</small>' },
  { label: 'sub', type: 'tag', popularity: 45, detail: 'Subscript text', snippet: '<sub>$0</sub>' },
  { label: 'sup', type: 'tag', popularity: 46, detail: 'Superscript text', snippet: '<sup>$0</sup>' },
  { label: 'ins', type: 'tag', popularity: 40, detail: 'Inserted text addition', snippet: '<ins>$0</ins>' },
  { label: 'del', type: 'tag', popularity: 44, detail: 'Deleted text range', snippet: '<del>$0</del>' },
  { label: 'progress', type: 'tag', popularity: 50, detail: 'Progress completion bar', snippet: '<progress value="$1" max="100"></progress>' },
  { label: 'meter', type: 'tag', popularity: 42, detail: 'Scalar measurement gauge', snippet: '<meter value="$1" min="0" max="100"></meter>' },
  { label: 'dl', type: 'tag', popularity: 56, detail: 'Description list container', snippet: '<dl>\n  <dt>$1</dt>\n  <dd>$0</dd>\n</dl>' },
  { label: 'dt', type: 'tag', popularity: 55, detail: 'Description term in <dl>', snippet: '<dt>$0</dt>' },
  { label: 'dd', type: 'tag', popularity: 55, detail: 'Description details in <dl>', snippet: '<dd>$0</dd>' },
  { label: 'datalist', type: 'tag', popularity: 54, detail: 'Predefined options for <input>', snippet: '<datalist id="$1">\n  <option value="$0">\n</datalist>' },
  { label: 'dfn', type: 'tag', popularity: 43, detail: 'Defining instance of a term', snippet: '<dfn>$0</dfn>' },
  { label: 'data', type: 'tag', popularity: 44, detail: 'Links content with machine-readable value', snippet: '<data value="$1">$0</data>' },
  { label: 'fieldset', type: 'tag', popularity: 64, detail: 'Group related controls in a form', snippet: '<fieldset>\n  <legend>$1</legend>\n  $0\n</fieldset>' },
  { label: 'legend', type: 'tag', popularity: 63, detail: 'Caption for <fieldset>', snippet: '<legend>$0</legend>' }
];

export const HTML_TAG_ATTRIBUTES: Record<string, string[]> = {
  img: ['src', 'alt', 'width', 'height', 'loading', 'decoding', 'class', 'id'],
  a: ['href', 'target', 'rel', 'download', 'class', 'id', 'aria-label'],
  link: ['rel', 'href', 'type', 'media', 'sizes'],
  script: ['src', 'type', 'defer', 'async', 'crossorigin'],
  input: ['type', 'name', 'id', 'value', 'placeholder', 'required', 'disabled', 'readonly', 'min', 'max', 'step', 'pattern', 'autocomplete', 'class'],
  button: ['type', 'disabled', 'name', 'value', 'class', 'id', 'aria-label'],
  form: ['action', 'method', 'autocomplete', 'novalidate', 'class', 'id'],
  label: ['for', 'class', 'id'],
  video: ['src', 'poster', 'controls', 'autoplay', 'muted', 'loop', 'playsinline', 'width', 'height'],
  audio: ['src', 'controls', 'autoplay', 'muted', 'loop'],
  source: ['src', 'srcset', 'type', 'media'],
  iframe: ['src', 'title', 'width', 'height', 'loading', 'sandbox', 'allow'],
  meta: ['name', 'content', 'charset', 'http-equiv'],
  textarea: ['name', 'id', 'rows', 'cols', 'placeholder', 'required', 'disabled', 'readonly', 'class'],
  select: ['name', 'id', 'required', 'disabled', 'multiple', 'class'],
  option: ['value', 'selected', 'disabled'],
};

export const HTML_ATTRIBUTES: CompletionItemData[] = [
  { label: 'class', type: 'attribute', popularity: 100, detail: 'CSS class names', snippet: 'class="$1"' },
  { label: 'id', type: 'attribute', popularity: 98, detail: 'Unique document element ID', snippet: 'id="$1"' },
  { label: 'src', type: 'attribute', popularity: 95, detail: 'URL source of the resource', snippet: 'src="$1"' },
  { label: 'href', type: 'attribute', popularity: 94, detail: 'Hyperlink destination URL', snippet: 'href="$1"' },
  { label: 'alt', type: 'attribute', popularity: 93, detail: 'Alternative text description', snippet: 'alt="$1"' },
  { label: 'type', type: 'attribute', popularity: 92, detail: 'Input or element type', snippet: 'type="$1"' },
  { label: 'name', type: 'attribute', popularity: 91, detail: 'Form field name identifier', snippet: 'name="$1"' },
  { label: 'value', type: 'attribute', popularity: 90, detail: 'Current value of the element', snippet: 'value="$1"' },
  { label: 'placeholder', type: 'attribute', popularity: 89, detail: 'Short hint in input field', snippet: 'placeholder="$1"' },
  { label: 'style', type: 'attribute', popularity: 88, detail: 'Inline CSS styling rules', snippet: 'style="$1"' },
  { label: 'title', type: 'attribute', popularity: 85, detail: 'Advisory hover tooltip', snippet: 'title="$1"' },
  { label: 'target', type: 'attribute', popularity: 84, detail: 'Browsing context for link', snippet: 'target="$1"' },
  { label: 'rel', type: 'attribute', popularity: 83, detail: 'Relationship to target resource', snippet: 'rel="$1"' },
  { label: 'disabled', type: 'attribute', popularity: 82, detail: 'Disables user interaction', snippet: 'disabled' },
  { label: 'required', type: 'attribute', popularity: 81, detail: 'Requires value before submit', snippet: 'required' },
  { label: 'checked', type: 'attribute', popularity: 80, detail: 'Default radio/checkbox checked', snippet: 'checked' },
  { label: 'readonly', type: 'attribute', popularity: 78, detail: 'Prevents editing value', snippet: 'readonly' },
  { label: 'autofocus', type: 'attribute', popularity: 75, detail: 'Focuses element on page load', snippet: 'autofocus' },
  { label: 'rows', type: 'attribute', popularity: 74, detail: 'Visible text lines in textarea', snippet: 'rows="$1"' },
  { label: 'cols', type: 'attribute', popularity: 73, detail: 'Visible text columns in textarea', snippet: 'cols="$1"' },
  { label: 'width', type: 'attribute', popularity: 76, detail: 'Explicit display width', snippet: 'width="$1"' },
  { label: 'height', type: 'attribute', popularity: 76, detail: 'Explicit display height', snippet: 'height="$1"' },
  { label: 'action', type: 'attribute', popularity: 75, detail: 'URL where form submits', snippet: 'action="$1"' },
  { label: 'method', type: 'attribute', popularity: 75, detail: 'HTTP method (GET, POST)', snippet: 'method="$1"' },
  { label: 'autocomplete', type: 'attribute', popularity: 72, detail: 'Browser autofill behavior', snippet: 'autocomplete="$1"' },
  { label: 'role', type: 'attribute', popularity: 71, detail: 'ARIA accessibility role', snippet: 'role="$1"' },
  { label: 'aria-label', type: 'attribute', popularity: 74, detail: 'Accessible text label for readers', snippet: 'aria-label="$1"' },
  { label: 'aria-hidden', type: 'attribute', popularity: 70, detail: 'Hides element from screen readers', snippet: 'aria-hidden="true"' },
  { label: 'aria-expanded', type: 'attribute', popularity: 68, detail: 'Indicates expanded state', snippet: 'aria-expanded="false"' },
  { label: 'data-', type: 'attribute', popularity: 80, detail: 'Custom data attribute', snippet: 'data-$1="$2"' },
  { label: 'min', type: 'attribute', popularity: 69, detail: 'Minimum numeric or date value', snippet: 'min="$1"' },
  { label: 'max', type: 'attribute', popularity: 69, detail: 'Maximum numeric or date value', snippet: 'max="$1"' },
  { label: 'step', type: 'attribute', popularity: 65, detail: 'Granularity step for numbers', snippet: 'step="$1"' },
  { label: 'pattern', type: 'attribute', popularity: 66, detail: 'Regex validation pattern', snippet: 'pattern="$1"' },
  { label: 'for', type: 'attribute', popularity: 78, detail: 'Target input ID for label', snippet: 'for="$1"' },
  { label: 'tabindex', type: 'attribute', popularity: 67, detail: 'Keyboard navigation order', snippet: 'tabindex="$1"' },
  { label: 'hidden', type: 'attribute', popularity: 64, detail: 'Hides element visually & semantically', snippet: 'hidden' },
  { label: 'contenteditable', type: 'attribute', popularity: 60, detail: 'Allows user editing text', snippet: 'contenteditable="true"' },
  { label: 'download', type: 'attribute', popularity: 62, detail: 'Directs link to download filename', snippet: 'download="$1"' }
];

export const ATTRIBUTE_VALUES: Record<string, CompletionItemData[]> = {
  type: [
    { label: 'text', type: 'value', popularity: 100, detail: 'Standard single-line text input' },
    { label: 'password', type: 'value', popularity: 95, detail: 'Masked characters input' },
    { label: 'email', type: 'value', popularity: 94, detail: 'Email address with validation' },
    { label: 'number', type: 'value', popularity: 93, detail: 'Numeric step counter' },
    { label: 'button', type: 'value', popularity: 92, detail: 'Plain push button' },
    { label: 'submit', type: 'value', popularity: 91, detail: 'Form submit button' },
    { label: 'checkbox', type: 'value', popularity: 90, detail: 'Dual state check toggle' },
    { label: 'radio', type: 'value', popularity: 89, detail: 'Single selection in group' },
    { label: 'tel', type: 'value', popularity: 85, detail: 'Telephone number' },
    { label: 'url', type: 'value', popularity: 84, detail: 'URL format' },
    { label: 'file', type: 'value', popularity: 82, detail: 'File picker dialog' },
    { label: 'date', type: 'value', popularity: 81, detail: 'Date selector' },
    { label: 'color', type: 'value', popularity: 80, detail: 'Color picker widget' },
    { label: 'range', type: 'value', popularity: 79, detail: 'Slider control' },
    { label: 'hidden', type: 'value', popularity: 78, detail: 'Non-displayed form value' },
    { label: 'reset', type: 'value', popularity: 70, detail: 'Reset form inputs' }
  ],
  target: [
    { label: '_blank', type: 'value', popularity: 100, detail: 'Open in new tab or window' },
    { label: '_self', type: 'value', popularity: 90, detail: 'Open in current tab (default)' },
    { label: '_parent', type: 'value', popularity: 70, detail: 'Open in parent frame' },
    { label: '_top', type: 'value', popularity: 70, detail: 'Open in top full window' }
  ],
  rel: [
    { label: 'stylesheet', type: 'value', popularity: 100, detail: 'Link external CSS file' },
    { label: 'noopener noreferrer', type: 'value', popularity: 98, detail: 'Security for external links' },
    { label: 'icon', type: 'value', popularity: 92, detail: 'Favicon for browser tab' },
    { label: 'apple-touch-icon', type: 'value', popularity: 88, detail: 'iOS home screen icon' },
    { label: 'manifest', type: 'value', popularity: 87, detail: 'Web App Manifest JSON' },
    { label: 'preload', type: 'value', popularity: 82, detail: 'High priority resource preload' }
  ],
  method: [
    { label: 'POST', type: 'value', popularity: 100, detail: 'Submit data in request body' },
    { label: 'GET', type: 'value', popularity: 95, detail: 'Append params to URL' },
    { label: 'dialog', type: 'value', popularity: 70, detail: 'Close modal dialog' }
  ],
  autocomplete: [
    { label: 'on', type: 'value', popularity: 95, detail: 'Allow browser autofill' },
    { label: 'off', type: 'value', popularity: 95, detail: 'Disable browser autofill' },
    { label: 'email', type: 'value', popularity: 85, detail: 'Saved email address' },
    { label: 'username', type: 'value', popularity: 85, detail: 'Account username' },
    { label: 'current-password', type: 'value', popularity: 84, detail: 'Current account password' },
    { label: 'new-password', type: 'value', popularity: 83, detail: 'Create new password' }
  ],
  loading: [
    { label: 'lazy', type: 'value', popularity: 98, detail: 'Defer loading until near viewport' },
    { label: 'eager', type: 'value', popularity: 85, detail: 'Load immediately' }
  ],
  dir: [
    { label: 'rtl', type: 'value', popularity: 98, detail: 'Right-to-left text direction (Arabic)' },
    { label: 'ltr', type: 'value', popularity: 96, detail: 'Left-to-right text direction (English)' },
    { label: 'auto', type: 'value', popularity: 88, detail: 'Detect direction automatically from content' }
  ],
  lang: [
    { label: 'ar', type: 'value', popularity: 96, detail: 'Arabic language code' },
    { label: 'en', type: 'value', popularity: 98, detail: 'English language code' },
    { label: 'fr', type: 'value', popularity: 78, detail: 'French language code' },
    { label: 'es', type: 'value', popularity: 78, detail: 'Spanish language code' }
  ],
  role: [
    { label: 'button', type: 'value', popularity: 95, detail: 'Interactive clickable control' },
    { label: 'dialog', type: 'value', popularity: 92, detail: 'Modal or non-modal dialog' },
    { label: 'navigation', type: 'value', popularity: 88, detail: 'Collection of navigation links' },
    { label: 'main', type: 'value', popularity: 86, detail: 'Primary document content' },
    { label: 'tablist', type: 'value', popularity: 80, detail: 'Container for tab controls' },
    { label: 'tab', type: 'value', popularity: 80, detail: 'Individual selectable tab' }
  ],
  'aria-hidden': [
    { label: 'true', type: 'value', popularity: 98, detail: 'Hide decorative element from screen readers' },
    { label: 'false', type: 'value', popularity: 90, detail: 'Expose element to screen readers' }
  ],
  'aria-expanded': [
    { label: 'false', type: 'value', popularity: 96, detail: 'Controlled region is collapsed' },
    { label: 'true', type: 'value', popularity: 96, detail: 'Controlled region is expanded' }
  ],
  decoding: [
    { label: 'async', type: 'value', popularity: 95, detail: 'Decode image asynchronously' },
    { label: 'sync', type: 'value', popularity: 82, detail: 'Decode synchronously' },
    { label: 'auto', type: 'value', popularity: 85, detail: 'Browser chooses decoding mode' }
  ],
  crossorigin: [
    { label: 'anonymous', type: 'value', popularity: 95, detail: 'CORS without credentials' },
    { label: 'use-credentials', type: 'value', popularity: 80, detail: 'CORS with credentials' }
  ]
};
