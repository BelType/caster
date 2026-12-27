/** A screen reader hears the top-level boxes in the order the pages show them (*the reading order after a divided table*, DESIGN.md S76). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRef } from 'pdf-lib';
import * as mupdf from 'mupdf';
import { SMALL_PAGE, cutAndPrint } from './cut.ts';
import type { Printed } from './cut.ts';

/** The words of each marked content sequence, in the order the structure tree reads them. */
async function read(printed: Printed): Promise<string[]> {
  assert.ok(printed.bytes, printed.refused);
  const words: { page: number; mcid: number; text: string }[] = printed.report.emission.words;
  const pdf = await PDFDocument.load(printed.bytes, { updateMetadata: false });
  const pages = pdf.getPages().map((page) => String(page.ref));
  const out: string[] = [];
  const walk = (node: PDFDict, page: number) => {
    const own = node.get(PDFName.of('Pg'));
    const on = own ? pages.indexOf(String(own)) : page;
    const k = node.lookup(PDFName.of('K'));
    for (const raw of k instanceof PDFArray ? k.asArray() : k ? [k] : []) {
      const kid = raw instanceof PDFRef ? pdf.context.lookup(raw) : raw;
      if (kid instanceof PDFNumber) out.push(...words.filter((w) => w.page === on && w.mcid === kid.asNumber()).map((w) => w.text));
      else if (kid instanceof PDFDict && kid.has(PDFName.of('MCID'))) {
        const at = pages.indexOf(String(kid.get(PDFName.of('Pg'))));
        out.push(...words.filter((w) => w.page === (at < 0 ? on : at) && w.mcid === (kid.lookup(PDFName.of('MCID')) as PDFNumber).asNumber()).map((w) => w.text));
      } else if (kid instanceof PDFDict && kid.has(PDFName.of('S'))) walk(kid, on);
    }
  };
  walk(pdf.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict), 0);
  return out;
}

test('a section holding a fixed stamp is read before the paragraphs after it', async () => {
  const body = '<section><p>one</p><div style="position: fixed; right: 0; bottom: 0">stamp</div></section><p>two</p><p>three</p>';
  // The stamp stands in no page's flow, so it keeps its place after the boxes that do.
  assert.deepEqual(await read(await cutAndPrint(body, SMALL_PAGE)), ['one', 'two', 'three', 'stamp']);
});

test('a divided table keeps its order before the paragraph after it', async () => {
  const rows = Array.from({ length: 14 }, (_, i) => `<tr><td>r${i + 1}</td></tr>`).join('');
  const printed = await cutAndPrint(`<table><tbody>${rows}</tbody></table><p>after</p>`, `${SMALL_PAGE} table { border-collapse: collapse } td { padding: 0 }`);
  assert.deepEqual(await read(printed), [...Array.from({ length: 14 }, (_, i) => `r${i + 1}`), 'after']);
  assert.equal(mupdf.Document.openDocument(printed.bytes!, 'application/pdf').countPages(), 2);
});
