/** `text-overflow: ellipsis`: the line is cut where Chromium cuts it, and the ellipsis is drawn. Chromium's own print of the same pages says where. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SMALL_PAGE, charsOf, cutAndPrint, wordsOf } from './cut.ts';
import type { Printed } from './cut.ts';

const LINE = 'alpha beta gamma delta epsilon zeta eta theta';
const CSS = `${SMALL_PAGE} .e { width: 140px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }`;

/** Caster's print of `body` and Chromium's, from one cut. */
async function both(body: string, css = CSS): Promise<{ caster: Printed; chromium: Printed }> {
  const chromium: Printed = {};
  const caster = await cutAndPrint(body, css, {}, '', async (tab) => { chromium.bytes = await tab.pdf({ preferCSSPageSize: true, printBackground: true }); });
  return { caster, chromium };
}
const dots = (printed: Printed) => charsOf(printed).filter(({ char }) => char === '…');

const CASES: [name: string, body: string][] = [
  ['a line of plain text', `<p class="e">${LINE}</p><p>after</p>`],
  ['a box of two words, the second cut', '<p class="e" style="width: 60px">alpha beta</p>'],
  ['a box with padding', `<p class="e" style="padding: 0 20px; width: 100px">${LINE}</p>`],
  ['the cut inside an inline element', `<p class="e">alpha <a href="https://example.org/">beta gamma delta</a> epsilon</p>`],
  ['the cut after an inline element of another size', '<p class="e">alpha <span style="font-size: 26px">beta gamma delta</span> epsilon</p>'],
  ['spaced letters', `<p class="e" style="letter-spacing: 3px">${LINE}</p>`],
  ['small text in a table cell', `<table><tbody><tr><td><div class="e">${LINE}</div></td><td>x</td></tr></tbody></table>`],
  ['the letter after an inline-block', '<p class="e">alpha <span style="display: inline-block; width: 85px">beta</span>gammadelta</p>'],
  ['the first letter, after an inline-block', '<p class="e"><span style="display: inline-block; width: 122px">beta</span>gammadelta</p>'],
  ['one long line of three', '<div class="e" style="white-space: pre">one\nalphabetagammadeltaepsilonzeta\nend</div>'],
  ['a box as wide as one letter keeps the letter', `<p class="e" style="width: 20px">${LINE}</p>`],
];
for (const [name, body] of CASES) test(`an ellipsis is drawn where Chromium draws it: ${name}`, async () => {
  const { caster, chromium } = await both(body);
  const [text] = wordsOf(caster);
  const plain = (s: string) => s.replace(/\s+/g, '');
  assert.equal(plain(text!), plain(wordsOf(chromium)[0]!), 'the letters Chromium keeps');
  const [ours, theirs] = [dots(caster), dots(chromium)];
  assert.equal(ours.length, 1);
  assert.ok(Math.abs(ours[0]!.x - theirs[0]!.x) < 0.4, `the ellipsis at ${ours[0]!.x} pt, Chromium's at ${theirs[0]!.x} pt`);
  assert.ok(Math.abs(ours[0]!.baseline - theirs[0]!.baseline) < 0.4, 'on the same baseline');
});

for (const [name, body] of [
  ['a line that fits', '<p class="e">alpha beta</p>'],
  ['a box that hides nothing', `<p class="e" style="overflow: visible">${LINE}</p>`],
  ['text-overflow: clip', `<p class="e" style="text-overflow: clip">${LINE}</p>`],
  ['a block inside the box, which has no text-overflow of its own', `<div class="e"><p>${LINE}</p></div>`],
] as const) test(`no ellipsis is drawn: ${name}`, async () => {
  const { caster, chromium } = await both(body);
  assert.equal(dots(chromium).length, 0, 'the control');
  assert.equal(dots(caster).length, 0);
});

for (const [name, body, feature] of [
  ['right to left', `<p class="e" dir="rtl">${LINE}</p>`, 'text-overflow: ellipsis'],
  ['a picture on the line', `<p class="e">alpha <span style="display: inline-block; width: 130px">beta</span> gamma</p>`, 'text-overflow: ellipsis'],
  ['-webkit-line-clamp', `<p style="width: 140px; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2">${LINE} ${LINE}</p>`, '-webkit-line-clamp'],
] as const) test(`an ellipsis this printer does not draw is named: ${name}`, async () => {
  const { caster } = await both(body);
  assert.equal(caster.refused, undefined);
  assert.deepEqual(caster.report.deferred.filter((d: { feature: string }) => d.feature === feature).length, 1, JSON.stringify(caster.report.deferred));
});
