/**
 * `measure/conservation.js` — THE CONSERVATION OF WORDS (DESIGN.md S61): every word a page shows is a word the measurement was handed, or the print refuses.
 *
 * Caster's own; no harness source — *the conservation of words* (DESIGN.md S61), the round that found the cut-table hole (*a table Paged.js cut across pages is one table in several fragments*, S63) and the anonymous block (S64).
 *
 * The printer has two collectors and they do not see the same document. Boxes, borders and backgrounds are read off whatever is rendered (`vectors/`), while a glyph is emitted only for a block the structure walk registered — the walk is the PDF/UA tagger, and ink is a by-product of tagging. Tagging first is the decision (a word outside the tree is not a PDF/UA file), and this is its price made payable: a text node the tagger never classified was neither measured nor refused, it was simply absent, with its cell's border drawn around the hole. Measured 2026-09-21 on the manual under Paged.js: a table continued across a cut kept every rule and every code chip and lost every word of its later pages — 2 300 words over eight pages, zero errors, zero warnings.
 *
 * So the census asks the DOM and never the tagger. It walks every text node under the strip, keeps the ones a reader can see on a page, and asks one question of each: did a block's own walk reach it (`MeasureResult.claimed`)? What the measurement did next is the measurement's lawful business — R5 drops a straddler's clipped tail, and the continuation that carries those lines emits them. What this refuses is the text nobody was ever handed.
 *
 * It names no engine and no tag, which is what makes it hold for an adapter nobody has written yet.
 *
 * @packageDocumentation
 */

import { CasterError } from '../errors.ts';
import { domPathOf } from './textMeasure.ts';
import { SUPPRESS_CLASS, resolveGenerated } from '../adapters/reify.ts';
import { declaredStyles } from '../adapters/counterStyles.ts';

import type { PageStrip } from '../adapters/strip.ts';

/** One text node a reader can see on a page, as {@link renderedTextNodes} found it. */
export type RenderedText = {
  node: Text;
  parent: Element;
  /** Zero-based, the index of `pageElementOf(parent)` among the strip's pages. */
  page: number;
  /** R5's clip in viewport space, the page box's top and the flow box's bottom (*R5's head is the page box and its foot is the cut*, S69); null for margin content and for an engine that moves its overflow instead of clipping it. */
  clip: { top: number, bottom: number, sliceTop?: number }|null;
  /** The node's client rectangles, at least one of them {@link RenderedText.presented}. */
  rects: DOMRect[];
  /** Whether a line of this node is presented by this page: inside `clip`, or below it and hidden by a box that ends on this page, which no other page will show either. */
  presented: (rect: DOMRect) => boolean;
  /** No line of it is inside `clip`: it is here only as hidden text. */
  offPage: boolean;
};

/** The top and bottom, in viewport space, that the boxes around an element leave to a line. */
export type LineWindow = { top: number, bottom: number };

/**
 * The {@link LineWindow} of each element asked, kept: every `overflow-y` but `visible` narrows it to the padding box (CSS Overflow 3 §3).
 *
 * @remarks
 * A slice wrapper does not narrow it, nor does a box of one pixel by one, which authors keep for a screen reader. A piece of a divided box does not narrow it at an edge the cut made, so nothing is hidden there without a word.
 */
