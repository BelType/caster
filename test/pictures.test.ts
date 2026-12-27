/**
 * The pictures of a page as the browser shows them (spec 003): a hidden one is not painted and has no place in the structure tree.
 *
 * @remarks
 * It serves `dist/`, so run `npm run build` first.
 *
 * @packageDocumentation
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as mupdf from 'mupdf';
import { cutAndPrint, SMALL_PAGE } from './cut.ts';

/** The `/Alt` of every `Figure` in the file, and how many images are painted. */
function read(bytes: Buffer): { figures: string[]; painted: number } {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf') as mupdf.PDFDocument;
  const figures: string[] = [];
  for (let i = 1; i < doc.countObjects(); i++) {
    const object = doc.newIndirect(i).resolve();
    if (object.isDictionary() && !object.get('S').isNull() && object.get('S').asName() === 'Figure') figures.push(object.get('Alt').asString());
  }
  let painted = 0;
  for (let i = 0; i < doc.countPages(); i++) doc.loadPage(i).toStructuredText('preserve-images').walk({ onImageBlock: () => { painted++; } });
  return { figures, painted };
}

test('a hidden img and a hidden canvas put no ink and no Figure; a picture shown again inside a hidden box does both', async () => {
  const printed = await cutAndPrint(fs.readFileSync(new URL('../fixtures/images/hidden.html', import.meta.url), 'utf8'), SMALL_PAGE);
  assert.equal(printed.refused, undefined);
  assert.deepEqual(read(printed.bytes!), { figures: ['shown again'], painted: 1 });
});
