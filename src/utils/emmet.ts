/**
 * Emmet abbreviation parser and expander for HTML
 * Supports:
 * - tag names (div, span, p, etc.)
 * - classes: div.container, .btn.btn-primary
 * - ids: div#main, #app
 * - text content: h1{Hello World}
 * - multiplication: li*3, div.card*2
 * - child navigation: ul>li*3, nav>ul>li*4>a
 * - sibling navigation: h1+p
 * - standard snippets: html:5, !
 */

export interface EmmetNode {
  tag: string;
  id?: string;
  classes: string[];
  text?: string;
  count: number;
  children: EmmetNode[];
  attributes?: Record<string, string>;
}

const SELF_CLOSING_TAGS = new Set([
  'img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr'
]);

export function parseEmmet(abbr: string): EmmetNode[] {
  abbr = abbr.trim();
  if (!abbr) return [];

  // Special shortcuts
  if (abbr === '!' || abbr === 'html:5') {
    return [
      {
        tag: '!DOCTYPE',
        classes: [],
        count: 1,
        children: [],
      },
    ];
  }

  // Parse siblings separated by '+' at top level (respecting curly braces)
  const siblingParts = splitByTopLevel(abbr, '+');
  return siblingParts.map((part) => parseSingleChain(part));
}

function splitByTopLevel(str: string, delimiter: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depthBraces = 0;

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === '{') depthBraces++;
    else if (char === '}') depthBraces--;

    if (char === delimiter && depthBraces === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseSingleChain(abbr: string): EmmetNode {
  const childParts = splitByTopLevel(abbr, '>');
  if (childParts.length === 0) return { tag: 'div', classes: [], count: 1, children: [] };

  const root = parseSingleNode(childParts[0]);
  let current = root;

  for (let i = 1; i < childParts.length; i++) {
    const nextNode = parseSingleNode(childParts[i]);
    current.children.push(nextNode);
    current = nextNode;
  }

  return root;
}

function parseSingleNode(token: string): EmmetNode {
  let count = 1;
  const countMatch = token.match(/\*(\d+)$/);
  if (countMatch) {
    count = parseInt(countMatch[1], 10) || 1;
    token = token.slice(0, countMatch.index);
  }

  let text: string | undefined;
  const textMatch = token.match(/\{([^}]*)\}/);
  if (textMatch) {
    text = textMatch[1];
    token = token.replace(/\{[^}]*\}/, '');
  }

  let tag = 'div';
  let id: string | undefined;
  const classes: string[] = [];
  const attributes: Record<string, string> = {};

  // Custom attributes inside [attr="value" or attr=value]
  const attrMatch = token.match(/\[(.*?)\]/);
  if (attrMatch) {
    const attrContent = attrMatch[1];
    const attrPairs = attrContent.match(/([a-zA-Z0-9_\-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^ \]]+)))?/g) || [];
    for (const pair of attrPairs) {
      const eqIdx = pair.indexOf('=');
      if (eqIdx !== -1) {
        const key = pair.slice(0, eqIdx);
        let val = pair.slice(eqIdx + 1);
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        attributes[key] = val;
      } else {
        attributes[pair] = '';
      }
    }
    token = token.replace(/\[.*?\]/, '');
  }

  // Token remaining is like tag.class1.class2#id or .class or #id
  const mainRegex = /^([a-zA-Z0-9_\-]+)?((?:[.#][a-zA-Z0-9_\-]+)*)$/;
  const match = token.match(mainRegex);

  if (match) {
    if (match[1]) {
      tag = match[1];
    }
    const modifiers = match[2];
    if (modifiers) {
      const parts = modifiers.match(/([.#][a-zA-Z0-9_\-]+)/g) || [];
      for (const p of parts) {
        if (p.startsWith('#')) {
          id = p.slice(1);
        } else if (p.startsWith('.')) {
          classes.push(p.slice(1));
        }
      }
    }
  } else if (token) {
    tag = token;
  }

  return {
    tag,
    id,
    classes,
    text,
    count,
    children: [],
    attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
  };
}

export function renderEmmetNode(node: EmmetNode, indentLevel = 0, indentUnit = '  '): string {
  if (node.tag === '!DOCTYPE') {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Document</title>
</head>
<body>
  
</body>
</html>`;
  }

  const indent = indentUnit.repeat(indentLevel);
  const isSelfClosing = SELF_CLOSING_TAGS.has(node.tag.toLowerCase());

  let attrs = '';
  if (node.id) attrs += ` id="${node.id}"`;
  if (node.classes.length > 0) attrs += ` class="${node.classes.join(' ')}"`;
  if (node.attributes) {
    for (const [k, v] of Object.entries(node.attributes)) {
      attrs += ` ${k}="${v}"`;
    }
  }

  // Common default attributes for key tags
  if (node.tag === 'a' && !attrs.includes('href')) attrs = ` href=""${attrs}`;
  if (node.tag === 'img') {
    if (!attrs.includes('src')) attrs = ` src=""${attrs}`;
    if (!attrs.includes('alt')) attrs += ` alt=""`;
  }
  if (node.tag === 'link' && !attrs.includes('rel')) attrs = ` rel="stylesheet" href=""${attrs}`;
  if (node.tag === 'input' && !attrs.includes('type')) attrs = ` type="text"${attrs}`;

  let out = '';
  for (let c = 0; c < node.count; c++) {
    if (c > 0) out += '\n';

    if (isSelfClosing) {
      out += `${indent}<${node.tag}${attrs}>`;
    } else if (node.children.length === 0) {
      const textVal = node.text !== undefined ? node.text : '';
      out += `${indent}<${node.tag}${attrs}>${textVal}</${node.tag}>`;
    } else {
      out += `${indent}<${node.tag}${attrs}>\n`;
      const childrenRendered = node.children
        .map((child) => renderEmmetNode(child, indentLevel + 1, indentUnit))
        .join('\n');
      out += `${childrenRendered}\n`;
      out += `${indent}</${node.tag}>`;
    }
  }

  return out;
}

export function expandEmmet(abbr: string, indentUnit = '  '): string | null {
  const trimmed = abbr.trim();
  if (!trimmed) return null;

  // Validate if looks like emmet
  const isCandidate =
    trimmed === '!' ||
    trimmed === 'html:5' ||
    trimmed.includes('>') ||
    trimmed.includes('*') ||
    trimmed.includes('+') ||
    /^[a-zA-Z0-9_\-]+[.#]/.test(trimmed) ||
    /^[.#][a-zA-Z0-9_\-]+/.test(trimmed);

  if (!isCandidate) return null;

  try {
    const nodes = parseEmmet(trimmed);
    if (nodes.length === 0) return null;
    return nodes.map((n) => renderEmmetNode(n, 0, indentUnit)).join('\n');
  } catch {
    return null;
  }
}
