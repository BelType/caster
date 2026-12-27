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
