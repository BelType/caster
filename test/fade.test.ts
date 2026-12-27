/**
 * Faded pairs and an image's `clips`, on the list written by hand in `fixtures/lists/fade.json`: one page with a tagged run; a pair at a half holding a tagged run, a rectangle, a clipped picture and a pair of its own; a pair with a CMYK run; a link.
 *
 * @packageDocumentation
 */

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as mupdf from 'mupdf';
import { loadWriters, writeList } from './writer.ts';
import { recordsOf } from '../src/displayList/records.ts';
import { validateList } from '../src/displayList/validate.ts';

import type { DisplayList, Item } from '../src/displayList.ts';

const LISTS = path.join(path.dirname(fileURLToPath(new URL('../package.json', import.meta.url))), 'fixtures', 'lists');

/** The committed list, with every blob its resources name. */
function faded(): DisplayList {
  const list = JSON.parse(fs.readFileSync(path.join(LISTS, 'fade.json'), 'utf8'));
  list.resources.blobs = {};
  const text = JSON.stringify(list);
  for (const hash of fs.readdirSync(path.join(LISTS, 'blobs'))) {
    if (!text.includes(hash)) continue;
    const bytes = new Uint8Array(fs.readFileSync(path.join(LISTS, 'blobs', hash)));
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), hash);
    list.resources.blobs[hash] = bytes;
  }
  return list;
}

async function written(list: DisplayList) {
  const result = await writeList(list);
  const doc = mupdf.Document.openDocument(result.bytes, 'application/pdf') as mupdf.PDFDocument;
  return { ...result, doc, page: doc.findPage(0), root: doc.getTrailer().get('Root').get('StructTreeRoot') };
}

const textOf = (stream: mupdf.PDFObject) => Buffer.from(stream.readStream().asUint8Array()).toString('latin1');
const contentOf = (page: mupdf.PDFObject) => {
  const contents = page.get('Contents');
  return contents.isArray() ? Array.from({ length: contents.length }, (_, i) => textOf(contents.get(i))).join('') : textOf(contents);
};
const nulls = (array: mupdf.PDFObject) => Array.from({ length: array.length }, (_, i) => array.get(i).isNull());

before(loadWriters);

test('a faded pair is a transparency group, painted outside marked content, and the tree names its content in its stream', async () => {
  const list = faded();
  const { doc, page, root, records } = await written(list);
  const xobjects = page.get('Resources').get('XObject');
  const [outer, inked] = [xobjects.get('Fm1'), xobjects.get('Fm2')];
  const content = contentOf(page);
  assert.match(content, /EMC\nq\n\/GT1 gs\n\/Fm1 Do\nQ\nq\n\/GT2 gs\n\/Fm2 Do\nQ\n/);
  const inner = outer.get('Resources').get('XObject').get('Fm0');
  const ca = (holder: mupdf.PDFObject, state: string) => holder.get('Resources').get('ExtGState').get(state).get('ca').asNumber();
  assert.deepEqual([ca(page, 'GT1'), ca(page, 'GT2'), ca(outer, 'GT0')], [0.5, 0, 0.25]);
  for (const [form, key, mcid, space] of [[inner, 2, 3, true], [outer, 3, 1, true], [inked, 4, 4, false]] as const) {
    assert.equal(form.get('StructParents').asNumber(), key);
    const group = form.get('Group');
    assert.equal(group.get('S').asName(), 'Transparency');
    assert.equal(!group.get('CS').isNull(), space, 'the group of an ink takes the page’s space');
    assert.ok(textOf(form).includes(`/MCID ${mcid}`), textOf(form));
    assert.ok(!form.get('Resources').get('Font').isNull() && !form.get('Resources').get('ColorSpace').isNull());
  }
  assert.ok(textOf(outer).includes('10 10 50 50 re'), 'the rectangle is in the group');
  assert.ok(textOf(outer).includes('q\n20 100 m\n120 100 l\n120 120 l\nh\nW\nn\n'), 'the picture is under its clips');
  assert.ok(textOf(outer).includes('/Fm0 Do'), 'the inner pair is painted in the outer one');
  assert.ok(page.get('Resources').get('XObject').get('Im0').isNull(), 'a picture painted in a group is not named on the page');
  assert.ok(textOf(inked).includes('0 1 1 0 k'));

  const nums = root.get('ParentTree').get('Nums');
  const parents = new Map(Array.from({ length: nums.length / 2 }, (_, i) => [nums.get(2 * i).asNumber(), nums.get(2 * i + 1)]));
  assert.deepEqual([...parents.keys()], [0, 1, 2, 3, 4]);
  assert.deepEqual(nulls(parents.get(0)!), [false, true, true, true, true, false]);
  assert.deepEqual(nulls(parents.get(2)!), [true, true, true, false]);
  assert.deepEqual(nulls(parents.get(3)!), [true, false, false]);
  assert.deepEqual(nulls(parents.get(4)!), [true, true, true, true, false]);
  assert.equal(root.get('ParentTreeNextKey').asNumber(), 5);

  const kids = root.get('K').get(0).get('K');
  assert.equal(kids.get(0).get('K').get(0).asNumber(), 0, 'content on the page stays a bare MCID');
  for (const [element, mcid, form] of [[1, 1, outer], [2, 2, outer], [3, 3, inner], [4, 4, inked]] as const) {
    const mcr = kids.get(element).get('K').get(0);
    assert.equal(mcr.get('MCID').asNumber(), mcid);
    assert.equal(mcr.get('Stm').asIndirect(), form.asIndirect());
  }
  assert.equal(records.vectorResources.forms, 3);
  assert.deepEqual(recordsOf(list, records).streamOrder, []);
  doc.destroy();
});

