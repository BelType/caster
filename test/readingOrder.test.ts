/** A screen reader hears the top-level boxes in the order the pages show them (*the reading order after a divided table*, DESIGN.md S76). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { SMALL_PAGE, cutAndPrint } from './cut.ts';
import { treeWords } from './structureOf.ts';

test('a section holding a fixed stamp is read before the paragraphs after it', async () => {
  const body = '<section><p>one</p><div style="position: fixed; right: 0; bottom: 0">stamp</div></section><p>two</p><p>three</p>';
  // The stamp stands in no page's flow, so it keeps its place after the boxes that do.
  assert.deepEqual(await treeWords(await cutAndPrint(body, SMALL_PAGE)), ['one', 'two', 'three', 'stamp']);
});

test('a divided table keeps its order before the paragraph after it', async () => {
  const rows = Array.from({ length: 14 }, (_, i) => `<tr><td>r${i + 1}</td></tr>`).join('');
  const printed = await cutAndPrint(`<table><tbody>${rows}</tbody></table><p>after</p>`, `${SMALL_PAGE} table { border-collapse: collapse } td { padding: 0 }`);
  assert.deepEqual(await treeWords(printed), [...Array.from({ length: 14 }, (_, i) => `r${i + 1}`), 'after']);
  assert.equal(mupdf.Document.openDocument(printed.bytes!, 'application/pdf').countPages(), 2);
});
