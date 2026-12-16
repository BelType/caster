/**
 * An appended document (*an appended document is grafted by the writer from the list*, `codeberg.org/BelType/decisions`, 2026-12-16; `specs/001-appended-document/`): the list's two members, `resources.appended` and a structure element's `appended`, held by `validateList`, and the TypeScript writer's refusal. Story 1, step 1 of the plan: the contract. The walk, the graft and the file follow in their own steps.
 *
 * Each list is the committed `paper` list with one source grafted onto it by hand, so every refusal is seen red with only its own change made.
 */

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { load } from '../src/capabilities.ts';
import { validateList } from '../src/displayList/validate.ts';
import { emitStructure } from '../src/emit/structureEmit.ts';
import { CasterError } from '../src/errors.ts';

import type { DisplayList } from '../src/displayList.ts';

const LISTS = path.join(path.dirname(fileURLToPath(new URL('../package.json', import.meta.url))), 'fixtures', 'lists');
const committed: { name: string; list: { blobs: string[] } }[] = JSON.parse(fs.readFileSync(path.join(LISTS, 'corpus.json'), 'utf8')).documents;

/** A committed list with its blobs. */
function listOf(name: string): DisplayList {
  const list = JSON.parse(fs.readFileSync(path.join(LISTS, `${name}.json`), 'utf8'));
  list.resources.blobs = {};
  for (const hash of committed.find((e) => e.name === name)!.list.blobs) list.resources.blobs[hash] = new Uint8Array(fs.readFileSync(path.join(LISTS, 'blobs', hash)));
  return list;
}

/** The `paper` list with `count` sources appended, each of `pages` pages: the blob, the entry, the fragment as the root's last child, the page count. The bytes stand for a PDF; nothing here reads them. */
function appendedList(count = 1, pages = 1): DisplayList {
  const list = listOf('paper');
  list.resources.appended = [];
  for (let n = 0; n < count; n++) {
    const bytes = new TextEncoder().encode(`%PDF-1.7 source ${n}`);
    const blob = crypto.createHash('sha256').update(bytes).digest('hex');
    list.resources.blobs[blob] = bytes;
    list.resources.appended.push({ blob, url: `https://example.test/form-${n}.pdf`, pages });
    list.structure.elements.push({ type: 'DocumentFragment', path: `Document/DocumentFragment[${n}]`, children: [], appended: n });
    list.structure.elements[0].children.push(list.structure.elements.length - 1);
  }
  list.info.pageCount = list.pages.length + count * pages;
  return list;
}

before(async () => {
  await load(['pdf']);
});

test('a list that appends documents is one validateList passes: the fragments last under the root, the page count the sum, a bookmark and a page-label run on a grafted page', () => {
  validateList(appendedList());
  const two = appendedList(2, 3);
  two.outline.push({ element: two.structure.elements.length - 1, title: 'Modello F24', level: 1, page: two.info.pageCount - 1, topPt: 841.89 });
  two.pageLabels.push({ page: two.pages.length, label: { style: 'D', prefix: 'Allegato 1, p. ', start: 1 } });
  validateList(two);
});

test('validateList refuses, with a sentence each, a list whose appended documents the writer could not graft', () => {
  const refused = (pattern: RegExp, change: (list: DisplayList) => void, count = 1) => {
    const list = appendedList(count);
    change(list);
    assert.throws(() => validateList(list), (error: unknown) => error instanceof CasterError && pattern.test(error.message), String(pattern));
  };
  const fragment = (list: DisplayList, n = 0) => list.structure.elements.find((e) => e.appended === n)!;
  refused(/appended document 0 \(https:\/\/example\.test\/form-0\.pdf\) names the blob 0+, and the display list holds no bytes/, (list) => { list.resources.appended![0].blob = '0'.repeat(64); });
  refused(/stands for appended document 1, and the display list appends 1/, (list) => { fragment(list).appended = 1; });
  refused(/stands for appended document 0, which structure element \d+ stands for too/, (list) => { list.structure.elements.push({ type: 'DocumentFragment', path: 'Document/DocumentFragment[1]', children: [], appended: 0 }); list.structure.elements[0].children.push(list.structure.elements.length - 1); });
  refused(/stands for an appended document and is a Part; in a PDF 2\.0 file it is a DocumentFragment/, (list) => { fragment(list).type = 'Part'; });
  refused(/stands for an appended document and has children of its own; its kids are the source's/, (list) => { const kid = list.structure.elements[0].children.find((c) => typeof c === 'number' && list.structure.elements[c].appended === undefined) as number; list.structure.elements[0].children = list.structure.elements[0].children.filter((c) => c !== kid); fragment(list).children.push(kid); });
  refused(/appended document 1 \(https:\/\/example\.test\/form-1\.pdf\) is no structure element's/, (list) => { const index = list.structure.elements.indexOf(fragment(list, 1)); delete list.structure.elements[index].appended; list.structure.elements[index].type = 'Div'; }, 2);
  refused(/appended document 0 \(https:\/\/example\.test\/form-0\.pdf\) has 0 pages; a PDF has one or more/, (list) => { list.resources.appended![0].pages = 0; list.info.pageCount -= 1; });
  refused(/the root's last 2 children are not the elements of the appended documents in their order/, (list) => { list.structure.elements[0].children.splice(-2, 2, ...list.structure.elements[0].children.slice(-2).reverse()); }, 2);
  refused(/the root's last 1 children are not the elements of the appended documents in their order/, (list) => { const kids = list.structure.elements[0].children; kids.splice(kids.length - 2, 0, kids.pop()!); });
  refused(/info\.pageCount is \d+, and the display list has \d+ pages of its own and appends 1/, (list) => { list.info.pageCount += 1; });
  refused(/the bookmark "Beyond" is on page \d+, and the file has \d+ pages, counted from 0/, (list) => { list.outline.push({ element: 0, title: 'Beyond', level: 1, page: list.info.pageCount, topPt: 0 }); });
  refused(/a page-label run opens on page \d+, and the file has \d+ pages, counted from 0/, (list) => { list.pageLabels.push({ page: list.info.pageCount, label: { style: 'D', prefix: '', start: 1 } }); });
  refused(/the display list appends https:\/\/example\.test\/form-0\.pdf, another PDF, which Caster copies as it is and does not read, so it cannot stand behind it under PDF\/A-4/, (list) => { list.info.archival = 'pdfa4'; });
});

test('in a PDF 1.7 list the fragment is a Part', () => {
  const list = appendedList();
  list.info.pdf = '1.7';
  list.info.conformance = 'pdfua1';
  // The paper is a 2.0 list; a 1.7 one names no namespace and no `refs`.
  for (const element of list.structure.elements) { delete element.namespace; delete element.refs; }
  list.structure.elements.find((e) => e.appended === 0)!.type = 'Part';
  validateList(list);
  list.structure.elements.find((e) => e.appended === 0)!.type = 'DocumentFragment';
  assert.throws(() => validateList(list), /is a DocumentFragment; in a PDF 1\.7 file it is a Part/);
});

test('the TypeScript writer refuses a list that appends a document, by name, and names forme', async () => {
  await assert.rejects(emitStructure(appendedList()), (error: unknown) => error instanceof CasterError && /appends https:\/\/example\.test\/form-0\.pdf, and the TypeScript writer does not graft an appended document; print with writer: 'forme'/.test(error.message));
});
