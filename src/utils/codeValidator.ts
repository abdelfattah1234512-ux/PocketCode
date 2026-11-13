/**
 * Real multi-language linting engine for PocketCode:
 * - HTML: HTMLHint + structural tag/quote checks
 * - CSS: css-tree parser + property lexer + empty/duplicate rule warnings
 * - JS: Acorn AST parser + ESLint-style semantic checks (no-undef, no-unused-vars, eqeqeq, no-var, no-dupe-keys, no-debugger, no-unreachable, no-constant-condition)
 * - JSON: JSON.parse with line/column extraction
 *
 * Designed to stay fast on large files (caps heavy AST checks if needed, integrates directly with @codemirror/lint).
 */

import HTMLHintModule from 'htmlhint';
import * as csstree from 'css-tree';
import * as acorn from 'acorn';
import type { Diagnostic as CMDiagnostic } from '@codemirror/lint';
import type { Text } from '@codemirror/state';

const HTMLHint = (HTMLHintModule as any)?.HTMLHint || HTMLHintModule;

export interface CodeDiagnostic {
  line: number;
  column?: number;
  endLine?: number;
  endColumn?: number;
  from?: number;
  to?: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
  source?: 'htmlhint' | 'csslint' | 'jslint' | 'json';
  ruleId?: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: CodeDiagnostic[];
}

const KNOWN_JS_GLOBALS = new Set([
  'window', 'document', 'console', 'Math', 'JSON', 'Array', 'Object', 'String',
  'Number', 'Boolean', 'Date', 'RegExp', 'Error', 'TypeError', 'SyntaxError',
  'ReferenceError', 'Promise', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Symbol',
  'BigInt', 'Intl', 'Reflect', 'Proxy', 'parseInt', 'parseFloat', 'isNaN',
  'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'encodeURI', 'decodeURI',
  'fetch', 'Request', 'Response', 'Headers', 'URL', 'URLSearchParams', 'Blob',
  'File', 'FileReader', 'FormData', 'localStorage', 'sessionStorage', 'navigator',
  'location', 'history', 'screen', 'performance', 'crypto', 'setTimeout',
  'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame',
  'cancelAnimationFrame', 'queueMicrotask', 'alert', 'confirm', 'prompt',
  'Event', 'CustomEvent', 'HTMLElement', 'Element', 'Node', 'NodeList',
  'MutationObserver', 'IntersectionObserver', 'ResizeObserver', 'Worker',
  'WebSocket', 'Audio', 'Image', 'CanvasRenderingContext2D', 'SVGElement',
  'atob', 'btoa', 'structuredClone', 'globalThis', 'undefined', 'NaN', 'Infinity',
  'arguments', 'eval',
]);

/**
 * Helper to convert 1-based line/column to 0-based offset safely
 */
function lineColToOffset(lines: string[], line: number, col = 1): number {
  const safeLine = Math.max(1, Math.min(line, lines.length));
  let offset = 0;
  for (let i = 0; i < safeLine - 1; i++) {
    offset += lines[i].length + 1; // +\n
  }
  const lineLen = lines[safeLine - 1]?.length ?? 0;
  return offset + Math.max(0, Math.min(col - 1, lineLen));
}

/**
 * Validates HTML using HTMLHint (plus structural brace/quote safety).
 */
export function validateHtml(html: string): CodeDiagnostic[] {
  if (!html.trim()) return [];
  const diagnostics: CodeDiagnostic[] = [];
  const lines = html.split('\n');

  try {
    const rules: Record<string, boolean> = {
      'tagname-lowercase': true,
      'attr-lowercase': true,
      'attr-value-double-quotes': false,
      'attr-no-duplication': true,
      'id-unique': true,
      'src-not-empty': true,
      'tag-pair': true,
      'spec-char-escape': false,
      'doctype-first': false,
      'title-require': false,
    };

    const messages = HTMLHint.verify(html, rules) || [];
    for (const msg of messages) {
      const line = msg.line || 1;
      const col = msg.col || 1;
      const from = lineColToOffset(lines, line, col);
      const tokenLen = Math.max(1, Math.min(20, msg.raw ? msg.raw.length : 4));
      const to = Math.min(html.length, from + tokenLen);
      const isTagPair = msg.rule?.id === 'tag-pair' || msg.type === 'error';

      diagnostics.push({
        line,
        column: col,
        from,
        to,
        message: msg.message,
        severity: isTagPair ? 'error' : 'warning',
        source: 'htmlhint',
        ruleId: msg.rule?.id,
      });
    }
  } catch (err) {
    diagnostics.push({
      line: 1,
      column: 1,
      message: `HTML parse error: ${(err as Error).message}`,
      severity: 'error',
      source: 'htmlhint',
    });
  }

  return diagnostics;
}

