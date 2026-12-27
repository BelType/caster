/**
 * An appended document (*an appended document is grafted by the writer from the list*, `codeberg.org/BelType/decisions`, 2026-12-16; `specs/001-appended-document/`): the list's two members, `resources.appended` and a structure element's `appended`, held by `validateList`, and the TypeScript writer's refusal. Story 1, step 1 of the plan: the contract. The walk, the graft and the file follow in their own steps.
 *
 * Each list is the committed `paper` list with one source grafted onto it by hand, so every refusal is seen red with only its own change made.
 */

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { contentType } from '@beltype/common/mime';
import { launchBrowser } from './launch.ts';
import { load } from '../src/capabilities.ts';
import { validateList } from '../src/displayList/validate.ts';
import { emitStructure } from '../src/emit/structureEmit.ts';
import { CasterError } from '../src/errors.ts';

import { PDFDocument, PDFDict, PDFName, PDFString, PDFHexString, PDFArray, StandardFonts, degrees } from 'pdf-lib';
import { loadAppended } from '../src/images/appended.ts';
import { between, clashes } from '../src/displayList/build.ts';

import type { PDFRawStream } from 'pdf-lib';
import type { DisplayList, StructElement } from '../src/displayList.ts';
import type { AsideObject, LoadedAppended } from '../src/images/appended.ts';
import type { Gateway } from '../src/host/gateway.ts';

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

// --- the source, opened and refused before the list (FR-005 to FR-009, FR-012) ---------------------------

const FIXTURES = path.join(path.dirname(fileURLToPath(new URL('../package.json', import.meta.url))), 'fixtures');
const FORM = new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'appended', 'form.pdf')));

/** `form.pdf` with one change, saved again. */
async function variant(change: (doc: PDFDocument) => void | Promise<void>): Promise<Uint8Array> {
  const doc = await PDFDocument.load(FORM, { updateMetadata: false });
  await change(doc);
  return doc.save({ useObjectStreams: false, updateFieldAppearances: false });
}

/** One appended object, as `setAside` names it. */
const object = (n = 0, alt = 'Modulo di prova'): AsideObject => ({ element: null as unknown as Element, url: `https://example.test/form-${n}.pdf`, alt, domPath: `div[0]/object[${n}]`, label: '' });

/** A gateway that answers every URL with `bytes`. */
const serving = (bytes: Uint8Array, mimeType = 'application/pdf') => ({ getBytes: async () => ({ bytes, mimeType }) }) as unknown as Gateway;

const widgetOf = (doc: PDFDocument, field: string) => doc.getForm().getField(field).acroField.getWidgets()[0].dict;

test('the form loads: its pages, the top of its first page, its fields by full name, the one /TU to copy into /Contents and the three /Contents to copy into /TU', async () => {
  const [loaded] = await loadAppended([object()], serving(FORM), true);
  assert.deepEqual({ pages: loaded.pages, topPt: loaded.topPt, fields: loaded.fields, tuRepairs: loaded.tuRepairs, sigRepairs: loaded.sigRepairs, contentsRepairs: loaded.contentsRepairs, unsigned: loaded.unsigned, classMap: loaded.classMap, dests: loaded.dests, warnings: loaded.warnings, bytes: loaded.bytes === FORM },
    { pages: 1, topPt: 595, fields: ['contribuente.nome', 'contribuente.cap', 'consenso', 'firma'], tuRepairs: 1, sigRepairs: 0, contentsRepairs: 3, unsigned: 0, classMap: [], dests: [], warnings: [], bytes: true });
});

