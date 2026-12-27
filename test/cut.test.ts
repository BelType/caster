/** The shared prints of `cut.ts`, each once: a document Cicero cuts, a strip made by hand, a refusal. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMALL_PAGE, cutAndPrint, printStrip, wordsOf } from './cut.ts';

const lines = (n: number) => Array.from({ length: n }, (_, i) => `<p>t${i + 1}</p>`).join('');

test('a document of twelve lines is cut into two pages and printed', async () => {
  assert.deepEqual(wordsOf(await cutAndPrint(lines(12), SMALL_PAGE)), ['t1 t2 t3 t4 t5 t6 t7 t8 t9 t10', 't11 t12']);
});

test('a strip made by hand is printed, and words beside it are refused', async () => {
  assert.deepEqual(wordsOf(await printStrip(['<p>one</p>', '<p>two</p>'])), ['one', 'two']);
  assert.match((await printStrip(['<p>one</p>'], { rest: 'loose' })).refused ?? '', /beside the pages/);
});
