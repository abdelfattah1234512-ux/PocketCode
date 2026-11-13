import {
  ExerciseCheckResult,
  LearningExercise,
} from '../types/editor';

export interface ExerciseHelpers {
  $: (selector: string) => Element | null;
  $$: (selector: string) => Element[];
  text: (el: Element | null | undefined) => string;
  css: (el: Element | null | undefined, prop: string) => string;
  px: (el: Element | null | undefined, prop: string) => number;
  norm: (color: string) => string;
  isColor: (el: Element | null | undefined, prop: string, expected: string) => boolean;
}

export interface ExerciseRunOutcome {
  passed: boolean;
  results: ExerciseCheckResult[];
  errors: string[];
  timedOut: boolean;
}

const NAMED_COLORS: Record<string, [number, number, number, number]> = {
  transparent: [0, 0, 0, 0],
  black: [0, 0, 0, 1],
  white: [255, 255, 255, 1],
  red: [255, 0, 0, 1],
  lime: [0, 255, 0, 1],
  green: [0, 128, 0, 1],
  blue: [0, 0, 255, 1],
  yellow: [255, 255, 0, 1],
  cyan: [0, 255, 255, 1],
  aqua: [0, 255, 255, 1],
  magenta: [255, 0, 255, 1],
  fuchsia: [255, 0, 255, 1],
  silver: [192, 192, 192, 1],
  gray: [128, 128, 128, 1],
  grey: [128, 128, 128, 1],
  maroon: [128, 0, 0, 1],
  olive: [128, 128, 0, 1],
  purple: [128, 0, 128, 1],
  teal: [0, 128, 128, 1],
  navy: [0, 0, 128, 1],
  orange: [255, 165, 0, 1],
  pink: [255, 192, 203, 1],
  rebeccapurple: [102, 51, 153, 1],
  coral: [255, 127, 80, 1],
  tomato: [255, 99, 71, 1],
  gold: [255, 215, 0, 1],
  indigo: [75, 0, 130, 1],
  violet: [238, 130, 238, 1],
  crimson: [220, 20, 60, 1],
  skyblue: [135, 206, 235, 1],
  dodgerblue: [30, 144, 255, 1],
  royalblue: [65, 105, 225, 1],
  emerald: [16, 185, 129, 1],
  slate: [100, 116, 139, 1],
  brown: [165, 42, 42, 1],
  beige: [245, 245, 220, 1],
};

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function formatRgba(r: number, g: number, b: number, a = 1): string {
  const cr = clampByte(r);
  const cg = clampByte(g);
  const cb = clampByte(b);
  const ca = Math.max(0, Math.min(1, Number(a)));
  if (Math.abs(ca - 1) < 0.001) {
    return `rgb(${cr}, ${cg}, ${cb})`;
  }
  const roundedAlpha = Number(ca.toFixed(3));
  return `rgba(${cr}, ${cg}, ${cb}, ${roundedAlpha})`;
}

function hslToRgb(hDeg: number, sPct: number, lPct: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const s = Math.max(0, Math.min(1, sPct / 100));
  const l = Math.max(0, Math.min(1, lPct / 100));

  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, h) * 255),
    clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

/**
 * Pure CSS color normalizer used for unit tests and non-DOM fallbacks.
 * In browser iframe checks, `h.norm` normalizes via temporary DOM element + `getComputedStyle`.
 */
