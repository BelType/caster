/** Generated text prints the characters the author wrote, and a counter in the numerals its style names. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { launchBrowser } from './launch.ts';
import { cutAndPrint, SMALL_PAGE } from './cut.ts';
import { SPELLED, spellCounter } from '../src/adapters/counterStyles.ts';

import type { Printed } from './cut.ts';

/** Each line of the file, page after page, as a reader extracts it. */
function linesOf(printed: Printed): string[] {
  if (!printed.bytes) throw new Error(`refused: ${printed.refused}`);
  const doc = mupdf.Document.openDocument(printed.bytes, 'application/pdf');
  return Array.from({ length: doc.countPages() }, (_, i) => doc.loadPage(i).toStructuredText('preserve-whitespace').asText()).join('').split('\n').map((line) => line.trim()).filter(Boolean);
}

test('a line break, a tab, a quote and a backslash in a string print as written', async () => {
  const printed = await cutAndPrint('<p class="a">Via Roma</p><p class="t">x</p><p class="q">y</p>', SMALL_PAGE + String.raw`
    .a::after { content: "\A 00100"; white-space: pre; }
    .t::after { content: "a\9 b"; white-space: pre; }
    .q::after { content: " \"z\\"; }`);
  const lines = linesOf(printed);
  assert.deepEqual(lines.slice(0, 2), ['Via Roma', '00100']);
  assert.match(lines[2]!, /^xa\s+b$/);
  assert.equal(lines[3], String.raw`y "z\ `.trim());
});

test('the separator of counters() keeps its comma and its space', async () => {
  const printed = await cutAndPrint('<ol><li>x<ol><li>y</li></ol></li></ol>', SMALL_PAGE + `
    ol { counter-reset: i; list-style: none; padding: 0; }
    li { counter-increment: i; }
    li::before { content: counters(i, ", ") " "; }`);
  assert.deepEqual(linesOf(printed), ['1 x', '1, 1 y']);
});

test('a line break in a quote mark is one', async () => {
  const printed = await cutAndPrint('<p><q>z</q></p>', SMALL_PAGE + String.raw`q { quotes: "\201C\A" "\201D"; white-space: pre; }`);
  assert.deepEqual(linesOf(printed), ['“', 'z”']);
});

test('every predefined style that is a list of symbols is spelled as Chromium paints it', async () => {
  // The values the styles turn on, then enough to meet every symbol of every table.
  const values = [...new Set([-10000, -1, 0, 1, 2, 9, 10, 26, 27, 100, 1066, 3999, 4000, 20000, ...Array.from({ length: 60 }, (_, i) => i + 1), ...Array.from({ length: 9 }, (_, i) => [(i + 1) * 100, (i + 1) * 1000, (i + 1) * 10000]).flat()])];
  const cases = SPELLED.flatMap((style) => values.map((value) => ({ style, value })));
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const rules = SPELLED.map((style) => `.${style}::before { content: "[" counter(c, ${style}) "]"; }`).join('');
    await page.setContent(`<!doctype html><style>${rules}</style>${cases.map(({ style, value }) => `<p class="${style}" style="counter-reset: c ${value}"></p>`).join('')}`);
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree') as { nodes: { nodeId: string, role?: { value: string }, name?: { value: string }, childIds?: string[] }[] };
    const byId = new Map(nodes.map((node) => [node.nodeId, node]));
    const textOf = (node: typeof nodes[number]): string => node.role?.value === 'StaticText' ? node.name!.value : (node.childIds ?? []).map((id) => byId.has(id) ? textOf(byId.get(id)!) : '').join('');
    const painted = nodes.filter((node) => node.role?.value === 'paragraph').map(textOf);
    assert.equal(painted.length, cases.length);
    const wrong = cases.flatMap(({ style, value }, i) => painted[i] === `[${spellCounter(value, style)}]` ? [] : [`${style} ${value}: Chromium ${painted[i]}, spelled [${spellCounter(value, style)}]`]);
    assert.deepEqual(wrong.slice(0, 20), []);
    assert.equal(spellCounter(1, 'hebrew'), null);
  } finally {
    await browser.close();
  }
});

const HEAD = SMALL_PAGE + '@font-face { font-family: M; src: url("/fixtures/specimen/fonts/JetBrainsMono-Regular.ttf"); } html { font-family: F, M; } h2 { font: inherit; counter-increment: s; } body { counter-reset: s 1; }';
const counted = (style: string, css = '') => cutAndPrint('<h2>Head</h2>', `${HEAD} h2::before { content: counter(s, ${style}) " "; } ${css}`);

test('counter() prints in the style it names, in the flow and in a margin box', async () => {
  const printed = await counted('lower-greek', '@page { @bottom-center { content: counter(page, lower-greek); } }');
  assert.deepEqual(linesOf(printed), ['β Head', 'α']);
});

test('a style the printer cannot spell is refused by name', async () => {
  const rule = (name: string) => `@counter-style ${name} { system: cyclic; symbols: "*"; }`;
  for (const [style, css] of [['hebrew', ''], ['mine', rule('mine')], ['lower-greek', rule('lower-greek')], ['mine', `@media print, screen { ${rule('mine')} }`]] as const) {
    const printed = await counted(style, css);
    assert.match(printed.refused ?? 'printed', new RegExp(`the counter style "${style}" on h2::before is one this printer cannot spell`), css || style);
  }
});

test('a name nobody declares prints in decimal', async () => {
  assert.deepEqual(linesOf(await counted('nosuch')), ['2 Head']);
});
