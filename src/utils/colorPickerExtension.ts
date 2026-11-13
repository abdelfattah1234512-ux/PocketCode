/**
 * CodeMirror 6 inline CSS color swatch & interactive picker extension.
 * Scoped strictly to `view.visibleRanges` so 5,000-line CSS/HTML files render with zero lag.
 */

import { RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
} from '@codemirror/view';

const COLOR_TOKEN_REGEX =
  /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|hsla?\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)/g;

function normalizeToHex6(colorText: string): string {
  const trimmed = colorText.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) return trimmed.slice(0, 7).toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/);
  if (rgbMatch) {
    const toHex = (n: string) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0');
    return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
  }
  return '#38bdf8';
}

class ColorSwatchWidget extends WidgetType {
  constructor(
    readonly color: string,
    readonly from: number,
    readonly to: number
  ) {
    super();
  }

  eq(other: ColorSwatchWidget) {
    return other.color === this.color && other.from === this.from && other.to === this.to;
  }

  toDOM(view: EditorView) {
    const wrapper = document.createElement('span');
    wrapper.className = 'pc-color-swatch-wrap';

    const input = document.createElement('input');
    input.type = 'color';
    input.value = normalizeToHex6(this.color);
    input.className = 'pc-color-swatch-input';
    input.title = `Pick color (${this.color})`;
    input.setAttribute('aria-label', `Color picker for ${this.color}`);
    input.style.backgroundColor = this.color;

    let currentFrom = this.from;
    let currentTo = this.to;

    input.addEventListener('input', (e) => {
      const nextHex = (e.target as HTMLInputElement).value;
      input.style.backgroundColor = nextHex;
      if (currentFrom <= view.state.doc.length && currentTo <= view.state.doc.length) {
        view.dispatch({
          changes: { from: currentFrom, to: currentTo, insert: nextHex },
        });
        currentTo = currentFrom + nextHex.length;
      }
    });

    wrapper.appendChild(input);
    return wrapper;
  }

  ignoreEvent() {
    return true;
  }
}

function buildColorDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;

  for (const { from, to } of view.visibleRanges) {
    const text = doc.sliceString(from, to);
    COLOR_TOKEN_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = COLOR_TOKEN_REGEX.exec(text)) !== null) {
      const start = from + match.index;
      const end = start + match[0].length;
      builder.add(
        start,
        start,
        Decoration.widget({
          widget: new ColorSwatchWidget(match[0], start, end),
          side: -1,
        })
      );
    }
  }

  return builder.finish();
}

export const cssColorPickerExtension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildColorDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildColorDecorations(update.view);
      }
    }
  },
  {
    decorations: (v) => v.decorations,
  }
);
