/**
 * Lazy-loaded Prettier standalone formatter for HTML, CSS, JS, JSX, TSX, and JSON.
 * Keeps main bundle light by dynamically importing Prettier and parser plugins on demand.
 */

import { LanguageMode } from '../types/editor';

export async function formatCodeWithPrettier(
  code: string,
  language: LanguageMode,
  tabWidth = 2
): Promise<string> {
  const prettier = await import('prettier/standalone');
  const formatFn = prettier.format || (prettier as any).default?.format;

  let parser: string;
  const plugins: any[] = [];

  switch (language) {
    case 'html': {
      const htmlPlugin = await import('prettier/plugins/html');
      plugins.push(htmlPlugin.default || htmlPlugin);
      parser = 'html';
      break;
    }
    case 'css': {
      const cssPlugin = await import('prettier/plugins/postcss');
      plugins.push(cssPlugin.default || cssPlugin);
      parser = 'css';
      break;
    }
    case 'json': {
      const babelPlugin = await import('prettier/plugins/babel');
      const estreePlugin = await import('prettier/plugins/estree');
      plugins.push(babelPlugin.default || babelPlugin, estreePlugin.default || estreePlugin);
      parser = 'json';
      break;
    }
    case 'tsx': {
      const tsPlugin = await import('prettier/plugins/typescript');
      const estreePlugin = await import('prettier/plugins/estree');
      plugins.push(tsPlugin.default || tsPlugin, estreePlugin.default || estreePlugin);
      parser = 'typescript';
      break;
    }
    case 'jsx':
    case 'js':
    default: {
      const babelPlugin = await import('prettier/plugins/babel');
      const estreePlugin = await import('prettier/plugins/estree');
      plugins.push(babelPlugin.default || babelPlugin, estreePlugin.default || estreePlugin);
      parser = 'babel';
      break;
    }
  }

  return formatFn(code, {
    parser,
    plugins,
    tabWidth,
    useTabs: false,
    semi: true,
    singleQuote: true,
    printWidth: 90,
  });
}