test('loadAppended refuses, by name, every source the spec refuses, each seen with only its own change', async () => {
  const at = 'the appended document at div\\[0\\]/object\\[0\\] \\(https://example\\.test/form-0\\.pdf\\)';
  const refused = async (pattern: string, bytes: Uint8Array, { tagged = true, mime = 'application/pdf', alt = 'Modulo di prova' } = {}) =>
    assert.rejects(loadAppended([object(0, alt)], serving(bytes, mime), tagged), (error: unknown) => error instanceof CasterError && new RegExp(`^caster: ${at} ${pattern}`).test(error.message) && error.element === 'div[0]/object[0]', pattern);
  await refused('carries no alternative text', FORM, { alt: '' });
  await refused('is not a PDF \\(the bytes are text/html\\)', FORM, { mime: 'text/html' });
  await refused('is encrypted', new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'facsimile', 'encrypted.pdf'))));
  await refused('carries document JavaScript', await variant((doc) => { doc.catalog.set(PDFName.of('Names'), doc.context.obj({ JavaScript: { Names: [] } })); }));
  await refused('runs JavaScript when it opens', await variant((doc) => { doc.catalog.set(PDFName.of('OpenAction'), doc.context.obj({ S: 'JavaScript', JS: PDFString.of('app.alert(1)') })); }));
  await refused('carries optional content', await variant((doc) => { doc.catalog.set(PDFName.of('OCProperties'), doc.context.obj({ OCGs: [] })); }));
  await refused('is an XFA form', await variant((doc) => { doc.getForm().acroForm.dict.set(PDFName.of('XFA'), doc.context.obj([])); }));
  // A field with no words: no /TU, no /Contents, no Lbl (second round, 2026-12-17); under 'none' it is printed.
  const wordless = await variant((doc) => { widgetOf(doc, 'firma').delete(PDFName.of('Contents')); });
  await refused('has a field, "firma", with no words a reader could say: no /TU, no /Contents and no Lbl', wordless);
  assert.equal((await loadAppended([object()], serving(wordless), false))[0].fields.length, 4);
  // A Lbl in its Form element is words enough.
  const labelled = await variant((doc) => {
    widgetOf(doc, 'firma').delete(PDFName.of('Contents'));
    const tree = doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict).lookup(PDFName.of('ParentTree'), PDFDict).lookup(PDFName.of('Nums'), PDFArray);
    const form = tree.lookup(tree.asArray().findIndex((n) => String(n) === '4') + 1, PDFDict);
    const kids = form.get(PDFName.of('K'));
    const all = kids instanceof PDFArray ? kids : doc.context.obj([kids]);
    all.push(doc.context.register(doc.context.obj({ Type: 'StructElem', S: 'Lbl', P: tree.get(tree.asArray().findIndex((n) => String(n) === '4') + 1) })));
    form.set(PDFName.of('K'), all);
  });
  assert.equal((await loadAppended([object()], serving(labelled), true))[0].fields.length, 4);
  await refused('has a field, "consenso", with a widget that has no appearance', await variant((doc) => { widgetOf(doc, 'consenso').delete(PDFName.of('AP')); }));
  await refused('draws the field "contribuente.nome" in the font Helvetica, which is not embedded', await variant(async (doc) => {
    const helvetica = await doc.embedFont(StandardFonts.Helvetica);
    const appearance = doc.context.lookup(widgetOf(doc, 'contribuente.nome').lookup(PDFName.of('AP'), PDFDict).get(PDFName.of('N'))) as PDFRawStream;
    appearance.dict.lookup(PDFName.of('Resources'), PDFDict).lookup(PDFName.of('Font'), PDFDict).set(PDFName.of('LiberationSans'), helvetica.ref);
  }));
  const untagged = await variant((doc) => { doc.catalog.delete(PDFName.of('StructTreeRoot')); });
  await refused('has no structure tree, so its pages cannot be read in order under a PDF/UA claim', untagged);
  await refused('is not marked \\(/MarkInfo /Marked true\\)', await variant((doc) => { doc.catalog.delete(PDFName.of('MarkInfo')); }));
  // Under 'none' the two tagging refusals and the missing alt are warnings.
  const [loose] = await loadAppended([object(0, '')], serving(untagged), false);
  assert.deepEqual(loose.warnings.map((w) => w.replace(/^caster: the appended document at \S+ \(\S+\) /u, '')), ['carries no alternative text, so it has no bookmark; the file does not claim PDF/UA', 'has no structure tree, so its pages are grafted untagged; the file does not claim PDF/UA']);
});

