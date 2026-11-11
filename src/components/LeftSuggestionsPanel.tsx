import React from 'react';
import {
  Sparkles,
  Tag,
  AtSign,
  Braces,
  Code,
  Terminal,
  Zap,
  ChevronLeft,
  X,
} from 'lucide-react';
import { AutocompleteSuggestion, recordUsage } from '../utils/autocompleteEngine';
import { LanguageMode } from '../types/editor';

interface LeftSuggestionsPanelProps {
  suggestions: AutocompleteSuggestion[];
  onSelectSuggestion: (suggestion: AutocompleteSuggestion) => void;
  language: LanguageMode;
  onClose: () => void;
  isDark: boolean;
}

// Default popular starter items when the cursor query is empty
const DEFAULT_ITEMS_BY_LANG: Record<LanguageMode, AutocompleteSuggestion[]> = {
  html: [
    { label: 'div', type: 'tag', popularity: 100, detail: 'Generic division container', score: 100, insertText: '<div>\n  \n</div>' },
    { label: 'span', type: 'tag', popularity: 98, detail: 'Inline text container', score: 98, insertText: '<span></span>' },
    { label: 'a', type: 'snippet', popularity: 97, detail: 'Hyperlink anchor', score: 97, insertText: '<a href=""></a>' },
    { label: 'p', type: 'tag', popularity: 96, detail: 'Paragraph text', score: 96, insertText: '<p></p>' },
    { label: 'button', type: 'tag', popularity: 95, detail: 'Clickable button', score: 95, insertText: '<button></button>' },
    { label: 'img', type: 'snippet', popularity: 94, detail: 'Image tag with src & alt', score: 94, insertText: '<img src="" alt="">' },
    { label: 'input', type: 'snippet', popularity: 93, detail: 'Form input field', score: 93, insertText: '<input type="text" name="" id="">' },
    { label: 'ul', type: 'tag', popularity: 92, detail: 'Unordered list', score: 92, insertText: '<ul>\n  <li></li>\n</ul>' },
    { label: 'li', type: 'tag', popularity: 91, detail: 'List item', score: 91, insertText: '<li></li>' },
    { label: 'h1', type: 'tag', popularity: 90, detail: 'Top heading level 1', score: 90, insertText: '<h1></h1>' },
    { label: 'h2', type: 'tag', popularity: 89, detail: 'Heading level 2', score: 89, insertText: '<h2></h2>' },
    { label: 'html:5', type: 'snippet', popularity: 99, detail: 'HTML5 starter boilerplate', score: 99, insertText: '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Document</title>\n</head>\n<body>\n  \n</body>\n</html>' },
    { label: 'link', type: 'snippet', popularity: 88, detail: 'Stylesheet link tag', score: 88, insertText: '<link rel="stylesheet" href="styles.css">' },
    { label: 'script', type: 'snippet', popularity: 87, detail: 'Script tag with src', score: 87, insertText: '<script src="script.js"></script>' },
  ],
  css: [
    { label: 'display', type: 'property', popularity: 100, detail: 'flex | grid | block | none', score: 100, insertText: 'display: flex;' },
    { label: 'color', type: 'property', popularity: 98, detail: 'Foreground text color', score: 98, insertText: 'color: #ffffff;' },
    { label: 'background-color', type: 'property', popularity: 97, detail: 'Element background color', score: 97, insertText: 'background-color: ;' },
    { label: 'margin', type: 'property', popularity: 95, detail: 'Outer spacing', score: 95, insertText: 'margin: 0;' },
    { label: 'padding', type: 'property', popularity: 94, detail: 'Inner spacing', score: 94, insertText: 'padding: ;' },
    { label: 'font-size', type: 'property', popularity: 92, detail: 'Typography font size', score: 92, insertText: 'font-size: 16px;' },
    { label: 'border', type: 'property', popularity: 90, detail: 'Border line styling', score: 90, insertText: 'border: 1px solid ;' },
    { label: 'justify-content', type: 'property', popularity: 88, detail: 'Main axis alignment', score: 88, insertText: 'justify-content: center;' },
    { label: 'align-items', type: 'property', popularity: 87, detail: 'Cross axis alignment', score: 87, insertText: 'align-items: center;' },
    { label: 'width', type: 'property', popularity: 86, detail: 'Element width', score: 86, insertText: 'width: 100%;' },
    { label: 'height', type: 'property', popularity: 85, detail: 'Element height', score: 85, insertText: 'height: 100%;' },
  ],
  js: [
    { label: 'console.log', type: 'method', popularity: 100, detail: 'Log message to console', score: 100, insertText: 'console.log();' },
    { label: 'const', type: 'keyword', popularity: 98, detail: 'Constant variable declaration', score: 98, insertText: 'const name = value;' },
    { label: 'let', type: 'keyword', popularity: 95, detail: 'Reassignable variable', score: 95, insertText: 'let name = value;' },
    { label: 'function', type: 'keyword', popularity: 94, detail: 'Named function declaration', score: 94, insertText: 'function name() {\n  \n}' },
    { label: 'document.querySelector', type: 'method', popularity: 92, detail: 'Find DOM element', score: 92, insertText: 'document.querySelector(\'\');' },
    { label: 'addEventListener', type: 'method', popularity: 90, detail: 'Attach event handler', score: 90, insertText: 'addEventListener(\'click\', (e) => {\n  \n});' },
    { label: 'if', type: 'keyword', popularity: 88, detail: 'Conditional branch', score: 88, insertText: 'if (condition) {\n  \n}' },
    { label: 'return', type: 'keyword', popularity: 86, detail: 'Function return value', score: 86, insertText: 'return ;' },
  ],
  jsx: [
    { label: 'component', type: 'snippet', popularity: 100, detail: 'React Functional Component', score: 100, insertText: 'export default function Component() {\n  return (\n    <div>\n      <h1>Hello React</h1>\n    </div>\n  );\n}' },
    { label: 'useState', type: 'snippet', popularity: 99, detail: 'React State Hook', score: 99, insertText: 'const [state, setState] = useState(initial);' },
    { label: 'useEffect', type: 'snippet', popularity: 98, detail: 'React Effect Hook', score: 98, insertText: 'useEffect(() => {\n  \n  return () => {};\n}, []);' },
    { label: 'useRef', type: 'snippet', popularity: 95, detail: 'React Ref Hook', score: 95, insertText: 'const ref = useRef(null);' },
    { label: 'Fragment', type: 'snippet', popularity: 92, detail: 'React Fragment <> </>', score: 92, insertText: '<>\n  \n</>' },
    { label: 'onClick', type: 'attribute', popularity: 90, detail: 'React click event handler', score: 90, insertText: 'onClick={(e) => {}}' },
    { label: 'className', type: 'attribute', popularity: 94, detail: 'React CSS class attribute', score: 94, insertText: 'className=""' },
    { label: 'console.log', type: 'method', popularity: 96, detail: 'Print to console', score: 96, insertText: 'console.log();' },
  ],
  tsx: [
    { label: 'component', type: 'snippet', popularity: 100, detail: 'React TypeScript Component', score: 100, insertText: 'interface Props {\n  title?: string;\n}\n\nexport default function Component({ title }: Props) {\n  return (\n    <div>\n      <h1>{title || "Hello React TSX"}</h1>\n    </div>\n  );\n}' },
    { label: 'useState', type: 'snippet', popularity: 99, detail: 'Typed React State Hook', score: 99, insertText: 'const [state, setState] = useState<string>("");' },
    { label: 'useEffect', type: 'snippet', popularity: 98, detail: 'React Effect Hook', score: 98, insertText: 'useEffect(() => {\n  \n}, []);' },
    { label: 'interface', type: 'keyword', popularity: 95, detail: 'TypeScript Interface', score: 95, insertText: 'interface MyType {\n  id: string;\n  name: string;\n}' },
    { label: 'type', type: 'keyword', popularity: 94, detail: 'TypeScript Type Alias', score: 94, insertText: 'type Props = {\n  \n};' },
    { label: 'className', type: 'attribute', popularity: 93, detail: 'React CSS class attribute', score: 93, insertText: 'className=""' },
  ],
  json: [
    { label: 'package.json', type: 'snippet', popularity: 100, detail: 'Package configuration JSON', score: 100, insertText: '{\n  "name": "my-project",\n  "version": "1.0.0",\n  "private": true\n}' },
    { label: 'object', type: 'snippet', popularity: 95, detail: 'Key-Value Object', score: 95, insertText: '{\n  "key": "value"\n}' },
    { label: 'array', type: 'snippet', popularity: 90, detail: 'Array of items', score: 90, insertText: '[\n  "item1",\n  "item2"\n]' },
  ],
};

