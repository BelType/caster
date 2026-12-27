/** The two prints the tests of the pages' own words share: {@link cutAndPrint} over pages Cicero cut, {@link printStrip} over a strip made by hand, for what no engine would present. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as mupdf from 'mupdf';
import { ciceroEngine } from '@beltype/cicero/engine';
import { contentType } from '@beltype/common/mime';
import { launchBrowser } from './launch.ts';
import { WRITER } from './writer.ts';

import type { Browser, Page } from './launch.ts';

const PACKAGE = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const COMMON = path.dirname(fileURLToPath(import.meta.resolve('@beltype/common/errors')));

/** Ten lines of 20 px on a page of 300 by 260 px with margins of 30 px. */
export const SMALL_PAGE = '@font-face { font-family: F; src: url("/fixtures/specimen/fonts/CrimsonText-Regular.ttf"); } @page { size: 300px 260px; margin: 30px; } html { font: 16px/20px F; } body, p, h1, h2, ul, ol, dl, dd { margin: 0; }';

/** What a print answered: the file and its report, or the sentence it was refused with. */
export interface Printed { bytes?: Buffer; report?: any; refused?: string; /** What `beforePrint` answered. */ seen?: any }

/** One browser for the prints of a test file, each in a context of its own: closing one is the slow part. */
let shared: Promise<Browser>|undefined;
after(async () => (await shared)?.close());

export async function inTab(head: string, body: string, print: (tab: Page) => Promise<{ base64?: string; report?: any; refused?: string; seen?: any }>): Promise<Printed> {
  const engine = ciceroEngine.vendorAssets();
  const dirs: Record<string, string> = { ...engine.dirs, caster: path.join(PACKAGE, 'dist'), common: COMMON };
  const imports = Object.fromEntries(['errors', 'data-beltype', 'flags', 'mime'].map((m) => [`@beltype/common/${m}`, `/_beltype/common/${m}.js`]));
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>case</title><script type="importmap">${JSON.stringify({ imports })}</script>${head}</head><body>${body}</body></html>`;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/') return void response.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    let file: string | null = null;
    if (url.pathname.startsWith('/fixtures/')) file = path.join(PACKAGE, url.pathname);
    if (url.pathname.startsWith('/_beltype/')) {
      const rel = url.pathname.slice(10);
      file = (engine.files as Record<string, string>)[rel] ?? null;
      for (const [prefix, dir] of Object.entries(dirs)) if (!file && rel.startsWith(`${prefix}/`)) file = path.join(dir, rel.slice(prefix.length + 1));
    }
    if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': contentType(file) }).end(fs.readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const context = await (await (shared ??= launchBrowser())).newContext({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1 });
  try {
    const tab = await context.newPage();
    await tab.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`);
    const { base64, ...answer } = await print(tab);
    return base64 === undefined ? answer : { ...answer, bytes: Buffer.from(base64, 'base64') };
  } finally {
    await context.close();
    server.close();
  }
}

/**
 * Cut `body` with Cicero and print it with Caster, in the order a host does: the sheets rewritten, the fonts awaited, `prepare`, the run, `print`.
 *
 * @param css - The author's sheet; {@link SMALL_PAGE} is not added.
 * @param flags - `print()`'s flags; the writer is this run's unless one is named.
 * @param beforePrint - JavaScript run in the page after the cut and before Caster measures, to spoil what the engine presented or to read it: its value is `seen`.
 * @param onCut - Run with the tab once the pages are cut and before Caster measures them, to ask Chromium for its own print of them.
 */
