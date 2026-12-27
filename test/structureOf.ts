/** A printed file's structure tree as nested `Type[children]` text, leaving out what is not a structure element. */
import assert from 'node:assert/strict';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRef } from 'pdf-lib';
import type { Printed } from './cut.ts';

export async function structureOf(bytes: Uint8Array): Promise<string> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const show = (node: PDFDict): string => {
    const kids = node.lookup(PDFName.of('K'));
    const list = kids instanceof PDFArray ? kids.asArray() : kids ? [kids] : [];
    const inner = list.map((k) => (k instanceof PDFRef ? pdf.context.lookup(k) : k)).filter((k): k is PDFDict => k instanceof PDFDict && k.has(PDFName.of('S'))).map(show).join(',');
    return `${String(node.get(PDFName.of('S'))).slice(1)}${inner ? `[${inner}]` : ''}`;
  };
  return show(pdf.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict));
}

/** The words of each marked content sequence, in the order the structure tree reads them. */
export async function treeWords(printed: Printed): Promise<string[]> {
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
