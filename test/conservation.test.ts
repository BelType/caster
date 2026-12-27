/** The refusals that guard a page's words, each provoked through `print()` (*the conservation of words*, DESIGN.md S61). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printStrip } from './cut.ts';

test('an HTML label in an SVG foreignObject was never handed to the measurement', async () => {
  const label = '<p>one</p><svg width="100" height="40" aria-label="a label"><foreignObject width="100" height="40"><div xmlns="http://www.w3.org/1999/xhtml">label</div></foreignObject></svg>';
  assert.match((await printStrip([label])).refused ?? '', /never handed to the measurement/);
});

test('loose text beside the strip is refused', async () => {
  assert.match((await printStrip(['<p>one</p>'], { rest: 'loose' })).refused ?? '', /beside the pages/);
});

test('generated text no element carries is refused', async () => {
  assert.match((await printStrip(['<p>one</p>'], { css: 'p::before { content: "x " }', prepare: false })).refused ?? '', /no element carries it/);
});
