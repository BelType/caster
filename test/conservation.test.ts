/** The refusals that guard a page's words, each provoked through `print()` (*the conservation of words*, DESIGN.md S61). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMALL_PAGE, cutAndPrint, printStrip, wordsOf } from './cut.ts';

test('an HTML label in an SVG foreignObject was never handed to the measurement', async () => {
  const label = '<p>one</p><svg width="100" height="40" aria-label="a label"><foreignObject width="100" height="40"><div xmlns="http://www.w3.org/1999/xhtml">label</div></foreignObject></svg>';
  assert.match((await printStrip([label])).refused ?? '', /never handed to the measurement/);
});

test('loose text beside the strip is refused', async () => {
  assert.match((await printStrip(['<p>one</p>'], { rest: 'loose' })).refused ?? '', /beside the pages/);
});

test('generated text no element carries is refused', async () => {
  assert.match((await printStrip(['<p>one</p>'], { css: 'p::before { content: "x " }', prepare: false })).refused ?? '', /no element carries it/);
});

const lines = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `<p>t${i + from}</p>`).join('');
/** Seven lines, then five that may not be parted: page 1 ends three lines early. */
const short = (extra: string) => `${lines(7)}${extra}<div style="break-inside: avoid">${lines(5, 8)}</div>`;
const count = (pages: string[], word: string) => pages.map((page) => page.split(' ').filter((w) => w === word).length);

test('a fixed notice prints on every page, also where the page ends early', async () => {
  const pages = wordsOf(await cutAndPrint(short('<div style="position: fixed; bottom: 0; right: 0">notice</div>'), SMALL_PAGE));
  assert.deepEqual(count(pages, 'notice'), [1, 1]);
});

test('an absolute box at the foot of a page that ends early prints', async () => {
  // Written first, so that the engine shows it once: which page is the engine's to say.
  const body = `<div style="position: absolute; bottom: 0; right: 0">stamp</div>${short('')}`;
  const pages = wordsOf(await cutAndPrint(body, SMALL_PAGE));
  assert.equal(count(pages, 'stamp').reduce((a, b) => a + b), 1);
});

test('an absolute box in a positioned block of a divided section prints once', async () => {
  const boxed = '<div style="position: relative"><p>here</p><div style="position: absolute; top: 0; right: 0">stamp</div></div>';
  const pages = wordsOf(await cutAndPrint(`<section>${lines(3)}${boxed}${lines(12, 4)}</section>`, SMALL_PAGE));
  assert.equal(pages.length, 2);
  assert.deepEqual(count(pages, 'stamp'), [1, 0]);
});
