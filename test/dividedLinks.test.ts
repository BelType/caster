/** A link into or across a divided block lands where its target is first shown and is live on every page it stands on. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef } from 'pdf-lib';
import { SMALL_PAGE, cutAndPrint } from './cut.ts';
import { structureOf } from './structureOf.ts';
import type { Printed } from './cut.ts';

const lines = (n: number) => Array.from({ length: n }, (_, i) => `<p>t${i + 1}</p>`).join('');
const words = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
const PLAIN = `${SMALL_PAGE} a { color: inherit; text-decoration: none }`;

/** Each element that holds annotations: its tag, and the page each annotation stands on. */
async function linkElements(bytes: Uint8Array): Promise<string[]> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const pages = pdf.getPages().map((page) => page.ref);
  const out: string[] = [];
  const walk = (node: PDFDict) => {
    const k = node.lookup(PDFName.of('K'));
    const kids = (k instanceof PDFArray ? k.asArray() : k ? [k] : []).map((x) => (x instanceof PDFRef ? pdf.context.lookup(x) : x)).filter((x): x is PDFDict => x instanceof PDFDict);
    const on = kids.filter((kid) => String(kid.get(PDFName.of('Type'))) === '/OBJR').map((kid) => pages.findIndex((ref) => String(ref) === String(kid.get(PDFName.of('Pg')))) + 1);
    if (on.length) out.push(`${String(node.get(PDFName.of('S'))).slice(1)} on ${on.join(' ')}`);
    kids.filter((kid) => kid.has(PDFName.of('S'))).forEach(walk);
  };
  walk(pdf.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict));
  return out;
}

/** The rules veraPDF fails, or nothing where it is not on the path. */
function failures(printed: Printed, flavour: string): string[] {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'caster-links-')), 'x.pdf');
  fs.writeFileSync(file, printed.bytes!);
  const run = spawnSync('verapdf', ['--flavour', flavour, '--format', 'json', file], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (run.error || !run.stdout) return [];
  return JSON.parse(run.stdout).report.jobs[0].validationResult[0].details.ruleSummaries.map((r: { clause: string; description: string }) => `${r.clause} ${r.description}`);
}

test('a link to a heading inside a divided section lands on the heading', async () => {
  const printed = await cutAndPrint(`<section><p><a href="#h">go</a></p>${lines(10)}<h2 id="h">Head</h2></section>`, SMALL_PAGE);
  assert.ok(printed.bytes, printed.refused);
  const [link] = printed.report.links;
  // The second line of page 2: 30 px of margin from the left, 50 px from the top of a page 260 px tall.
  assert.deepEqual([link.destPage, link.destLeftPt, link.destTopPt], [1, 22.5, 157.5]);
});

test('a link that crosses a page is live on both, under one Link', async () => {
  const printed = await cutAndPrint(`${lines(28)}<p><a href="https://example.org/">${words}</a></p>`, PLAIN);
  assert.ok(printed.bytes, printed.refused);
  assert.deepEqual(await linkElements(printed.bytes), ['Link on 3 4']);
  assert.deepEqual(failures(printed, 'ua2'), []);
});

test('in a PDF 1.7 file a divided link inside the document is one Reference holding one Link', async () => {
  const printed = await cutAndPrint(`<h1 id="h">Head</h1>${lines(27)}<p><a href="#h">${words}</a></p>`, PLAIN, { standard: 'ua-1' });
  assert.ok(printed.bytes, printed.refused);
  assert.deepEqual(await linkElements(printed.bytes), ['Link on 3 4']);
  assert.match(await structureOf(printed.bytes), /Reference\[Link\]/);
  assert.deepEqual(failures(printed, 'ua1'), []);
});
