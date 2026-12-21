/**
 * A long document is measured: the page count of a book's items never reaches the engine's argument limit.
 *
 * @remarks
 * A book of 714 pages and about 224 000 words overflowed the stack with a bare `RangeError` in `measureText` (codeberg.org/BelType/caster issue 24), because the page count spread every segment into one call of `Math.max`. Issue 2 was the same fault in the writer. The count is taken here over 300 000 synthetic items, in node.
 *
 * @packageDocumentation
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageCountOf } from '../src/measure/textMeasure.ts';

test('300 000 items and one on a later page are counted', () => {
  const segments = Array.from({ length: 300_000 }, (_, i) => ({ page: i % 700 }));
  assert.equal(pageCountOf(segments, [], [], [{ page: 713 }], []), 714);
});

test('no items are one page', () => {
  assert.equal(pageCountOf([], [], [], [], []), 1);
});
