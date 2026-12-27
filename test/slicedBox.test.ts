/** A box taller than a page, which Cicero paints as a slice on each page. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { encode } from 'fast-png';
import { SMALL_PAGE, cutAndPrint, wordsOf } from './cut.ts';
import type { Printed } from './cut.ts';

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

/** Each word of `words` printed once, on whatever page and line. */
function once(printed: Printed, expected: string[]) {
  const text = wordsOf(printed).join(' ');
  for (const word of expected) assert.equal(text.match(new RegExp(`${word}(?!\\d)`, 'g'))?.length, 1, `${word} once in ${JSON.stringify(text)}`);
}

test('a sliced <div> that holds <div>s is stepped through its wrapper, which is a <div> too', async () => {
  const half = (from: number) => `<div>${words(7, from).join('<br>')}</div>`;
  const printed = await cutAndPrint(`<div style="display: inline-block">${half(1)}${half(8)}</div>`, SMALL_PAGE);
  assert.deepEqual(wordsOf(printed), [words(10).join(' '), words(4, 11).join(' ')]);
});

const tall = (inner: string, style = 'height: 320px') => `<span style="display: inline-block; ${style}">${inner}</span>`;
const SLICED: [string, string, string[]][] = [
  ['with one word', `<p>before ${tall('inside')} after</p>`, ['before', 'inside', 'after']],
  ['of fourteen lines', `<p>before ${tall(words(14).join('<br>'), '')} after</p>`, ['before', ...words(14), 'after']],
  ['with letters glued to it', `<p>before${tall(words(14).join('<br>'), '')}after</p>`, ['before', ...words(14), 'after']],
  ['holding a link', `<p>before ${tall('<a href="https://example.org/">inside</a>')} after</p>`, ['before', 'inside', 'after']],
  ['after a list marker', `<ul><li>a ${tall(words(14).join('<br>'), '')} b</li></ul>`, [...words(14), 'a', 'b(?![a-z])']],
];
for (const [name, body, expected] of SLICED) test(`a sliced inline-block in a line, ${name}, prints every word once`, { todo: name.includes('glued') ? 'Cicero cuts the letters glued to a box taller than the page, so the print is refused' : 'next Cicero' }, async () => {
  once(await cutAndPrint(body, SMALL_PAGE), expected);
});

for (const [name, spoil, sentence] of [
  ['a word changed in the last slice', 'const s = slices.at(-1); text(s, "t3").data = "zz"', /holds a box cut by the page edge, and a later part of it has "zz" where the box has "t3"\./],
  ['a word taken out of every slice', 'for (const s of slices) text(s, "t3").data = ""', /holds a box cut by the page edge, and a later part of it has "t4" where the box has "t3"\./],
] as const) test(`a slice that does not hold the box's words is refused: ${name}`, { todo: 'next Cicero' }, async () => {
  const printed = await cutAndPrint(`<p>before ${tall(words(14).join('<br>'), '')} after</p>`, SMALL_PAGE, {}, `{
    const slices = [...document.querySelector('beltype-root').querySelectorAll('[data-beltype~="shell"]')];
    const text = (slice, word) => [...slice.querySelectorAll('*')].flatMap((e) => [...e.childNodes]).concat(...slice.childNodes).find((n) => n.nodeType === 3 && n.data === word);
    ${spoil}
  }`);
  assert.match(printed.refused ?? 'printed', sentence);
});

test('a floated picture taller than the page stands in the wrapper from its first page, and prints whole', { todo: 'next Cicero' }, async () => {
  const red = new Uint8Array(60 * 400 * 3);
  for (let i = 0; i < red.length; i += 3) red[i] = 255;
  const picture = `data:image/png;base64,${Buffer.from(encode({ width: 60, height: 400, data: red, channels: 3 })).toString('base64')}`;
  const lines = (n: number, from: number) => words(n, from).map((w) => `<p>${w}</p>`).join('');
  const printed = await cutAndPrint(`${lines(5, 1)}<img src="${picture}" alt="bar" style="float: left; width: 60px; height: 400px">${lines(11, 6)}`, SMALL_PAGE.replace('size: 300px 260px', 'size: 300px 220px'));
  assert.deepEqual(wordsOf(printed).filter(Boolean), [words(8).join(' '), words(8, 9).join(' ')]);
  // The red column over all pages, in CSS px: the picture's own height.
  const doc = mupdf.Document.openDocument(printed.bytes!, 'application/pdf');
  let tall = 0;
  for (let i = 0; i < doc.countPages(); i++) {
    const pixmap = doc.loadPage(i).toPixmap(mupdf.Matrix.scale(96 / 72, 96 / 72), mupdf.ColorSpace.DeviceRGB, false);
    const data = pixmap.getPixels();
    for (let y = 0; y < pixmap.getHeight(); y++) { const at = y * pixmap.getStride() + 45 * 3; if (data[at]! > 200 && data[at + 1]! < 80) tall++; }
  }
  assert.ok(Math.abs(tall - 400) <= 3, `${tall} px of the picture`);
});

// Cicero takes the author's first letter away from a continuation with `all: unset`, so there the letter has only what the element holding it gives it.
const WRAPPED: [string, string, string][] = [['an <i>', '<p><i>', '</i></p>'], ['an <a>', '<p>x <a href="https://example.org/">', '</a></p>']];
for (const [name, open, close] of WRAPPED) test(`a page that begins inside ${name} gets no first letter the author did not style`, async () => {
  const printed = await cutAndPrint(`${open}${words(120).join(' ')}${close}`, SMALL_PAGE);
  assert.equal(wordsOf(printed).length, 2);
  once(printed, words(120));
});

test('an authored ::first-letter inside an <i> is coloured, on the page the paragraph begins on only', async () => {
  const printed = await cutAndPrint(`<p><i>${words(120).join(' ')}</i></p>`, `${SMALL_PAGE} p::first-letter { color: #f00 }`);
  once(printed, words(120));
  const doc = mupdf.Document.openDocument(printed.bytes!, 'application/pdf');
  const red = Array.from({ length: doc.countPages() }, (_, i) => {
    const data = doc.loadPage(i).toPixmap(mupdf.Matrix.scale(2, 2), mupdf.ColorSpace.DeviceRGB, false).getPixels();
    let n = 0;
    for (let at = 0; at < data.length; at += 3) if (data[at]! > 200 && data[at + 1]! < 80) n++;
    return n > 0;
  });
  assert.deepEqual(red, [true, false]);
});

for (const [name, open, close] of [['<i>', '<p><i>', '</i></p>'], ['<a>', '<p><a href="https://example.org/">', '</a></p>']] as const) test(`a picture between words in an ${name}, over two pages, prints`, { todo: 'next Cicero' }, async () => {
  const dot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  once(await cutAndPrint(`${open}t1 <img src="${dot}" alt="dot" height="400" width="20"> t3${close}`, SMALL_PAGE), ['t1', 't3']);
});
