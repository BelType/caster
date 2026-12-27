/**
 * Faded things (spec 003, requirements 1 to 7): an element whose `opacity` is below 1 is painted as one group.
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
import { cutAndPrint, inTab, SMALL_PAGE, wordsOf } from './cut.ts';

import { treeWords } from './structureOf.ts';
import { failures } from './verapdf.ts';

import type { Printed } from './cut.ts';

test('a thing stands under the faded elements around it: nested, in a margin box, and under an SVG ancestor', async () => {
  const body = `<div id="strip">
    <div style="opacity:.8"><p style="opacity:.5">a <span id="nested">b</span></p></div>
    <div class="margin-box" style="position:absolute;opacity:.4"><span id="margin">folio</span></div>
    <svg style="opacity:.6"><g style="opacity:.25"><text><tspan id="svg">c</tspan></text></g></svg>
    <div style="opacity:.3;display:contents"><span id="contents">d</span></div>
    <div style="opacity:.3;mix-blend-mode:multiply"><span id="blended">e</span></div>
  </div>`;
  const { seen } = await inTab('<style>body { opacity: .9 }</style>', body, (tab) => tab.evaluate(async () => {
    const { fadesOf } = await import('/_beltype/caster/src/walk/fade.js' as string);
    const fadeOf = fadesOf(document.getElementById('strip')!, (element: Element) => element.tagName.toLowerCase());
    const chain = (id: string) => {
      const out: string[] = [];
      for (let fade = fadeOf(document.getElementById(id)); fade; fade = fade.parent) out.push(`${fade.path} ${fade.opacity}`);
      return out;
    };
    const same = fadeOf(document.getElementById('nested')) === fadeOf(document.getElementById('nested')!.parentElement);
    return { seen: { same, ...Object.fromEntries(['nested', 'margin', 'svg', 'contents', 'blended'].map((id) => [id, chain(id)])) } };
  }));
  assert.deepEqual(seen, { same: true, nested: ['p 0.5', 'div 0.8'], margin: ['div 0.4'], svg: ['g 0.25', 'svg 0.6'], contents: [], blended: [] });
});

// Colour management off: the file is printed under a CMYK profile, and Chromium's print has no output intent to proof by.
mupdf.disableICC();

const PROFILE = fs.readFileSync(new URL('./assets/default_cmyk.icc', import.meta.url)).toString('base64');
const CASES = fs.readFileSync(new URL('../fixtures/opacity/cases.html', import.meta.url), 'utf8');

/** The fixture printed by Caster, and by Chromium from the same cut pages. */
let printed: Promise<{ ours: Printed; chromium: Buffer }>|undefined;
const both = () => printed ??= (async () => {
  let chromium: Buffer = Buffer.alloc(0);
  const ours = await cutAndPrint(CASES, SMALL_PAGE, { profile: PROFILE }, '', async (tab) => { chromium = await tab.pdf({ printBackground: true, preferCSSPageSize: true }); });
  assert.equal(ours.refused, undefined);
  return { ours, chromium };
})();

/** The mean colour of a rectangle `[x0, y0, x1, y1]` in points from the page's top left. */
function means(bytes: Buffer, page: number, spots: Record<string, number[]>): Record<string, number[]> {
  const map = mupdf.Document.openDocument(bytes, 'application/pdf').loadPage(page).toPixmap([1, 0, 0, 1, 0, 0], mupdf.ColorSpace.DeviceRGB, false);
  const pixels = map.getPixels();
  return Object.fromEntries(Object.entries(spots).map(([name, [x0, y0, x1, y1]]) => {
    const sum = [0, 0, 0];
    for (let y = y0!; y < y1!; y++) for (let x = x0!; x < x1!; x++) for (let c = 0; c < 3; c++) sum[c]! += pixels[y * map.getStride() + x * 3 + c]!;
    return [name, sum.map((n) => n / ((x1! - x0!) * (y1! - y0!)))];
  }));
}