export function lineWindows(container: Element): (element: Element | null) => LineWindow {
  const view = container.ownerDocument.defaultView ?? window;
  const known = new Map<Element, LineWindow>();
  const open = { top: -Infinity, bottom: Infinity };
  const of = (element: Element | null): LineWindow => {
    if (!element || element === container || !container.contains(element)) return open;
    let answer = known.get(element);
    if (answer) return answer;
    answer = of(above(element));
    const style = view.getComputedStyle(element);
    const words = (element.getAttribute('data-beltype') ?? '').split(/\s+/u);
    if (style.overflowY !== 'visible' && style.display !== 'inline' && style.display !== 'contents' && element instanceof view.HTMLElement && !words.includes('shell')) {
      const box = element.getBoundingClientRect();
      if (box.width > 1 || box.height > 1) {
        const margin = style.overflowY === 'clip' ? Number.parseFloat(style.overflowClipMargin) || 0 : 0;
        const split = words.includes('split');
        const top = split && !words.includes('start') ? -Infinity : box.top + Number.parseFloat(style.borderTopWidth) - margin;
        const bottom = split && !words.includes('end') ? Infinity : box.bottom - Number.parseFloat(style.borderBottomWidth) + margin;
        answer = { top: Math.max(answer.top, top), bottom: Math.min(answer.bottom, bottom) };
      }
    }
    known.set(element, answer);
    return answer;
  };
  return of;
}

/** Whether a box hides the whole line of `element`'s text that `rect` stands on. */
export function hiddenLine(window: LineWindow, rect: DOMRect, element: Element): boolean {
  const top = lineTop(rect.top, rect.height, element);
  return top >= window.bottom - 0.01 || rect.bottom - (top - rect.top) <= window.top + 0.01;
}

/** Whether the browser skips what this box holds: `content-visibility: hidden`, on a box that size containment applies to (CSS Containment 2 §4). */
function skipsContent(element: Element): boolean {
  const style = getComputedStyle(element);
  return style.contentVisibility === 'hidden' && !/^(none|contents|inline|inline list-item|ruby.*|(inline-)?table|table-(?!caption).*)$/.test(style.display);
}

/**
 * Whether a node stands in content the browser skips: under `content-visibility: hidden`, or in a closed `<details>` beside its summary, whose box, `::details-content`, is hidden so.
 *
 * @remarks
 * The one question for the walk, the boxes, the words and the census. Skipped content has rectangles when it is asked for them, so a reader of rectangles alone would print it over what follows, and `getComputedStyle` calls it visible. `checkVisibility` knows, and is also false for `display: none` and `display: contents`, so it only says where there is nothing to look for.
 */
export function isSkipped(node: Node): boolean {
  if (node.nodeType === Node.ELEMENT_NODE && (node as Element).checkVisibility()) return false;
  for (let at = node, up = node.parentElement; up; at = up, up = up.parentElement) {
    if (skipsContent(up)) return true;
    if (up.localName === 'details' && !up.hasAttribute('open') && at !== up.querySelector(':scope > summary') && getComputedStyle(up, '::details-content').contentVisibility === 'hidden') return true;
    if (up.checkVisibility()) return false;
  }
  return false;
}

/** The next box whose `overflow` binds this one: the parent, the containing block of an absolute box, nothing for a fixed one (CSS Overflow 3 §3). */
export function above(element: Element): Element | null {
  const view = element.ownerDocument.defaultView ?? window;
  const { position } = view.getComputedStyle(element);
  if (position === 'fixed') return null;
  if (position !== 'absolute') return element.parentElement;
  if ('offsetParent' in element) return (element as HTMLElement).offsetParent;
  // An `<svg>` has no `offsetParent`.
  let up = element.parentElement;
  while (up && view.getComputedStyle(up).position === 'static') up = up.parentElement;
  return up;
}

/** Whether the element is laid out outside the strip's flow, which the cut of a page does not bind: a box fixed to the page, or placed against a box above the flow. */
export function outsideFlow(element: Element, container: Element, known: Map<Element, boolean> = new Map()): boolean {
  if (element === container) return false;
  let answer = known.get(element);
  if (answer === undefined) {
    const up = above(element);
    answer = up === null || outsideFlow(up, container, known);
    known.set(element, answer);
  }
  return answer;
}

