import test from 'node:test';
import assert from 'node:assert/strict';
import { expandEmmet } from './emmet';

test('expands simple classes and IDs', () => {
  const divContainer = expandEmmet('div.container');
  assert.equal(divContainer, '<div class="container"></div>');

  const divMain = expandEmmet('div#main');
  assert.equal(divMain, '<div id="main"></div>');

  const multipleClasses = expandEmmet('.btn.btn-primary');
  assert.equal(multipleClasses, '<div class="btn btn-primary"></div>');
});

test('expands multiplication: ul>li*3', () => {
  const result = expandEmmet('ul>li*3');
  assert.ok(result);
  const expected = `<ul>
  <li></li>
  <li></li>
  <li></li>
</ul>`;
  assert.equal(result, expected);
});

test('expands nested chain: nav>ul>li*2>a', () => {
  const result = expandEmmet('nav>ul>li*2>a');
  assert.ok(result);
  assert.ok(result.includes('<nav>'));
  assert.ok(result.includes('<ul>'));
  assert.ok(result.includes('<a href=""></a>'));
});

test('expands html:5 boilerplate', () => {
  const result = expandEmmet('html:5');
  assert.ok(result);
  assert.ok(result.includes('<!DOCTYPE html>'));
  assert.ok(result.includes('<title>Document</title>'));

  const resultBang = expandEmmet('!');
  assert.ok(resultBang);
  assert.ok(resultBang.includes('<!DOCTYPE html>'));
});
