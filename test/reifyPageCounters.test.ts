/**
 * A pseudo that reads the page number waits for the pages, and then reads the page it stands on.
 *
 * `counter(page)` and `counter(pages)` have no value before an engine cuts. `prepare` used to make such a pseudo a real span anyway, resolving both to 0, so a running footer "Pagina 2 di 3" printed "Pagina 0 di 0" on every page, under either printer, and a "3 pagine" in the flow printed "0 pagine" (the tester's administrative documents, 2026-11-03). And Cicero resets the two on the page host, inside the root's shadow, while a running element's copy and a fragment stand in the root's light DOM, slotted into the page: the second moment's walk, which follows the light tree, found no `page` counter there either. The page below is that shape, without Cicero: a host in a shadow tree resets `page 2 pages 3`, and the light element slotted into it reads both.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as mupdf from 'mupdf';
import { launchBrowser } from './launch.ts';
import { cutAndPrint, SMALL_PAGE } from './cut.ts';
import { contentType } from '@beltype/common/mime';

const PACKAGE = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const DIST = path.join(PACKAGE, 'dist');
const COMMON = path.dirname(fileURLToPath(import.meta.resolve('@beltype/common/errors')));

const PAGE = `<!doctype html><html lang="it"><head><meta charset="utf-8">
<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(['errors', 'data-beltype', 'flags', 'mime'].map((m) => [`@beltype/common/${m}`, `/common/${m}.js`])) })}</script>
<style>
.pc::after { content: counter(page); }
.pt::after { content: counter(pages); }
.n { counter-reset: n 4; }
.n::after { content: counter(n); }
</style></head><body><div id="strip"><div class="piede">Pagina <span class="pc"></span> di <span class="pt"></span></div><p class="n">Nota </p></div></body></html>`;

// A merged batch: each letter resets the page counter, so a letter stands before the running footer in the light tree. Under Cicero the two are slotted into different pages, and the footer's page host, not the letter, is the reset Chromium reads (Codeberg Caster issue 22: "Pagina 1/4" on all four pages).
const MERGED = PAGE.replace('<div id="strip">', '<div id="strip"><section class="avviso" slot="one">Lettera</section>').replace('<div class="piede">', '<div class="piede" slot="two">').replace('</style>', '.avviso { counter-reset: page 1; }\n</style>');

function serve(html = PAGE): Promise<http.Server> {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/') return void response.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    const [root, rel] = url.pathname.startsWith('/common/') ? [COMMON, url.pathname.slice(8)] : [DIST, url.pathname.slice(1)];
    const file = path.join(root, rel);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': contentType(file) }).end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

test('counter(page) and counter(pages) wait for the pages, then read the page host the element is slotted into', async () => {
  const server = await serve();
  const port = (server.address() as { port: number }).port;
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/`);
    const { first, prepared, second } = await page.evaluate(async () => {
      const load = (p: string) => import(p);
      const { prepare } = await load('/src/adapters/prepare.js');
      const { reify } = await load('/src/adapters/reify.js');
      const text = () => document.querySelector('.piede')!.textContent;
      const first = prepare(document);
      const prepared = text();
      // The pages, as Cicero builds them: the strip's light DOM slotted into a page whose host resets the page's own two counters.
      const strip = document.getElementById('strip')!;
      const pageHost = strip.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'));
      pageHost.style.counterReset = 'page 2 pages 3';
      pageHost.appendChild(document.createElement('slot'));
      reify(document);
      return { first: { deferred: first.deferred, generated: first.generated.map((g: { text: string }) => g.text) }, prepared, second: text() };
    });
    assert.equal(first.deferred.length, 2, `both page counters are left for the second moment (${JSON.stringify(first.deferred)})`);
    assert.match(first.deferred[0]!, /pc::after$/);
    assert.match(first.deferred[1]!, /pt::after$/);
    assert.deepEqual(first.generated, ['4'], 'an author counter is still made real before the cut');
    assert.equal(prepared, 'Pagina  di ', 'no number is frozen before the pages exist');
    assert.equal(second, 'Pagina 2 di 3', 'the second moment reads the page host');
  } finally {
    await browser.close();
    server.close();
  }
});

test('a page counter reset by an earlier sibling, on another page, reads the footer\'s own page host', async () => {
  const server = await serve(MERGED);
  const port = (server.address() as { port: number }).port;
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/`);
    const footer = await page.evaluate(async () => {
      const load = (p: string) => import(p);
      const { prepare } = await load('/src/adapters/prepare.js');
      const { reify } = await load('/src/adapters/reify.js');
      prepare(document);
      // Two pages: the letter on the first, the footer on the second.
      const root = document.getElementById('strip')!.attachShadow({ mode: 'open' });
      for (const [slot, reset] of [['one', 'page 1 pages 4'], ['two', 'page 2 pages 4']]) {
        const host = root.appendChild(document.createElement('div'));
        host.style.counterReset = reset;
        host.appendChild(Object.assign(document.createElement('slot'), { name: slot }));
      }
      reify(document);
      return document.querySelector('.piede')!.textContent;
    });
    assert.equal(footer, 'Pagina 2 di 4', 'the footer reads its own page, not the letter that reset the counter before it');
  } finally {
    await browser.close();
    server.close();
  }
});

test('a generated span the page delivered, in a clone whose original reads nothing, leaves the pairing', async () => {
  const server = await serve();
  const port = (server.address() as { port: number }).port;
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/`);
    const seen = await page.evaluate(async () => {
      const { pairTrees } = await import('/src/adapters/cicero.js' as string);
      const html = (text: string) => Object.assign(document.createElement('section'), { innerHTML: text });
      // `span::before { content: string(family) }`: an original stands on no page and reads nothing, and its clone reads the family's name.
      const source = html('<p><span class="s"><em>a</em></span></p>');
      const clone = html('<p><span class="s"><span class="caster-generated">Family</span><em>a</em></span></p>');
      const twins = new Map<Element, Element>();
      pairTrees(clone, source, twins, () => '', false);
      const generated = clone.querySelector('.caster-generated')!;
      return { generatedHasTwin: twins.has(generated), emPaired: twins.get(clone.querySelector('em')!) === source.querySelector('em') };
    });
    assert.deepEqual(seen, { generatedHasTwin: false, emPaired: true });
  } finally {
    await browser.close();
    server.close();
  }
});

/** Each page's lines, as a reader extracts them. */
async function pageLines(body: string, css: string): Promise<string[][]> {
  const printed = await cutAndPrint(body, SMALL_PAGE + css);
  if (!printed.bytes) throw new Error(`refused: ${printed.refused}`);
  const doc = mupdf.Document.openDocument(printed.bytes, 'application/pdf');
  return Array.from({ length: doc.countPages() }, (_, i) => doc.loadPage(i).toStructuredText('preserve-whitespace').asText().split('\n').map((line) => line.trim()).filter(Boolean));
}

