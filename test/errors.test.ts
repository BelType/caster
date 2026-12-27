/** The error family has no dead names: every class `errors.js` exports is thrown somewhere in `src/`. A named refusal nobody raises reads as a guarantee the printer does not make. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as errors from '../src/errors.ts';
import { refuseMixedDirections } from '../src/measure/textMeasure.ts';
import { cutAndPrint, SMALL_PAGE } from './cut.ts';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

test('every error class errors.js exports has a thrower in src/', () => {
  const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && file !== 'errors.ts')
    .map((file) => readFileSync(join(SRC, file), 'utf8'))
    .join('\n');
  for (const name of Object.keys(errors)) {
    // A class a module extends is live through its subclass (`ColorHintError` is `HintParseError`'s family).
    assert.ok(sources.includes(`new ${name}(`) || sources.includes(`extends ${name} `), `${name} is declared in errors.js and neither constructed nor extended anywhere in src/`);
  }
});

test('the maintainer scripts throw the family too, never a bare Error', () => {
  const SCRIPTS = fileURLToPath(new URL('../scripts/', import.meta.url));
  for (const file of readdirSync(SCRIPTS).filter((f) => f.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(join(SCRIPTS, file), 'utf8'), /new Error\(/, `scripts/${file} throws a bare Error`);
  }
});

// Liberation Sans, which has Hebrew, Latin and digits in one face, read from the specimens package and handed to the page as data.
const LIBERATION = `data:font/ttf;base64,${readFileSync(new URL('../node_modules/@beltype/specimens/specimens/mostra/fonts/LiberationSans-Regular.ttf', import.meta.url)).toString('base64')}`;
const ONE_FACE = `@font-face { font-family: H; src: url(${LIBERATION}); } ${SMALL_PAGE} p, div, text { font-family: H; }`;
const sentence = (word: string, path: string) => `caster: the word "${word}" at ${path} mixes right-to-left letters with digits or left-to-right letters, and this printer sets a word in one direction, so part of it would print backwards. Put the number or the Latin word in an element of its own.`;

test('a word that mixes directions is refused by name, in HTML, in SVG and in a mask', async () => {
  const svg = (inner: string) => `<div><svg width="200" height="40" role="img" aria-label="x">${inner}</svg></div>`;
  for (const word of ['ב-2024', 'ב-iPhone']) {
    for (const [body, path] of [
      [`<p>one</p><p>${word}</p>`, /p\[1\]/u],
      [svg(`<text x="0" y="20">${word}</text>`), /text\[0\]/u],
      [svg(`<mask id="m"><text x="0" y="20">${word}</text></mask><rect width="50" height="30" fill="red" mask="url(#m)"/>`), /text\[0\]/u],
    ] as [string, RegExp][]) {
      const { refused } = await cutAndPrint(body, ONE_FACE);
      const at = / at (\S+) mixes/u.exec(refused ?? '')?.[1] ?? '';
      assert.match(at, path, `${body}: ${refused}`);
      assert.equal(refused, sentence(word, at));
    }
  }
});

test('a word of one direction prints, and so does one the fallback divides into two', async () => {
  const hebrew = await cutAndPrint('<p>שלום 2024 iPhone</p>', ONE_FACE);
  assert.equal(hebrew.refused, undefined);
  const split = `@font-face { font-family: H; src: url(${LIBERATION}); unicode-range: U+590-5FF; } ${SMALL_PAGE} p { font-family: H, F; }`;
  assert.equal((await cutAndPrint('<p>ב-2024</p>', split)).refused, undefined);
  // No face of the repository has Arabic, so the word with a tatweel is asked of the refusal itself: the stroke belongs to no one script.
  for (const word of ['محـــمد', 'שלום', 'ߊ߁', '2024-iPhone']) assert.doesNotThrow(() => refuseMixedDirections(word, 'p[0]'), word);
  for (const word of ['محمد1', 'محمد٢', 'שa']) assert.throws(() => refuseMixedDirections(word, 'p[0]'), errors.CasterError, word);
});
