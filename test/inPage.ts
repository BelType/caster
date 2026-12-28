/** Runs an expression over one built module in a page of its own, for what node cannot answer: a colour the browser converts, a shape the vendored HarfBuzz makes. Files under `fixtures/` are served too. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentType } from '@beltype/common/mime';
import { launchBrowser } from './launch.ts';

/** What `script`, an expression over the built module `from`, a path under `dist/src` with no extension, answers in a page: the browser converts the colours, so node cannot be asked. */
export async function inPage<T>(from: string, script: string): Promise<T> {
  const dist = path.join(path.dirname(fileURLToPath(new URL('../package.json', import.meta.url))), 'dist');
  const common = path.dirname(fileURLToPath(import.meta.resolve('@beltype/common/errors')));
  const imports = Object.fromEntries(['errors', 'data-beltype', 'flags', 'mime'].map((m) => [`@beltype/common/${m}`, `/common/${m}.js`]));
  const browser = await launchBrowser();
  try {
    const tab = await browser.newPage();
    await tab.route('**/*', (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="importmap">${JSON.stringify({ imports })}</script><body></body>` });
      const file = pathname.startsWith('/common/') ? path.join(common, pathname.slice(8)) : path.join(pathname.startsWith('/fixtures/') ? path.join(dist, '..') : dist, pathname.slice(1));
      return fs.existsSync(file) ? route.fulfill({ path: file, contentType: contentType(file) }) : route.fulfill({ status: 404 });
    });
    await tab.goto('http://caster.test/');
    return await tab.evaluate(`import('/src/${from}.js').then((m) => (${script}))`) as T;
  } finally {
    await browser.close();
  }
}
