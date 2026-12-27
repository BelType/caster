/** The refusals that guard a page's words, each provoked through `print()` (*the conservation of words*, DESIGN.md S61). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { failures } from './verapdf.ts';
import { SMALL_PAGE, cutAndPrint, printStrip, wordsOf } from './cut.ts';
import type { Printed } from './cut.ts';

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

/** The pixels of the first page's lower half that are not paper. */
function inked(printed: Printed): number {
  const page = mupdf.Document.openDocument(printed.bytes!, 'application/pdf').loadPage(0);
  const picture = page.toPixmap([1, 0, 0, 1, 0, 0], mupdf.ColorSpace.DeviceGray);
  return picture.getPixels().slice(picture.getStride() * Math.floor(picture.getHeight() / 2)).filter((v) => v < 128).length;
}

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

/** The words the file holds, clipped or not: an extractor leaves the clipped ones out, a search does not. */
function inFile(printed: Printed): string {
  if (!printed.bytes) throw new Error(`refused: ${printed.refused}`);
  return printed.report.emission.words.map((w: { text: string }) => w.text).join(' ');
}
const paragraphs = (n: number) => Array.from({ length: n }, (_, i) => `<p>t${i + 1}</p>`).join('');
const boxed = (overflow: string, height = 60) => cutAndPrint(`<div style="overflow: ${overflow}; height: ${height}px">${paragraphs(5)}</div><p>t99</p>`, SMALL_PAGE);

test('lines a box hides by its overflow are not in the file', async () => {
  assert.equal(inFile(await boxed('hidden')), 't1 t2 t3 t99');
});

test('auto and scroll hide too, and a line the foot cuts through stays', async () => {
  for (const overflow of ['auto', 'scroll', 'clip']) assert.equal(inFile(await boxed(overflow)), 't1 t2 t3 t99', overflow);
  assert.equal(inFile(await boxed('auto', 70)), 't1 t2 t3 t4 t99');
});

test('one paragraph longer than its box prints the lines the box shows', async () => {
  const long = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
  const page = inFile(await cutAndPrint(`<div style="overflow: hidden; height: 60px"><p>${long}</p></div><p>t99</p>`, SMALL_PAGE));
  assert.match(page, /^word0 .* t99$/);
  assert.ok(!page.includes('word59'), page);
});

test('a box hides only what it is the containing block of', async () => {
  const placed = (position: string) => cutAndPrint(`<div style="overflow: hidden; height: 20px; ${position}"><p>in</p><div style="position: absolute; top: 100px">out</div></div>`, SMALL_PAGE);
  const free = await placed('');
  assert.deepEqual(wordsOf(free), ['in out']);
  assert.ok(inked(free) > 0, 'the word is on the paper');
  assert.equal(inFile(await placed('position: relative')), 'in');
});

test('a box of one pixel keeps all its words', async () => {
  const hidden = 'position: absolute; width: 1px; height: 1px; overflow: hidden';
  const page = inFile(await cutAndPrint(`<p>t1</p><div style="${hidden}">read me aloud only</div>`, SMALL_PAGE));
  assert.equal(page, 't1 read me aloud only');
});

test('a hidden heading has no bookmark, a hidden link no annotation, and a link to hidden text lands on the box', async () => {
  const body = `<h1>Top</h1><p><a href="#gone">see</a></p><div id="box" style="overflow: hidden; height: 20px"><p>shown</p><h2>Gone</h2><p><a href="https://example.org/">away</a></p><p id="gone">there</p></div>`;
  const printed = await cutAndPrint(body, SMALL_PAGE);
  assert.ok(printed.bytes, printed.refused);
  assert.equal(inFile(printed), 'Top see shown');
  const doc = mupdf.Document.openDocument(printed.bytes, 'application/pdf');
  assert.deepEqual(doc.loadOutline()!.map((entry) => entry.title), ['Top']);
  assert.equal(doc.loadPage(0).getLinks().length, 1);
  const [link] = printed.report.links;
  assert.equal(link.destStructPath, 'Document/Div[0]');
  // The box's corner: 30 px of margin from the left, 70 px from the top.
  assert.deepEqual([link.destLeftPt, link.destTopPt], [22.5, 142.5]);
  assert.deepEqual(failures(printed, 'ua2'), []);
});

test('a box that hides its overflow and is cut over two pages hides only what it hides', { todo: 'next Cicero' }, async () => {
  const printed = await cutAndPrint(`<div style="overflow: hidden; height: 300px">${paragraphs(25)}</div>`, SMALL_PAGE);
  assert.equal(inFile(printed), Array.from({ length: 15 }, (_, i) => `t${i + 1}`).join(' '));
});