test('two appended documents may not share a field name, and a value drawn in a subset font is warned', async () => {
  await assert.rejects(loadAppended([object(0), object(1)], serving(FORM), true), (error: unknown) => error instanceof CasterError && /^caster: the appended document at div\[0\]\/object\[1\] \(https:\/\/example\.test\/form-1\.pdf\) has a field named "contribuente\.nome", and so has the appended document at div\[0\]\/object\[0\]/.test(error.message));
  const subset = await variant((doc) => {
    const ref = doc.getForm().acroForm.dict.lookup(PDFName.of('DR'), PDFDict).lookup(PDFName.of('Font'), PDFDict).get(PDFName.of('LiberationSans'));
    doc.context.lookup(ref, PDFDict).set(PDFName.of('BaseFont'), PDFName.of('ABCDEF+LiberationSans'));
  });
  const [loaded] = await loadAppended([object()], serving(subset), true);
  assert.match(loaded.warnings.join('\n'), /draws its fields' values in ABCDEF\+LiberationSans, a subset/);
});

test('two sources with a parent of one full name and different end fields are refused, and the count of fields stays the end fields\'', async () => {
  // Every top field under a new parent "form1"; `rename` gives the second source its own names below it.
  const under = (rename: (name: string) => string) => variant((doc) => {
    const acro = doc.getForm().acroForm.dict;
    const fields = acro.lookup(PDFName.of('Fields'), PDFArray);
    const parent = doc.context.obj({ T: PDFString.of('form1'), Kids: fields.asArray() });
    const ref = doc.context.register(parent);
    for (const kid of fields.asArray()) {
      const dict = doc.context.lookup(kid, PDFDict);
      dict.set(PDFName.of('T'), PDFString.of(rename(dict.lookup(PDFName.of('T'), PDFString, PDFHexString).decodeText())));
      dict.set(PDFName.of('Parent'), ref);
    }
    acro.set(PDFName.of('Fields'), doc.context.obj([ref]));
  });
  const [first, second] = [await under((name) => name), await under((name) => `b${name}`)];
  const gateway = { getBytes: async (url: string) => ({ bytes: url.endsWith('form-0.pdf') ? first : second, mimeType: 'application/pdf' }) } as unknown as Gateway;
  assert.equal((await loadAppended([object(0)], gateway, true))[0].fields.length, 4);
  await assert.rejects(loadAppended([object(0), object(1)], gateway, true), (error: unknown) => error instanceof CasterError && /^caster: the appended document at div\[0\]\/object\[1\] \(https:\/\/example\.test\/form-1\.pdf\) has a field named "form1", and so has the appended document at div\[0\]\/object\[0\]; a field's name is its value's key, so two cannot share one in one file$/.test(error.message));
});

test('the source\'s RoleMap and IDTree may not clash with the document\'s tree', () => {
  const source = { domPath: 'div[0]/object[0]', roleMap: { Modulo: 'Div' }, ids: ['th-1'] } as unknown as LoadedAppended;
  const elements = [{ type: 'Document', path: 'Document', children: [] }, { type: 'TH', path: 'Document/TH[0]', id: 'th-1', children: [] }] as StructElement[];
  assert.throws(() => clashes(source, elements, [{ type: 'Modulo', mapped: 'Sect' }]), /maps the type Modulo to Div in its RoleMap, and the document maps it to Sect/);
  assert.throws(() => clashes(source, elements, [{ type: 'Modulo', mapped: 'Div' }]), /names the structure element "th-1" in its IDTree, and so does the document/);
  clashes({ ...source, ids: ['form-1'] }, elements, undefined);
});

test('two appended documents may not share a name in their RoleMap, IDTree, ClassMap or destinations, but may map one type to the same type (amended 2026-12-17)', () => {
  const source = (n: number, names: Partial<LoadedAppended> = {}) => ({ domPath: `div[0]/object[${n}]`, roleMap: {}, ids: [], classMap: [], dests: [], ...names }) as unknown as LoadedAppended;
  const refused = (a: Partial<LoadedAppended>, b: Partial<LoadedAppended>, why: RegExp) =>
    assert.throws(() => between(source(0, a), source(1, b)), (error: unknown) => error instanceof CasterError && error.element === 'div[0]/object[1]' && /^caster: the appended documents at div\[0\]\/object\[0\] and div\[0\]\/object\[1\] /.test(error.message) && why.test(error.message));
  refused({ roleMap: { Modulo: 'Div' } }, { roleMap: { Modulo: 'Sect' } }, /map the type Modulo to Div and to Sect in their RoleMap/);
  refused({ ids: ['f-1'] }, { ids: ['f-1'] }, /both name the structure element "f-1" in their IDTree/);
  refused({ classMap: ['Riquadro'] }, { classMap: ['Riquadro'] }, /both name the attribute class "Riquadro" in their ClassMap/);
  refused({ dests: ['quadro-a'] }, { dests: ['quadro-a'] }, /both name the destination "quadro-a"/);
  between(source(0, { roleMap: { Modulo: 'Div' }, ids: ['f-1'], classMap: ['A'], dests: ['a'] }), source(1, { roleMap: { Modulo: 'Div' }, ids: ['f-2'], classMap: ['B'], dests: ['b'] }));
});

// --- the walk side in a page: the strip cut, the list built (FR-001 to FR-003, FR-010, FR-014, FR-015) ---

const DIST = path.join(path.dirname(fileURLToPath(new URL('../package.json', import.meta.url))), 'dist');
const COMMON = path.dirname(fileURLToPath(import.meta.resolve('@beltype/common/errors')));
const FONTS = path.join(FIXTURES, 'specimen', 'fonts');
/** Stands in for the TypeScript writer's module: keeps the list it is handed, then lets the writer refuse it, as the identity recorder does (`scripts/identity.ts`, `CAPTURE_EMIT`). */
const CAPTURE = `import * as real from '/src/emit/structureEmit.js?real';
export * from '/src/emit/structureEmit.js?real';
export async function emitStructure(list, ...rest) { globalThis.__list = list; return real.emitStructure(list, ...rest); }
`;
const OBJECT = (style = '') => `<object type="application/pdf" data="/form.pdf" data-print="append"${style ? ` style="${style}"` : ''}><img alt="Modulo di prova"></object>`;

/** Each page's HTML, as one host strip's pages, printed or set aside in the page. */
async function inPage(pages: string[], run: 'print' | 'setAside', { standard = 'ua-2', rootLabel = '', parked = '', form = FORM as Uint8Array, writer = 'pdf-lib' } = {}): Promise<{ error?: string; element?: string; list?: any; same?: boolean; aside?: string[]; kept?: number; warnings?: string[]; bytes?: Uint8Array; appended?: any[]; counted?: number }> {
  const html = `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Relazione con modulo</title>
<script type="importmap">${JSON.stringify({ imports: { ...Object.fromEntries(['errors', 'data-beltype', 'flags', 'mime'].map((m) => [`@beltype/common/${m}`, `/common/${m}.js`])), '/src/emit/structureEmit.js': '/capture-emit.js' } })}</script>
<style>@font-face { font-family: "Crimson Pro"; src: url("/fonts/CrimsonPro-Variable.ttf"); font-weight: 200 900; }
body { margin: 0; } .s { position: relative; font: 12px "Crimson Pro"; } .p { width: 100mm; height: 140mm; overflow: hidden; }
${rootLabel ? `:root { --pdf-page-label: ${rootLabel}; }` : ''}</style></head>
<body><div class="s">${pages.map((page) => `<div class="p">${page}</div>`).join('')}${parked ? `<div style="position: absolute; left: -10000px">${parked}</div>` : ''}</div></body></html>`;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/') return void response.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    if (url.pathname === '/capture-emit.js') return void response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(CAPTURE);
    if (url.pathname === '/form.pdf') return void response.writeHead(200, { 'Content-Type': 'application/pdf' }).end(form);
    const [root, rel] = url.pathname.startsWith('/common/') ? [COMMON, url.pathname.slice(8)] : url.pathname.startsWith('/fonts/') ? [FONTS, url.pathname.slice(7)] : [DIST, url.pathname.slice(1)];
    const file = path.join(root, rel);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': contentType(file) }).end(fs.readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`);
    await page.evaluate(() => document.fonts.ready);
    const seen = await page.evaluate(async ({ run, standard, writer }) => {
      const load = (p: string) => import(p);
      const caster = await load('/src/index.js');
      const { setAside } = await load('/src/images/appended.js');
      const { domPathOf } = await load('/src/measure/textMeasure.js');
      caster.prepare(document);
      const strip = document.querySelector('.s') as HTMLElement;
      const pageElements = [...strip.querySelectorAll<HTMLElement>('.p')];
      const pt = (px: number) => Math.round(((px * 72) / 96) * 1000) / 1000;
      const pageOfNode = new Map<Element, number>();
      const pages = pageElements.map((element, index) => {
        const box = element.getBoundingClientRect();
        const flow = [...element.children];
        for (const node of flow) pageOfNode.set(node, index);
        return { element, index, flow, flowBox: null, trimBox: null, nominal: { widthPt: pt(box.width), heightPt: pt(box.height) }, declaredPx: { widthPx: box.width, heightPx: box.height }, contentArea: element, continuations: [] };
      });
      // Cicero's shape, where `parked` is given: the original sits outside the pages, unrendered, and the page shows the presenter's copy, paired with it.
      const twinOf = (e: Element) => (e.getAttribute('is') === 'beltype-facsimile' ? strip.querySelector('.s > div:not(.p) > object') : null);
      const host = { strip, probeRoot: strip, pageElements, pages, pageOfNode, twinOf, transparent: () => false, lang: 'it', pageElementOf: (e: Element) => e.closest('.p'), backgrounds: [] };
      try {
        if (run === 'setAside') {
          const cut = setAside(host, (e: Element) => domPathOf(e, document.body));
          return { same: cut.strip === host, aside: cut.aside.map((o: any) => `${o.url} ${o.alt} ${o.label}`), kept: cut.strip.pages.length };
        }
        const out = await caster.print({ document, created: '2026-12-16T10:20:30.456Z', strip: host }, { standard, writer });
        let latin1 = '';
        for (const byte of out.bytes as Uint8Array) latin1 += String.fromCharCode(byte);
        return { warnings: out.report.warnings, appended: out.report.appended, counted: out.report.timing.pages, base64: btoa(latin1) };
      } catch (e: any) {
        const list = (globalThis as any).__list;
        return { error: String(e.message), element: e.element, ...(list ? { list: JSON.parse(JSON.stringify({ ...list, resources: { ...list.resources, blobs: Object.keys(list.resources.blobs) } })) } : {}) };
      }
    }, { run, standard, writer });
    const { base64, ...rest } = seen as typeof seen & { base64?: string };
    return base64 === undefined ? rest : { ...rest, bytes: new Uint8Array(Buffer.from(base64, 'base64')) };
  } finally {
    await browser.close();
    server.close();
  }
}

