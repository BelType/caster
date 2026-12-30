/** What `prepare()` makes of a shape marker is painted by the browser too: a host may prepare a page and let Chromium print it, and every bullet was missing from those pages. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { SMALL_PAGE, cutAndPrint, inTab } from './cut.ts';

const SCALE = 4;
/** A page's pixels in grey, four to the point. */
function greyOf(bytes: Uint8Array): { width: number; height: number; at: (x: number, y: number) => number } {
  const pixmap = mupdf.Document.openDocument(bytes, 'application/pdf').loadPage(0).toPixmap(mupdf.Matrix.scale(SCALE, SCALE), mupdf.ColorSpace.DeviceGray, false);
  const [pixels, stride] = [pixmap.getPixels().slice(), pixmap.getStride()];
  return { width: pixmap.getWidth(), height: pixmap.getHeight(), at: (x, y) => pixels[y * stride + x]! };
}

const li = '<li>one</li>';
const CASES: [name: string, body: string, css?: string][] = [
  ['a disc', `<ul style="list-style-type: disc">${li}</ul>`],
  ['a circle', `<ul style="list-style-type: circle">${li}</ul>`],
  ['a square', `<ul style="list-style-type: square">${li}</ul>`],
  ['a large, coloured disc inside', `<ul>${li}</ul>`, 'ul { font-size: 40px; line-height: 50px; list-style-position: inside; color: rgb(200, 30, 60) }'],
  ['a disc beside a paragraph', '<ul><li><p>one</p></li></ul>', 'ul { font-size: 30px; line-height: 44px }'],
  ['a disc from right to left', `<ul dir="rtl">${li}</ul>`],
  ['an open summary', '<details open><summary>one</summary>two</details>'],
  ['a closed summary', '<details><summary>one</summary></details>', 'summary { font-size: 30px; line-height: 40px }'],
  ['a closed summary from right to left', '<details dir="rtl"><summary>one</summary></details>'],
];
for (const [name, body, css = ''] of CASES) test(`Chromium prints the prepared marker as it prints its own: ${name}`, async () => {
  let prepared: Buffer|undefined;
  const options = { preferCSSPageSize: true, printBackground: true };
  const [, own] = await Promise.all([
    cutAndPrint(body, `${SMALL_PAGE} ${css}`, {}, '', async (tab) => { prepared = await tab.pdf(options); }),
    inTab(`<style>${SMALL_PAGE} ${css}</style>`, body, async (tab) => {
      await tab.evaluate(() => document.fonts.ready);
      return { base64: (await tab.pdf(options)).toString('base64') };
    }),
  ]);
  const [a, b] = [greyOf(prepared!), greyOf(own.bytes!)];
  assert.deepEqual([a.width, a.height], [b.width, b.height]);
  let apart = 0;
  let ink = 0;
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    if (b.at(x, y) < 128) ink++;
    if (Math.abs(a.at(x, y) - b.at(x, y)) > 100) apart++;
  }
  assert.ok(ink > 100, 'the control: there is ink');
  // A marker is some 200 pixels or more here; what is left to an edge is a few.
  assert.ok(apart <= 40, `${apart} pixels apart, of ${ink} with ink`);
});
