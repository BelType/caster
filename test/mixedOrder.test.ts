/** Words beside blocks in one box are read, and written, where they stand (*the anonymous block*, DESIGN.md S64): CSS wraps each run of them in a box of its own. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMALL_PAGE, cutAndPrint, wordsOf } from './cut.ts';
import { structureOf, treeWords } from './structureOf.ts';

const CASES: [name: string, body: string, words: string, tree?: RegExp][] = [
  ['a <div>', '<div>one<p>two</p>three<p>four</p>five</div>', 'one two three four five', /Div\[P,P,P,P,P\]/],
  ['a <div> that begins with a block', '<div><p>one</p>two<p>three</p>four</div>', 'one two three four', /Div\[P,P,P,P\]/],
  ['an open <details>', '<details open><summary>one</summary><p>two</p>three</details>', 'one two three'],
  ['words with an inline element', '<div><p>one</p>two <em>three</em> four<p>five</p><b>six</b> seven</div>', 'one two three four five six seven'],
  ['a list item around a list', '<ul style="list-style: none"><li>one<ul style="list-style: none"><li>two</li></ul>three</li><li>four</li></ul>', 'one two three four'],
  ['a table cell', '<table><tbody><tr><td>one<p>two</p>three</td><td>four</td></tr></tbody></table>', 'one two three four'],
  ['a <div> in a list item', '<ul style="list-style: none"><li><div>one<p>two</p>three</div></li></ul>', 'one two three'],
  ['two boxes deep', '<div>one<div>two<p>three</p>four</div>five</div>', 'one two three four five', /Div\[P,Div\[P,P,P\],P\]/],
  ['a table between', '<div>one<table><tbody><tr><td>two</td></tr></tbody></table>three</div>', 'one two three'],
  ['a link after a block', '<div><p>one</p><a href="https://example.org/">two</a> three</div>', 'one two three'],
  ['a faded block between', '<div>one<p style="opacity: .5">two</p>three</div>', 'one two three'],
];
for (const [name, body, words, tree] of CASES) test(`words beside blocks are read in their place: ${name}`, async () => {
  const printed = await cutAndPrint(body, SMALL_PAGE);
  assert.equal((await treeWords(printed)).join(' '), words, 'in the structure tree');
  if (name !== 'a faded block between') assert.equal(wordsOf(printed).join(' '), words, 'in the page, as a reader copies it');
  if (tree) assert.match(await structureOf(printed.bytes!), tree);
});

test('words beside a block that is out of the flow are one run, and the block is read after it', async () => {
  const printed = await cutAndPrint('<div><p>zero</p>one <span style="float: right">note</span> two</div>', SMALL_PAGE);
  assert.equal((await treeWords(printed)).join(' '), 'zero one two note');
  assert.match(await structureOf(printed.bytes!), /Div\[P,P,P\]/);
});

test('a <div> of runs and blocks that the page cuts is read in order, each run one paragraph', async () => {
  const lines = (from: number, n: number) => Array.from({ length: n }, (_, i) => `t${from + i}`).join('<br>');
  const printed = await cutAndPrint(`<div>${lines(1, 4)}<p>${lines(5, 4)}</p>${lines(9, 6)}<p>${lines(15, 3)}</p>${lines(18, 8)}</div><p>after</p>`, SMALL_PAGE);
  const expected = [...Array.from({ length: 25 }, (_, i) => `t${i + 1}`), 'after'].join(' ');
  assert.equal((await treeWords(printed)).join(' '), expected);
  assert.equal(wordsOf(printed).join(' '), expected);
  assert.match(await structureOf(printed.bytes!), /Div\[P,P,P,P,P\],P/);
});

test('a run of words over three pages between two blocks is one paragraph', async () => {
  const lines = (from: number, n: number) => Array.from({ length: n }, (_, i) => `t${from + i}`).join('<br>');
  const printed = await cutAndPrint(`<div><p>first</p>${lines(1, 24)}<p>last</p>end</div>`, SMALL_PAGE);
  assert.equal((await treeWords(printed)).join(' '), ['first', ...Array.from({ length: 24 }, (_, i) => `t${i + 1}`), 'last', 'end'].join(' '));
  assert.match(await structureOf(printed.bytes!), /Div\[P,P,P,P\]/);
  assert.ok(new Set(printed.report.emission.words.map((w: { page: number }) => w.page)).size >= 3, 'the control: three pages');
});

test('a picture between two runs is read between them', async () => {
  const printed = await cutAndPrint('<div>one<figure><img alt="a red dot" width="20" height="20" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2220%22 height=%2220%22%3E%3Ccircle cx=%2210%22 cy=%2210%22 r=%228%22 fill=%22red%22/%3E%3C/svg%3E"></figure>two</div>', SMALL_PAGE);
  assert.match(await structureOf(printed.bytes!), /Div\[P,(?:Figure|Div\[Figure\]),P\]/);
  assert.equal(wordsOf(printed).join(' '), 'one two');
});