test('a document that ends in an appended form: its page set aside, the list carrying the source, its fragment, its bookmark and its label; the TypeScript writer refuses it', async () => {
  const seen = await inPage(['<h1>Relazione</h1><p>Il corpo del documento.</p>', '<p>La seconda pagina.</p>', OBJECT("--pdf-page-label: decimal start 1 'Allegato 1, p. '")], 'print', { rootLabel: 'lower-roman' });
  assert.match(String(seen.error), /the TypeScript writer does not graft an appended document; print with writer: 'forme'/);
  const list = seen.list;
  assert.ok(list, 'the writer was handed the list');
  assert.deepEqual({ pages: list.pages.length, pageCount: list.info.pageCount }, { pages: 2, pageCount: 3 });
  assert.deepEqual(list.resources.appended.map((a: any) => ({ ...a, blob: list.resources.blobs.includes(a.blob) })), [{ blob: true, url: `${new URL(list.resources.appended[0].url).origin}/form.pdf`, pages: 1 }]);
  const elements = list.structure.elements;
  const fragment = elements.length - 1;
  assert.deepEqual(elements[fragment], { type: 'DocumentFragment', path: 'Document/DocumentFragment[0]', children: [], appended: 0 });
  assert.equal(elements[0].children.at(-1), fragment, 'the fragment is the root\'s last child');
  assert.ok(!elements.some((e: any) => e.type === 'Figure'), 'no Figure stands for the form');
  assert.deepEqual(list.outline.at(-1), { element: fragment, title: 'Modulo di prova', level: 1, page: 2, topPt: 595 });
  assert.deepEqual(list.pageLabels, [{ page: 0, label: { style: 'r', prefix: '', start: 1 } }, { page: 2, label: { style: 'D', prefix: 'Allegato 1, p. ', start: 1 } }]);
});