/** The top of the line a text rectangle stands on. The letters' box is as tall as the font, and where that is more than the `line-height` it hangs over the line by half the difference on each side. */
export function lineTop(top: number, height: number, element: Element): number {
  // `normal` is not a number and changes nothing.
  const lineHeight = Number.parseFloat((element.ownerDocument.defaultView ?? window).getComputedStyle(element).lineHeight);
  // Blink places the box on whole pixels: 21 px on a line of 20 hang 1 px over its head, 19 px on a line of 18.67 none.
  return top + (height > lineHeight ? Math.round((height - lineHeight) / 2 + 0.01) : 0);
}

/** The slice wrapper around the element, where its box begins above it: the wrapper's top is then the head. A first slice has no head of its own. */
export function sliceAbove(element: Element): Element|null {
  const shell = element.closest('[data-beltype~="shell"]');
  const box = shell?.firstElementChild;
  return box && box.getBoundingClientRect().top < shell!.getBoundingClientRect().top - 0.01 ? shell : null;
}

/** Whether a client rectangle of `element`'s text is inside R5's clip: it overlaps the page box and its line begins above the cut, and inside a painted slice it belongs to the page that holds the top of its line, so a line the wrapper's top divides is on one page and not two (*the slice wrapper's clip*, S69). */
export function inClip(clip: NonNullable<RenderedText['clip']>, rect: DOMRect, element: Element): boolean {
  const top = lineTop(rect.top, rect.height, element);
  return rect.bottom > clip.top && top < clip.bottom - 0.01 && (clip.sliceTop === undefined || top >= clip.sliceTop - 0.01);
}

/**
 * The one predicate for "rendered" (*the conservation of words*, DESIGN.md S61; *an interval is a marked-content sequence*, S71): every text node under the strip a reader can see on a page — the conservation of words asks it of what no block claimed, and the tiling invariant states itself over the text nodes it returns.
 *
 * @remarks
 * "Rendered" is asked of the browser: not whitespace, on a page (`pageElementOf`, so a divided block's unassigned original is not a second copy), visible, and with a rectangle of its own — `display: none` has none, which is how an engine's hidden running original falls out without being named. KaTeX's MathML twin is excluded by name because it is laid out and never painted (`rawSegments` says why), and so is the text of a `script`, `style` or `template`. SVG is not excluded: a `<text>` is claimed by `measureSvgText`, a `<title>` has no rectangle, and the HTML inside a `<foreignObject>` — which `svgGeometry.js` paints as nothing — is exactly the rendered, unclaimed text the conservation exists to name.
 *
 * And inside the page's own clip, where the engine has one (R5): the page box at the head and the flow box's bottom at the foot (*R5's head is the page box and its foot is the cut*, S69). Cicero lays a straddling block's whole tail out on the page it begins on and clips it at the cut, so every clone of a drawing below a cut has real rectangles on a page that never shows it. The measurement claims such HTML text before it drops it; an SVG `<text>` down there is dropped by the collector before any request exists, so the census asks the geometry instead — both rectangles in viewport space, no conversion — and margin content, which sits outside the flow box by construction (*the margins are lifted into the light DOM*, S57), is exempt.
 *
 * @param skip - Asked first, before any style or rectangle is read: the conservation passes what the blocks claimed, which is nearly everything, so the cost is paid only for the rest.
 * @param cut - Told of each text that stands whole below its page's foot, which is in none of the answer. A text in a divided box that hides its overflow is not told: what that box hides at its foot is not known on this page.
 * @returns In document order.
 */
