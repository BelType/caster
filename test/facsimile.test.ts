/**
 * The facsimile refuses what a copied page cannot show, and two files with the same bytes are one file (DESIGN.md S80).
 *
 * @remarks
 * The fixtures are written by `fixtures/facsimile/make-pdf.mjs`. Each case prints a page of figures in Cicero's presented shape. Run with `CASTER_WRITER=forme` for forme's writer. It serves `dist/`, so run `pnpm run build` first.
 *
 * @packageDocumentation
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as mupdf from 'mupdf';
import { contentType } from '@beltype/common/mime';
import { launchBrowser } from './launch.ts';
import { WRITER } from './writer.ts';

const PACKAGE = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const DIST = path.join(PACKAGE, 'dist');
const FIXTURES = path.join(PACKAGE, 'fixtures', 'facsimile');
const COMMON = path.dirname(fileURLToPath(import.meta.resolve('@beltype/common/errors')));

/** Print one page holding a 100 px facsimile of each file in `files`; a name is served from the fixtures, `again/` standing for a second address of the same bytes. */
async function print(files: string[]): Promise<{ error?: string; element?: string; warnings?: string[]; bytes?: Uint8Array }> {
  const figures = files.map((file) => `<object is="beltype-facsimile" data-src="/${file}" data-page="1" role="img" aria-label="${file}" style="display:block;width:100px;height:100px"></object>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Facsimiles</title>
<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(['errors', 'data-beltype', 'flags', 'mime'].map((m) => [`@beltype/common/${m}`, `/common/${m}.js`])) })}</script>
<style>@font-face { font-family: S; src: url("/font.otf"); } body { margin: 0; font: 12px S; } p { margin: 0; line-height: 16px; } .p { position: relative; width: 100mm; height: 140mm; overflow: hidden; }</style></head>
<body><div class="s"><div class="p">${figures}<p>Facsimiles.</p></div></div></body></html>`;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/') return void response.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    if (url.pathname === '/font.otf') return void response.writeHead(200, { 'Content-Type': 'font/otf' }).end(fs.readFileSync(path.join(PACKAGE, 'fixtures', 'roads', 'fonts', 'SourceSansPro-Regular.otf')));
    const [root, rel] = url.pathname.startsWith('/common/') ? [COMMON, url.pathname.slice(8)]
      : url.pathname.endsWith('.pdf') ? [FIXTURES, path.basename(url.pathname)] : [DIST, url.pathname.slice(1)];
    const file = path.join(root, rel);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': contentType(file) }).end(fs.readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`);
    const seen = await page.evaluate(async (writer) => {
      const load = (p: string) => import(p);
      const caster = await load('/src/index.js');
      caster.prepare(document);
      const strip = document.querySelector('.s') as HTMLElement;
      const element = strip.querySelector<HTMLElement>('.p')!;
      const box = element.getBoundingClientRect();
      const nominal = { widthPt: (box.width * 72) / 96, heightPt: (box.height * 72) / 96 };
      const host = { strip, probeRoot: strip, pageElements: [element], pages: [{ element, index: 0, flow: [...element.children], flowBox: null, trimBox: null, nominal, declaredPx: { widthPx: box.width, heightPx: box.height }, contentArea: element, continuations: [] }], pageOfNode: new Map([...element.children].map((node) => [node, 0])), twinOf: () => null, transparent: () => false, lang: 'en', pageElementOf: () => element, backgrounds: [] };
      try {
        const out = await caster.print({ document, created: '2026-12-27T00:00:00.000Z', strip: host }, { writer });
        let latin1 = '';
        for (const byte of out.bytes as Uint8Array) latin1 += String.fromCharCode(byte);
        return { warnings: out.report.warnings as string[], base64: btoa(latin1) };
      } catch (e: any) {
        return { error: String(e.message), element: e.element as string };
      }
    }, WRITER);
    const { base64, ...rest } = seen as typeof seen & { base64?: string };
    return base64 === undefined ? rest : { ...rest, bytes: new Uint8Array(Buffer.from(base64, 'base64')) };
  } finally {
    await browser.close();
    server.close();
  }
}

test('a facsimile page with a stamp, a link with a border or a layer switched off is refused by name, naming the element', async () => {
  for (const [file, why] of [
    ['stamped.pdf', /whose page 1 carries an annotation \(Stamp\) that a copied page cannot show; save it flattened$/],
    ['bordered.pdf', /whose page 1 carries an annotation \(Link\) that a copied page cannot show; save it flattened$/],
    ['hidden-layer.pdf', /which carries layers that are not all shown \(\/OCProperties\); save it flattened$/],
  ] as const) {
    const seen = await print([file]);
    assert.match(String(seen.error), why, file);
    assert.match(String(seen.error), new RegExp(`^caster: the facsimile at \\S+ names \\S+/${file.replace('.', '\\.')}, `), file);
    assert.match(String(seen.element), /object\[0\]$/, file);
  }
});

test('links that paint nothing and layers that are all on print, and the report says the links do not work on the copy', async () => {
  const linked = await print(['linked.pdf']);
  assert.equal(linked.error, undefined);
  assert.equal(linked.warnings!.filter((w) => /^caster: the facsimile at \S+ names \S+\/linked\.pdf, whose page 1 carries 2 links; they do not work on the copied page$/.test(w)).length, 1, linked.warnings!.join('\n'));
  const layers = await print(['layers-on.pdf']);
  assert.equal(layers.error, undefined);
  assert.ok(!layers.warnings!.some((w) => w.includes('links')), layers.warnings!.join('\n'));
});

test('the same bytes at a second address are one form, and each figure draws its own page', async () => {
  const seen = await print(['red.pdf', 'again/red.pdf', 'blue.pdf']);
  assert.equal(seen.error, undefined);
  const doc = mupdf.Document.openDocument(seen.bytes!, 'application/pdf') as mupdf.PDFDocument;
  const forms: string[] = [];
  doc.findPage(0).get('Resources').get('XObject').forEach((_: mupdf.PDFObject, name: string | number) => { forms.push(String(name)); });
  assert.equal(forms.length, 2, forms.join(' '));
  const pixmap = doc.loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false);
  const at = (figure: number) => Array.from(pixmap.getPixels().subarray((Math.round((figure * 75 + 37) ) * pixmap.getWidth() + 37) * 3).slice(0, 3)).map((v) => (v > 128 ? 1 : 0)).join('');
  assert.deepEqual([at(0), at(1), at(2)], ['100', '100', '001']);
});