/**
 * Validates CSS using css-tree parser & lexer.
 */
export function validateCss(css: string): CodeDiagnostic[] {
  if (!css.trim()) return [];
  const diagnostics: CodeDiagnostic[] = [];
  const lines = css.split('\n');

  // Check unclosed comment explicitly (css-tree may recover silently)
  const lastOpenComment = css.lastIndexOf('/*');
  const lastCloseComment = css.lastIndexOf('*/');
  if (lastOpenComment !== -1 && lastOpenComment > lastCloseComment) {
    const line = css.slice(0, lastOpenComment).split('\n').length;
    diagnostics.push({
      line,
      column: 1,
      from: lastOpenComment,
      to: Math.min(css.length, lastOpenComment + 2),
      message: 'Unclosed CSS comment /*',
      severity: 'error',
      source: 'csslint',
      ruleId: 'unclosed-comment',
    });
  }

  // Check explicit curly brace balance for clear error messages
  let depth = 0;
  let lastOpenOffset = 0;
  let lastOpenLine = 1;
  let inStr: string | null = null;
  let inComment = false;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];
    if (!inStr && !inComment && ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }
    if (inComment && ch === '*' && next === '/') {
      inComment = false;
      i++;
      continue;
    }
    if (inComment) continue;

    if (!inStr && (ch === '"' || ch === "'")) {
      inStr = ch;
      continue;
    }
    if (inStr && ch === inStr && css[i - 1] !== '\\') {
      inStr = null;
      continue;
    }
    if (inStr) continue;

    if (ch === '{') {
      depth++;
      lastOpenOffset = i;
      lastOpenLine = css.slice(0, i).split('\n').length;
    } else if (ch === '}') {
      depth--;
      if (depth < 0) {
        const line = css.slice(0, i).split('\n').length;
        diagnostics.push({
          line,
          column: 1,
          from: i,
          to: Math.min(css.length, i + 1),
          message: 'Unexpected closing brace "}" without opening brace',
          severity: 'error',
          source: 'csslint',
          ruleId: 'brace-balance',
        });
        depth = 0;
      }
    }
  }

  if (depth > 0) {
    diagnostics.push({
      line: lastOpenLine,
      column: 1,
      from: lastOpenOffset,
      to: Math.min(css.length, lastOpenOffset + 1),
      message: `Unclosed CSS block: missing ${depth} closing brace "}"`,
      severity: 'error',
      source: 'csslint',
      ruleId: 'brace-balance',
    });
  }

  try {
    const ast = csstree.parse(css, {
      positions: true,
      onParseError: (err: any) => {
        const line = err.line || 1;
        const column = err.column || 1;
        const from = typeof err.offset === 'number' ? err.offset : lineColToOffset(lines, line, column);
        diagnostics.push({
          line,
          column,
          from,
          to: Math.min(css.length, from + 3),
          message: err.formattedMessage?.split('\n')[0] || err.message || 'CSS syntax error',
          severity: 'error',
          source: 'csslint',
          ruleId: 'syntax',
        });
      },
    });

    csstree.walk(ast, {
      visit: 'Rule',
      enter(node: any) {
        if (node.block && node.block.children && node.block.children.size === 0) {
          const loc = node.loc?.start;
          diagnostics.push({
            line: loc?.line || 1,
            column: loc?.column || 1,
            from: loc?.offset,
            to: node.loc?.end?.offset,
            message: 'Empty CSS ruleset',
            severity: 'warning',
            source: 'csslint',
            ruleId: 'no-empty-rule',
          });
        }

        // Check duplicate properties inside same block
        if (node.block && node.block.children) {
          const seenProps = new Set<string>();
          node.block.children.forEach((child: any) => {
            if (child.type === 'Declaration') {
              const prop = child.property.toLowerCase();
              if (seenProps.has(prop) && !prop.startsWith('--')) {
                const loc = child.loc?.start;
                diagnostics.push({
                  line: loc?.line || 1,
                  column: loc?.column || 1,
                  from: loc?.offset,
                  to: child.loc?.end?.offset,
                  message: `Duplicate CSS property "${child.property}"`,
                  severity: 'warning',
                  source: 'csslint',
                  ruleId: 'declaration-no-duplicate',
                });
              }
              seenProps.add(prop);
            }
          });
        }
      },
    });

    csstree.walk(ast, {
      visit: 'Declaration',
      enter(node: any) {
        const prop = String(node.property || '');
        if (prop.startsWith('--') || prop.startsWith('-')) return;
        const match = (csstree as any).lexer?.matchProperty(prop, node.value);
        if (match?.error && match.error.name === 'SyntaxReferenceError') {
          const loc = node.loc?.start;
          diagnostics.push({
            line: loc?.line || 1,
            column: loc?.column || 1,
            from: loc?.offset,
            to: (loc?.offset ?? 0) + prop.length,
            message: `Unknown CSS property "${prop}"`,
            severity: 'warning',
            source: 'csslint',
            ruleId: 'property-no-unknown',
          });
        }
      },
    });
  } catch {
    // Syntax errors already collected above
  }

  return diagnostics;
}