export function renderedTextNodes(strip: PageStrip, skip?: (node: Text) => boolean, cut?: (node: Text, parent: Element, page: number) => void): RenderedText[] {
  const container = strip.strip;
  const { pageElementOf } = strip;
  const doc = container.ownerDocument;
  const view = doc.defaultView ?? window;
  // The clip `index.js`'s `clipToPage` reads: the page box at the head, the flow box's bottom at the foot (*R5's head is the page box and its foot is the cut*, S69).
  const clips = strip.pages.map((page) => (page.flowBox ? { top: page.element.getBoundingClientRect().top, bottom: page.flowBox.getBoundingClientRect().bottom } : null));
  const out: RenderedText[] = [];
  const outside = new Map<Element, boolean>();
  const windowOf = lineWindows(container);
  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node as Text);
    if (skip?.(text) || !/\S/u.test(text.data)) continue;
    const parent = text.parentElement;
    if (!parent || parent.closest('.katex-mathml, script, style, template')) continue;
    const pageElement = pageElementOf(parent);
    if (!pageElement) continue;
    if (view.getComputedStyle(parent).visibility !== 'visible' || isSkipped(text)) continue;
    const page = strip.pageElements.indexOf(pageElement);
    const clip = strip.inMargin?.(parent) || outsideFlow(parent, container, outside) ? null : clips[page] ?? null;
    // Inside a painted slice the wrapper's top is the head (*the slice wrapper's clip*, S69).
    const sliceTop = clip ? sliceAbove(parent)?.getBoundingClientRect().top : undefined;
    range.selectNodeContents(text);
    const rects = [...range.getClientRects()];
    const own: RenderedText['clip'] = clip && sliceTop !== undefined ? { ...clip, sliceTop } : clip;
    const inPage = (rect: DOMRect) => !own || inClip(own, rect, parent);
    // Hidden text past the cut counts here only where its box ends on this page, so that of several copies one does.
    const presented = (rect: DOMRect) => {
      if (inPage(rect)) return true;
      const shown = windowOf(parent);
      if (!hiddenLine(shown, rect, parent)) return false;
      return lineTop(rect.top, rect.height, parent) >= shown.bottom - 0.01 ? shown.bottom <= own!.bottom + 0.01 : shown.top >= (own!.sliceTop ?? own!.top) - 0.01;
    };
    const boxed = rects.filter((rect) => rect.width > 0 && rect.height > 0);
    if (!boxed.some(presented)) {
      if (cut && own && boxed.length > 0 && boxed.every((rect) => lineTop(rect.top, rect.height, parent) >= own.bottom - 0.01) && !inDividedHidingBox(parent, container, view)) cut(text, parent, page);
      continue;
    }
    out.push({ node: text, parent, page, clip: own, rects, presented, offPage: !boxed.some(inPage) });
  }
  return out;
}

function inDividedHidingBox(element: Element, container: Element, view: Window): boolean {
  for (let up: Element | null = element; up && up !== container; up = above(up)) {
    if (up.getAttribute('data-beltype')?.split(/\s+/u).includes('split') && view.getComputedStyle(up).overflowY !== 'visible') return true;
  }
  return false;
}

/**
 * The rendered text nodes no block claimed.
 *
 * @param claimed - What the blocks' own walks reached (`MeasureResult.claimed`).
 */
export function unclaimedText(claimed: Set<Text>, strip: PageStrip): { node: Text; parent: Element; }[] {
  return renderedTextNodes(strip, (node) => claimed.has(node)).filter(({ offPage }) => !offPage).map(({ node, parent }) => ({ node, parent }));
}

/**
 * Refuse a print that would lose words, naming the first few by the element the author wrote and the page the reader would have missed them on.
 *
 * @param claimed - What the blocks' own walks reached (`MeasureResult.claimed`).
 * @throws {CasterError} Any rendered text node went unclaimed, naming the word count, the first five by page and DOM path, and the `<foreignObject>` case apart.
 */
