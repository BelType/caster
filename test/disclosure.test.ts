/** The triangle of a `<summary>`: a shape Chromium paints and no letter of a font. Chromium's own print of the same pages says where it stands and which way it points. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { SMALL_PAGE, cutAndPrint, inTab } from './cut.ts';
import { structureOf, treeWords } from './structureOf.ts';
import type { Printed } from './cut.ts';

type Triangle = { page: number; points: [number, number][]; colour: number[]; alpha: number };

/** Every filled shape of so many corners in a file, a triangle if nothing else is said, its corners in points from the page's top left. */
function trianglesOf(printed: Printed, count = 3): Triangle[] {
  assert.ok(printed.bytes, printed.refused);
  const out: Triangle[] = [];
  const document = mupdf.Document.openDocument(printed.bytes, 'application/pdf');
  for (let page = 0; page < document.countPages(); page++) {
    document.loadPage(page).run(new mupdf.Device({
      fillPath(path: mupdf.Path, _evenOdd: boolean, ctm: mupdf.Matrix, _space: mupdf.ColorSpace, colour: number[], alpha: number) {
        const points: [number, number][] = [];
        let curved = false;
        const add = (x: number, y: number) => points.push([x * ctm[0] + y * ctm[2] + ctm[4], x * ctm[1] + y * ctm[3] + ctm[5]]);
        path.walk({ moveTo: add, lineTo: add, curveTo: () => { curved = true; }, closePath: () => {} });
        const corners = points.filter((p, i) => points.findIndex((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01) === i);
        if (!curved && corners.length === count) out.push({ page, points: corners.sort((a, b) => a[1] - b[1] || a[0] - b[0]), colour: [...colour], alpha });
      },
    }), mupdf.Matrix.identity);
  }
  return out;
}

/** Caster's print, and Chromium's of the same page as written: what Caster prepares no longer holds the browser's own marker. */
async function both(body: string, css: string): Promise<{ caster: Printed; chromium: Printed }> {
  const head = `<style>${SMALL_PAGE} ${css}</style>`;
  const [caster, chromium] = await Promise.all([
    cutAndPrint(body, `${SMALL_PAGE} ${css}`),
    inTab(head, body, async (tab) => {
      await tab.evaluate(() => document.fonts.ready);
      return { base64: (await tab.pdf({ preferCSSPageSize: true, printBackground: true })).toString('base64') };
    }),
  ]);
  return { caster, chromium };
}

const CASES: [name: string, body: string, css?: string][] = [
  ['open', '<details open><summary>one</summary><p>two</p></details>'],
  ['closed', '<details><summary>one</summary><p>two</p></details>'],
  ['open, from right to left', '<details open dir="rtl"><summary>one</summary></details>'],
  ['closed, from right to left', '<details dir="rtl"><summary>one</summary></details>'],
  ['in a larger, coloured face', '<details open><summary>one</summary>two</details>', 'summary { font-size: 27px; line-height: 40px; color: rgb(200, 30, 60) }'],
  ['with a colour and a size of its own', '<details open><summary>one</summary>two</details>', 'summary::marker { color: rgba(0, 90, 200, .5); font-size: 11px }'],
  ['hanging outside', '<details open style="margin-left: 40px"><summary>one</summary>two</details>', 'summary { list-style-position: outside; padding-left: 5px }'],
  ['before a heading, on a line of its own', '<details open><summary><h2>one</h2></summary>two</details>'],
  ['in a box that is turned', '<details style="transform: rotate(20deg); width: 100px; margin: 40px"><summary>one</summary></details>'],
];
for (const [name, body, css = ''] of CASES) test(`the triangle stands where Chromium draws it: ${name}`, async () => {
  const { caster, chromium } = await both(body, css);
  const [ours, theirs] = [trianglesOf(caster), trianglesOf(chromium)];
  assert.equal(theirs.length, 1, 'the control: Chromium draws one');
  assert.equal(ours.length, 1);
  ours[0]!.points.forEach(([x, y], i) => {
    const [tx, ty] = theirs[0]!.points[i]!;
    assert.ok(Math.hypot(x - tx, y - ty) < 0.4, `a corner at ${x.toFixed(2)}, ${y.toFixed(2)} pt, Chromium's at ${tx.toFixed(2)}, ${ty.toFixed(2)} pt`);
  });
  ours[0]!.colour.forEach((c, i) => assert.ok(Math.abs(c - theirs[0]!.colour[i]!) < 0.01, 'in its colour'));
  assert.ok(Math.abs(ours[0]!.alpha - theirs[0]!.alpha) < 0.01);
});

for (const [name, body, css] of [
  ['list-style: none', '<details open><summary>one</summary>two</details>', 'summary { list-style: none }'],
  ['an empty ::marker', '<details open><summary>one</summary>two</details>', 'summary::marker { content: none }'],
  ['a summary laid out as a flex box', '<details open><summary>one</summary>two</details>', 'summary { display: flex }'],
  ['a hidden summary', '<details open><summary>one</summary>two</details>', 'summary { visibility: hidden }'],
] as const) test(`no triangle is drawn: ${name}`, async () => {
  const { caster, chromium } = await both(body, css);
  assert.equal(trianglesOf(chromium).length, 0, 'the control');
  assert.equal(trianglesOf(caster).length, 0);
});

test('two summaries on two pages have a triangle each, and neither is read', async () => {
  const { caster, chromium } = await both('<details open><summary>one</summary><p>two</p></details><details style="break-before: page"><summary>three</summary><p>four</p></details>', '');
  assert.deepEqual(trianglesOf(caster).map((t) => t.page), [0, 1]);
  assert.deepEqual(trianglesOf(chromium).map((t) => t.page), [0, 1]);
  assert.deepEqual(await treeWords(caster), ['one', 'two', 'three']);
  assert.match(await structureOf(caster.bytes!), /Div\[P,P\],Div\[P\]/);
});

test('a summary whose marker is a square or a string keeps it', async () => {
  const square = await both('<details open><summary>one</summary>two</details>', 'summary { list-style-type: square }');
  assert.equal(trianglesOf(square.caster).length, 0);
  assert.ok(JSON.stringify(square.caster.report.vectors ?? square.caster.report).includes('square'), 'the square is drawn');
  const text = await both('<details open><summary>one</summary><p>two</p></details>', "summary::marker { content: '+ ' }");
  assert.deepEqual((await treeWords(text.caster)).join(' '), '+ one two');
});

test('a square bullet in a turned box has the size and place Chromium gives it', async () => {
  const { caster, chromium } = await both('<ul style="list-style-type: square; transform: rotate(35deg); width: 120px; margin: 60px 0 0 40px; padding: 0 0 0 30px"><li>one</li></ul>', 'ul { font-size: 30px; line-height: 36px }');
  const [ours, theirs] = [trianglesOf(caster, 4), trianglesOf(chromium, 4)];
  assert.equal(theirs.length, 1, 'the control');
  assert.equal(ours.length, 1);
  ours[0]!.points.forEach(([x, y], i) => assert.ok(Math.hypot(x - theirs[0]!.points[i]![0], y - theirs[0]!.points[i]![1]) < 0.8, `${ours[0]!.points} against ${theirs[0]!.points}`));
});