export const LeftSuggestionsPanel: React.FC<LeftSuggestionsPanelProps> = ({
  suggestions,
  onSelectSuggestion,
  language,
  onClose,
  isDark,
}) => {
  const displayItems = suggestions.length > 0 ? suggestions : DEFAULT_ITEMS_BY_LANG[language] || [];
  const isFiltered = suggestions.length > 0;

  const handleSelect = (item: AutocompleteSuggestion) => {
    recordUsage(item.label);
    onSelectSuggestion(item);
  };

  const renderTypeBadge = (type: AutocompleteSuggestion['type'], isEmmet?: boolean) => {
    if (isEmmet) {
      return (
        <span className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30 shrink-0">
          <Zap className="w-2.5 h-2.5" />
          Emmet
        </span>
      );
    }

    switch (type) {
      case 'tag':
        return (
          <span className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
            <Tag className="w-2.5 h-2.5" />
            Tag
          </span>
        );
      case 'attribute':
        return (
          <span className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/30 shrink-0">
            <AtSign className="w-2.5 h-2.5" />
            Attr
          </span>
        );
      case 'property':
        return (
          <span className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
            <Braces className="w-2.5 h-2.5" />
            CSS
          </span>
        );
      case 'value':
        return (
          <span className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-teal-500/20 text-teal-300 border border-teal-500/30 shrink-0">
            Val
          </span>
        );
      case 'keyword':
        return (
          <span className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
            <Code className="w-2.5 h-2.5" />
            JS
          </span>
        );
      case 'method':
        return (
          <span className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-violet-500/20 text-violet-300 border border-violet-500/30 shrink-0">
            <Terminal className="w-2.5 h-2.5" />
            Func
          </span>
        );
      case 'snippet':
      default:
        return (
          <span className="flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
            <Sparkles className="w-2.5 h-2.5" />
            Snip
          </span>
        );
    }
  };

  return (
    <aside
      className={`w-44 sm:w-48 md:w-52 shrink-0 border-r flex flex-col z-10 transition-all select-none overflow-hidden ${
        isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-100 border-neutral-200'
      }`}
    >
      {/* Panel Header */}
      <div
        className={`h-10 px-2 flex items-center justify-between border-b shrink-0 ${
          isDark ? 'bg-neutral-900/90 border-neutral-800 text-neutral-200' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
        }`}
      >
        <div className="flex items-center gap-1.5 overflow-hidden">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="font-semibold text-xs tracking-tight truncate">
            {isFiltered ? 'Suggestions' : 'Quick Items'}
          </span>
          <span className="text-[10px] font-mono px-1 rounded bg-sky-500/20 text-sky-300">
            {displayItems.length}
          </span>
        </div>

        <button
          onClick={onClose}
          className={`w-7 h-7 rounded-md flex items-center justify-center transition shrink-0 ${
            isDark ? 'text-neutral-400 hover:text-white hover:bg-neutral-800' : 'text-neutral-600 hover:text-black hover:bg-neutral-200'
          }`}
          title="Hide Suggestions Column"
          aria-label="Hide suggestions column"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Vertical list of items */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
        {displayItems.map((item, idx) => (
          <button
            key={`${item.label}-${item.type}-${idx}`}
            onClick={() => handleSelect(item)}
            className={`w-full min-h-[42px] px-2 py-1.5 rounded-lg flex flex-col justify-center text-left transition active:scale-98 border group touch-manipulation ${
              idx === 0 && isFiltered
                ? isDark
                  ? 'bg-sky-500/20 border-sky-500/50 text-white font-medium shadow-xs'
                  : 'bg-sky-100 border-sky-400 text-neutral-950 font-medium shadow-xs'
                : isDark
                ? 'bg-neutral-800/80 border-neutral-700/60 text-neutral-200 hover:bg-neutral-750 hover:border-neutral-600'
                : 'bg-white border-neutral-200 text-neutral-800 hover:bg-neutral-50 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between gap-1 w-full">
              <span className="font-mono text-xs font-bold truncate group-hover:text-sky-400">
                {item.label}
              </span>
              {renderTypeBadge(item.type, item.isEmmet)}
            </div>
            {item.detail && (
              <span
                className={`text-[10px] truncate max-w-full mt-0.5 ${
                  isDark ? 'text-neutral-400' : 'text-neutral-500'
                }`}
              >
                {item.detail}
              </span>
            )}
          </button>
        ))}
      </div>
    </aside>
  );
};