export function assertConserved(claimed: Set<Text>, strip: PageStrip) {
  const { strip: container, pageElementOf, pageElements } = strip;
  const lost = unclaimedText(claimed, strip);
  if (lost.length === 0) return;
  const words = lost.reduce((n, { node }) => n + node.data.split(/\s+/u).filter(Boolean).length, 0);
  const foreign = lost.filter(({ parent }) => parent.closest('foreignObject')).length;
  const shown = lost.slice(0, 5).map(({ node, parent }) => {
    const page = pageElements.indexOf((pageElementOf(parent) as HTMLElement)) + 1;
    const excerpt = node.data.trim().replace(/\s+/gu, ' ');
    return `page ${page}, ${domPathOf(parent, container)}: ${JSON.stringify(excerpt.length > 48 ? `${excerpt.slice(0, 48)}…` : excerpt)}`;
  });
  throw new CasterError(`caster: ${words} word${words === 1 ? '' : 's'} in ${lost.length} text node${lost.length === 1 ? '' : 's'} are rendered on a page and were never handed to the measurement, so the file would show their boxes and not their text. ${foreign ? `${foreign} of them sit${foreign === 1 ? 's' : ''} inside an SVG <foreignObject>, which this printer paints as nothing (vectors/svgGeometry.js): a drawing that labels itself in HTML — Mermaid's default — has to label itself in SVG <text> (htmlLabels: false) to be printed. ` : ''}${foreign < lost.length ? 'No structure element owns the rest — a gap in the walk\'s tag table or in the adapter\'s pairing, never a fact about the document. ' : ''}The first: ${shown.join('; ')}${lost.length > shown.length ? `; and ${lost.length - shown.length} more` : ''}`, { element: domPathOf(lost[0].parent, container) });
}

/**
 * The text standing directly beside the strip, a child of the element that holds it, that the browser lays out: words the screen shows and no page holds.
 *
 * @remarks
 * The census walks the strip and asks of each node whether a block claimed it, so text the engine never took into the strip is a question it could not ask. Cicero's intake adopts the element children of the body into `<beltype-root>` and nothing else (`topLevelBoxes`, `driver.ts`), so `<body>Hello there</body>` stays in the body, laid out above the pages, and the one page it presents is empty: measured 2026-11-09, one empty page and a summary of 0 words, with no refusal. Asked of the strip's parent's own text children only, and of the browser as everywhere in the census: not whitespace, a visible parent, a rectangle with an area. A host's machinery beside the strip is elements, and an element's text is not asked.
 */
export function textBesideStrip(strip: PageStrip): Text[] {
  const holder = strip.strip.parentElement;
  if (!holder) return [];
  const view = holder.ownerDocument.defaultView ?? window;
  if (view.getComputedStyle(holder).visibility !== 'visible') return [];
  const range = holder.ownerDocument.createRange();
  return [...holder.childNodes].filter((node): node is Text => {
    if (node.nodeType !== Node.TEXT_NODE || !/\S/u.test((node as Text).data)) return false;
    range.selectNodeContents(node);
    return [...range.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0);
  });
}

/**
 * Refuse a print whose document shows words beside the strip, on no page (*the conservation of words*, DESIGN.md S61).
 *
 * @throws {CasterError} Any text node beside the strip is laid out, naming the word count, the element it stands in and the first five excerpts.
 */
export function assertNothingBeside(strip: PageStrip) {
  const lost = textBesideStrip(strip);
  if (lost.length === 0) return;
  const holder = (strip.strip.parentElement as Element);
  const tag = holder.tagName.toLowerCase();
  const words = lost.reduce((n, node) => n + node.data.split(/\s+/u).filter(Boolean).length, 0);
  const shown = lost.slice(0, 5).map((node) => {
    const excerpt = node.data.trim().replace(/\s+/gu, ' ');
    return JSON.stringify(excerpt.length > 48 ? `${excerpt.slice(0, 48)}…` : excerpt);
  });
  throw new CasterError(`caster: ${words} word${words === 1 ? '' : 's'} in ${lost.length} text node${lost.length === 1 ? '' : 's'} stand directly in <${tag}>, beside the pages and on none of them, so the screen shows ${words === 1 ? 'it' : 'them'} and the file would not. The engine paginates the elements the document's boxes stand in, and text with no element around it is none: wrap it in one (a <p>). The first: ${shown.join('; ')}${lost.length > shown.length ? `; and ${lost.length - shown.length} more` : ''}`, { element: tag });
}