test('under Cicero\'s shape the copy is set aside by its twin and the parked original makes nothing, so a rotated page, which a facsimile refuses, is appended: no Figure, one fragment', async () => {
  const copy = '<object is="beltype-facsimile" data-src="/form.pdf" data-page="1" role="img" aria-label="Modulo di prova"></object>';
  const rotated = await variant((doc) => { doc.getPage(0).setRotation(degrees(90)); });
  const seen = await inPage(['<p>Uno.</p>', copy], 'print', { parked: OBJECT(), form: rotated });
  assert.match(String(seen.error), /the TypeScript writer does not graft/);
  const elements = seen.list.structure.elements;
  assert.deepEqual({ pages: seen.list.pages.length, figures: elements.filter((e: any) => e.type === 'Figure').length, fragments: elements.filter((e: any) => e.appended !== undefined).length }, { pages: 1, figures: 0, fragments: 1 });
});

test('setAside leaves a document with no appended object as it is, the same strip', async () => {
  assert.deepEqual(await inPage(['<p>Uno.</p>', '<p>Due.</p>'], 'setAside'), { same: true, aside: [], kept: 2 });
});

test('an appended object is refused by name where it shares a page, is followed by content, sits inside content, or opens the document; and under an archival claim', async () => {
  const refused = async (pages: string[], pattern: RegExp, options = {}) => {
    const seen = await inPage(pages, 'print', options);
    assert.match(String(seen.error), pattern);
    assert.match(String(seen.element), /object\[0\]$/);
  };
  await refused(['<p>Uno.</p>', `<p>Due.</p>${OBJECT()}`], /^caster: the appended document at \S+ shares page 2 with the body's content, at \S+; an appended document stands alone after the body/);
  await refused(['<p>Uno.</p>', OBJECT(), '<p>Tre.</p>'], /^caster: the appended document at \S+ is followed by the body's content, at \S+ on page 3/);
  await refused(['<p>Uno.</p>', `<section>${OBJECT()}</section>`], /^caster: the appended document at \S+ is inside other content, at \S+/);
  await refused([OBJECT()], /^caster: the appended document at \S+ is on the first page, so the document has no body/);
  await refused(['<p>Uno.</p>', OBJECT()], /^caster: the appended document at \S+ is another PDF, which Caster copies as it is and does not read, so it cannot stand behind it under a-4/, { standard: 'ua-2,a-4' });
});

test('a label on the appended object where the root declares none opens a decimal run at the first page (second round, 2026-12-17)', async () => {
  const seen = await inPage(['<p>Uno.</p>', OBJECT("--pdf-page-label: decimal start 1 'Allegato, p. '")], 'print');
  assert.match(String(seen.error), /the TypeScript writer does not graft/);
  assert.deepEqual(seen.list.pageLabels, [{ page: 0, label: { style: 'D', prefix: '', start: 1 } }, { page: 1, label: { style: 'D', prefix: 'Allegato, p. ', start: 1 } }]);
});

// --- end to end under forme: the file itself (SC-001, SC-002, SC-005; the bookmark and the label; the 1.7 road) ---

/** Every terminal field by full name, with its `/V` as the file writes it. */
async function values(bytes: Uint8Array): Promise<Record<string, string>> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return Object.fromEntries(doc.getForm().getFields().map((f) => [f.getName(), String(f.acroField.dict.lookup(PDFName.of('V')) ?? '')]));
}

/** qpdf's and veraPDF's verdicts on a file, each null where the tool is not on the path. */
function verdicts(bytes: Uint8Array, flavour: 'ua1' | 'ua2'): { qpdf: string | null; failed: string[] | null } {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'caster-appended-')), 'appended.pdf');
  fs.writeFileSync(file, bytes);
  const qpdf = spawnSync('qpdf', ['--check', file], { encoding: 'utf8' });
  const vera = spawnSync('verapdf', ['--flavour', flavour, '--format', 'json', file], { encoding: 'utf8', maxBuffer: 1 << 28 });
  return {
    qpdf: qpdf.error ? null : `${qpdf.status} ${qpdf.stderr.trim()}`.trim(),
    failed: vera.error || !vera.stdout ? null : JSON.parse(vera.stdout).report.jobs.flatMap((job: any) => job.validationResult.flatMap((result: any) => result.details.ruleSummaries.map((rule: any) => `${rule.clause} t${rule.testNumber} (${rule.failedChecks})`)))
  };
}

