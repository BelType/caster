/** A box taller than a page, which Cicero paints as a slice on each page. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMALL_PAGE, cutAndPrint, wordsOf } from './cut.ts';

const words = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `t${i + from}`);

test('a line that begins at the cut is printed on the page that shows it', async () => {
  const printed = await cutAndPrint(`<p>x</p><div style="display: inline-block"><p>${words(14).join('<br>')}</p></div>`, SMALL_PAGE);
  assert.deepEqual(wordsOf(printed), ['x', words(10).join(' '), words(4, 11).join(' ')]);
});

test('a subscript and a superscript with no height of their own stay on their lines', async () => {
  const line = (word: string) => `${word}<sub style="line-height: 0">b</sub><sup style="line-height: 0">p</sup>`;
  const printed = await cutAndPrint(words(45).map((w) => `<p>${line(w)}</p>`).join(''), SMALL_PAGE);
  const pages = wordsOf(printed);
  assert.equal(pages.length, 5);
  assert.deepEqual(pages.map((page) => page.match(/t\d+/g)), [0, 1, 2, 3, 4].map((p) => words(p === 4 ? 5 : 10, p * 10 + 1)));
  assert.equal(pages.join('').match(/[bp]/g)!.length, 90);
});