test('a group takes the page’s space for an ink in a form it names, and a blend inside it is not the page’s', async () => {
  const list = faded();
  const origin = { domPath: 'div[0]', label: 'square', page: 0, paintIndex: 0 };
  const square = { kind: 'shape' as const, owner: 'Document', path: [{ op: 'm' as const, to: [0, 0] as [number, number] }, { op: 'l' as const, to: [10, 0] as [number, number] }, { op: 'h' as const }], rule: 'nonzero' as const, origin };
  list.resources.forms = { mark: { bbox: [0, 0, 10, 10], items: [{ ...square, fill: { cmyk: [0, 1, 1, 0] } }] } };
  const fade: Item = { kind: 'fade', start: { opacity: 0.5, path: 'div[0]' } };
  const end: Item = { kind: 'fade', end: true };
  list.pages[0].items.push(
    fade, { kind: 'form', owner: 'Document', form: 'mark', matrix: [1, 0, 0, 1, 0, 0], origin } as Item, end,
    fade, { ...square, fill: { rgb: [1, 0, 0] }, blend: 'Multiply' } as Item, end,
  );
  const { page } = await written(list);
  const xobjects = page.get('Resources').get('XObject');
  assert.ok(xobjects.get('Fm3').get('Group').get('CS').isNull());
  assert.ok(!xobjects.get('Fm4').get('Group').get('CS').isNull());
  assert.ok(page.get('Group').isNull());
});

test('a pair that is not closed, closes nothing, stands inside a tag or is no fade is refused', async () => {
  const fade: Item = { kind: 'fade', start: { opacity: 0.5, path: 'div[0]' } };
  const end: Item = { kind: 'fade', end: true };
  const refused = (change: (items: Item[]) => void, message: string) => {
    const list = faded();
    change(list.pages[0].items);
    assert.throws(() => validateList(list), { message });
  };
  refused((items) => items.unshift(fade), 'caster: the fade opened at item 0 of page 1 is never closed');
  refused((items) => items.unshift(end), 'caster: the fade end at item 0 of page 1 closes nothing');
  refused((items) => items.splice(1, 0, fade), 'caster: the fade at item 1 of page 1 stands inside the marked content opened at item 0; a fade stands outside every tag pair');
  refused((items) => { (items[3] as { start: { opacity: number } }).start.opacity = 1; }, "caster: the fade at item 3 of page 1 has opacity 1; a fade's opacity is a number from 0 up to but not including 1");
});