/**
 * Sign `fields` of `bytes` one after another with pyHanko, each an incremental update as PAdES signs, with a certificate made here for the test, then validate every signature against it (amended 2026-12-17: the fields are proved signable by signing them). Null where pyhanko or openssl is not on the path.
 */
function signedBy(bytes: Uint8Array, fields: string[]): { signed: Uint8Array; summary: string; ok: boolean } | null {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'caster-signed-'));
  const at = (name: string) => path.join(dir, name);
  const cert = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', at('key.pem'), '-out', at('cert.pem'), '-days', '2', '-subj', '/CN=Caster test signer', '-addext', 'keyUsage=critical,digitalSignature,nonRepudiation'], { encoding: 'utf8' });
  if (cert.error) return null;
  assert.equal(cert.status, 0, cert.stderr);
  fs.writeFileSync(at('0.pdf'), bytes);
  // The stamp's words in an embedded font: pyHanko's default stamp draws them in Courier, not embedded, which PDF/UA-2 8.4.5.5.1 refuses in the signer's revision; and in one drawn at 1000 units to the em, since pyHanko 0.38.2 writes /W in the font's own units, which 8.4.5.6 refuses for a font of 2048.
  const font = path.join(FIXTURES, 'roads', 'fonts', 'SourceSansPro-Regular.otf');
  fs.writeFileSync(at('pyhanko.yml'), `stamp-styles:\n  caster:\n    type: text\n    stamp-text: "Firmato da %(signer)s\\n%(ts)s"\n    text-box-style:\n      font: ${JSON.stringify(font)}\n`);
  for (const [n, field] of fields.entries()) {
    const sign = spawnSync('pyhanko', ['--config', at('pyhanko.yml'), 'sign', 'addsig', '--style-name', 'caster', '--field', field, '--existing-only', '--use-pades', 'pemder', '--key', at('key.pem'), '--cert', at('cert.pem'), '--no-pass', at(`${n}.pdf`), at(`${n + 1}.pdf`)], { encoding: 'utf8' });
    if (sign.error) return null;
    assert.equal(sign.status, 0, `pyHanko signs ${field}: ${sign.stderr}`);
  }
  const signed = new Uint8Array(fs.readFileSync(at(`${fields.length}.pdf`)));
  const check = spawnSync('pyhanko', ['sign', 'validate', '--trust', at('cert.pem'), '--no-revocation-check', '--pretty-print', at(`${fields.length}.pdf`)], { encoding: 'utf8' });
  return { signed, summary: check.stdout, ok: check.status === 0 };
}

/** The body, two pages, and the form after it under the author's label. */
const BODY = ['<h1>Relazione</h1><p>Il corpo del documento.</p>', '<p>La seconda pagina.</p>', OBJECT("--pdf-page-label: decimal start 1 'Allegato 1, p. '")];

/** Print the body with `form` appended through forme, and hold the file to the source: its pages, every field's value, qpdf and veraPDF where they are on the path. */
async function grafted(t: { diagnostic: (message: string) => void }, form: Uint8Array, standard = 'ua-2', unsigned: string[] = []) {
  const seen = await inPage(BODY, 'print', { form, writer: 'forme', standard, rootLabel: 'lower-roman' });
  assert.equal(seen.error, undefined, seen.error);
  const bytes = seen.bytes!;
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const source = await PDFDocument.load(form, { updateMetadata: false });
  assert.equal(doc.getPageCount(), 2 + source.getPageCount());
  assert.equal(seen.counted, doc.getPageCount(), 'the report counts the pages of the file, appended ones included');
  assert.deepEqual(await values(bytes), { ...await values(form), ...Object.fromEntries(unsigned.map((name) => [name, ''])) }, 'every field, with the value the source has (SC-002), a signed one unsigned');
  const checked = verdicts(bytes, standard === 'ua-1' ? 'ua1' : 'ua2');
  if (checked.qpdf === null) t.diagnostic('qpdf is not on the path');
  if (checked.failed === null) t.diagnostic('verapdf is not on the path');
  return { seen, bytes, doc, checked };
}

