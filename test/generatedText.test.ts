/** Generated text prints the characters the author wrote, and a counter in the numerals its style names. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { cutAndPrint, SMALL_PAGE } from './cut.ts';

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