/** Five named spots on each page of the fixture, in its pages' order. */
const SPOTS: Record<string, number[]>[] = [
  // A faded paragraph.
  { words: [22, 28, 190, 52], first: [22, 28, 45, 52], last: [165, 28, 190, 52], above: [100, 10, 120, 20], below: [100, 100, 120, 110] },
  // A faded card: background, white words, a picture over it.
  { card: [30, 70, 40, 80], words: [30, 30, 120, 45], picture: [60, 60, 100, 90], corner: [180, 85, 190, 95], paper: [100, 150, 120, 160] },
  // A card in a card.
  { outer: [30, 30, 40, 40], inner: [80, 40, 180, 70], below: [80, 90, 180, 110], left: [30, 45, 45, 60], paper: [100, 160, 120, 170] },
  // A faded word with a background inside a sentence.
  { before: [22, 24, 54, 36], ground: [58, 24, 61, 36], word: [63, 24, 100, 36], after: [106, 24, 132, 36], paper: [60, 100, 90, 120] },
  // A list, an underlined line, a table with collapsed borders and a drawing with words.
  { listed: [34, 24, 55, 34], underline: [25, 51, 90, 54], border: [25, 53, 70, 58], shape: [30, 90, 60, 105], drawn: [95, 90, 165, 105] },
  // A card divided between two pages.
  { top: [30, 30, 60, 50], middle: [100, 100, 130, 120], low: [180, 150, 190, 160], side: [215, 100, 220, 120], head: [100, 5, 130, 15] },
  { top: [30, 30, 60, 50], middle: [100, 60, 130, 80], side: [215, 40, 220, 60], paper: [100, 120, 150, 150], head: [100, 5, 130, 15] },
  // A drawing with a mask of mid grey and a gradient that ends in nothing, under the profile.
  { masked: [30, 28, 60, 40], maskedRight: [150, 28, 180, 40], start: [30, 52, 50, 68], fading: [90, 52, 110, 68], end: [170, 52, 185, 68] },
  // Words, a described picture and a box at zero.
  { words: [22, 24, 150, 36], picture: [30, 45, 90, 80], box: [30, 90, 150, 100], below: [100, 150, 150, 170], head: [100, 5, 130, 15] },
  // A faded box in a CMYK ink over one in none: the ink is compared by the file's operators, not by a colour, since Chromium prints the RGB.
  { plain: [30, 90, 60, 100], right: [150, 90, 180, 100], below: [100, 130, 130, 150], side: [215, 40, 220, 60], head: [100, 5, 130, 15] },
];

test('each page of faded things has the colour of Chromium’s own print at five spots', async () => {
  const { ours, chromium } = await both();
  const off: string[] = [];
  for (const [page, spots] of SPOTS.entries()) {
    const theirs = means(chromium, page, spots);
    for (const [name, mean] of Object.entries(means(ours.bytes!, page, spots))) {
      if (mean.some((c, i) => Math.abs(c - theirs[name]![i]!) > 3)) off.push(`page ${page + 1} ${name}: ${mean.map(Math.round)} for ${theirs[name]!.map(Math.round)}`);
    }
  }
  assert.deepEqual(off, []);
});

test('a faded box in a declared CMYK ink is still written in that ink', async () => {
  const { ours } = await both();
  const doc = mupdf.Document.openDocument(ours.bytes!, 'application/pdf') as mupdf.PDFDocument;
  const xobjects = doc.findPage(SPOTS.length - 1).get('Resources').get('XObject');
  const forms: mupdf.PDFObject[] = [];
  xobjects.forEach((object) => { if (!object.resolve().get('Group').isNull()) forms.push(object); });
  assert.equal(forms.length, 1);
  assert.ok(forms[0]!.get('Group').get('CS').isNull(), 'the group of a pair that holds an ink names no colour space');
  const spaces: string[] = [];
  forms[0]!.get('Resources').get('Shading').forEach((shading) => spaces.push(shading.get('ColorSpace').asName()));
  assert.deepEqual(spaces, ['DeviceCMYK']);
});

test('the tree reads a faded document as it reads the same document unfaded, and words at zero are extracted and draw nothing', async () => {
  const { ours } = await both();
  const open = await cutAndPrint(CASES.replace(/\.fade \{ opacity: \.5; \}/, '').replace(/opacity:0;?/g, ''), SMALL_PAGE, { profile: PROFILE });
  assert.equal(open.refused, undefined);
  assert.deepEqual(await treeWords(ours), await treeWords(open));
  assert.match(wordsOf(ours).join(' '), /Unseen words here\./);
  // Where the words at zero and the described picture stand, the paper is white.
  const { words, picture } = means(ours.bytes!, 8, SPOTS[8]!);
  assert.deepEqual([words, picture], [[255, 255, 255], [255, 255, 255]]);
});

// The CMYK case's words and masks stand under the profile every claim here is printed with.
for (const [standard, flavours] of [['ua-2', ['ua2']], ['ua-2,a-4', ['ua2', '4']], ['a-2b', ['2b']], ['ua-1', ['ua1']]] as const) {
  test(`faded things pass veraPDF under ${standard}`, async () => {
    const printed = await cutAndPrint(CASES, SMALL_PAGE, { profile: PROFILE, standard });
    assert.equal(printed.refused, undefined);
    for (const flavour of flavours) assert.deepEqual(failures(printed, flavour), [], flavour);
  });
}
