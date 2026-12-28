/**
 * A word that crosses a page foot is one word, however many pages it takes, and a `<br>` ends a word.
 *
 * A paragraph of short lines over three pages was one word of twenty parts, and was refused as not partitioned, as was a word longer than two pages (`verifyPartitions`, `joinedWords`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './launch.ts';
import { cutAndPrint, wordsOf, SMALL_PAGE } from './cut.ts';
import { contentType } from '@beltype/common/mime';

const PACKAGE = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const DIST = path.join(PACKAGE, 'dist');
const COMMON = path.dirname(fileURLToPath(import.meta.resolve('@beltype/common/errors')));
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';

const lines = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `t${from + i}`);
const words = (pages: string[]) => pages.join(' ').split(' ').filter(Boolean);

async function printed(body: string, css = '') {
  return words(wordsOf(await cutAndPrint(body, SMALL_PAGE + css)));
}

test('a paragraph of short lines over three pages prints every line once', async () => {
  const filler = lines(1, 8).map((word) => `<p>f${word}</p>`).join('');
  assert.deepEqual(await printed(`${filler}<p>${lines(1, 20).join('<br>')}</p>`), [...lines(1, 8).map((word) => `f${word}`), ...lines(1, 20)]);
});

test('short lines in a float that the page cuts print once', async () => {
  // Text after the float goes over the page too, so the page's flow keeps its height. The float's letters are shorter than their line, so a line that begins at the cut is not taken for one of the page before.
  const got = await printed(`<div style="float: left; width: 60px; font-size: 12px">${lines(1, 14).join('<br>')}</div><p>${'after '.repeat(80)}</p>`);
  assert.deepEqual(got.filter((word) => word !== 'after').sort(), lines(1, 14).sort());
  assert.equal(got.filter((word) => word === 'after').length, 80);
});

test('one word over three pages is one word', async () => {
  let seed = 1;
  const word = Array.from({ length: 900 }, () => 'abcdefghijklmnopqrstuvwxyz'[(seed = (seed * 48271) % 2147483647) % 26]).join('');
  const got = await printed(`<p style="overflow-wrap: anywhere">${word}</p>`);
  assert.equal(got.join(''), word);
});

test('a word divided by a soft hyphen at the cut prints as before', async () => {
  const filler = lines(1, 9).map((word) => `<p>${word}</p>`).join('');
  const got = await printed(`${filler}<p style="width: 70px; orphans: 1; widows: 1">incompre&shy;hensibility</p>`);
  assert.deepEqual(got.slice(9), ['incompre‐', 'hensibility']);
});

test('a picture alone between two pages of lines is accepted, and a line taken out is not', async () => {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/') return void response.writeHead(200, { 'Content-Type': 'text/html' }).end(`<!doctype html><script type="importmap">${JSON.stringify({ imports: Object.fromEntries(['errors', 'data-beltype', 'flags', 'mime'].map((m) => [`@beltype/common/${m}`, `/common/${m}.js`])) })}</script>`);
    const [root, rel] = url.pathname.startsWith('/common/') ? [COMMON, url.pathname.slice(8)] : [DIST, url.pathname.slice(1)];
    const file = path.join(root, rel);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': contentType(file) }).end(fs.readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`);
    const seen = await page.evaluate(async () => {
      const { verifyPartitions } = await import('/src/adapters/cicero.js' as string);
      const verdict = (last: string) => {
        const [source, first, middle, tail] = ['t1<br><img><br>t2', 't1<br>', '<img>', last].map((html) => Object.assign(document.createElement('p'), { innerHTML: html }));
        first!.dataset.beltype = 'fragment split start';
        middle!.dataset.beltype = tail!.dataset.beltype = 'fragment split';
        const strip = Object.assign(document.createElement('div'), { sourceOf: () => source });
        strip.append(source!, first!, middle!, tail!);
        document.body.append(strip);
        try {
          verifyPartitions([middle, tail].map((clone, index) => ({ index, continuations: [{ clone, source: first, sourcePage: 0 }] })), strip);
          return 'accepted';
        } catch (error) {
          return String((error as Error).message);
        } finally {
          strip.remove();
        }
      };
      return { whole: verdict('t2'), short: verdict('') };
    });
    assert.equal(seen.whole, 'accepted');
    assert.match(seen.short, /on no page/);
  } finally {
    await browser.close();
    server.close();
  }
});

test('a picture taller than the page between two lines, through Cicero', { todo: 'next Cicero' }, async () => {
  assert.deepEqual(await printed(`<p>t1<br><img src="${PIXEL}" width="10" height="400" alt=""><br>t2</p>`), ['t1', 't2']);
});