test('printed through forme, the form is grafted after the body: its page, its fields with their values, its bookmark and its label; qpdf and veraPDF ua2 pass; two prints are the same bytes', async (t) => {
  const { seen, bytes, doc, checked } = await grafted(t, FORM);
  if (checked.qpdf !== null) assert.equal(checked.qpdf, '0', 'qpdf --check (SC-001)');
  if (checked.failed !== null) assert.deepEqual(checked.failed, [], 'veraPDF ua2 (SC-001)');
  const again = await inPage(BODY, 'print', { form: FORM, writer: 'forme', rootLabel: 'lower-roman' });
  assert.ok(Buffer.from(again.bytes!).equals(Buffer.from(bytes)), 'two prints with one created, one file (SC-005)');
  const last = doc.catalog.lookup(PDFName.of('Outlines'), PDFDict).lookup(PDFName.of('Last'), PDFDict);
  assert.equal(last.lookup(PDFName.of('Title'), PDFString, PDFHexString).decodeText(), 'Modulo di prova');
  // In a 2.0 file a bookmark names its structure element, as every heading's does: here the fragment.
  assert.equal(String(last.lookup(PDFName.of('Dest'), PDFArray).lookup(0, PDFDict).get(PDFName.of('S'))), '/DocumentFragment', 'the bookmark opens the fragment');
  const nums = doc.catalog.lookup(PDFName.of('PageLabels'), PDFDict).lookup(PDFName.of('Nums'), PDFArray).asArray();
  const runs = [];
  for (let i = 0; i < nums.length; i += 2) {
    const label = doc.context.lookup(nums[i + 1], PDFDict);
    runs.push(`${nums[i]} ${label.get(PDFName.of('S'))} ${label.lookupMaybe(PDFName.of('P'), PDFString, PDFHexString)?.decodeText() ?? ''}`.trim());
  }
  assert.deepEqual(runs, ['0 /r', '2 /D Allegato 1, p.']);
  assert.deepEqual(seen.appended!.map(({ url, ...rest }) => ({ ...rest, url: new URL(url).pathname })), [{ url: '/form.pdf', domPath: seen.appended![0].domPath, pages: 1, fields: 4, tuRepairs: 1, sigRepairs: 0, contentsRepairs: 3, unsigned: 0, warnings: [] }]);
});

test('an unsigned signature field with no appearance is given an empty one and counted; the printed field is signed by pyHanko and the signature verifies (amended 2026-12-17)', async (t) => {
  const bare = await variant((doc) => { widgetOf(doc, 'firma').delete(PDFName.of('AP')); });
  const [loaded] = await loadAppended([object()], serving(bare), true);
  assert.equal(loaded.sigRepairs, 1);
  const { seen, bytes, doc, checked } = await grafted(t, bare);
  assert.equal(seen.appended![0].sigRepairs, 1);
  const appearance = doc.context.lookup(widgetOf(doc, 'firma').lookup(PDFName.of('AP'), PDFDict).get(PDFName.of('N'))) as PDFRawStream;
  assert.deepEqual(appearance.dict.lookup(PDFName.of('BBox'), PDFArray).asArray().map(Number), [0, 0, 200, 40], 'empty, the size of the /Rect');
  if (checked.qpdf !== null) assert.equal(checked.qpdf, '0', 'qpdf --check');
  if (checked.failed !== null) assert.deepEqual(checked.failed, [], 'veraPDF ua2');
  const signature = signedBy(bytes, ['firma']);
  if (signature === null) return t.diagnostic('pyhanko or openssl is not on the path');
  assert.ok(signature.ok, signature.summary);
  const after = verdicts(signature.signed, 'ua2');
  if (after.qpdf !== null) assert.equal(after.qpdf, '0', 'qpdf --check on the signed file');
  if (after.failed !== null) assert.deepEqual(after.failed, [], 'veraPDF ua2 on the signed file');
});

