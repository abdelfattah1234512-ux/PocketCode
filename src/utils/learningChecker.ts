import {
  ExerciseCheckResult,
  LearningExercise,
} from '../types/editor';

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
 * Normalizes any CSS color notation (`red`, `#f00`, `#ff0000`, `rgb(255,0,0)`,
 * `rgba(255, 0, 0, 1)`, `hsl(0, 100%, 50%)`) into a canonical `rgb(r, g, b)` or
 * `rgba(r, g, b, a)` string so equivalent colors always match.
 */
export function normalizeCssColor(input: string): string {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return '';

  if (NAMED_COLORS[raw]) {
    const [r, g, b, a] = NAMED_COLORS[raw];
    return formatRgba(r, g, b, a);
  }

  // Hex notation (#rgb, #rgba, #rrggbb, #rrggbbaa)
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

  // rgb() / rgba() with comma or space+slash syntax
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

  // hsl() / hsla()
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

  // Browser canvas fallback for any rare CSS named color
  if (typeof document !== 'undefined') {
    try {
      const ctx = document.createElement('canvas').getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#010203';
        ctx.fillStyle = raw;
        const resolved = ctx.fillStyle;
        if (resolved && resolved !== raw) {
          return normalizeCssColor(resolved);
        }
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

export function evaluateExerciseDocument(
  doc: Document,
  win: Window,
  exercise: LearningExercise
): { passed: boolean; results: ExerciseCheckResult[] } {
  const results: ExerciseCheckResult[] = exercise.checks.map((check) => {
    try {
      const ok = Boolean(check.test(doc, win));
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

/**
 * Renders the sandbox HTML/CSS/JS inside an isolated offscreen iframe (with allow-scripts +
 * allow-same-origin on srcDoc) so `querySelector`, `getComputedStyle`, and simulated DOM events
 * run against the real browser layout engine cleanly.
 */
export async function runExerciseChecksInIframe(
  code: { html: string; css: string; js: string },
  exercise: LearningExercise
): Promise<{ passed: boolean; results: ExerciseCheckResult[] }> {
  if (typeof document === 'undefined') {
    return {
      passed: false,
      results: exercise.checks.map((c) => ({ label: c.label, passed: false, explanation: c.explanation })),
    };
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-modals');
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '0';
  iframe.style.width = '1024px';
  iframe.style.height = '768px';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  let docHtml = code.html || '<!DOCTYPE html><html><head></head><body></body></html>';
  const styleTag = `<style>\n${code.css || ''}\n</style>`;
  const scriptTag = `<script>\ntry {\n${code.js || ''}\n} catch (err) { window.__pcExerciseErr = err; }\n</script>`;

  if (docHtml.includes('</head>')) {
    docHtml = docHtml.replace('</head>', `${styleTag}\n</head>`);
  } else {
    docHtml = `${styleTag}\n${docHtml}`;
  }

  if (docHtml.includes('</body>')) {
    docHtml = docHtml.replace('</body>', `${scriptTag}\n</body>`);
  } else {
    docHtml = `${docHtml}\n${scriptTag}`;
  }

  return new Promise((resolve) => {
    let settled = false;
    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        passed: false,
        results: exercise.checks.map((c) => ({
          label: c.label,
          passed: false,
          explanation: c.explanation,
        })),
      });
    }, 3000);

    iframe.onload = () => {
      setTimeout(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          const doc = iframe.contentDocument;
          const win = iframe.contentWindow;
          if (!doc || !win) {
            cleanup();
            resolve({
              passed: false,
              results: exercise.checks.map((c) => ({
                label: c.label,
                passed: false,
                explanation: c.explanation,
              })),
            });
            return;
          }
          const evalResult = evaluateExerciseDocument(doc, win, exercise);
          cleanup();
          resolve(evalResult);
        } catch {
          cleanup();
          resolve({
            passed: false,
            results: exercise.checks.map((c) => ({
              label: c.label,
              passed: false,
              explanation: c.explanation,
            })),
          });
        }
      }, 60);
    };

    document.body.appendChild(iframe);
    iframe.srcdoc = docHtml;
  });
}