/**
 * The generated text a reader sees on a page that no real element carries (*a pseudo that reads a value the engine delivers is made real after the run*, DESIGN.md S79): `::before` and `::after` the browser still paints from `content`.
 *
 * @remarks
 * Text a pseudo-element paints is no text node, so {@link renderedTextNodes} cannot see it, and the printer has no glyph to emit for it: `reify` makes it a real span first and sets the suppress class that takes the pseudo away, so a pseudo still painting at print time is one that was never made real — the number a `target-counter()` shows, found missing from a contents page that went to print without it. Asked of the browser, as everywhere in the census: a visible element whose pseudo's computed `content` resolves to something other than the empty string and which does not carry its pseudo's suppress class.
 *
 * @returns In document order.
 */
export function unmadeGeneratedText(strip: PageStrip): { element: Element; page: number; pseudo: '::before'|'::after'; content: string; }[] {
  const container = strip.strip;
  const view = container.ownerDocument.defaultView ?? window;
  const out: { element: Element; page: number; pseudo: '::before'|'::after'; content: string; }[] = [];
  const declared = declaredStyles(container.ownerDocument);
  for (const element of container.querySelectorAll('*')) {
    if (element.closest('script, style, template, .katex-mathml')) continue;
    const pageElement = strip.pageElementOf(element);
    if (!pageElement || element.getClientRects().length === 0 || view.getComputedStyle(element).visibility !== 'visible' || isSkipped(element) || skipsContent(element)) continue;
    for (const pseudo of (['::before', '::after'] as const)) {
      if (element.classList.contains(SUPPRESS_CLASS[pseudo === '::before' ? 'before' : 'after'])) continue;
      const content = view.getComputedStyle(element, pseudo).content;
      if (!content || content === 'none' || content === 'normal') continue;
      let text;
      try { text = resolveGenerated(content, element, [], '', pseudo, undefined, declared); } catch { text = content; }
      if (text !== '') out.push({ element, page: strip.pageElements.indexOf(pageElement), pseudo, content });
    }
  }
  return out;
}

/**
 * Refuse a print whose pages show generated text no element carries.
 *
 * @throws {CasterError} Any visible `::before` or `::after` still paints text from `content`, naming the count, the first five by page and DOM path, and what each reads.
 */
export function assertGeneratedConserved(strip: PageStrip) {
  const lost = unmadeGeneratedText(strip);
  if (lost.length === 0) return;
  const shown = lost.slice(0, 5).map(({ element, page, pseudo, content }) => `page ${page + 1}, ${domPathOf(element, strip.strip)}${pseudo}: ${content.length > 64 ? `${content.slice(0, 64)}…` : content}`);
  throw new CasterError(`caster: ${lost.length} generated text${lost.length === 1 ? '' : 's'} (\`::before\` or \`::after\` content) show${lost.length === 1 ? 's' : ''} on a page and no element carries ${lost.length === 1 ? 'it' : 'them'}, so the file would print the page without the words the screen shows — a number a \`target-counter()\` delivers, or a label. Reification makes such text real before the print, and these were not made real (DESIGN.md S49, S79). The first: ${shown.join('; ')}${lost.length > shown.length ? `; and ${lost.length - shown.length} more` : ''}`, { element: domPathOf(lost[0].element, strip.strip) });
}
/** Whether the element takes part in block layout, as the engine computed it. */
export function isBlockLevel(element: Element): boolean {
    const display = getComputedStyle(element).display;
    return display !== 'none' && display !== 'contents' && !display.startsWith('inline');
}
/** Whether a block divides the words around it into two anonymous boxes (CSS 2.1 §9.2.1.1): it is laid out as a block and stands in the flow. */
export function dividesFlow(element: Element): boolean {
    if (!isBlockLevel(element)) return false;
    const { float, position } = getComputedStyle(element);
    return float === 'none' && position !== 'absolute' && position !== 'fixed';
}
