/**
 * The pictures of a page as the browser shows them (spec 003): a hidden one is not painted and has no place in the structure tree.
 *
 * @remarks
 * It serves `dist/`, so run `npm run build` first.
 *
 * @packageDocumentation
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as mupdf from 'mupdf';
import { cutAndPrint, SMALL_PAGE, wordsOf } from './cut.ts';
import { windowOf } from '../src/measure/textMeasure.ts';

import type { Printed } from './cut.ts';

/** The `/Alt` of every `Figure` in the file, and how many images are painted. */
function read(bytes: Buffer): { figures: string[]; painted: number } {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf') as mupdf.PDFDocument;
  const figures: string[] = [];
  for (let i = 1; i < doc.countObjects(); i++) {
    const object = doc.newIndirect(i).resolve();
    if (object.isDictionary() && !object.get('S').isNull() && object.get('S').asName() === 'Figure') figures.push(object.get('Alt').asString());
  }
  let painted = 0;
  for (let i = 0; i < doc.countPages(); i++) doc.loadPage(i).toStructuredText('preserve-images').walk({ onImageBlock: () => { painted++; } });
  return { figures, painted };
}

test('a hidden img and a hidden canvas put no ink and no Figure; a picture shown again inside a hidden box does both', async () => {
  const printed = await cutAndPrint(fs.readFileSync(new URL('../fixtures/images/hidden.html', import.meta.url), 'utf8'), SMALL_PAGE);
  assert.equal(printed.refused, undefined);
  assert.deepEqual(read(printed.bytes!), { figures: ['shown again'], painted: 1 });
});

/** The page is 300 by 260 px with margins of 30 px, so 225 by 195 pt at 72 dpi with the page area from 22.5 to 172.5 pt. */
const PT = 0.75;

/** Per page, the rows of a column at `x` pt that hold colour: black words are grey, so only pictures count. */
function inkRows(printed: Printed, x: number): number[][] {
  const doc = mupdf.Document.openDocument(printed.bytes!, 'application/pdf');
  return Array.from({ length: doc.countPages() }, (_, i) => {
    const map = doc.loadPage(i).toPixmap([1, 0, 0, 1, 0, 0], mupdf.ColorSpace.DeviceRGB, false);
    const pixels = map.getPixels();
    return Array.from({ length: map.getHeight() }, (_, y) => y).filter((y) => {
      const at = y * map.getStride() + Math.round(x) * 3;
      return Math.max(pixels[at]!, pixels[at + 1]!, pixels[at + 2]!) - Math.min(pixels[at]!, pixels[at + 1]!, pixels[at + 2]!) > 4;
    });
  });
}

/** Every `Figure`, by its `/Alt`: the pages its content stands on, and its `/BBox`. */
function figures(bytes: Buffer): Record<string, { pages: number; bbox: number[] | null }> {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf') as mupdf.PDFDocument;
  const out: Record<string, { pages: number; bbox: number[] | null }> = {};
  for (let i = 1; i < doc.countObjects(); i++) {
    const object = doc.newIndirect(i).resolve();
    if (!object.isDictionary() || object.get('S').isNull() || object.get('S').asName() !== 'Figure') continue;
    const kids = object.get('K');
    const pages = new Set<number>();
    for (const kid of kids.isArray() ? Array.from({ length: kids.length }, (_, k) => kids.get(k)) : [kids])
      pages.add((kid.isDictionary() && !kid.get('Pg').isNull() ? kid.get('Pg') : object.get('Pg')).asIndirect());
    const attributes = object.get('A');
    const layout = attributes.isArray() ? Array.from({ length: attributes.length }, (_, k) => attributes.get(k)).find((a) => !a.get('BBox').isNull()) : attributes;
    const bbox = layout && !layout.isNull() && !layout.get('BBox').isNull() ? layout.get('BBox') : null;
    out[object.get('Alt').asString()] = { pages: pages.size, bbox: bbox && Array.from({ length: 4 }, (_, k) => bbox.get(k).asNumber()) };
  }
  return out;
}

test('a picture a hair past the edge of the page area gains no clip', () => {
  const area = { topPx: -30, bottomPx: 200 };
  assert.equal(windowOf(area, null, 100, 100.005), null);
  assert.deepEqual(windowOf(area, null, 100, 101), area);
  assert.equal(windowOf(area, null, 200, 10), 'out');
});

test('a picture taller than the page is cut at the foot and its rest is on the next page, each word once', async () => {
  const printed = await cutAndPrint(fs.readFileSync(new URL('../fixtures/images/taller-than-a-page.html', import.meta.url), 'utf8'), SMALL_PAGE, {},
    "for (const canvas of document.querySelectorAll('canvas')) { const c = canvas.getContext('2d'); c.fillStyle = '#c96'; c.fillRect(0, 0, 100, 300); }");
  assert.equal(printed.refused, undefined);
  // No picture's ink in the margins, and every picture's whole height on the pages: 30 px in is clear of the rounded corners.
  const rows = inkRows(printed, 60 * PT);
  assert.deepEqual(rows.flat().filter((y) => y < 30 * PT - 1 || y > 230 * PT), [], 'ink outside the page area');
  const total = rows.flat().length;
  assert.ok(Math.abs(total - (450 + 300 + 300 + 300 + 40) * PT) <= 12, `${total} rows of picture`);
  assert.equal(wordsOf(printed).join(' ').replace(/ +/g, ' '), 'Before. Then. Next. More. upper lower After.');
  const found = figures(printed.bytes!);
  for (const name of ['tall', 'rounded', 'canvas', 'drawing']) assert.ok(found[name]!.pages >= 2 && found[name]!.bbox === null, `${name}: ${JSON.stringify(found[name])}`);
  assert.equal(found.small?.pages, 1);
  assert.deepEqual(found.small?.bbox?.map((n, k) => (k % 2 ? 0 : n)), [22.5, 0, 97.5, 0]);
  assert.equal(found.small!.bbox![3]! - found.small!.bbox![1]!, 30);
});

