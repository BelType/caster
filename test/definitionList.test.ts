/** A `<div>` that groups terms and definitions inside a `<dl>` is read through (HTML, *the dl element*). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMALL_PAGE, cutAndPrint, printStrip, wordsOf } from './cut.ts';
import { structureOf } from './structureOf.ts';

const pair = (n: number) => `<dt>Term${n}</dt><dd>Definition${n}</dd>`;

test('terms grouped in a <div> give the tree the plain list gives', async () => {
  const grouped = await printStrip([`<dl><div>${pair(1)}</div><div>${pair(2)}</div></dl>`]);
  const plain = await printStrip([`<dl>${pair(1)}${pair(2)}</dl>`]);
  assert.ok(grouped.bytes, grouped.refused);
  const tree = await structureOf(grouped.bytes);
  assert.equal(tree, await structureOf(plain.bytes!));
  assert.match(tree, /L\[LI\[Lbl,LBody\],LI\[Lbl,LBody\]\]/);
});

test('a grouped list cut by the page stays one list', async () => {
  const printed = await cutAndPrint(`<dl>${[1, 2, 3, 4, 5, 6, 7].map((n) => `<div>${pair(n)}</div>`).join('')}</dl>`, SMALL_PAGE);
  assert.equal(wordsOf(printed).length, 2);
  assert.match(await structureOf(printed.bytes!), /L\[(LI\[Lbl,LBody\],){6}LI\[Lbl,LBody\]\]/);
});