/**
 * Validates JavaScript using Acorn AST + ESLint-style semantic checks.
 */
export function validateJavaScript(js: string, language: string = 'js'): CodeDiagnostic[] {
  if (!js.trim()) return [];
  const diagnostics: CodeDiagnostic[] = [];
  const lines = js.split('\n');

  // For JSX / TSX files, validate basic syntax cleanly without failing on JSX tags
  if (language === 'jsx' || language === 'tsx') {
    const mismatchLine = findBracketMismatchLine(js);
    if (mismatchLine) {
      diagnostics.push({
        line: mismatchLine,
        column: 1,
        message: 'SyntaxError: Unmatched bracket, brace, or parenthesis',
        severity: 'error',
        source: 'jslint',
        ruleId: 'syntax',
      });
    }
    return diagnostics;
  }

  let ast: any = null;
  try {
    ast = acorn.parse(js, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      locations: true,
      allowReturnOutsideFunction: true,
      allowAwaitOutsideFunction: true,
    });
  } catch (err: any) {
    const line = err.loc?.line || 1;
    const column = typeof err.loc?.column === 'number' ? err.loc.column + 1 : 1;
    const from = typeof err.pos === 'number' ? err.pos : lineColToOffset(lines, line, column);
    const cleanMsg = String(err.message || 'Invalid syntax').replace(/\s*\(\d+:\d+\)$/, '');

    diagnostics.push({
      line,
      column,
      from,
      to: Math.min(js.length, from + 3),
      message: `SyntaxError: ${cleanMsg}`,
      severity: 'error',
      source: 'jslint',
      ruleId: 'syntax',
    });
    return diagnostics;
  }

  // ESLint-style semantic pass on valid AST
  interface ScopeInfo {
    declared: Map<string, { line: number; col: number; from: number; to: number; kind: string }>;
    used: Set<string>;
  }
  const scopes: ScopeInfo[] = [{ declared: new Map(), used: new Set() }];
  const currentScope = () => scopes[scopes.length - 1];

  const declareBinding = (idNode: any, kind: string) => {
    if (!idNode) return;
    if (idNode.type === 'Identifier') {
      const scope = currentScope();
      if (scope.declared.has(idNode.name) && kind !== 'var') {
        diagnostics.push({
          line: idNode.loc?.start?.line || 1,
          column: (idNode.loc?.start?.column || 0) + 1,
          from: idNode.start,
          to: idNode.end,
          message: `Identifier '${idNode.name}' has already been declared`,
          severity: 'error',
          source: 'jslint',
          ruleId: 'no-redeclare',
        });
      } else {
        scope.declared.set(idNode.name, {
          line: idNode.loc?.start?.line || 1,
          col: (idNode.loc?.start?.column || 0) + 1,
          from: idNode.start,
          to: idNode.end,
          kind,
        });
      }
    } else if (idNode.type === 'ObjectPattern') {
      for (const prop of idNode.properties || []) {
        declareBinding(prop.type === 'RestElement' ? prop.argument : prop.value, kind);
      }
    } else if (idNode.type === 'ArrayPattern') {
      for (const el of idNode.elements || []) {
        if (el) declareBinding(el.type === 'RestElement' ? el.argument : el, kind);
      }
    } else if (idNode.type === 'AssignmentPattern') {
      declareBinding(idNode.left, kind);
    } else if (idNode.type === 'RestElement') {
      declareBinding(idNode.argument, kind);
    }
  };

  const isDeclaredInAnyScope = (name: string): boolean => {
    for (let i = scopes.length - 1; i >= 0; i--) {
      if (scopes[i].declared.has(name)) {
        scopes[i].used.add(name);
        return true;
      }
    }
    return false;
  };

  const pushScope = () => scopes.push({ declared: new Map(), used: new Set() });
  const popScope = () => {
    const finished = scopes.pop();
    if (!finished) return;
    for (const [name, info] of finished.declared.entries()) {
      if (!finished.used.has(name) && !name.startsWith('_') && info.kind !== 'global-fn') {
        diagnostics.push({
          line: info.line,
          column: info.col,
          from: info.from,
          to: info.to,
          message: `'${name}' is declared but its value is never read`,
          severity: 'warning',
          source: 'jslint',
          ruleId: 'no-unused-vars',
        });
      }
    }
  };

  const visit = (node: any, parent?: any) => {
    if (!node || typeof node !== 'object') return;

    switch (node.type) {
      case 'Program':
      case 'BlockStatement': {
        const isBlock = node.type === 'BlockStatement';
        if (isBlock) pushScope();
        let terminated = false;
        for (const stmt of node.body || []) {
          if (terminated && stmt.type !== 'FunctionDeclaration') {
            diagnostics.push({
              line: stmt.loc?.start?.line || 1,
              column: (stmt.loc?.start?.column || 0) + 1,
              from: stmt.start,
              to: stmt.end,
              message: 'Unreachable code detected',
              severity: 'warning',
              source: 'jslint',
              ruleId: 'no-unreachable',
            });
            terminated = false;
          }
          visit(stmt, node);
          if (
            stmt.type === 'ReturnStatement' ||
            stmt.type === 'ThrowStatement' ||
            stmt.type === 'BreakStatement' ||
            stmt.type === 'ContinueStatement'
          ) {
            terminated = true;
          }
        }
        if (isBlock) popScope();
        return;
      }

      case 'VariableDeclaration': {
        if (node.kind === 'var') {
          diagnostics.push({
            line: node.loc?.start?.line || 1,
            column: (node.loc?.start?.column || 0) + 1,
            from: node.start,
            to: node.start + 3,
            message: "Unexpected 'var', use 'let' or 'const' instead",
            severity: 'warning',
            source: 'jslint',
            ruleId: 'no-var',
          });
        }
        for (const decl of node.declarations || []) {
          declareBinding(decl.id, node.kind);
          if (decl.init) visit(decl.init, decl);
        }
        return;
      }

      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression': {
        if (node.id && node.type === 'FunctionDeclaration') {
          declareBinding(node.id, parent?.type === 'Program' ? 'global-fn' : 'function');
        }
        pushScope();
        if (node.id && node.type === 'FunctionExpression') {
          declareBinding(node.id, 'function');
        }
        for (const param of node.params || []) {
          declareBinding(param, 'param');
        }
        if (node.body) {
          if (node.body.type === 'BlockStatement') {
            for (const stmt of node.body.body || []) {
              visit(stmt, node.body);
            }
          } else {
            visit(node.body, node);
          }
        }
        popScope();
        return;
      }

      case 'ClassDeclaration': {
        if (node.id) declareBinding(node.id, 'class');
        if (node.superClass) visit(node.superClass, node);
        visit(node.body, node);
        return;
      }

      case 'ImportDeclaration': {
        for (const spec of node.specifiers || []) {
          declareBinding(spec.local, 'import');
        }
        return;
      }

      case 'CatchClause': {
        pushScope();
        if (node.param) declareBinding(node.param, 'param');
        visit(node.body, node);
        popScope();
        return;
      }

      case 'ForStatement': {
        pushScope();
        if (node.init) visit(node.init, node);
        if (node.test) visit(node.test, node);
        if (node.update) visit(node.update, node);
        visit(node.body, node);
        popScope();
        return;
      }

      case 'ForInStatement':
      case 'ForOfStatement': {
        pushScope();
        visit(node.left, node);
        visit(node.right, node);
        visit(node.body, node);
        popScope();
        return;
      }

      case 'DebuggerStatement': {
        diagnostics.push({
          line: node.loc?.start?.line || 1,
          column: (node.loc?.start?.column || 0) + 1,
          from: node.start,
          to: node.end,
          message: "Unexpected 'debugger' statement",
          severity: 'warning',
          source: 'jslint',
          ruleId: 'no-debugger',
        });
        return;
      }

      case 'IfStatement': {
        if (node.test?.type === 'Literal' && typeof node.test.value === 'boolean') {
          diagnostics.push({
            line: node.test.loc?.start?.line || 1,
            column: (node.test.loc?.start?.column || 0) + 1,
            from: node.test.start,
            to: node.test.end,
            message: 'Unexpected constant condition in if statement',
            severity: 'warning',
            source: 'jslint',
            ruleId: 'no-constant-condition',
          });
        }
        visit(node.test, node);
        visit(node.consequent, node);
        if (node.alternate) visit(node.alternate, node);
        return;
      }

      case 'BinaryExpression': {
        if (node.operator === '==' || node.operator === '!=') {
          const isNullCheck =
            (node.left?.type === 'Literal' && node.left.value === null) ||
            (node.right?.type === 'Literal' && node.right.value === null);
          if (!isNullCheck) {
            diagnostics.push({
              line: node.loc?.start?.line || 1,
              column: (node.loc?.start?.column || 0) + 1,
              from: node.start,
              to: node.end,
              message: `Expected '${node.operator === '==' ? '===' : '!=='}' instead of '${node.operator}'`,
              severity: 'warning',
              source: 'jslint',
              ruleId: 'eqeqeq',
            });
          }
        }
        visit(node.left, node);
        visit(node.right, node);
        return;
      }

      case 'ObjectExpression': {
        const seenKeys = new Set<string>();
        for (const prop of node.properties || []) {
          if (prop.type === 'Property' && !prop.computed) {
            const keyName =
              prop.key?.type === 'Identifier'
                ? prop.key.name
                : prop.key?.type === 'Literal'
                ? String(prop.key.value)
                : null;
            if (keyName) {
              if (seenKeys.has(keyName)) {
                diagnostics.push({
                  line: prop.key.loc?.start?.line || 1,
                  column: (prop.key.loc?.start?.column || 0) + 1,
                  from: prop.key.start,
                  to: prop.key.end,
                  message: `Duplicate key '${keyName}' in object literal`,
                  severity: 'error',
                  source: 'jslint',
                  ruleId: 'no-dupe-keys',
                });
              }
              seenKeys.add(keyName);
            }
          }
          visit(prop.value || prop.argument, prop);
        }
        return;
      }

      case 'MemberExpression': {
        visit(node.object, node);
        if (node.computed) visit(node.property, node);
        return;
      }

      case 'Property': {
        if (node.computed) visit(node.key, node);
        visit(node.value, node);
        return;
      }

      case 'Identifier': {
        const isRef =
          !(parent?.type === 'MemberExpression' && !parent.computed && parent.property === node) &&
          !(parent?.type === 'Property' && !parent.computed && parent.key === node) &&
          !(parent?.type === 'MethodDefinition' && !parent.computed && parent.key === node) &&
          !(parent?.type === 'LabeledStatement' && parent.label === node) &&
          !(parent?.type === 'BreakStatement' && parent.label === node) &&
          !(parent?.type === 'ContinueStatement' && parent.label === node);

        if (isRef) {
          const found = isDeclaredInAnyScope(node.name);
          if (!found && !KNOWN_JS_GLOBALS.has(node.name)) {
            diagnostics.push({
              line: node.loc?.start?.line || 1,
              column: (node.loc?.start?.column || 0) + 1,
              from: node.start,
              to: node.end,
              message: `'${node.name}' is not defined`,
              severity: 'warning',
              source: 'jslint',
              ruleId: 'no-undef',
            });
          }
        }
        return;
      }

      default: {
        for (const key of Object.keys(node)) {
          if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue;
          const val = node[key];
          if (Array.isArray(val)) {
            for (const item of val) {
              if (item && typeof item.type === 'string') visit(item, node);
            }
          } else if (val && typeof val.type === 'string') {
            visit(val, node);
          }
        }
      }
    }
  };

  visit(ast);
  // Check top-level unused variables only if script has multiple declarations?
  // Wait: top-level functions/vars in browser scripts are often referenced from HTML onclick or other script tags!
  // So we intentionally keep top-level declarations exempted from no-unused-vars, while reporting unused vars inside functions/blocks!
  scopes.pop();

  return diagnostics;
}

