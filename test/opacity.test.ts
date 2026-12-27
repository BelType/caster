/**
 * Faded things (spec 003, requirements 1 to 7): an element whose `opacity` is below 1 is painted as one group.
 *
 * @remarks
 * It serves `dist/`, so run `npm run build` first.
 *
 * @packageDocumentation
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inTab } from './cut.ts';

test('a thing stands under the faded elements around it: nested, in a margin box, and under an SVG ancestor', async () => {
  const body = `<div id="strip">
    <div style="opacity:.8"><p style="opacity:.5">a <span id="nested">b</span></p></div>
    <div class="margin-box" style="position:absolute;opacity:.4"><span id="margin">folio</span></div>
    <svg style="opacity:.6"><g style="opacity:.25"><text><tspan id="svg">c</tspan></text></g></svg>
    <div style="opacity:.3;display:contents"><span id="contents">d</span></div>
    <div style="opacity:.3;mix-blend-mode:multiply"><span id="blended">e</span></div>
  </div>`;
  const { seen } = await inTab('<style>body { opacity: .9 }</style>', body, (tab) => tab.evaluate(async () => {
    const { fadesOf } = await import('/_beltype/caster/src/walk/fade.js' as string);
    const fadeOf = fadesOf(document.getElementById('strip')!, (element: Element) => element.tagName.toLowerCase());
    const chain = (id: string) => {
      const out: string[] = [];
      for (let fade = fadeOf(document.getElementById(id)); fade; fade = fade.parent) out.push(`${fade.path} ${fade.opacity}`);
      return out;
    };
    const same = fadeOf(document.getElementById('nested')) === fadeOf(document.getElementById('nested')!.parentElement);
    return { seen: { same, ...Object.fromEntries(['nested', 'margin', 'svg', 'contents', 'blended'].map((id) => [id, chain(id)])) } };
  }));
  assert.deepEqual(seen, { same: true, nested: ['p 0.5', 'div 0.8'], margin: ['div 0.4'], svg: ['g 0.25', 'svg 0.6'], contents: [], blended: [] });
});
