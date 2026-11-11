import { CompletionItemData } from './htmlData';

export const CSS_PROPERTIES: CompletionItemData[] = [
  { label: 'display', type: 'property', popularity: 100, detail: 'Layout behavior of element', snippet: 'display: $1;' },
  { label: 'color', type: 'property', popularity: 98, detail: 'Foreground text color', snippet: 'color: $1;' },
  { label: 'background', type: 'property', popularity: 97, detail: 'Background shorthand', snippet: 'background: $1;' },
  { label: 'background-color', type: 'property', popularity: 96, detail: 'Background color fill', snippet: 'background-color: $1;' },
  { label: 'margin', type: 'property', popularity: 95, detail: 'External margin space', snippet: 'margin: $1;' },
  { label: 'padding', type: 'property', popularity: 94, detail: 'Internal padding space', snippet: 'padding: $1;' },
  { label: 'width', type: 'property', popularity: 93, detail: 'Element width', snippet: 'width: $1;' },
  { label: 'height', type: 'property', popularity: 92, detail: 'Element height', snippet: 'height: $1;' },
  { label: 'font-size', type: 'property', popularity: 91, detail: 'Size of the typography font', snippet: 'font-size: $1;' },
  { label: 'font-weight', type: 'property', popularity: 90, detail: 'Thickness or boldness of font', snippet: 'font-weight: $1;' },
  { label: 'font-family', type: 'property', popularity: 89, detail: 'Prioritized font list', snippet: 'font-family: $1;' },
  { label: 'border', type: 'property', popularity: 88, detail: 'Border line shorthand', snippet: 'border: $1px solid $2;' },
  { label: 'border-radius', type: 'property', popularity: 87, detail: 'Rounded outer corner radius', snippet: 'border-radius: $1;' },
  { label: 'flex-direction', type: 'property', popularity: 86, detail: 'Direction of flex items', snippet: 'flex-direction: $1;' },
  { label: 'justify-content', type: 'property', popularity: 85, detail: 'Main axis flex/grid alignment', snippet: 'justify-content: $1;' },
  { label: 'align-items', type: 'property', popularity: 84, detail: 'Cross axis flex/grid alignment', snippet: 'align-items: $1;' },
  { label: 'gap', type: 'property', popularity: 83, detail: 'Gutters between rows and columns', snippet: 'gap: $1;' },
  { label: 'position', type: 'property', popularity: 82, detail: 'Positioning method', snippet: 'position: $1;' },
  { label: 'top', type: 'property', popularity: 80, detail: 'Offset from top edge', snippet: 'top: $1;' },
  { label: 'left', type: 'property', popularity: 79, detail: 'Offset from left edge', snippet: 'left: $1;' },
  { label: 'right', type: 'property', popularity: 78, detail: 'Offset from right edge', snippet: 'right: $1;' },
  { label: 'bottom', type: 'property', popularity: 77, detail: 'Offset from bottom edge', snippet: 'bottom: $1;' },
  { label: 'z-index', type: 'property', popularity: 76, detail: 'Stacking order index', snippet: 'z-index: $1;' },
  { label: 'box-shadow', type: 'property', popularity: 75, detail: 'Drop shadow effect around frame', snippet: 'box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);' },
  { label: 'opacity', type: 'property', popularity: 74, detail: 'Transparency level (0 to 1)', snippet: 'opacity: $1;' },
  { label: 'overflow', type: 'property', popularity: 73, detail: 'Clipping/scrolling when overflowing', snippet: 'overflow: $1;' },
  { label: 'text-align', type: 'property', popularity: 72, detail: 'Horizontal text alignment', snippet: 'text-align: $1;' },
  { label: 'line-height', type: 'property', popularity: 71, detail: 'Height of a text line', snippet: 'line-height: $1;' },
  { label: 'cursor', type: 'property', popularity: 70, detail: 'Mouse pointer type on hover', snippet: 'cursor: $1;' },
  { label: 'transition', type: 'property', popularity: 69, detail: 'CSS animation transition shorthand', snippet: 'transition: all 0.2s ease;' },
  { label: 'transform', type: 'property', popularity: 68, detail: 'Rotate, scale, skew, or translate', snippet: 'transform: $1;' },
  { label: 'box-sizing', type: 'property', popularity: 67, detail: 'Box model calculation (border-box)', snippet: 'box-sizing: border-box;' },
  { label: 'max-width', type: 'property', popularity: 66, detail: 'Maximum element width', snippet: 'max-width: $1;' },
  { label: 'min-height', type: 'property', popularity: 65, detail: 'Minimum element height', snippet: 'min-height: $1;' },
  { label: 'grid-template-columns', type: 'property', popularity: 64, detail: 'Grid column track sizes', snippet: 'grid-template-columns: repeat($1, 1fr);' },
  { label: 'grid-template-rows', type: 'property', popularity: 63, detail: 'Grid row track sizes', snippet: 'grid-template-rows: $1;' },
  { label: 'flex-wrap', type: 'property', popularity: 62, detail: 'Wrap items onto multiple lines', snippet: 'flex-wrap: wrap;' },
  { label: 'flex-grow', type: 'property', popularity: 61, detail: 'Ability to grow along main axis', snippet: 'flex-grow: $1;' },
  { label: 'user-select', type: 'property', popularity: 60, detail: 'Text selection behavior', snippet: 'user-select: none;' },
  { label: 'outline', type: 'property', popularity: 59, detail: 'Border outside element frame', snippet: 'outline: none;' },
  { label: 'letter-spacing', type: 'property', popularity: 58, detail: 'Spacing between text glyphs', snippet: 'letter-spacing: $1px;' },
  { label: 'text-decoration', type: 'property', popularity: 57, detail: 'Underline/overline/strike style', snippet: 'text-decoration: none;' }
];