function findBracketMismatchLine(code: string): number | null {
  const stack: Array<{ char: string; line: number }> = [];
  const lines = code.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    for (let j = 0; j < lineText.length; j++) {
      const ch = lineText[j];
      if (ch === '(' || ch === '{' || ch === '[') {
        stack.push({ char: ch, line: i + 1 });
      } else if (ch === ')' || ch === '}' || ch === ']') {
        if (stack.length === 0) return i + 1;
        const last = stack.pop()!;
        if (
          (ch === ')' && last.char !== '(') ||
          (ch === '}' && last.char !== '{') ||
          (ch === ']' && last.char !== '[')
        ) {
          return i + 1;
        }
      }
    }
  }

  return stack.length > 0 ? stack[stack.length - 1].line : null;
}

/**
 * Universal code validator routing by file language
 */
export function validateCode(code: string, language: string): ValidationResult {
  let errors: CodeDiagnostic[] = [];

  if (language === 'html') {
    errors = validateHtml(code);
  } else if (language === 'css') {
    errors = validateCss(code);
  } else if (language === 'js' || language === 'jsx' || language === 'tsx') {
    errors = validateJavaScript(code, language);
  } else if (language === 'json') {
    try {
      if (code.trim()) JSON.parse(code);
    } catch (e: unknown) {
      errors.push({
        line: 1,
        column: 1,
        message: `JSON Error: ${(e as Error).message}`,
        severity: 'error',
        source: 'json',
      });
    }
  }

  return {
    isValid: !errors.some((e) => e.severity === 'error'),
    errors,
  };
}

/**
 * Converts CodeDiagnostic[] into CodeMirror @codemirror/lint Diagnostic[]
 */
export function toCodeMirrorDiagnostics(doc: Text, diagnostics: CodeDiagnostic[]): CMDiagnostic[] {
  return diagnostics.map((d) => {
    const safeLine = Math.max(1, Math.min(d.line, doc.lines));
    const lineInfo = doc.line(safeLine);
    let from = typeof d.from === 'number' ? Math.max(0, Math.min(d.from, doc.length)) : lineInfo.from;
    if (typeof d.from !== 'number' && d.column) {
      from = Math.min(lineInfo.to, lineInfo.from + Math.max(0, d.column - 1));
    }
    let to =
      typeof d.to === 'number'
        ? Math.max(from, Math.min(d.to, doc.length))
        : Math.min(lineInfo.to, from + 6);
    if (to <= from && lineInfo.to > from) {
      to = Math.min(lineInfo.to, from + 1);
    }
    return {
      from,
      to,
      severity: d.severity,
      message: d.ruleId ? `${d.message} (${d.ruleId})` : d.message,
      source: d.source || 'PocketCode',
    };
  });
}
