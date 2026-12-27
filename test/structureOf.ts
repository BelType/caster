/** A printed file's structure tree as nested `Type[children]` text, leaving out what is not a structure element. */
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef } from 'pdf-lib';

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