export const cutAndPrint = (body: string, css: string, flags: Record<string, unknown> = {}, beforePrint = '', onCut?: (tab: Page) => Promise<void>): Promise<Printed> =>
  inTab(`${ciceroEngine.headHtml('/')}<style>${css}</style>`, body, async (tab) => {
  const refused = await tab.evaluate(async () => {
    const caster = await import('/_beltype/caster/src/index.js' as string);
    const { rewriteDocumentSheets } = await import('/_beltype/cicero/seam/rewrite-document.js' as string);
    try {
      await rewriteDocumentSheets(document);
      await document.fonts.ready;
      await caster.prepare(document).ready;
      const cicero = (window as unknown as { __beltypeCicero: { run: (flags: object) => Promise<unknown>; settled?: () => Promise<unknown> } }).__beltypeCicero;
      await cicero.run({});
      await cicero.settled?.();
      await document.fonts.ready;
      return undefined;
    } catch (error) {
      return String((error as Error).message);
    }
  });
  if (refused !== undefined) return { refused };
  await onCut?.(tab);
  return tab.evaluate(async ({ flags, beforePrint }) => {
    const caster = await import('/_beltype/caster/src/index.js' as string);
    try {
      const seen = beforePrint ? (0, eval)(beforePrint) : undefined;
      // A profile crosses into the page as base64 text.
      const profile = typeof flags.profile === 'string' ? { profile: Uint8Array.from(atob(flags.profile), (c) => c.charCodeAt(0)) } : {};
      const { bytes, report } = await caster.print({ document, created: '2026-12-27T00:00:00.000Z' }, { ...flags, ...profile });
      return { base64: (bytes as Uint8Array & { toBase64(): string }).toBase64(), report: JSON.parse(JSON.stringify(report)), seen };
    } catch (error) {
      return { refused: String((error as Error).message) };
    }
  }, { flags: { writer: WRITER, ...flags } as Record<string, unknown>, beforePrint });
  });

/**
 * Print a strip made by hand: each entry of `pages` is one page's HTML, and `rest` stands in the body beside the strip.
 *
 * @param adapt - JavaScript, a function of the strip, its page elements and Caster's module, that may change the strip or add to it (`intervals`, `twinOf`) before it is printed.
 */
export const printStrip = (pages: string[], { css = '', rest = '', prepare = true, adapt = '', writer = WRITER }: { css?: string; rest?: string; prepare?: boolean; adapt?: string; writer?: typeof WRITER } = {}): Promise<Printed> =>
  inTab(`<style>${SMALL_PAGE} .page { width: 300px; height: 260px; } ${css}</style>`, `<div class="strip">${pages.map((page) => `<div class="page">${page}</div>`).join('')}</div>${rest}`, (tab) => tab.evaluate(async ({ prepare, adapt, writer }) => {
    const caster = await import('/_beltype/caster/src/index.js' as string);
    try {
      await document.fonts.ready;
      if (prepare) await caster.prepare(document).ready;
      const root = document.querySelector('.strip') as HTMLElement;
      const pageElements = [...root.children] as HTMLElement[];
      const pt = (px: number) => (px * 72) / 96;
      const strip = {
        strip: root, probeRoot: root, pageElements,
        pages: pageElements.map((element, index) => ({ element, index, flow: [...element.children], flowBox: null, trimBox: null, nominal: { widthPt: pt(300), heightPt: pt(260) }, declaredPx: { widthPx: 300, heightPx: 260 }, contentArea: element, continuations: [] })),
        pageOfNode: new Map(), twinOf: () => null, transparent: (element: Element) => element.matches('.page'), lang: 'en', pageElementOf: (element: Element) => element.closest('.page'), backgrounds: [],
      };
      if (adapt) (0, eval)(`(${adapt})`)(strip, pageElements, caster);
      const { bytes, report } = await caster.print({ document, created: '2026-12-27T00:00:00.000Z', strip }, { writer });
      return { base64: (bytes as Uint8Array & { toBase64(): string }).toBase64(), report: JSON.parse(JSON.stringify(report)) };
    } catch (error) {
      return { refused: String((error as Error).message) };
    }
  }, { prepare, adapt, writer }));

/** Each page's words, as a reader extracts them. */
export function wordsOf(printed: Printed): string[] {
  if (!printed.bytes) throw new Error(`refused: ${printed.refused}`);
  const doc = mupdf.Document.openDocument(printed.bytes, 'application/pdf');
  return Array.from({ length: doc.countPages() }, (_, i) => doc.loadPage(i).toStructuredText('preserve-whitespace').asText().replace(/\s+/g, ' ').trim());
}

/** Page 1's characters as a reader extracts them, each with where it starts and ends in points from the top left, and its font's name. */
export function charsOf(printed: Printed): { char: string; x: number; right: number; baseline: number; font: string }[] {
  if (!printed.bytes) throw new Error(`refused: ${printed.refused}`);
  const chars: ReturnType<typeof charsOf> = [];
  mupdf.Document.openDocument(printed.bytes, 'application/pdf').loadPage(0).toStructuredText('preserve-whitespace').walk({
    onChar: (char, origin, font, _size, quad) => { chars.push({ char, x: origin[0], right: quad[2], baseline: origin[1], font: font.getName() }); },
  });
  return chars;
}