const lines = (n: number, word: string) => Array.from({ length: n }, (_, i) => `<li>${word}${i + 1}</li>`).join('');

test('a running footer reads the counter its own page starts with', async () => {
  const pages = await pageLines('<div class="f"></div><h2>one</h2><h2>two</h2><h2>three</h2>', `
    body { counter-reset: al; } h2 { font: inherit; counter-increment: al; break-after: page; }
    h2:last-of-type { break-after: auto; }
    .f { position: running(f); } .f::after { content: "Annex " counter(al) ", page " counter(page); }
    @page { @bottom-center { content: element(f); font: 12px F; } }`);
  assert.deepEqual(pages.map((page) => page.at(-1)), ['Annex 0, page 1', 'Annex 1, page 2', 'Annex 2, page 3']);
});

const NUMBERED = 'ol { list-style: none; padding: 0; margin: 0; counter-reset: i; } li { counter-increment: i; } li::before { content: counters(i, ".") " p" counter(page) " "; }';

test('a nested list cut by the page goes on with the right numbers', async () => {
  const pages = await pageLines(`${'<p>x</p>'.repeat(5)}<ol><li>a</li><li>b<ol>${lines(5, 'b')}</ol></li><li>c</li></ol>`, NUMBERED);
  assert.deepEqual(pages[0]!.slice(5), ['1 p1 a', '2 p1 b', '2.1 p1 b1', '2.2 p1 b2', '2.3 p1 b3']);
  assert.deepEqual(pages[1]!.slice(0, 2), ['2.4 p2 b4', '2.5 p2 b5']);
});