test('a signed source is grafted: its field unsigned, counted and warned, drawn empty, the signed original attached to its fragment byte for byte; the printed field is signed again (second round, 2026-12-17)', async (t) => {
  const source = signedBy(FORM, ['firma']);
  if (source === null) return t.diagnostic('pyhanko or openssl is not on the path');
  assert.ok(source.ok, source.summary);
  const { seen, bytes, doc, checked } = await grafted(t, source.signed, 'ua-2', ['firma']);
  assert.deepEqual({ unsigned: seen.appended![0].unsigned, sigRepairs: seen.appended![0].sigRepairs }, { unsigned: 1, sigRepairs: 0 });
  assert.match(seen.warnings!.join('\n'), /has a signed signature field, "firma", which arrives unsigned: a signature cannot survive the copy\. The signed original is attached to the print, where it still verifies/);
  const appearance = doc.context.lookup(widgetOf(doc, 'firma').lookup(PDFName.of('AP'), PDFDict).get(PDFName.of('N'))) as PDFRawStream;
  assert.equal(appearance.contents.length, 0, 'drawn empty, the stamp left behind');
  const fragment = doc.context.enumerateIndirectObjects().map(([, o]) => o).find((o): o is PDFDict => o instanceof PDFDict && String(o.get(PDFName.of('S'))) === '/DocumentFragment')!;
  const spec = fragment.lookup(PDFName.of('AF'), PDFArray).lookup(0, PDFDict);
  assert.deepEqual([String(spec.get(PDFName.of('AFRelationship'))), spec.lookup(PDFName.of('UF'), PDFString, PDFHexString).decodeText()], ['/Source', 'form.pdf']);
  const attached = spec.lookup(PDFName.of('EF'), PDFDict).lookup(PDFName.of('F')) as PDFRawStream;
  assert.ok(Buffer.from(attached.contents).equals(Buffer.from(source.signed)), 'the signed original, byte for byte, so its signature verifies as it did');
  const files = doc.catalog.lookup(PDFName.of('Names'), PDFDict).lookup(PDFName.of('EmbeddedFiles'), PDFDict).lookup(PDFName.of('Names'), PDFArray);
  assert.equal(files.lookup(1), spec, 'listed where a reader lists attachments');
  if (checked.qpdf !== null) assert.equal(checked.qpdf, '0', 'qpdf --check');
  if (checked.failed !== null) assert.deepEqual(checked.failed, [], 'veraPDF ua2');
  const again = signedBy(bytes, ['firma']);
  assert.ok(again!.ok, again!.summary);
});

test('the PDF 1.7 road under ua-1: the form grafted under a Part, each field given its /TU, and veraPDF ua1 passes (second round, 2026-12-17)', async (t) => {
  const { checked } = await grafted(t, FORM, 'ua-1');
  if (checked.qpdf !== null) assert.equal(checked.qpdf, '0', 'qpdf --check');
  if (checked.failed !== null) assert.deepEqual(checked.failed, [], 'veraPDF ua1, which failed 7.18.1-3 on the three fields with a /Contents and no /TU');
});

test('a form whose tree holds a /Ref and an associated file keeps both, and qpdf and veraPDF ua2 pass', async (t) => {
  const { doc, checked } = await grafted(t, new Uint8Array(fs.readFileSync(path.join(FIXTURES, 'appended', 'refs.pdf'))));
  if (checked.qpdf !== null) assert.equal(checked.qpdf, '0', 'qpdf --check');
  if (checked.failed !== null) assert.deepEqual(checked.failed, [], 'veraPDF ua2');
  const elements = doc.context.enumerateIndirectObjects().map(([, object]) => object).filter((object): object is PDFDict => object instanceof PDFDict && object.has(PDFName.of('S')));
  const paragraph = elements.find((element) => String(element.get(PDFName.of('S'))) === '/P' && element.has(PDFName.of('Ref')))!;
  const heading = paragraph.lookup(PDFName.of('Ref'), PDFArray).lookup(0, PDFDict);
  assert.equal(String(heading.get(PDFName.of('S'))), '/H1');
  assert.equal(heading.lookup(PDFName.of('AF'), PDFArray).lookup(0, PDFDict).lookup(PDFName.of('Desc'), PDFString, PDFHexString).decodeText(), 'The heading as MathML');
});

test('the F24, under CASTER_F24: its 279 fields with their values, qpdf and veraPDF ua2', { skip: process.env.CASTER_F24 ? false : 'CASTER_F24 names no filled F24' }, async (t) => {
  const f24 = new Uint8Array(fs.readFileSync(process.env.CASTER_F24!));
  const { bytes, checked } = await grafted(t, f24);
  assert.equal(Object.keys(await values(bytes)).length, 279);
  if (checked.qpdf !== null) assert.equal(checked.qpdf, '0', 'qpdf --check (SC-001)');
  if (checked.failed !== null) assert.deepEqual(checked.failed, [], 'veraPDF ua2 (SC-001)');
  // Its two signature fields, unsigned and with no appearance, signed one after the other (amended 2026-12-17).
  const signature = signedBy(bytes, ['firma', 'firma_iban']);
  if (signature === null) return t.diagnostic('pyhanko or openssl is not on the path');
  assert.ok(signature.ok, signature.summary);
  const after = verdicts(signature.signed, 'ua2');
  if (after.qpdf !== null) assert.equal(after.qpdf, '0', 'qpdf --check on the signed file');
  if (after.failed !== null) assert.deepEqual(after.failed, [], 'veraPDF ua2 on the signed file');
});