test('a floated picture that crosses a foot keeps its size and stays in the page area', { todo: 'next Cicero' }, async () => {
  const lines = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `<p>Line ${from + i}.</p>`).join('');
  const printed = await cutAndPrint(`${lines(0, 8)}<img alt="float" src="/fixtures/images/tile.png" style="float:left;width:60px;height:80px">${lines(8, 13)}`, SMALL_PAGE);
  assert.equal(printed.refused, undefined);
  const rows = inkRows(printed, 10 * PT + 30 * PT);
  assert.deepEqual(rows.flat().filter((y) => y > 230 * PT), []);
  assert.ok(Math.abs(rows.flat().length - 80 * PT) <= 2, `${rows.flat().length} rows`);
  // Not squashed: whatever the engine does with it, cut it or move it whole, what is painted is the picture at its own height.
  const doc = mupdf.Document.openDocument(printed.bytes!, 'application/pdf');
  const heights: number[] = [];
  for (let i = 0; i < doc.countPages(); i++) doc.loadPage(i).toStructuredText('preserve-images').walk({ onImageBlock: (bbox) => heights.push(Math.round(bbox[3] - bbox[1])) });
  assert.ok(heights.length > 0 && heights.every((h) => h === 60), `painted ${heights} pt high`);
});

const KINDS = ['img', 'svg', 'canvas'];
const PAINT_CANVAS = "for (const canvas of document.querySelectorAll('canvas')) { const c = canvas.getContext('2d'); c.fillStyle = '#c96'; c.fillRect(0, 0, 100, 300); }";

test('a box hides by its overflow what of a picture stands past it, and a picture it hides whole has no Figure', async () => {
  const printed = await cutAndPrint(fs.readFileSync(new URL('../fixtures/images/clipped-by-a-box.html', import.meta.url), 'utf8'), SMALL_PAGE, {}, PAINT_CANVAS);
  assert.equal(printed.refused, undefined);
  // Each case starts a page of its own, so its box is the first 60 px, or 45 pt, of the page area. The column is 10 px in, where a rounded box's corner takes some rows.
  const rows = inkRows(printed, 10 * PT + 30 * PT);
  assert.equal(rows.length, 11);
  assert.deepEqual(rows.flatMap((page, i) => page.filter((y) => y > 22.5 + 45).map((y) => `page ${i + 1} row ${y}`)), []);
  for (const [i, page] of rows.entries()) if (i !== 9) assert.ok(page.length >= (i === 10 ? 29 : i >= 6 && i < 9 ? 40 : 43), `page ${i + 1}: ${page.length} rows`);
  assert.equal(rows[9]!.length, 0, 'under three lines that fill the box');
  const found = figures(printed.bytes!);
  assert.deepEqual(Object.keys(found).sort(), [...['auto', 'hidden', 'round'].flatMap((box) => KINDS.map((kind) => `${kind} ${box}`)), 'whole'].sort());
  // The box of a cut figure is what shows of it: 60 px, or 45 pt.
  assert.equal(Math.round(found['img hidden']!.bbox![3]! - found['img hidden']!.bbox![1]!), 45);
  assert.equal(Math.round(found['svg hidden']!.bbox![3]! - found['svg hidden']!.bbox![1]!), 45);
});

test('a picture that stands whole in a square box keeps the bytes it had with no box to hide it', async () => {
  const body = (overflow: string) => `<div style="overflow:${overflow};height:60px"><img alt="whole" src="/fixtures/images/tile.png" style="display:block;width:50px;height:40px"><svg role="img" aria-label="drawn" width="50" height="20" style="display:block"><rect width="50" height="20" fill="#9c9"/><text x="2" y="15" font-family="F">in</text></svg></div>`;
  const clipped = await cutAndPrint(body('hidden'), SMALL_PAGE);
  const open = await cutAndPrint(body('visible'), SMALL_PAGE);
  assert.equal(clipped.refused, undefined);
  assert.deepEqual(clipped.bytes, open.bytes);
});

test('a word of a cut drawing is printed once, whole, on the page that holds its top', async () => {
  // The published engine shows 200 px of the drawing on the first page, so "across" stands with its top above the cut and its baseline below; a later one cuts just above it, and then it goes with the second page.
  const word = (y: number, text: string) => `<text x="5" y="${y}" font-family="F" font-size="16">${text}</text>`;
  const printed = await cutAndPrint(`<svg role="img" aria-label="drawing" width="200" height="300" viewBox="0 0 200 300" style="display:block">${word(40, 'upper words')}${word(207, 'across')}${word(222, 'below')}${word(280, 'lower')}</svg>`, SMALL_PAGE);
  assert.equal(printed.refused, undefined);
  const pages = wordsOf(printed);
  assert.equal(pages.join(' '), 'upper words across below lower');
  assert.ok(['upper words across', 'upper words'].includes(pages[0]!), pages.join(' | '));
});
