export interface CodeDiagnostic {
  line: number;
  column?: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  isValid: boolean;
  errors: CodeDiagnostic[];
}

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr'
]);

/**
 * Validates HTML code for syntax and structural errors
 */
export function validateHtml(html: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = [];
  const lines = html.split('\n');

  // Check unclosed comments
  const openCommentIdx = html.indexOf('<!--');
  if (openCommentIdx !== -1) {
    let commentDepth = 0;
    const commentRegex = /<!--|-->/g;
    let match: RegExpExecArray | null;
    let lastOpenLine = 1;

    while ((match = commentRegex.exec(html)) !== null) {
      if (match[0] === '<!--') {
        commentDepth++;
        lastOpenLine = html.slice(0, match.index).split('\n').length;
      } else if (match[0] === '-->') {
        commentDepth = Math.max(0, commentDepth - 1);
      }
    }
    if (commentDepth > 0) {
      diagnostics.push({
        line: lastOpenLine,
        message: 'Unclosed HTML comment <!--',
        severity: 'error',
      });
    }
  }

  // Parse HTML tags
  const tagStack: Array<{ tag: string; line: number }> = [];
  const tagRegex = /<\/?([a-zA-Z0-9\-]+)(?:\s+[^>]*)?\/?>/g;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(html)) !== null) {
    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    const tagLine = html.slice(0, match.index).split('\n').length;

    // Check unclosed attribute quotes inside the tag
    const openQuoteCount = (fullTag.match(/"/g) || []).length;
    const openSingleQuoteCount = (fullTag.match(/'/g) || []).length;
    if (openQuoteCount % 2 !== 0 || openSingleQuoteCount % 2 !== 0) {
      diagnostics.push({
        line: tagLine,
        message: `Tag <${tagName}> contains unclosed attribute quotation marks`,
        severity: 'error',
      });
    }

    if (fullTag.endsWith('/>') || VOID_ELEMENTS.has(tagName) || tagName.startsWith('!')) {
      continue;
    }

    if (fullTag.startsWith('</')) {
      // Closing tag
      if (tagStack.length === 0) {
        diagnostics.push({
          line: tagLine,
          message: `Unexpected closing tag </${tagName}> without matching opening tag`,
          severity: 'error',
        });
      } else {
        const last = tagStack[tagStack.length - 1];
        if (last.tag === tagName) {
          tagStack.pop();
        } else {
          // Check if it's closing an ancestor tag
          const foundIdx = tagStack.map((t) => t.tag).lastIndexOf(tagName);
          if (foundIdx !== -1) {
            // Some tags in between were not closed
            const unclosed = tagStack.slice(foundIdx + 1);
            for (const unc of unclosed) {
              diagnostics.push({
                line: unc.line,
                message: `Unclosed tag <${unc.tag}> before closing </${tagName}> at line ${tagLine}`,
                severity: 'error',
              });
            }
            tagStack.splice(foundIdx);
          } else {
            diagnostics.push({
              line: tagLine,
              message: `Mismatched closing tag </${tagName}> (expected closing </${last.tag}> opened at line ${last.line})`,
              severity: 'error',
            });
          }
        }
      }
    } else {
      // Opening tag
      tagStack.push({ tag: tagName, line: tagLine });
    }
  }

  // Any remaining unclosed tags
  for (const unc of tagStack) {
    // Only report non-root elements as errors (html/head/body at bottom are less critical if snippet)
    diagnostics.push({
      line: unc.line,
      message: `Unclosed tag <${unc.tag}> opened at line ${unc.line}`,
      severity: 'error',
    });
  }

  return diagnostics;
}

/**
 * Validates JavaScript code for syntax errors
 */
export function validateJavaScript(js: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = [];
  if (!js.trim()) return diagnostics;

  try {
    // new Function only parses syntax without executing
    // wrap in async to allow top-level await in modern JS code
    new Function(`return (async () => {\n${js}\n})`);
  } catch (err: unknown) {
    const error = err as Error;
    let line = 1;
    const errorName = error.name || 'SyntaxError';
    const message = `${errorName}: ${error.message || 'Invalid syntax'}`;

    // Try extracting line number from error stack or message
    const lineMatch = error.stack?.match(/<anonymous>:(\d+):(\d+)/) ||
      error.message.match(/line (\d+)/i) ||
      error.message.match(/:(\d+):(\d+)/);

    if (lineMatch) {
      const parsedLine = parseInt(lineMatch[1], 10);
      // Offset by 1 because of our wrapper return (async () => {
      line = Math.max(1, parsedLine - 1);
    } else {
      // Fallback: search for common syntax issues like mismatched brackets
      line = findBracketMismatchLine(js) || 1;
    }

    diagnostics.push({
      line,
      message,
      severity: 'error',
    });
  }

  return diagnostics;
}

/**
 * Validates CSS code for brace balance and syntax issues
 */
export function validateCss(css: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = [];
  const lines = css.split('\n');

  // Check unclosed comments
  let inComment = false;
  let commentStartLine = 1;

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    if (!inComment && lineText.includes('/*')) {
      inComment = true;
      commentStartLine = i + 1;
    }
    if (inComment && lineText.includes('*/')) {
      inComment = false;
    }
  }

  if (inComment) {
    diagnostics.push({
      line: commentStartLine,
      message: 'Unclosed CSS comment /*',
      severity: 'error',
    });
  }

  // Check curly brace balance
  let braceDepth = 0;
  let lastOpenLine = 1;

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    for (let c = 0; c < lineText.length; c++) {
      const ch = lineText[c];
      if (ch === '{') {
        braceDepth++;
        lastOpenLine = i + 1;
      } else if (ch === '}') {
        braceDepth--;
        if (braceDepth < 0) {
          diagnostics.push({
            line: i + 1,
            message: 'Unexpected closing brace "}" without opening brace',
            severity: 'error',
          });
          braceDepth = 0;
        }
      }
    }
  }

  if (braceDepth > 0) {
    diagnostics.push({
      line: lastOpenLine,
      message: `Unclosed CSS block: missing ${braceDepth} closing brace "}"`,
      severity: 'error',
    });
  }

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
  } else if (language === 'js') {
    errors = validateJavaScript(code);
  } else if (language === 'json') {
    try {
      if (code.trim()) JSON.parse(code);
    } catch (e: unknown) {
      errors.push({
        line: 1,
        message: `JSON Error: ${(e as Error).message}`,
        severity: 'error',
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}
