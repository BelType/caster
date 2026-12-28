/** Rows, cells and row groups a style sheet hides with `display: none` are no part of the table: the file is that of the table without them (CSS 2.1 §17.2 and §9.2.4). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mupdf from 'mupdf';
import { cutAndPrint, SMALL_PAGE } from './cut.ts';
import { structureOf } from './structureOf.ts';

const CSS = `${SMALL_PAGE} table { border-collapse: collapse } td, th { border: 1px solid #777; padding: 2px } .no { display: none }`;
const row = (n: number, more = '') => `<tr><th scope="row">r${n}</th>${more}<td>a${n}</td><td>b${n}</td></tr>`;
const hidden = (tr: string) => tr.replace('<tr', '<tr class="no"');
const paras = (n: number) => Array.from({ length: n }, (_, i) => `<p>p${i}</p>`).join('');

const pixels = (bytes: Uint8Array): Buffer[] => {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf');
  return Array.from({ length: doc.countPages() }, (_, i) => Buffer.from(doc.loadPage(i).toPixmap(mupdf.Matrix.scale(2, 2), mupdf.ColorSpace.DeviceRGB, false).getPixels()));
};

const table = (rows: string, head = '') => `<p>x</p><table>${head}<tbody>${rows}</tbody></table><p>y</p>`;
const seen = table(row(1) + row(2) + row(3));
for (const [name, given, same] of [
  ['the last rows', table(row(1) + row(2) + row(3) + hidden(row(4)) + hidden(row(5))), seen],
  ['a row between two', table(row(1) + hidden(row(9)) + row(2) + row(3)), seen],
  ['a row under a spanning cell', table(`<tr><th rowspan="2">r1</th><td>a1</td></tr>${'<tr class="no"><td>no</td></tr>'}<tr><td>a2</td></tr><tr><th>r3</th><td>a3</td></tr>`), table('<tr><th rowspan="2">r1</th><td>a1</td></tr><tr><td>a2</td></tr><tr><th>r3</th><td>a3</td></tr>')],
  ['a column', table(row(1, '<td class="no">no</td>') + row(2, '<td class="no">no</td>') + row(3, '<td class="no">no</td>')), seen],
  ['a header', table(row(1) + row(2) + row(3), '<thead class="no"><tr><th>h</th><th>h</th><th>h</th></tr></thead>'), seen],
  ['a row of a table the page cuts', paras(6) + table(row(1) + row(2) + hidden(row(9)) + row(3) + row(4) + row(5) + hidden(row(6))), paras(6) + table(row(1) + row(2) + row(3) + row(4) + row(5))],
] as const) test(`${name} hidden by display: none leaves the table as it is without them`, async () => {
  const [a, b] = [await cutAndPrint(given, CSS), await cutAndPrint(same, CSS)];
  assert.equal(a.refused, undefined);
  assert.equal(await structureOf(a.bytes!), await structureOf(b.bytes!));
  const [x, y] = [pixels(a.bytes!), pixels(b.bytes!)];
  assert.equal(x.length, y.length);
  x.forEach((page, i) => assert.ok(page.equals(y[i]!), `page ${i + 1} is painted otherwise`));
});