test('the outer item after a cut nested list keeps its number', { todo: 'next Cicero' }, async () => {
  const pages = await pageLines(`${'<p>x</p>'.repeat(5)}<ol><li>a</li><li>b<ol>${lines(5, 'b')}</ol></li><li>c</li></ol>`, NUMBERED);
  assert.deepEqual(pages[1], ['2.4 p2 b4', '2.5 p2 b5', '3 p2 c']);
});

test('the items a page keeps without showing them count nothing and print nothing', async () => {
  const pages = await pageLines(`<ol>${lines(14, 'w')}</ol>`, NUMBERED);
  const items = (from: number, to: number, page: number) => Array.from({ length: to - from + 1 }, (_, i) => `${from + i} p${page} w${from + i}`);
  assert.deepEqual(pages, [items(1, 10, 1), items(11, 14, 2)]);
});

test('a counter raised on a ::before is raised for what reads it later', async () => {
  const pages = await pageLines('<h2>one</h2><p class="x">a</p><h2 class="next">two</h2><p class="x">b</p>', `
    body { counter-reset: s; } h2 { font: inherit; } .next { break-before: page; }
    h2::before { counter-increment: s; content: counter(s) " "; }
    .x::after { content: " " counter(s) " p" counter(page); }`);
  assert.deepEqual(pages, [['1 one', 'a 1 p1'], ['2 two', 'b 2 p2']]);
});

test('counters(page) in the flow waits for the pages', async () => {
  const pages = await pageLines('<p class="x">a</p><p class="x next">b</p>', '.next { break-before: page; } .x::after { content: " " counters(page, "."); }');
  assert.deepEqual(pages, [['a 1'], ['b 2']]);
});

test('a list marker that reads the page waits for the pages', async () => {
  const pages = await pageLines(`<ol>${lines(12, 'w')}</ol>`, 'ol { margin: 0; padding-left: 40px; } li::marker { content: "p" counter(page) " "; }');
  assert.deepEqual(pages.map((page) => page.join(' ').replace(/\s+/g, ' ')), [Array.from({ length: 10 }, (_, i) => `p1 w${i + 1}`).join(' '), 'p2 w11 p2 w12']);
});

test('a running footer that reads an author\'s counter alone waits for the pages', async () => {
  const pages = await pageLines('<div class="f"></div><h2>one</h2><h2>two</h2><h2>three</h2>', `
    body { counter-reset: al; } h2 { font: inherit; counter-increment: al; break-after: page; }
    h2:last-of-type { break-after: auto; }
    .f { position: running(f); } .f::after { content: "Annex " counter(al); }
    @page { @bottom-center { content: element(f); font: 12px F; } }`);
  assert.deepEqual(pages.map((page) => page.at(-1)), ['Annex 0', 'Annex 1', 'Annex 2']);
});

test('a counter a sibling nests does not reach the elements after it, as in Chromium', async () => {
  const pages = await pageLines('<p>x</p><p class="r">y</p><p>z</p>', `body { counter-reset: s 7; } .r { counter-reset: s 1; } p::before { content: counters(s, ".") " "; }`);
  assert.deepEqual(pages, [['7 x', '7.1 y', '7 z']]);
});
