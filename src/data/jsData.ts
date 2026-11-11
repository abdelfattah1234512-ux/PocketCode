import { CompletionItemData } from './htmlData';

export const JS_ITEMS: CompletionItemData[] = [
  // Keywords
  { label: 'const', type: 'keyword', popularity: 100, detail: 'Block-scoped immutable binding', snippet: 'const $1 = $2;' },
  { label: 'let', type: 'keyword', popularity: 98, detail: 'Block-scoped reassignable variable', snippet: 'let $1 = $2;' },
  { label: 'function', type: 'keyword', popularity: 96, detail: 'Function declaration', snippet: 'function $1($2) {\n  $0\n}' },
  { label: 'return', type: 'keyword', popularity: 95, detail: 'Specifies the value to return', snippet: 'return $0;' },
  { label: 'if', type: 'keyword', popularity: 94, detail: 'Conditional statement', snippet: 'if ($1) {\n  $0\n}' },
  { label: 'else', type: 'keyword', popularity: 93, detail: 'Alternative branch for if', snippet: 'else {\n  $0\n}' },
  { label: 'async', type: 'keyword', popularity: 92, detail: 'Defines asynchronous function', snippet: 'async ' },
  { label: 'await', type: 'keyword', popularity: 91, detail: 'Pauses until Promise resolves', snippet: 'await ' },
  { label: 'class', type: 'keyword', popularity: 90, detail: 'Declares an ES6 class', snippet: 'class $1 {\n  constructor($2) {\n    $0\n  }\n}' },
  { label: 'import', type: 'keyword', popularity: 89, detail: 'Imports module export', snippet: 'import { $1 } from \'$2\';' },
  { label: 'export', type: 'keyword', popularity: 88, detail: 'Exports function, var, or module', snippet: 'export default $0;' },
  { label: 'try', type: 'keyword', popularity: 87, detail: 'Encloses statement block to test', snippet: 'try {\n  $0\n} catch (error) {\n  console.error(error);\n}' },
  { label: 'catch', type: 'keyword', popularity: 86, detail: 'Catches exceptions thrown in try block', snippet: 'catch (error) {\n  $0\n}' },
  { label: 'for', type: 'keyword', popularity: 85, detail: 'Loops through items or count', snippet: 'for (let i = 0; i < $1.length; i++) {\n  $0\n}' },
  { label: 'while', type: 'keyword', popularity: 84, detail: 'Loops while condition is true', snippet: 'while ($1) {\n  $0\n}' },
  { label: 'switch', type: 'keyword', popularity: 83, detail: 'Evaluates an expression against cases', snippet: 'switch ($1) {\n  case $2:\n    $0\n    break;\n  default:\n    break;\n}' },
  { label: 'typeof', type: 'keyword', popularity: 82, detail: 'Returns string of data type', snippet: 'typeof $0' },
  { label: 'new', type: 'keyword', popularity: 81, detail: 'Instantiates a constructor or class', snippet: 'new $0()' },
  { label: 'this', type: 'keyword', popularity: 80, detail: 'Context reference of current object', snippet: 'this.$0' },
  { label: 'true', type: 'keyword', popularity: 79, detail: 'Boolean truthy literal', snippet: 'true' },
  { label: 'false', type: 'keyword', popularity: 78, detail: 'Boolean falsy literal', snippet: 'false' },
  { label: 'null', type: 'keyword', popularity: 77, detail: 'Intentional absence of object value', snippet: 'null' },
  { label: 'undefined', type: 'keyword', popularity: 76, detail: 'Unassigned variable value', snippet: 'undefined' },

  // Built-ins and Methods
  { label: 'console.log', type: 'method', popularity: 100, detail: 'Prints message to debugging console', snippet: 'console.log($0);' },
  { label: 'console.error', type: 'method', popularity: 90, detail: 'Outputs an error message to console', snippet: 'console.error($0);' },
  { label: 'console.warn', type: 'method', popularity: 85, detail: 'Outputs a warning message to console', snippet: 'console.warn($0);' },
  { label: 'console.table', type: 'method', popularity: 80, detail: 'Displays tabular data in console', snippet: 'console.table($0);' },

  { label: 'document.querySelector', type: 'method', popularity: 98, detail: 'Returns first element matching CSS selector', snippet: 'document.querySelector(\'$1\')' },
  { label: 'document.querySelectorAll', type: 'method', popularity: 95, detail: 'Returns NodeList of elements matching selector', snippet: 'document.querySelectorAll(\'$1\')' },
  { label: 'document.getElementById', type: 'method', popularity: 94, detail: 'Returns element with matching ID', snippet: 'document.getElementById(\'$1\')' },
  { label: 'document.createElement', type: 'method', popularity: 92, detail: 'Creates new HTML element', snippet: 'document.createElement(\'$1\')' },

  { label: 'addEventListener', type: 'method', popularity: 97, detail: 'Sets up a function called on specified event', snippet: 'addEventListener(\'$1\', (event) => {\n  $0\n});' },
  { label: 'removeEventListener', type: 'method', popularity: 80, detail: 'Removes previously registered event listener', snippet: 'removeEventListener(\'$1\', $2);' },

  { label: 'fetch', type: 'method', popularity: 96, detail: 'Starts process of fetching network resource', snippet: 'fetch(\'$1\')\n  .then(res => res.json())\n  .then(data => {\n    $0\n  });' },
  { label: 'JSON.stringify', type: 'method', popularity: 93, detail: 'Converts JavaScript value to JSON string', snippet: 'JSON.stringify($0)' },
  { label: 'JSON.parse', type: 'method', popularity: 92, detail: 'Parses a JSON string into an object', snippet: 'JSON.parse($0)' },

  { label: 'setTimeout', type: 'method', popularity: 91, detail: 'Executes function after delay in milliseconds', snippet: 'setTimeout(() => {\n  $0\n}, 1000);' },
  { label: 'setInterval', type: 'method', popularity: 88, detail: 'Repeatedly calls function with fixed delay', snippet: 'setInterval(() => {\n  $0\n}, 1000);' },
  { label: 'clearTimeout', type: 'method', popularity: 82, detail: 'Cancels a timeout previously established', snippet: 'clearTimeout($1);' },
  { label: 'clearInterval', type: 'method', popularity: 80, detail: 'Cancels timed repeating action', snippet: 'clearInterval($1);' },

  { label: 'Math.floor', type: 'method', popularity: 89, detail: 'Rounds down to nearest integer', snippet: 'Math.floor($0)' },
  { label: 'Math.random', type: 'method', popularity: 88, detail: 'Returns floating-point pseudo-random 0 to 1', snippet: 'Math.random()' },
  { label: 'Math.round', type: 'method', popularity: 85, detail: 'Rounds to nearest integer', snippet: 'Math.round($0)' },
  { label: 'Math.max', type: 'method', popularity: 84, detail: 'Returns largest of given numbers', snippet: 'Math.max($0)' },
  { label: 'Math.min', type: 'method', popularity: 83, detail: 'Returns lowest of given numbers', snippet: 'Math.min($0)' },

  { label: 'Array.isArray', type: 'method', popularity: 86, detail: 'Determines whether passed value is an Array', snippet: 'Array.isArray($0)' },
  { label: 'Array.from', type: 'method', popularity: 85, detail: 'Creates Array from iterable/array-like object', snippet: 'Array.from($0)' },
  { label: 'Object.keys', type: 'method', popularity: 88, detail: 'Returns array of object property names', snippet: 'Object.keys($0)' },
  { label: 'Object.values', type: 'method', popularity: 87, detail: 'Returns array of object values', snippet: 'Object.values($0)' },
  { label: 'Object.entries', type: 'method', popularity: 86, detail: 'Returns array of key-value pairs', snippet: 'Object.entries($0)' },

  { label: 'Promise.all', type: 'method', popularity: 86, detail: 'Fulfills when all promises resolve', snippet: 'Promise.all([$1])' },
  { label: 'localStorage.getItem', type: 'method', popularity: 87, detail: 'Retrieves item by key from local storage', snippet: 'localStorage.getItem(\'$1\')' },
  { label: 'localStorage.setItem', type: 'method', popularity: 87, detail: 'Stores key-value pair in local storage', snippet: 'localStorage.setItem(\'$1\', $2);' },
  { label: 'event.preventDefault', type: 'method', popularity: 88, detail: 'Cancels default action belonging to event', snippet: 'event.preventDefault();' },
  { label: 'event.stopPropagation', type: 'method', popularity: 82, detail: 'Prevents further propagation of event', snippet: 'event.stopPropagation();' }
];
