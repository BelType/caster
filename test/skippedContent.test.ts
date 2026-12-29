/** What the browser skips, a closed `<details>`' content and `content-visibility: hidden`, is on no page: no word, box, picture or marker of it, and no refusal. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { SMALL_PAGE, cutAndPrint, wordsOf } from './cut.ts';
import type { Printed } from './cut.ts';

const details = (inner: string, open = '') => `<details${open}><summary>Summary</summary>${inner}</details><p>after</p>`;
const SVG = '<svg width="40" height="40" role="img" aria-label="x"><rect width="40" height="40" fill="blue"/></svg>';

/** How many of page 1's pixels are coloured: the text is black on white. */
function coloured(printed: Printed): number {
  const pixmap = mupdf.Document.openDocument(printed.bytes!, 'application/pdf').loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
  const s = pixmap.getPixels();
  let n = 0;
  for (let i = 0; i < s.length; i += 3) if (Math.max(s[i]!, s[i + 1]!, s[i + 2]!) - Math.min(s[i]!, s[i + 1]!, s[i + 2]!) > 60) n++;
  return n;
}

const BOX = '<div style="height: 30px; background: red; border: 3px solid green"></div>';
for (const [name, inner] of [
  ['a paragraph', '<p>hidden words</p>'],
  ['bare words', 'hidden words'],
  ['bare words and an inline', 'hidden <em>words</em>'],
  ['a painted box', BOX],
  ['a drawing', SVG],
  ['a rule, a list and a table', '<hr style="border: 2px solid red"><ul style="color: red"><li>hidden</li></ul><table style="border: 2px solid red"><tr><td>hidden</td></tr></table>'],
  ['a heading and a link', '<h2 id="h">hidden</h2><p><a href="#h">words</a></p>'],
  ['generated text', '<style>.g::before { content: "hidden"; }</style><p class="g"></p>'],
  ['an open details', '<details open><summary>hidden</summary><p>words</p></details>'],
] as const) {
  test(`a closed <details> prints its summary alone: ${name}`, async () => {
    const printed = await cutAndPrint(details(inner), SMALL_PAGE);
    assert.match(wordsOf(printed)[0]!, /^\S? ?Summary after$/);
    assert.equal(coloured(printed), 0, 'nothing of it is painted');
  });
  test(`content-visibility: hidden prints an empty box: ${name}`, async () => {
    const printed = await cutAndPrint(`<p>before</p><div style="content-visibility: hidden; height: 20px">${inner}</div><p>after</p>`, SMALL_PAGE);
    assert.deepEqual(wordsOf(printed), ['before after']);
    assert.equal(coloured(printed), 0, 'nothing of it is painted');
  });
}

test('an open <details> prints what it holds', async () => {
  const printed = await cutAndPrint(details(`<p>shown</p>${BOX}`, ' open'), SMALL_PAGE);
  assert.match(wordsOf(printed)[0]!, /Summary shown after$/);
  assert.ok(coloured(printed) > 100);
});

test('a closed <details> whose content the author shows prints it', async () => {
  const printed = await cutAndPrint(details('<p>shown</p>'), `${SMALL_PAGE} details::details-content { content-visibility: visible; }`);
  assert.match(wordsOf(printed)[0]!, /Summary shown after$/);
});

test('a link to a heading in a closed <details> prints', async () => {
  const printed = await cutAndPrint(`<p><a href="#h">link</a></p>${details('<h2 id="h">hidden</h2>')}`, SMALL_PAGE);
  assert.match(wordsOf(printed)[0]!, /^link \S? ?Summary after$/);
});