export function normalizeCssColor(input: string): string {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return '';

  if (NAMED_COLORS[raw]) {
    const [r, g, b, a] = NAMED_COLORS[raw];
    return formatRgba(r, g, b, a);
  }

  if (raw.startsWith('#')) {
    const hex = raw.slice(1);
    if (/^[0-9a-f]{3}$/.test(hex)) {
      return formatRgba(
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16)
      );
    }
    if (/^[0-9a-f]{4}$/.test(hex)) {
      return formatRgba(
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        parseInt(hex[3] + hex[3], 16) / 255
      );
    }
    if (/^[0-9a-f]{6}$/.test(hex)) {
      return formatRgba(
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16)
      );
    }
    if (/^[0-9a-f]{8}$/.test(hex)) {
      return formatRgba(
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        parseInt(hex.slice(6, 8), 16) / 255
      );
    }
  }

  const rgbMatch = raw.match(
    /^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/
  );
  if (rgbMatch) {
    const parseChan = (token: string) =>
      token.endsWith('%') ? (parseFloat(token) / 100) * 255 : parseFloat(token);
    const parseAlpha = (token?: string) => {
      if (!token) return 1;
      return token.endsWith('%') ? parseFloat(token) / 100 : parseFloat(token);
    };
    return formatRgba(
      parseChan(rgbMatch[1]),
      parseChan(rgbMatch[2]),
      parseChan(rgbMatch[3]),
      parseAlpha(rgbMatch[4])
    );
  }

  const hslMatch = raw.match(
    /^hsla?\(\s*(-?[0-9.]+)(?:deg)?\s*[,\s]\s*([0-9.]+)%\s*[,\s]\s*([0-9.]+)%(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/
  );
  if (hslMatch) {
    const [r, g, b] = hslToRgb(
      parseFloat(hslMatch[1]),
      parseFloat(hslMatch[2]),
      parseFloat(hslMatch[3])
    );
    const alpha = hslMatch[4]
      ? hslMatch[4].endsWith('%')
        ? parseFloat(hslMatch[4]) / 100
        : parseFloat(hslMatch[4])
      : 1;
    return formatRgba(r, g, b, alpha);
  }

  if (typeof document !== 'undefined') {
    try {
      const probe = document.createElement('span');
      probe.style.display = 'none';
      probe.style.color = '';
      probe.style.color = raw;
      if (probe.style.color) {
        const parent = document.body || document.documentElement;
        if (parent) parent.appendChild(probe);
        const resolved = window.getComputedStyle(probe).color;
        if (parent && probe.parentNode === parent) parent.removeChild(probe);
        if (resolved) return resolved;
      }
    } catch {
      // Ignore
    }
  }

  return raw;
}

export function colorsMatch(actual: string, expected: string): boolean {
  const normActual = normalizeCssColor(actual);
  const normExpected = normalizeCssColor(expected);
  return Boolean(normActual) && normActual === normExpected;
}

export function buildExerciseHelpers(doc: Document, win: Window): ExerciseHelpers {
  const $: ExerciseHelpers['$'] = (sel) =>
    typeof doc.querySelector === 'function' ? doc.querySelector(sel) : null;
  const $$: ExerciseHelpers['$$'] = (sel) =>
    typeof doc.querySelectorAll === 'function' ? Array.from(doc.querySelectorAll(sel)) : [];
  const text: ExerciseHelpers['text'] = (el) =>
    el && el.textContent ? String(el.textContent).trim() : '';

  const css: ExerciseHelpers['css'] = (el, prop) => {
    if (!el || typeof win.getComputedStyle !== 'function') return '';
    const st = win.getComputedStyle(el);
    if (!st) return '';
    if (prop.includes('-')) {
      return st.getPropertyValue(prop) || '';
    }
    const direct = (st as unknown as Record<string, unknown>)[prop];
    if (direct !== undefined && direct !== null && direct !== '') {
      return String(direct);
    }
    const kebab = prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    return st.getPropertyValue(kebab) || '';
  };

  const px: ExerciseHelpers['px'] = (el, prop) => {
    const n = parseFloat(css(el, prop));
    return Number.isNaN(n) ? 0 : n;
  };

  const norm: ExerciseHelpers['norm'] = (color) => {
    const raw = String(color || '').trim();
    if (!raw) return '';
    if (typeof doc.createElement === 'function' && typeof win.getComputedStyle === 'function') {
      try {
        const probe = doc.createElement('span');
        probe.style.display = 'none';
        probe.style.color = '';
        probe.style.color = raw;
        if (!probe.style.color) return '';
        const parent = doc.body || doc.documentElement;
        if (parent) parent.appendChild(probe);
        const computed = win.getComputedStyle(probe).color || '';
        if (parent && probe.parentNode === parent) parent.removeChild(probe);
        if (computed) return computed;
      } catch {
        // Fallback below
      }
    }
    return normalizeCssColor(raw);
  };

  const isColor: ExerciseHelpers['isColor'] = (el, prop, expected) => {
    if (!el) return false;
    const actual = css(el, prop);
    const a = norm(actual);
    const b = norm(expected);
    return Boolean(a && b && a === b);
  };

  return { $, $$, text, css, px, norm, isColor };
}

export function evaluateExerciseDocument(
  doc: Document,
  win: Window,
  exercise: LearningExercise
): { passed: boolean; results: ExerciseCheckResult[] } {
  const h = buildExerciseHelpers(doc, win);
  const results: ExerciseCheckResult[] = exercise.checks.map((check) => {
    try {
      const fn = new Function('doc', 'win', 'h', `return (${check.code});`);
      const ok = Boolean(fn(doc, win, h));
      return {
        label: check.label,
        passed: ok,
        explanation: ok ? undefined : check.explanation,
      };
    } catch {
      return {
        label: check.label,
        passed: false,
        explanation: check.explanation,
      };
    }
  });

  return {
    passed: results.every((r) => r.passed),
    results,
  };
}

function generateRunToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pc-ex-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

/**
 * Builds the sandboxed iframe HTML document with:
 * 1) Error listener BEFORE learner JS (without wrapping learner JS in `try {}` so top-level globals stay intact)
 * 2) Learner CSS & JS injected via replacer functions (`() => ...`) to prevent `$` pattern corruption
 * 3) Isolated check runner executing on `window` `load` and posting results back with `token`
 */
export function buildExerciseDocument(
  code: { html: string; css: string; js: string },
  exercise: LearningExercise,
  token: string
): string {
  let docHtml = code.html || '<!DOCTYPE html><html><head></head><body></body></html>';

  const errorCaptureTag = `<script>
window.__pcExerciseErrors = [];
window.addEventListener('error', function(e) {
  try {
    var msg = (e && e.message) ? String(e.message) : 'Runtime error';
    window.__pcExerciseErrors.push(msg);
  } catch (_err) {}
});
window.addEventListener('unhandledrejection', function(e) {
  try {
    var r = e && e.reason;
    window.__pcExerciseErrors.push(r && r.message ? String(r.message) : String(r || 'Unhandled rejection'));
  } catch (_err) {}
});
</script>`;

  const safeCss = (code.css || '').replace(/<\/style/gi, () => '<\\/style');
  const styleTag = `<style>\n${safeCss}\n</style>`;

  // Do NOT wrap learner JS in try {} so top-level functions/vars stay global (e.g. inline onclick)
  const safeJs = (code.js || '').replace(/<\/script/gi, () => '<\\/script');
  const learnerScriptTag = safeJs.trim().length > 0 ? `<script>\n${safeJs}\n</script>` : '';

  const serializedChecks = JSON.stringify(
    exercise.checks.map((c) => ({
      label: c.label,
      explanation: c.explanation,
      code: c.code,
    }))
  );

  const runnerScriptTag = `<script>
(function() {
  var TOKEN = ${JSON.stringify(token)};
  var CHECKS = ${serializedChecks};
  var doc = document;
  var win = window;
  function makeHelpers() {
    var h = {
      $: function(sel) { return doc.querySelector(sel); },
      $$: function(sel) { return Array.prototype.slice.call(doc.querySelectorAll(sel)); },
      text: function(el) { return el && el.textContent ? String(el.textContent).trim() : ''; },
      css: function(el, prop) {
        if (!el) return '';
        var st = win.getComputedStyle(el);
        if (!st) return '';
        if (prop.indexOf('-') !== -1) return st.getPropertyValue(prop) || '';
        var direct = st[prop];
        if (direct !== undefined && direct !== null && direct !== '') return String(direct);
        var kebab = prop.replace(/[A-Z]/g, function(m) { return '-' + m.toLowerCase(); });
        return st.getPropertyValue(kebab) || '';
      },
      px: function(el, prop) {
        var n = parseFloat(h.css(el, prop));
        return isNaN(n) ? 0 : n;
      },
      norm: function(color) {
        var raw = String(color || '').trim();
        if (!raw) return '';
        var probe = doc.createElement('span');
        probe.style.display = 'none';
        probe.style.color = '';
        probe.style.color = raw;
        if (!probe.style.color) return '';
        var parent = doc.body || doc.documentElement;
        if (parent) parent.appendChild(probe);
        var computed = win.getComputedStyle(probe).color || '';
        if (parent && probe.parentNode === parent) parent.removeChild(probe);
        return computed;
      },
      isColor: function(el, prop, expected) {
        if (!el) return false;
        var actual = h.css(el, prop);
        var a = h.norm(actual);
        var b = h.norm(expected);
        return Boolean(a && b && a === b);
      }
    };
    return h;
  }
  function runAllChecks() {
    if (win.__pcRunnerSent) return;
    win.__pcRunnerSent = true;
    var h = makeHelpers();
    var outResults = CHECKS.map(function(chk) {
      var ok = false;
      try {
        var fn = new Function('doc', 'win', 'h', 'return (' + chk.code + ');');
        ok = Boolean(fn(doc, win, h));
      } catch (_checkErr) {
        ok = false;
      }
      return {
        label: chk.label,
        passed: ok,
        explanation: ok ? undefined : chk.explanation
      };
    });
    var errors = Array.isArray(win.__pcExerciseErrors) ? win.__pcExerciseErrors.slice(0, 10) : [];
    try {
      win.parent.postMessage({
        type: 'POCKETCODE_EXERCISE_RESULT',
        token: TOKEN,
        results: outResults,
        errors: errors
      }, '*');
    } catch (_postErr) {}
  }
  if (doc.readyState === 'complete') {
    setTimeout(runAllChecks, 0);
  } else {
    win.addEventListener('load', runAllChecks, { once: true });
  }
})();
</script>`;

  const headInjection = `${errorCaptureTag}\n${styleTag}`;
  if (docHtml.includes('</head>')) {
    docHtml = docHtml.replace('</head>', () => `${headInjection}\n</head>`);
  } else {
    docHtml = `${headInjection}\n${docHtml}`;
  }

  const bodyInjection = learnerScriptTag ? `${learnerScriptTag}\n${runnerScriptTag}` : runnerScriptTag;
  if (docHtml.includes('</body>')) {
    docHtml = docHtml.replace('</body>', () => `${bodyInjection}\n</body>`);
  } else {
    docHtml = `${docHtml}\n${bodyInjection}`;
  }

  return docHtml;
}

/**
 * Renders learner HTML/CSS/JS inside an opaque-origin sandboxed iframe (`sandbox="allow-scripts"` ONLY),
 * evaluates all exercise checks inside the iframe on window `load`, and verifies `event.source` + `token`.
 */
export async function runExerciseChecksInIframe(
  code: { html: string; css: string; js: string },
  exercise: LearningExercise,
  timeoutMs = 4000
): Promise<ExerciseRunOutcome> {
  if (typeof document === 'undefined') {
    return {
      passed: false,
      errors: [],
      timedOut: false,
      results: exercise.checks.map((c) => ({
        label: c.label,
        passed: false,
        explanation: c.explanation,
      })),
    };
  }

  const token = generateRunToken();
  const docHtml = buildExerciseDocument(code, exercise, token);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  // Laid out off-screen (NOT display:none) so getBoundingClientRect/offsetWidth compute accurately
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '1024px';
  iframe.style.height = '768px';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  iframe.style.pointerEvents = 'none';

  return new Promise<ExerciseRunOutcome>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (settled) return;
      if (!iframe.contentWindow || event.source !== iframe.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== 'POCKETCODE_EXERCISE_RESULT' || data.token !== token) return;

      settled = true;
      cleanup();

      const results: ExerciseCheckResult[] = Array.isArray(data.results)
        ? data.results
        : exercise.checks.map((c) => ({
            label: c.label,
            passed: false,
            explanation: c.explanation,
          }));
      const errors: string[] = Array.isArray(data.errors)
        ? data.errors.map((e: unknown) => String(e))
        : [];
      const passed = results.length > 0 && results.every((r) => Boolean(r.passed));

      resolve({
        passed,
        results,
        errors,
        timedOut: false,
      });
    };

    window.addEventListener('message', onMessage);

    timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        passed: false,
        timedOut: true,
        errors: [],
        results: exercise.checks.map((c) => ({
          label: c.label,
          passed: false,
          explanation: c.explanation,
        })),
      });
    }, timeoutMs);

    document.body.appendChild(iframe);
    iframe.srcdoc = docHtml;
  });
}
