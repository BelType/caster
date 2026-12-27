/** Each word of a source on exactly one page (*an interval is a marked-content sequence*, DESIGN.md S71), asked through `print()` with the record written by hand. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printStrip, wordsOf } from './cut.ts';

/** `spans` are `[page, start, end]` over the first page's paragraph, each carried by that page's own. */
const record = (spans: [number, number, number][]) => `(strip, pages) => {
  const source = pages[0].querySelector('p');
  strip.intervals = ${JSON.stringify(spans)}.map(([page, start, end]) => ({ page, carrier: pages[page].querySelector('p'), source, start, end, text: source.textContent.slice(start, end), kind: 'content', repeatOf: null, clip: pages[page], pseudo: null }));
}`;

test('characters no interval covers are presented on no page', async () => {
  const printed = await printStrip(['<p>abcdef</p>'], { adapt: record([[0, 0, 3]]) });
  assert.match(printed.refused ?? '', /3 characters in 1 source text node are presented on no page/);
});

test('characters two intervals cover are presented on more than one page', async () => {
  const printed = await printStrip(['<p>abcdef</p>', '<p>abcdef</p>'], { adapt: record([[0, 0, 6], [1, 3, 6]]) });
  assert.match(printed.refused ?? '', /3 characters in 1 source text node are presented on more than one page/);
});

test('an exact cover prints', async () => {
  assert.deepEqual(wordsOf(await printStrip(['<p>abcdef</p>'], { adapt: record([[0, 0, 6]]) })), ['abcdef']);
});

/** A strip made by hand whose first page's flow ends after one line, with what follows below its foot. */
const FOOT = `(strip, pages) => { strip.pages[0].flowBox = pages[0].querySelector('.flow'); }`;
const page = (below: string) => `<div class="flow" style="height: 20px"><p>one</p></div>${below}`;

test('a word below the flow\'s foot that no page shows is refused, and the paragraph is named', async () => {
  const printed = await printStrip([page('<p>lost</p>')], { adapt: FOOT });
  assert.match(printed.refused ?? '', /presented on no page.*p\[0\]: "lost"/s);
});

test('the same word shown on the next page prints', async () => {
  // Both paragraphs are copies of one source, the second page's, as an engine's two fragments are.
  const copies = `(strip, pages, caster) => {
    strip.pages[0].flowBox = pages[0].querySelector('.flow');
    const source = pages[1].querySelector('p');
    strip.intervals = caster.deriveIntervals(strip, { origin: (node, parent) => ({ source: parent.textContent === 'lost' ? source : parent }) });
  }`;
  const printed = await printStrip([page('<p>lost</p>'), '<p>lost</p>'], { adapt: copies });
  assert.ok(printed.bytes, printed.refused);
});

test('the same word in a box that hides its overflow and goes on to the next page prints', async () => {
  const printed = await printStrip([page('<div data-beltype="split start" style="overflow: hidden"><p>lost</p></div>')], { adapt: FOOT });
  assert.ok(printed.bytes, printed.refused);
});