export const CSS_VALUES: Record<string, CompletionItemData[]> = {
  display: [
    { label: 'flex', type: 'value', popularity: 100, detail: 'Flexible box container' },
    { label: 'grid', type: 'value', popularity: 95, detail: 'Two-dimensional grid container' },
    { label: 'block', type: 'value', popularity: 94, detail: 'Starts on new line, full width' },
    { label: 'inline-block', type: 'value', popularity: 90, detail: 'Inline flow with block dimensions' },
    { label: 'inline', type: 'value', popularity: 88, detail: 'Inline with text flow' },
    { label: 'none', type: 'value', popularity: 87, detail: 'Hides element completely' },
    { label: 'inline-flex', type: 'value', popularity: 75, detail: 'Inline level flex container' }
  ],
  position: [
    { label: 'relative', type: 'value', popularity: 100, detail: 'Positioned relative to normal position' },
    { label: 'absolute', type: 'value', popularity: 98, detail: 'Positioned relative to closest ancestor' },
    { label: 'fixed', type: 'value', popularity: 90, detail: 'Positioned relative to viewport' },
    { label: 'sticky', type: 'value', popularity: 85, detail: 'Toggles between relative and fixed' },
    { label: 'static', type: 'value', popularity: 70, detail: 'Standard document flow position' }
  ],
  'flex-direction': [
    { label: 'row', type: 'value', popularity: 100, detail: 'Horizontal left-to-right' },
    { label: 'column', type: 'value', popularity: 98, detail: 'Vertical top-to-bottom' },
    { label: 'row-reverse', type: 'value', popularity: 70, detail: 'Horizontal right-to-left' },
    { label: 'column-reverse', type: 'value', popularity: 65, detail: 'Vertical bottom-to-top' }
  ],
  'justify-content': [
    { label: 'center', type: 'value', popularity: 100, detail: 'Pack items toward center' },
    { label: 'space-between', type: 'value', popularity: 96, detail: 'Evenly distributed, edge to edge' },
    { label: 'space-around', type: 'value', popularity: 88, detail: 'Evenly distributed with half margins' },
    { label: 'space-evenly', type: 'value', popularity: 86, detail: 'Equal space between all items' },
    { label: 'flex-start', type: 'value', popularity: 85, detail: 'Pack items toward start' },
    { label: 'flex-end', type: 'value', popularity: 80, detail: 'Pack items toward end' }
  ],
  'align-items': [
    { label: 'center', type: 'value', popularity: 100, detail: 'Centered along cross axis' },
    { label: 'flex-start', type: 'value', popularity: 90, detail: 'Flush at start of cross axis' },
    { label: 'flex-end', type: 'value', popularity: 85, detail: 'Flush at end of cross axis' },
    { label: 'stretch', type: 'value', popularity: 80, detail: 'Stretch to fill container' },
    { label: 'baseline', type: 'value', popularity: 75, detail: 'Align text baselines' }
  ],
  overflow: [
    { label: 'hidden', type: 'value', popularity: 100, detail: 'Clip overflow without scrollbars' },
    { label: 'auto', type: 'value', popularity: 95, detail: 'Show scrollbars only when needed' },
    { label: 'scroll', type: 'value', popularity: 85, detail: 'Always show scrollbars' },
    { label: 'visible', type: 'value', popularity: 80, detail: 'Content renders outside container' }
  ],
  'text-align': [
    { label: 'center', type: 'value', popularity: 100, detail: 'Center text horizontally' },
    { label: 'left', type: 'value', popularity: 95, detail: 'Align text to the left' },
    { label: 'right', type: 'value', popularity: 90, detail: 'Align text to the right' },
    { label: 'justify', type: 'value', popularity: 75, detail: 'Justify lines evenly' }
  ],
  cursor: [
    { label: 'pointer', type: 'value', popularity: 100, detail: 'Clickable hand pointer' },
    { label: 'default', type: 'value', popularity: 90, detail: 'Standard arrow pointer' },
    { label: 'not-allowed', type: 'value', popularity: 85, detail: 'Forbidden action symbol' },
    { label: 'text', type: 'value', popularity: 80, detail: 'I-beam text selection cursor' },
    { label: 'grab', type: 'value', popularity: 75, detail: 'Open hand for draggable items' }
  ]
};
