/**
 * `adapters/reify.js` — reification: the text a pseudo-element paints, made a real element the walk can see.
 *
 * Caster's own; no harness source — PLAN.md D9 and *reification is one primitive with two moments* (DESIGN.md S49), *reification's second moment is real*, S52. Guide: `docs/guide/structure-tree.md` §"The engine contract".
 *
 * D9 of PLAN.md named this as one of the print preparation's three jobs; *reification is one primitive with two moments* (DESIGN.md S49) makes it a primitive of its own, because it has two moments. Before pagination it runs over the author's content — `h2::before { content: counter(h2) ". " }`, `li::marker` — so the pages an engine lays out contain what it made. After pagination it runs again over what the paginator made: Paged.js writes `.pagedjs_margin-content::after { content: counter(page) }`, a footnote call's `::after { content: counter(footnote) }` and a footnote body that is `display: list-item` with a `::marker` reading its own counter, and none of that exists until the pages do. One function, whole-document, idempotent, is what lets the same call serve both moments.
 *
 * Three rules, and the reason each is shaped as it is.
 *
 * 1. **`::before` and `::after` on every element a sheet can give one to** ({@link namedHosts}; every element where the sheets cannot say). `getComputedStyle` answers `content` in specified form — `counter(h2) ". "`, never `3. ` — so the counters are resolved by the walk itself. CSS counters are a property of the walk and not of an element: `counter-reset` on an element creates a counter in scope for that element, its descendants and its following siblings, which is why a scope is popped when the walk leaves the resetting element's parent rather than the element itself, and why the walk is one pass in document order over the whole tree — `counter(page)` on a margin cell must see every `.pagedjs_page { counter-increment: page }` before it. The pseudo is suppressed by one injected rule keyed on a class, because an element has no way to address its own pseudo from an inline style; and there is one class per pseudo, because a rule killing both took away a decorative `h2::after` the author also wrote, in silence.
 *
 * 2. **`::marker` on every element whose computed `display` is `list-item`, and not on the tag.** `docs/guide/structure-tree.md` §"The engine contract": `::marker` paints a glyph no marked-content sequence can claim, so a real `<span class="marker">` goes first in the item with the text the marker painted, and the native marker is taken away with `display: block` — without touching `list-style-type`, which `walk/structure.js`'s `LIST_NUMBERING` still reads `/ListNumbering` from. Keying on the display type rather than on `<li>` is what reaches a footnote body, and what leaves alone an `li` an author made `display: inline` for a horizontal nav — which paints no marker either. Where the computed `content` is `normal` — Chromium's answer for every ordinary counter marker — the text is derived from `list-style-type` and the item's ordinal among its list-item siblings (the list's `start`, `reversed` and each item's `value` honoured), which is the fallback D9 names. Where it is anything else it goes through the same resolver as rule 1, so `::marker { content: counter(footnote-marker) ". " }` reads the walk's counters.
 *
 * A shape marker — `disc`, `circle`, `square` — is no text at all, because Blink paints it as a shape: its span is an empty inline box whose margins and padding are Blink's own marker box (`vectors/listMarkers.js`, `markerBox`), and the shape is drawn inside it at print time.
 *
 * 3. **A pseudo that reads a value the engine has not delivered yet waits** (*a pseudo that reads a value the engine delivers is made real after the run*, DESIGN.md S79). Cicero rewrites `target-counter()`, `target-counters()` and `target-text()` into `var(--beltype-read-…, "")` and delivers the values while it runs, so before the run `getComputedStyle` answers the fallback: `"Figura " target-counter(…)` reads `"Figura "` and a lone `target-counter(…)` reads nothing, and a span frozen from either shows the screen's words with the screen's number missing. `reify(doc, { defer: true })` — the first moment's call — leaves such a pseudo native; the second moment, after the run, takes it with the values in. A pseudo is known to read one by asking the browser: every `--beltype-read-*` name the sheets mention is set to a sentinel on the element, and a pseudo whose computed `content` moves has no value of its own yet.
 *
 * The page's own two counters wait as well, and so does any counter inside a running or fixed box, which the engine copies to many pages ({@link waitsForPage}; list markers included). `counter(page)` and `counter(pages)` have no value before the cut, so a span frozen from either says 0 on every page: a running footer "Pagina 2 di 3" printed "Pagina 0 di 0" (the tester's administrative documents, 2026-11-03). Such a pseudo is known by its `content` alone, which `getComputedStyle` answers in specified form. After the run, the walk follows the flat tree, as the browser counts: Cicero resets the two on the page host in the root's shadow, and a running element's copy and a fragment are slotted into the page.
 *
 * 4. **Idempotent.** An element already carrying a reified span (a `.marker` or `.caster-generated` child) or the suppress class reifies nothing twice, and a reified list item is `display: block` (by the class {@link BLOCK_CLASS}) and so no longer a list item; a second call over a prepared document answers with empty `markers` and `generated`. This is what a second moment costs: nothing. The second moment makes nothing real in an element the pages show nowhere, so a page kept between prints, prepared and cut again, copies no number frozen by the cut before (2026-11-08).
 *
 * @packageDocumentation
 */

// Every element made from generated content carries this attribute, valued by its pseudo (`before`, `after`, `marker`; a quote mark is made inside a `before` or an `after`), so Cicero's `content()` and `string-set` leave it out of an element's text (ruled 2026-11-07). An attribute adds no layout (*preparation runs in no author preview, and must not change layout*, DESIGN.md S81).
import { GENERATED_ATTRIBUTE } from '@beltype/common/data-beltype';
import { CasterError } from '../errors.ts';
import { stylesMention } from '../colour/colorHints.ts';
import { paintsDecoration } from '../vectors/cssBoxes.ts';
import { ASCENT_ATTRIBUTE, DISCLOSURE_MARKERS, SHAPE_ATTRIBUTE, SHAPE_MARKERS, markerBox, markerClip } from '../vectors/listMarkers.ts';
import { BASIC_QUOTES, QUOTE_MARKS } from './quoteMarks.ts';
import { ALGORITHMIC, declaredStyles, spellCounter, type DeclaredStyles } from './counterStyles.ts';

/** The class the guide's engine contract names, and `walk/structure.js`'s `LI` and `FENote` branches look for. */
export const MARKER_CLASS = 'marker';
/** Whether an element is a marker span Caster made: told by the attribute, never by the class, which authors write too. */
export const isMarker = (element: Element) => element.getAttribute(GENERATED_ATTRIBUTE) === 'marker';
/** An element's own marker span, its direct child; a nested item's is not it. */
export const markerOf = (element: Element): HTMLElement|null => ([...element.children].find(isMarker) as HTMLElement|undefined) ?? null;

/** The class on a materialised `::before` / `::after`. */
export const GENERATED_CLASS = 'caster-generated';

/**
 * The two suppress classes, one per pseudo.
 *
 * @remarks
 * One class killing both was a real loss: materialising `h2::before` added a class whose rule read `::before, ::after { content: none !important }`, so a decorative `h2::after` the author also wrote vanished from the page with nothing to say so. A pseudo is suppressed only where it was replaced.
 */
export const SUPPRESS_CLASS = { before: 'caster-no-before', after: 'caster-no-after' };
/** The class on a block whose `::first-letter` was made a real span, and the class of that span. */
export const FIRST_LETTER_CLASS = { block: 'caster-no-first-letter', letter: 'caster-first-letter' };

/** The `::first-letter` properties whose difference says an author styled it: from the block's own value for one the letter inherits, from the initial value for one it does not, or a block's background would read as a drop capital, and so would the `all: unset` Cicero dresses a resumed piece in. */
const FIRST_LETTER_SIGNS = ['font-size', 'font-family', 'font-weight', 'font-style', 'color', 'text-transform', 'letter-spacing', 'font-variant-caps'];
const FIRST_LETTER_INITIALS: [string, string][] = [['float', 'none'], ['vertical-align', 'baseline'], ['background-color', 'rgba(0, 0, 0, 0)'], ['text-decoration-line', 'none']];
const letterStyled = (letter: CSSStyleDeclaration, block: CSSStyleDeclaration, holder: CSSStyleDeclaration = block) => {
  const own = (property: string, unstyled: string) => { const value = letter.getPropertyValue(property); return value !== unstyled && value !== holder.getPropertyValue(property); };
  return FIRST_LETTER_SIGNS.some((property) => own(property, block.getPropertyValue(property))) || FIRST_LETTER_INITIALS.some(([property, initial]) => own(property, initial));
};

/**
 * The class that takes the browser's own marker off a list item, `display: block`.
 *
 * @remarks
 * A class and not an inline style: Cicero hides the items of other pages that it keeps in a fragment by a rule with `!important` in a layer, and nothing in a sheet outranks an inline `!important`. The rule here stands in no layer, so Cicero's outranks it.
 */
const BLOCK_CLASS = 'caster-block';

/** The id of the one `<style>` that holds the suppress rules. */
const SUPPRESS_ID = 'caster-generated-style';

/**
 * Properties never copied off a pseudo-element onto the span that replaces it.
 *
 * @remarks
 * `content` is what we are removing. The counter operations are copied: the suppressed pseudo counts no longer, so the span raises the counters for the browser, the engine and a later walk, which applies them without entering the span. `float`, `position` and the offsets are copied: a pseudo hung by `float: left` or `position: absolute` takes no room in its line, and a span that lost the property that hung it became a block of its own above the clause text (the delibera, 2026-11-02). A pseudo that was in the flow carries `static`, `none` and `auto` for them, which is what the span would have had anyway.
 */
const NOT_COPIED = new Set(['content']);

/**
 * A pseudo's computed style, written on the span that replaces it.
 *
 * @remarks
 * A computed `line-height` is a rounded reading: 13.3333 px at 1.65 lays out 21.98 px and reads `22px`, and that number written on the span makes the line a pixel taller, which moves the page before the cut and makes Cicero cut again after it (codeberg.org/BelType/caster issue 21). A line height the span would inherit anyway is therefore left to inheritance, which keeps the exact value. A pseudo that sets a different one still gets the rounded reading.
 *
 * @param parent - The element the span will stand in.
 */
function copyStyle(view: Window, span: HTMLElement, style: CSSStyleDeclaration, parent: Element): void {
  const inherited = view.getComputedStyle(parent).lineHeight;
  for (const property of style) {
    if (NOT_COPIED.has(property)) continue;
    if (property === 'line-height' && style.lineHeight === inherited) continue;
    span.style.setProperty(property, style.getPropertyValue(property));
  }
}

/** One counter in scope during the walk, and the depth of the element that created it. */
export type Scope = { name: string, value: number, ownerDepth: number };

/**
 * The quote depth of one reification, kept per style containment scope (the root's is under `null`), and whether a quote mark was made.
 *
 * @remarks
 * CSS Generated Content 3 §2.2: `open-quote` and `no-open-quote` raise the depth by one, `close-quote` and `no-close-quote` lower it, never below zero, and the mark is the pair the depth picks. Blink keeps the depth per style containment scope: a scope starts at the depth its parent scope stood at, and what it moves does not leave it (`StyleContainmentScope`). The walk passes the pseudos in document order, which is the order the depth is counted in.
 */
export type QuoteState = { depths: Map<Element|null, number>, made: boolean };

/** The attribute on a span whose text holds a quote mark, which a later reification has to know is there. */
const QUOTE_ATTRIBUTE = 'data-caster-quote';

/** One list item's marker, made a real span. */
export type ReifiedMarker = {
  /** The list item — an `<li>` or any element whose computed display was `list-item`; the key keeps its name so the shape is `Preparation.markers`'s. */
  li: HTMLElement;
  /** The marker's own text, which the walk's `Lbl` owns. */
  text: string;
  /** `::marker` when the computed content gave it, `counter` when it was derived. */
  source: string;
};

/** What one reification made, for the report. */
export type Reification = {
  markers: ReifiedMarker[];
  generated: { element: string, pseudo: string, text: string }[];
  warnings: string[];
  /** The pseudos and markers left native because they read a value the engine has not delivered, as `element::pseudo`. */
  deferred: string[];
};

/**
 * Reify every pseudo-painted text in the document.
 *
 * @remarks
 * Whole-document, document order, idempotent. The whole tree is walked only where a list item or a counter needs it; otherwise the elements that can make a span are read alone, in the walk's order ({@link elementsThatMatter}).
 *
 * Every element is read before anything is written: the walk reads in document order and queues its writes, and the queue runs once the walk is done. Measured 2026-10-29 on the manual, every page built (65 207 elements, 400 pseudo-elements with content): with each write made where it was decided, every read after it made the browser restyle the document first, and reification took 1.49 s; read first, it takes 1.16 s, where the reads alone take 741 ms. So every read sees the page as the engine presented it, never a page some spans into this reification; the two differ only where a selector depends on structure the spans change (`:first-child`, a sibling combinator, `:empty`, `:has()`), and there the presented page is the oracle (Egildo's ruling, 2026-10-29). A shape marker's own probe is the one write left inside the walk, because it is what that reading reads.
 *
 * @param options - `defer`: leave a pseudo that reads an undelivered engine value native (the first moment, before the run); absent, everything is taken (the second moment, after it).
 * @throws {CasterError} The document has no window; a generated `content` or an `<li>`'s `list-style-type` this printer cannot express.
 */
export function reify(doc: Document, { defer = false }: { defer?: boolean; } = {}): Reification {
  const out: Reification = { markers: [], generated: [], warnings: [], deferred: [] };
  const view = doc.defaultView;
  if (!view) throw new CasterError('caster: the print frame has no window, so nothing about it can be reified or measured');

  if (!doc.getElementById(SUPPRESS_ID)) {
    const style = doc.createElement('style');
    style.id = SUPPRESS_ID;
    style.textContent = `.${SUPPRESS_CLASS.before}::before { content: none !important; }\n.${SUPPRESS_CLASS.after}::after { content: none !important; }\n.${FIRST_LETTER_CLASS.block}::first-letter { all: unset !important; }\n.${BLOCK_CLASS} { display: block !important; }`;
    doc.head.append(style);
  }

  const reads = defer ? readNamesOf(doc) : null;
  // Measured 2026-11-07 on the bolletta: about 21 ms of a 61-day bill's prepare and print, 11 ms of a 30-day bill's (codeberg.org/BelType/cli issue 2). A `::first-letter` read on every block, twice, was what the drop capital of issue 9 had added.
  const letters = namedHosts(doc, 'first-letter');
  // A missed one is refused and never lost: the census of generated text still asks every element, after the measurement. `q` is the one element the user-agent sheet gives them to, which `test/reifyHosts.test.ts` pins. Measured 2026-11-07 on the bolletta: about 5 ms of a 61-day bill's prepare and print, 3 ms of a 30-day bill's (codeberg.org/BelType/cli issue 2).
  const pseudos = namedHosts(doc, 'before|after', 'q');
  const writes: (() => void)[] = [];
  const declared = declaredStyles(doc);
  const scopes: Scope[] = [];
  // A reification after the first one finds the earlier quote marks already spans, and their depth gone with the pseudos that counted it.
  const quotes: QuoteState = { depths: new Map(), made: false };
  const earlierQuotes = doc.querySelector(`[${QUOTE_ATTRIBUTE}]`) !== null;
  const apply = (style: CSSStyleDeclaration, depth: number, element?: Element) => {
    const implicit = element ? implicitListItem(element, style) : null;
    const resets = pairsOf(style.counterReset);
    const increments = pairsOf(style.counterIncrement, 1);
    if (implicit?.reset !== undefined) resets.push(['list-item', implicit.reset]);
    if (implicit?.increment !== undefined) increments.push(['list-item', implicit.increment]);
    for (const [name, value] of resets) {
      // A new scope at the same depth replaces the one a previous sibling opened, and leaves every ancestor's alone. Pushing beside it made `counters(item, '.')` on the second of two sibling `<ol>`s resolve `3.1.` where Chromium renders `1.`, because the spent sibling's scope was still on the stack and still being joined. CSS Lists 3 §3: an element's counter-reset creates a new counter whose scope is that element and its descendants, so the previous sibling's is out of scope here by construction.
      const spent = scopes.findIndex((s) => s.name === name && s.ownerDepth === depth);
      if (spent >= 0) scopes.splice(spent, 1);
      scopes.push({ name, value, ownerDepth: depth });
    }
    // Reset, then increment, then set (CSS Lists 3 §4.4): `counter-increment: c 1; counter-set: c 5` reads 5 in Chromium's print, where the set before the increment read 6.
    for (const [name, value] of increments) {
      const hit = innermost(scopes, name);
      if (hit) hit.value += value; else scopes.push({ name, value, ownerDepth: depth });
    }
    for (const [name, value] of pairsOf(style.counterSet)) {
      const hit = innermost(scopes, name);
      if (hit) hit.value = value; else scopes.push({ name, value, ownerDepth: depth });
    }
  };

  // Every item's marker number in a list, taken once, on the first demand. The walk alters each item as it passes (`display: block` takes it out of the list-item set), so a list read at the second item would no longer hold the first and every number after it would slip by one. The first demand comes from the list's first item, at which point no item of it has been altered yet: the earlier elements were never its items, the later ones have not been visited.
  const ordinalsByOwner: WeakMap<Element,Map<Element,number>> = new WeakMap();
  const ordinalOf = (item: Element) => {
    const owner = listOwnerOf(item);
    if (!owner) return 1;
    let ordinals = ordinalsByOwner.get(owner);
    if (!ordinals) {
      ordinals = markerOrdinals(view, owner);
      ordinalsByOwner.set(owner, ordinals);
    }
    const ordinal = ordinals.get(item);
    if (ordinal === undefined) throw new CasterError(`caster: the list item ${domPathish(item)} is not among the items of its list ${domPathish(owner)}, so its marker number is unknown`, { element: domPathish(item) });
    return ordinal;
  };

  /** An element's marker, its `::before` and its first letter: what stands before its children. */
  const open = (element: Element, style: CSSStyleDeclaration, depth: number) => {
    // `::marker` is the item's first box, so it goes first; then `::before`, then the children. The element's own counters have moved before any of the three reads them.
    const marker = style.display === 'list-item' ? markerSpan(view, (element as HTMLElement), style, scopes, ordinalOf, out, reads !== null, writes, quotes, declared) : null;
    const before = mayHold(pseudos, element) ? pseudoSpan(view, element, '::before', scopes, apply, depth + 1, out, reads, writes, quotes, declared) : null;
    if (before) writes.push(() => element.insertBefore(before, element.firstChild));
    if (marker) writes.push(() => element.insertBefore(marker, element.firstChild));
    // A `::before` or a marker would hold the first letter, and stays its own; the letter is taken where the block's own text holds it.
    if (!before && !marker && mayHold(letters, element)) firstLetterSpan(view, element, style, writes);
  };
  const close = (element: Element, depth: number) => {
    const after = mayHold(pseudos, element) ? pseudoSpan(view, element, '::after', scopes, apply, depth + 1, out, reads, writes, quotes, declared) : null;
    if (after) writes.push(() => element.append(after));
  };
  /** One element: its counters, its marker and `::before`, its children, its `::after`, then the scopes it closes. The tree is the flat tree, which is the one the browser counts over. */
  const walk = (element: Element, depth: number) => {
    const style = view.getComputedStyle(element);
    // `display: none` generates no box, so it generates no pseudo-element and its counter operations do not happen (CSS Lists 3 §4.4) — and an element a paginator has emptied and hidden is one whose words the engine has already taken back, so a span written into it would be a word the block never held (*a pseudo that reads a value the engine delivers is made real after the run*, DESIGN.md S79).
    if (style.display === 'none') return;
    apply(style, depth, element);
    // No span is made inside a shadow tree, because the suppressing sheet does not reach it; its counters move all the same.
    const lit = element.getRootNode() === doc;
    if (lit) open(element, style, depth);
    for (const child of flatChildren(element)) {
      if (child.classList.contains(GENERATED_CLASS) || isMarker(child)) apply(view.getComputedStyle(child), depth + 1);
      else walk(child, depth + 1);
    }
    if (lit) close(element, depth);
    // A counter created below this element stays in scope for this element's following siblings, and dies with this element's parent — which is where the walk is now.
    while (scopes.length && scopes[scopes.length - 1].ownerDepth > depth) scopes.pop();
    // Unless an ancestor already holds its name: then this element's own counter does not reach its following siblings (CSS Lists 3, the inheritance of counters; Chromium).
    for (let i = scopes.length - 1; i >= 0 && scopes[i]!.ownerDepth === depth; i--) if (scopes.some((outer) => outer.name === scopes[i]!.name && outer.ownerDepth < depth)) scopes.splice(i, 1);
  };
  const alone = elementsThatMatter(doc, view, pseudos, letters);
  if (alone) {
    // The same order as the walk's, so the report's lists read the same: an element's `::after` comes once the elements inside it are done.
    const unclosed: Element[] = [];
    for (const element of alone) {
      while (unclosed.length && !unclosed[unclosed.length - 1].contains(element)) close((unclosed.pop() as Element), 0);
      open(element, view.getComputedStyle(element), 0);
      unclosed.push(element);
    }
    while (unclosed.length) close((unclosed.pop() as Element), 0);
  } else {
    walk(doc.documentElement, 0);
  }
  if (quotes.made && earlierQuotes) throw new CasterError(`caster: a quote mark is generated after an earlier reification made others real, so its depth, which counts every quote before it, is not known here. A quote mark a paginator generates on its own pages is not one this printer can express yet; the document's own quote marks are.`);
  for (const write of writes) write();

  return out;
}

/** The rules a selector inside them is read as written, whatever their condition: an element they do not apply to now is only read for nothing. */
const GROUPING_RULES = new Set(['CSSMediaRule', 'CSSSupportsRule', 'CSSLayerBlockRule', 'CSSContainerRule']);

/**
 * The elements a sheet's rule may give one of these pseudo-elements, or null where the sheets cannot say.
 *
 * @remarks
 * A pseudo-element's style differs from what its element hands it only through a rule that names it, so an element no selector reaches needs no read: on a 61-day bolletta 1 244 elements have two rules between them. Each selector is asked of the browser with the pseudo-element replaced by a selector that matches anything, which stays valid wherever the pseudo-element stood (`.a ::before`, `::before` alone). What this cannot read as written answers null, and every element is asked as before: a sheet the page may not read, a nested rule, whose selector stands on its parent's, and any other rule that holds such a selector, `@scope` among them. A shadow tree's sheets are not read: its `:host` and `::slotted()` rules reach only a host and an assigned element, which {@link mayHold} always asks.
 *
 * @param names - The pseudo-elements, as a pattern's alternatives.
 * @param always - A selector the user-agent's own sheet gives them on.
 */
export function namedHosts(doc: Document, names: string, always?: string): Set<Element>|null {
  const named = new RegExp(`::?(?:${names})\\b`);
  // A selector's strings serialise in double quotes, and `[title="::before"]` has to go on matching.
  const replaced = new RegExp(`"(?:[^"\\\\]|\\\\.)*"|${named.source}`, 'g');
  const selectors = always ? [always] : [];
  const read = (rules: CSSRuleList): boolean => {
    for (const rule of rules) {
      const { selectorText, cssRules, styleSheet } = rule as CSSStyleRule & CSSImportRule;
      if (selectorText !== undefined) {
        if (cssRules.length > 0 && named.test(rule.cssText)) return false;
        if (named.test(selectorText)) selectors.push(selectorText.replace(replaced, (match) => (match[0] === '"' ? match : ':is(*)')));
      } else if (styleSheet) {
        if (!read(styleSheet.cssRules)) return false;
      } else if (GROUPING_RULES.has(rule.constructor.name)) {
        if (!read(cssRules)) return false;
      } else if (named.test(rule.cssText)) return false;
    }
    return true;
  };
  try {
    for (const sheet of [...doc.styleSheets, ...doc.adoptedStyleSheets]) if (!read(sheet.cssRules)) return null;
    return new Set(selectors.length ? doc.querySelectorAll(selectors.join(', ')) : []);
  } catch {
    return null;
  }
}

/**
 * The elements that can make a span, in document order, where nothing else about the document has to be read; null where the whole walk is needed.
 *
 * @remarks
 * The walk reads every element for three things: whether it is hidden, which stops the walk at it; whether it is a list item; and its counters, which a later pseudo-element may read. The first is asked of a candidate's ancestors alone, and the other two can be ruled out without the walk: a list item is an `<li>`, a `<summary>` or whatever a style makes one, and a counter matters only if one of these elements paints one. This is read before anything is written, so giving up leaves nothing to undo. Measured 2026-11-07 on the bolletta: about 5 ms of a 61-day bill's prepare and print, 3 ms of a 30-day bill's (codeberg.org/BelType/cli issue 2).
 */
export function elementsThatMatter(doc: Document, view: Window, pseudos: Set<Element>|null, letters: Set<Element>|null): Element[]|null {
  if (!pseudos || !letters || stylesMention(doc, /list-item/, '[style*="list-item"]')) return null;
  const items = new Set(doc.querySelectorAll('li, summary'));
  const hidden: Map<Element,boolean> = new Map();
  const isHidden = (element: Element): boolean => {
    let answer = hidden.get(element);
    if (answer === undefined) {
      answer = view.getComputedStyle(element).display === 'none' || (element.parentElement !== null && isHidden(element.parentElement));
      hidden.set(element, answer);
    }
    return answer;
  };
  const elements: Element[] = [];
  for (const element of doc.querySelectorAll('*')) {
    if (!items.has(element) && !mayHold(pseudos, element) && !mayHold(letters, element)) continue;
    if (element.classList.contains(GENERATED_CLASS) || isMarker(element) || isHidden(element)) continue;
    for (const pseudo of ['::before', '::after', '::marker']) if (PAINTS_COUNTER.test(view.getComputedStyle(element, pseudo).content)) return null;
    elements.push(element);
  }
  return elements;
}

/** A computed `content` that reads a counter. */
const PAINTS_COUNTER = /\bcounters?\(/;

/** Whether an element has to be asked about the pseudo-elements {@link namedHosts} answered for. A host and an assigned element are, because the rules of a shadow tree reach them. */
function mayHold(hosts: Set<Element>|null, element: Element) {
  return !hosts || hosts.has(element) || element.shadowRoot !== null || element.assignedSlot !== null;
}

/**
 * One list item's marker as a real span, or null where it paints nothing or was already made.
 *
 * @param style - The item's own computed style.
 * @param defer - The first moment: a marker that waits for the pages is left native.
 * @param writes - Where the item's own write is queued.
 * @throws {CasterError} An `<li>`'s marker this printer cannot express; another list item's becomes a warning instead.
 */
function markerSpan(view: Window, item: HTMLElement, style: CSSStyleDeclaration, scopes: Scope[], ordinalOf: (item: Element) => number, out: Reification, defer: boolean, writes: (() => void)[], quotes: QuoteState, declared: DeclaredStyles): HTMLElement|null {
  if (markerOf(item)) return null;
  const hangs = style.listStylePosition !== 'inside' && opensWithBlock(view, item);
  const parent = item.parentElement;
  // The list's items are numbered before this item changes `display` on any path, so an item whose marker is hidden still counts, as Blink counts it (the seventh review of the Press round: `none, 2., 3.` printed `none, 1., 2.`).
  const ordinal = ordinalOf(item);
  // An `<li>` in a `<ul>`, `<ol>` or `<menu>` reads `list-style-type` off the list, as D9 wrote it; anything else reads its own.
  const list = item.tagName === 'LI' && parent && (parent.tagName === 'UL' || parent.tagName === 'OL' || parent.tagName === 'MENU') ? parent : null;
  const listStyle = list ? view.getComputedStyle(list).listStyleType : style.listStyleType;
  const markerStyle = view.getComputedStyle(item, '::marker');
  const content = markerStyle.content;
  // A marker that waits stays the browser's own until the pages exist.
  if (defer && waitsForPage(item, content)) {
    out.deferred.push(`${domPathish(item)}::marker`);
    return null;
  }
  let text;
  let source;
  // `content: none` generates no marker box at all (css-lists-3), so Blink paints nothing and there is nothing to make: the item is reified like one whose text is empty (the sixth review of the Press round: a disc list with `::marker { content: none }` printed three bullets).
  if (content === 'none') {
    item.classList.add(BLOCK_CLASS);
    return null;
  }
  if (!content || content === 'normal') {
    source = 'counter';
    // `list-style-image` is the marker the browser draws where it is set, and this printer places no image there: a disc in its place would be a page that still looks deliberate.
    if (style.listStyleImage !== 'none') throw new CasterError(`caster: list-style-image on ${domPathish(item)} is not one this printer can express. A list-style-type is, or a ::marker content string; the image would be printed as a ${listStyle} the page does not show.`, { element: domPathish(item) });
    if (SHAPE_MARKERS.includes(listStyle) || (item.tagName === 'SUMMARY' && DISCLOSURE_MARKERS.includes(listStyle))) return shapeMarkerSpan(view, item, style, listStyle, hangs, out);
    try {
      text = counterText(listStyle, ordinal, declared, domPathish(item));
    } catch (error) {
      // An `<li>` refuses, as it always has. Another element made a list item is the paginator's own furniture more often than the author's, and a marker only the engine can draw is left to the engine, with a warning that says so.
      if (list || !(error instanceof CasterError)) throw error;
      out.warnings.push(`${domPathish(item)}: ${error.message}`);
      return null;
    }
  } else {
    source = '::marker';
    text = resolveGenerated(content, item, scopes, domPathish(item), '::marker', quotes, declared);
  }
  // The native marker goes, and `list-style-type` stays: `/ListNumbering` is read from it.
  writes.push(() => item.classList.add(BLOCK_CLASS));
  // `list-style-type: none` paints no marker, so there is nothing to materialise and a `<span class="marker">` with no text would become a `Lbl` owning nothing — which is what the walk's `/ListNumbering /None` rule forbids beside it.
  if (text === '') return null;
  const span = item.ownerDocument.createElement('span');
  span.className = MARKER_CLASS;
  span.textContent = text;
  span.setAttribute(GENERATED_ATTRIBUTE, 'marker');
  // An outside marker hangs before the text and advances nothing, so the span is a box of no width whose text is aligned to its end and overflows toward its start: the item's words stay where the native marker left them, and the marker ends where they begin (*preparation runs in no author preview, and must not change layout*, DESIGN.md S81). No width is measured, because the frame's faces may not have loaded when this runs. `white-space: pre` is the UA's own for `::marker`, and keeps the trailing space a line end would otherwise drop. An inside marker advances, as an ordinary inline span does. An outside marker before a block is also out of the flow ({@link opensWithBlock}). Where the item has inline-start padding, a border or a `text-indent`, the marker ends that much before its words, at the border box ({@link outsideInset}).
  if (style.listStylePosition !== 'inside') span.style.cssText = `${hangs ? 'position: absolute; ' : ''}display: inline-flex; inline-size: 0; block-size: 0; justify-content: flex-end; white-space: pre; margin-inline: ${-outsideInset(style)}px ${outsideInset(style)}px`;
  // The marker's own colour and face, as a shape marker takes them, written after the hanging box's `cssText`, which would replace them: a `::marker` set apart from its item printed in the item's paint, and an outside marker in a larger face made its line shorter than the native marker did (measured 2026-11-07, a 28 px marker on a 16 px item: 35.39 px tall natively, 22.39 px with the span in the item's face). Its line height too, which a `font` shorthand on `::marker` resets. The outside box has no block size, so its ascent pushes the line down as Blink's marker does and its descent overhangs as Blink's does: with a block size of its own the same item was 39.19 px tall. `test/reifyMarkers.test.ts` holds the sizes measured.
  copyMarkerPaint(span, markerStyle);
  span.style.setProperty('line-height', markerStyle.lineHeight);
  if (holdsQuote(content)) span.setAttribute(QUOTE_ATTRIBUTE, '');
  out.markers.push({ li: item, text, source });
  return span;
}

/**
 * A shape marker's empty inline box, sized and placed as the marker Blink paints in its place.
 *
 * @remarks
 * The native marker goes with `display: block` like every marker, and `list-style-type` stays for `/ListNumbering`. The ascent is measured by the browser, because Blink rounds it and a rounding this module would have to copy is a second reading of the font's metrics: a probe sits at the start of the item and the content area's top is the baseline less the ascent, whatever the line height. The box takes the marker's own font and colour, so the measurement is the marker's and not the item's. The span is left empty, so the walk gives the item a `Lbl` and no text, and the vector pass draws the shape.
 *
 * @param style - The item's own computed style.
 * @param listStyle - `disc`, `circle` or `square`, or a summary's `disclosure-open` or `disclosure-closed`.
 * @param hangs - The item opens with a block, so the box is taken out of the flow ({@link opensWithBlock}).
 */
function shapeMarkerSpan(view: Window, item: HTMLElement, style: CSSStyleDeclaration, listStyle: string, hangs: boolean, out: Reification): HTMLElement|null {
  const doc = item.ownerDocument;
  const markerStyle = view.getComputedStyle(item, '::marker');
  item.classList.add(BLOCK_CLASS);
  const host = doc.createElement('span');
  copyMarkerPaint(host, markerStyle);
  const probe = doc.createElement('span');
  probe.style.cssText = 'display: inline-block; width: 0; height: 0; vertical-align: baseline';
  host.append(probe);
  item.insertBefore(host, item.firstChild);
  // Offsets are the layout's, so a turned or scaled box does not change them; the ascent is whole, so rounding both ends takes nothing from it.
  const ascent = probe.offsetTop - host.offsetTop;
  // How far below its line's top the inline box would stand, which a box out of the flow has to be told: its static position is the line's top.
  const lead = host.getBoundingClientRect().top - item.getBoundingClientRect().top - Number.parseFloat(style.borderTopWidth) - Number.parseFloat(style.paddingTop);
  host.remove();
  if (ascent <= 0) return null;
  const { width, marginStart, marginEnd } = markerBox(ascent, style.listStylePosition === 'inside', Number.parseFloat(markerStyle.fontSize), listStyle);
  const span = doc.createElement('span');
  span.className = MARKER_CLASS;
  copyMarkerPaint(span, markerStyle);
  span.setAttribute(GENERATED_ATTRIBUTE, 'marker');
  span.setAttribute(SHAPE_ATTRIBUTE, listStyle);
  span.setAttribute(ASCENT_ATTRIBUTE, String(ascent));
  // The browser's own print shows the shape too; Caster leaves this box out of the boxes it paints and draws the shape itself.
  span.style.setProperty('background-color', 'currentcolor');
  span.style.setProperty('print-color-adjust', 'exact');
  span.style.setProperty('clip-path', markerClip(listStyle, ascent, Number.parseFloat(markerStyle.fontSize), style.direction));
  // `unicode-bidi: isolate`, the UA's own for `::marker`: an empty inline in a right-to-left item opening with left-to-right text was reordered after that text, to its left, where an isolate stands at the line's start as the marker does.
  span.style.setProperty('unicode-bidi', 'isolate');
  const inset = style.listStylePosition === 'inside' ? 0 : outsideInset(style);
  span.style.setProperty('margin-inline-start', `${marginStart - inset}px`);
  span.style.setProperty('margin-inline-end', `${marginEnd + inset}px`);
  span.style.setProperty('padding-inline-end', `${width}px`);
  // The lead is an offset and not a margin: an absolutely positioned box's margin collapses with nothing, so it never adjoins a break. Cicero gives the box a page resumes at and its first child `margin-top: 0 !important` (`adjoin`, css-break-3 §5.2), and this span is that first child, so it rose by its lead at a page's top (1 px on the cast fixture's loose item that opens page 4, 2026-10-29). Written `!important` on the element, it outranks any sheet's important rule, a cascade layer's included.
  if (hangs) { span.style.setProperty('position', 'absolute'); span.style.setProperty('block-size', `${ascent}px`); span.style.setProperty('margin-top', `${lead}px`, 'important'); }
  out.markers.push({ li: item, text: '', source: 'counter' });
  return span;
}

/**
 * How far the item's first line starts from its border box's inline-start edge, where Blink hangs an outside marker.
 *
 * @remarks
 * Blink places an outside marker against the item's border box, so the item's inline-start padding and border and its `text-indent` move its text and never its marker; the span stands at the line's start and is moved back by this much, and forward again at its end so it still advances nothing. Measured 2026-11-07 on Chromium 153, a 16 px disc 40 px into its list: its ink starts at x = 24 for a tight or a loose item alike, with 12 px of padding, a 3 px border or a 2em `text-indent` on the item, and under `direction: rtl` it ends 15 px past the item's right edge, with 12 px of padding there or none. A hanging span is out of the flow, and its static position is still the line's start, `text-indent` included.
 *
 * @param style - The item's own computed style.
 */
function outsideInset(style: CSSStyleDeclaration): number {
  const indent = style.textIndent.endsWith('%') ? Number.parseFloat(style.textIndent) / 100 * Number.parseFloat(style.inlineSize) : Number.parseFloat(style.textIndent) || 0;
  return (Number.parseFloat(style.paddingInlineStart) || 0) + (Number.parseFloat(style.borderInlineStartWidth) || 0) + indent;
}

/**
 * Does the item's first box stand in a block of its own, so that an outside marker hangs beside a line the item does not make?
 *
 * @remarks
 * A loose item (`li > p`, a Markdown list with blank lines between its items) opens with a block. Its native `::marker` hangs beside the block's first line and makes no line of its own, but an inline span before the block does: CSS wraps it in an anonymous block, and the item grows by a line (measured 2026-10-16 on the specimen under Paged.js: `alfa` 58.66 px to 80.66, and the cut moved). So the span of such an item is taken out of the flow, `position: absolute` with no offsets: its static position is the item's content box at the block's top, where nothing moves, and the end of its text stands at the item's content edge as the native marker's does (measured 2026-10-29 in standards mode against Blink's own marker: the same height for every item and the same x, for a first `p`, `pre`, nested list, `blockquote`, a padded or indented `p` and a figure). Its baseline is the item's own first line's, which is the block's where the block sets its first line in the item's face, as a `p` does; a first block in another face, with its own padding or opening with an image (a heading, a table, a figure) has Blink's marker on that line's baseline, 3 px lower for an `h3` and 13 px for a table cell padded 4 px or a 30 px image in that measurement, which this does not follow (none of the manual's 112 loose items, nor the cast fixture's 3, opens with anything but a `p`). An item whose `::before` paints opens with that inline box, and a tight item with its text: their marker stays in the line.
 */
function opensWithBlock(view: Window, item: Element): boolean {
  return firstBoxOf(view, item) === 'block';
}

/** The kind of an element's first in-flow box, or null where it has none: what makes no line is passed over, an empty inline (an anchor before a paragraph) and a `display: contents` element whose own children are looked through (measured 2026-11-07: each left in the flow made a 22.39 px loose item 44.78 px tall). */
function firstBoxOf(view: Window, parent: Element): 'block'|'inline'|null {
  const before = view.getComputedStyle(parent, '::before').content;
  if (before && before !== 'none' && before !== 'normal') return 'inline';
  for (const node of parent.childNodes) {
    if (node.nodeType === 3 && /\S/u.test((node as Text).data)) return 'inline';
    if (node.nodeType !== 1) continue;
    const child = view.getComputedStyle((node as Element));
    if (child.display === 'none' || child.position === 'absolute' || child.position === 'fixed' || child.float !== 'none') continue;
    if (child.display === 'contents' || (child.display === 'inline' && makesNoLine(view, node as Element, child))) {
      const inside = firstBoxOf(view, node as Element);
      if (inside === 'block' && child.display !== 'contents') return 'inline';
      if (inside) return inside;
      continue;
    }
    return child.display.startsWith('inline') ? 'inline' : 'block';
  }
  return null;
}

/** The elements that are content though they hold no text. */
const REPLACED = new Set(['IMG', 'svg', 'VIDEO', 'CANVAS', 'IFRAME', 'EMBED', 'OBJECT', 'INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'BR', 'METER', 'PROGRESS', 'math']);

/**
 * Whether an inline element puts nothing on a line of its own: no replaced element and no inline-axis margin, border or padding, which CSS 2.1 §9.4.2 counts as content of a line.
 *
 * @remarks
 * Its text is asked of {@link firstBoxOf}, which looks inside it as it looks inside the item.
 */
function makesNoLine(view: Window, element: Element, style: CSSStyleDeclaration): boolean {
  if (REPLACED.has(element.tagName)) return false;
  for (const side of ['left', 'right']) if (Number.parseFloat(style.getPropertyValue(`margin-${side}`)) || Number.parseFloat(style.getPropertyValue(`padding-${side}`)) || Number.parseFloat(style.getPropertyValue(`border-${side}-width`))) return false;
  return true;
}

/**
 * The marker's own paint and face, written onto a box that measures or carries it.
 *
 * @param markerStyle - The `::marker` pseudo-element's computed style.
 */
function copyMarkerPaint(box: HTMLElement, markerStyle: CSSStyleDeclaration) {
  for (const property of ['color', 'font-family', 'font-size', 'font-weight', 'font-style']) box.style.setProperty(property, markerStyle.getPropertyValue(property));
}

/** The elements HTML makes a list of its `<li>` descendants, and that reset the `list-item` counter (Blink's `ElementGeneratesListItemCounter`). */
const LISTS = new Set(['OL', 'UL', 'MENU', 'DIR']);

/** The element whose items an item is numbered among: an `<li>`'s nearest list ancestor, or the parent of any other list item and of an `<li>` in no list (Blink's `ListItemOrdinal`). */
function listOwnerOf(item: Element): Element|null {
  if (item.tagName === 'LI') for (let up = item.parentElement; up; up = up.parentElement) if (LISTS.has(up.tagName)) return up;
  return item.parentElement;
}

/**
 * The number each list item of a list shows in its marker, as Blink's `ListItemOrdinal` numbers them.
 *
 * @remarks
 * The marker and `counter(list-item)` are two numbers in Chromium 153, though CSS Lists 3 makes them one: the marker reads the list's `start` and `reversed` and each item's `value`, `counter-increment` and `counter-set` on `list-item`, and never a `counter-reset` on the list, while `counter(list-item)` reads the counter the walk keeps ({@link implicitListItem}). Measured in Chromium's own print: `<ol reversed>` of three items shows the markers 3, 2, 1 and `counter(list-item)` 0, −1, −2; `<li value="4">` shows 4 and the counter 9; `ol { counter-reset: list-item 3 }` leaves the markers at 1, 2. A reversed list starts at its item count plus one and takes each item's own increment, so `li { counter-increment: list-item 3 }` in a reversed list of two reads 6, 9, as Blink paints it. `test/reifyMarkers.test.ts` holds each shape.
 *
 * @param owner - The list, from {@link listOwnerOf}.
 */
function markerOrdinals(view: Window, owner: Element): Map<Element,number> {
  const items: Element[] = [];
  const isItem = (element: Element) => view.getComputedStyle(element).display === 'list-item' && listOwnerOf(element) === owner;
  if (LISTS.has(owner.tagName)) {
    // A nested list numbers its own items, and a hidden subtree has none: both are skipped whole, the nested list once it is asked whether it is an item itself.
    const walker = owner.ownerDocument.createTreeWalker(owner, NodeFilter.SHOW_ELEMENT, { acceptNode: (node) => {
      const element = node as Element;
      if (view.getComputedStyle(element).display === 'none') return NodeFilter.FILTER_REJECT;
      if (isItem(element)) items.push(element);
      return LISTS.has(element.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
    } });
    walker.nextNode();
  } else {
    for (const child of owner.children) if (isItem(child)) items.push(child);
  }
  const reversed = owner.tagName === 'OL' && owner.hasAttribute('reversed');
  const start = owner.tagName === 'OL' ? Number.parseInt(owner.getAttribute('start') ?? '', 10) : Number.NaN;
  let value = Number.isFinite(start) ? start + (reversed ? 1 : -1) : (reversed ? items.length + 1 : 0);
  const ordinals = new Map<Element,number>();
  for (const item of items) {
    const style = view.getComputedStyle(item);
    const increment = pairsOf(style.counterIncrement, 1).find(([name]) => name === 'list-item');
    const set = pairsOf(style.counterSet).find(([name]) => name === 'list-item');
    const declared = item.tagName === 'LI' ? Number.parseInt(item.getAttribute('value') ?? '', 10) : Number.NaN;
    value += increment ? increment[1] : (reversed ? -1 : 1);
    if (set) value = set[1]; else if (Number.isFinite(declared)) value = declared;
    ordinals.set(item, value);
  }
  return ordinals;
}

/**
 * The `list-item` counter an element moves without saying so, as Chromium moves it: an `<ol>`, `<ul>` or `<menu>` resets it and an `<li>` that is a list item increments it, unless the element's own `counter-reset`, `counter-increment` or `counter-set` names `list-item` (Blink's `CountersAttachmentContext`).
 *
 * @remarks
 * What `counter(list-item)` and `counters(list-item, …)` read, which is not always the marker's number ({@link markerOrdinals}). An `<ol start>` resets it to one before `start`, or one after in a reversed list; a reversed list without `start` resets it to 1, so its first item reads 0 (measured in Chromium 153's print). An item of a reversed list decrements it. `value` does not move it. Another element made a list item does not increment it: its `counter(list-item)` reads 0 unless an author's rule moves it.
 */
function implicitListItem(element: Element, style: CSSStyleDeclaration): { reset?: number, increment?: number }|null {
  const named = (value: string) => pairsOf(value).some(([name]) => name === 'list-item');
  if (named(style.counterReset) || named(style.counterIncrement) || named(style.counterSet)) return null;
  if (element.tagName === 'LI') {
    if (style.display !== 'list-item') return null;
    const owner = listOwnerOf(element);
    return { increment: owner?.tagName === 'OL' && owner.hasAttribute('reversed') ? -1 : 1 };
  }
  if (element.tagName === 'OL') {
    const reversed = element.hasAttribute('reversed');
    const start = Number.parseInt(element.getAttribute('start') ?? '', 10);
    return { reset: Number.isFinite(start) ? start + (reversed ? 1 : -1) : (reversed ? 1 : 0) };
  }
  return LISTS.has(element.tagName) ? { reset: 0 } : null;
}

/**
 * One pseudo-element as a real span, or null where it paints nothing or was already replaced.
 *
 * @param reads - The engine's `--beltype-read-*` names, when the pseudo is to wait for them and for the page counters; null when nothing waits.
 * @param writes - Where the element's own write is queued.
 * @throws {CasterError} A generated `content` this printer cannot express.
 */
function pseudoSpan(view: Window, element: Element, which: '::before'|'::after', scopes: Scope[], apply: (style: CSSStyleDeclaration,depth: number) => void, depth: number, out: Reification, reads: string[]|null, writes: (() => void)[], quotes: QuoteState, declared: DeclaredStyles): HTMLElement|null {
  if (element.classList.contains(which === '::before' ? SUPPRESS_CLASS.before : SUPPRESS_CLASS.after)) return null;
  const style = view.getComputedStyle(element, which);
  const content = style.content;
  if (!content || content === 'none' || content === 'normal') return null;
  // The second moment leaves alone an element the pages show nowhere: it prints nothing, and a span frozen in it would be copied by the next cut, with this run's number in it, onto every page (a running element's original, which Cicero keeps hidden inside its block). `display: contents` has no box of its own but its pseudos do.
  if (!reads && !element.checkVisibility() && view.getComputedStyle(element).display !== 'contents') return null;
  if (reads && (waitsForPage(element, content) || (reads.length && waitsForReads(view, element, which, content, reads)))) {
    // Left native, it would count no depth now, and counted in the second moment it would stand at the depth of a walk that sees none of the quote marks before it.
    if (holdsQuote(content)) throw new CasterError(`caster: content on ${domPathish(element)}${which} holds a quote mark and also reads a value the engine has not delivered yet, so the quote's depth cannot be counted where the pseudo is made real. Either alone is one this printer can express.`, { element: domPathish(element) });
    out.deferred.push(`${domPathish(element)}${which}`);
    return null;
  }
  apply(style, depth);
  const text = resolveGenerated(content, element, scopes, domPathish(element), which, quotes, declared);
  // An empty `content` still generates a box, and one that paints, the frame `content: ""` and a border draw, is made real like any other so the box painter sees it (issue 8).
  if (text === '' && !paintsDecoration(style)) return null;
  // Such a box is sized by its used width and height, which before the run are the unpaginated page's, so it waits for the second moment as a pseudo that reads a delivered value does.
  if (text === '' && reads) {
    out.deferred.push(`${domPathish(element)}${which}`);
    return null;
  }
  const span = element.ownerDocument.createElement('span');
  span.className = GENERATED_CLASS;
  span.textContent = text;
  span.setAttribute(GENERATED_ATTRIBUTE, which === '::before' ? 'before' : 'after');
  // The pseudo's own painting, carried onto the span: without it the number would take the heading's colour and face rather than the ones the author gave the marker.
  copyStyle(view, span, style, element);
  if (holdsQuote(content)) span.setAttribute(QUOTE_ATTRIBUTE, '');
  writes.push(() => element.classList.add(which === '::before' ? SUPPRESS_CLASS.before : SUPPRESS_CLASS.after));
  out.generated.push({ element: domPathish(element), pseudo: which, text });
  return span;
}

/**
 * A block's `::first-letter`, styled by its author, made a real span around the letter (issue 9).
 *
 * @remarks
 * The walk measures text and reads its style off the element that holds it, so a drop capital, `::first-letter` floated with its own size and colour, printed at the paragraph's size and colour where the float stood. The letter is the block's first typographic letter with the punctuation around it (CSS Pseudo-Elements 4, §2.2), taken only where the block's own inline text holds it: one inside a block child, an inline-block or a `::before` stays native, as it was. The span carries the pseudo's computed style, and the pseudo is reset on the block.
 *
 * @param writes - Where the block's own write is queued.
 */
function firstLetterSpan(view: Window, element: Element, style: CSSStyleDeclaration, writes: (() => void)[]) {
  if (!/^(block|list-item|flow-root|inline-block|table-cell|table-caption)$/.test(style.display) || element.classList.contains(FIRST_LETTER_CLASS.block)) return;
  const letter = view.getComputedStyle(element, '::first-letter');
  if (!letterStyled(letter, style)) return;
  const doc = element.ownerDocument;
  const walker = doc.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let text: Text|null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const child = view.getComputedStyle(node as Element);
      if (child.display.startsWith('inline') && child.display !== 'inline-block') continue;
      // The first letter of a block's first formatted line may sit in its first in-flow block child, as Blink finds it (codeberg.org/BelType/caster issue 13). A child that styles a first letter of its own makes its own span, and this one stands aside rather than split the same text twice.
      const inFlow = child.display === 'block' && child.cssFloat === 'none' && (child.position === 'static' || child.position === 'relative');
      if (!inFlow) return;
      const own = view.getComputedStyle(node as Element, '::first-letter');
      if (letterStyled(own, child)) return;
      continue;
    }
    if (/\S/.test((node as Text).data)) { text = node as Text; break; }
  }
  const match = text ? /^(\s*)(\p{P}*\s*[\p{L}\p{N}\p{S}]\p{M}*\p{P}*)/u.exec(text.data) : null;
  // Where the text stands in an inline element, the letter has that element's style before any of its own: a property is the author's only where it differs from both.
  if (!text || !match || !letterStyled(letter, style, view.getComputedStyle(text.parentElement as Element))) return;
  const span = doc.createElement('span');
  span.className = FIRST_LETTER_CLASS.letter;
  copyStyle(view, span, letter, text.parentElement as Element);
  const at = text;
  writes.push(() => {
    const rest = at.splitText(match[1].length);
    rest.splitText(match[2].length);
    rest.replaceWith(span);
    span.append(rest);
    element.classList.add(FIRST_LETTER_CLASS.block);
  });
}

/**
 * Every `--beltype-read-*` custom property the document's sheets mention: the names Cicero delivers a `target-counter()` or `target-text()` into (*a pseudo that reads a value the engine delivers is made real after the run*, DESIGN.md S79).
 *
 * @remarks
 * Text of the rules, not a parse: a name in a nested or grouped rule is in its parent's `cssText`. A sheet the page may not read (cross-origin) is skipped, which loses nothing here — Cicero's capture cannot read it either.
 */
function readNamesOf(doc: Document): string[] {
  const names = new Set<any>();
  for (const sheet of [...doc.styleSheets, ...doc.adoptedStyleSheets]) {
    let rules;
    try { rules = [...sheet.cssRules]; } catch { continue; }
    for (const rule of rules) for (const name of rule.cssText.match(/--beltype-read-[\w-]+/g) ?? []) names.add(name);
  }
  return [...names];
}

/**
 * Whether a pseudo's `content` reads a delivered value that is not delivered to it yet.
 *
 * @remarks
 * Asked of the browser, not of the selectors: an inherited custom property reaches a pseudo that has no value of its own, and one the engine already delivered to the pseudo itself (`::before, ::after { --beltype-read-… }`) wins over the inheritance, so after the run the sentinel changes nothing and the answer is no.
 *
 * @param content - The pseudo's computed `content` as it stands.
 */
function waitsForReads(view: Window, element: Element, which: '::before'|'::after', content: string, reads: string[]) {
  const style = (element as HTMLElement).style;
  for (const name of reads) style.setProperty(name, '"\u2060caster-probe"');
  const probed = view.getComputedStyle(element, which).content;
  for (const name of reads) style.removeProperty(name);
  return probed !== content;
}

/**
 * `counter-reset: a 0 b 3` → `[['a', 0], ['b', 3]]`; a name with no number takes `fallback`; `none` and the empty string are no pairs.
 *
 * @remarks
 * `getComputedStyle` hands over substituted values (a `var()` is already its value here — measured in `test/reify.test.js`), so the tokens are names and integers and nothing else.
 */
export function pairsOf( value: string,  fallback: number = 0) {
  const out: [string,number][] = [];
  if (!value || value === 'none') return out;
  const tokens = value.trim().split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    const name = tokens[i];
    if (/^-?\d+$/.test(name)) continue;
    const next = tokens[i + 1];
    if (next !== undefined && /^-?\d+$/.test(next)) { out.push([name, Number(next)]); i += 1; }
    else out.push([name, fallback]);
  }
  return out;
}

/** The custom property the host rewrites `position: running(name)` into, the name its value (Cicero's `gcpm-encoding.js`' `RUNNING_PROP`, restated for the reason the engine's words are; `test/data-beltype.test.ts` pins it). */
export const RUNNING_PROPERTY = '--beltype-running';

/**
 * Whether the engine copies this element of an original per page rather than flowing it: a `position: fixed` box or a running element, read off the computed style as Cicero's `word-space.js`' `isFixedBox` reads it.
 *
 * @remarks
 * Egildo's ruling of 2026-11-08: the engine's intake no longer lifts such a box out of the block it was written in, so the original holds it at any depth while the engine's word space never held it and no flow fragment does (`fragments.js`' `stripFixedBoxes`). Its words are printed on every page as chrome, from the per-page copies the adapter reads in the fixed slot and the margin cells, and are checked there; the pairing and the partition leave the subtree out of the original. An element that cannot be asked is no such box.
 */
export function isCopiedPerPage(element: Element): boolean {
  const win = element.ownerDocument?.defaultView;
  if (!win || !element.isConnected) return false;
  const style = win.getComputedStyle(element);
  return style.position === 'fixed' || style.getPropertyValue(RUNNING_PROPERTY).trim() !== '';
}

/** A `content` that reads the page's own counters, which no element has before the cut. */
const READS_PAGE = /\bcounters?\(\s*pages?\s*[,)]/;

/** Whether a generated text waits for the pages: it reads the page's counters, or any counter from inside a box the engine copies to many pages, where each copy reads its own page's. */
function waitsForPage(element: Element, content: string): boolean {
  if (READS_PAGE.test(content)) return true;
  if (PAINTS_COUNTER.test(content)) for (let up: Element|null = element; up; up = up.parentElement) if (isCopiedPerPage(up)) return true;
  return false;
}

/** An element's children in the flat tree: a shadow root's, a slot's assigned ones (its own where nothing is assigned), or its own. */
function flatChildren(element: Element): Element[] {
  if (element.shadowRoot) return [...element.shadowRoot.children];
  if (element.localName === 'slot' && (element as HTMLSlotElement).assignedNodes().length) return (element as HTMLSlotElement).assignedElements();
  return [...element.children];
}

/** The innermost counter of that name in scope, or undefined. */
function innermost(scopes: Scope[], name: string) {
  for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].name === name) return scopes[i];
  return null;
}

/** A short, human name for an element in a refusal. The walk's own `domPathOf` needs a container this module does not have. */
function domPathish( element: Element) {
  const id = element.id ? `#${element.id}` : '';
  const cls = element.classList.length ? `.${[...element.classList].filter((c) => c !== SUPPRESS_CLASS.before && c !== SUPPRESS_CLASS.after && c !== BLOCK_CLASS).join('.')}` : '';
  return `${element.tagName.toLowerCase()}${id}${cls}`;
}

/**
 * A computed `content` value, resolved to the text the box paints.
 *
 * @remarks
 * Strings, `counter()`, `counters()`, `attr()` and the four quote words are what this printer can express. An image, `element()` or an unresolved `var()` refuses by name: a hole where the author put a marker is the one outcome worse than a refusal, because the page still looks deliberate.
 *
 * @param quotes - The walk's quote depth, which a quote word moves; a fresh one where none is kept.
 * @param declared - The document's own counter styles; read from the element's document where none is kept.
 * @throws {CasterError} An image, `element()`, an unresolved `var()`, a quote mark {@link quoteMark} cannot name, or any other value that is not a string, `counter()`, `counters()`, `attr()` or a quote word.
 */
export function resolveGenerated(content: string, element: Element, scopes: Scope[], domPath: string, which: string, quotes: QuoteState = { depths: new Map(), made: false }, declared: DeclaredStyles = declaredStyles(element.ownerDocument)): string {
  let out = '';
  // A function's arguments may hold a string with a bracket or a comma in it.
  const pattern = /"((?:[^"\\]|\\.)*)"|([a-zA-Z-]+)\(((?:"(?:[^"\\]|\\.)*"|[^()"])*)\)|(\S+)/g;
  for (const match of content.matchAll(pattern)) {
    if (match[1] !== undefined) { out += unescapeCss(match[1]); continue; }
    if (match[2] !== undefined) {
      const fn = match[2].toLowerCase();
      const args = (match[3].match(/"(?:[^"\\]|\\.)*"|[^,\s]+/g) ?? []) as string[];
      if (fn === 'counter') {
        const hit = innermost(scopes, args[0]!);
        out += spell(hit ? hit.value : 0, args[1] ?? 'decimal', declared, `${domPath}${which}`, domPath);
        continue;
      }
      if (fn === 'counters') {
        const separator = literalOf(args[1] ?? '""') ?? '';
        const values = scopes.filter((scope) => scope.name === args[0]).map((scope) => spell(scope.value, args[2] ?? 'decimal', declared, `${domPath}${which}`, domPath));
        out += values.join(separator);
        continue;
      }
      if (fn === 'attr') { out += element.getAttribute(args[0]) ?? ''; continue; }
      throw new CasterError(`caster: content: ${fn}() on ${domPath}${which} is not one this printer can express. Strings, counter(), counters(), attr() and the quote words are; an image is not, and a marker silently dropped leaves a page that still looks deliberate.`, { element: domPath });
    }
    const bare = match[4];
    // A computed `content` may carry an alt text after a `/` between values; the alt is the accessible name, and the painted text is what comes before it. A slash inside a string was read as a string above.
    if (bare === '/') break;
    if (bare === 'none' || bare === 'normal' || bare === '') continue;
    if (QUOTE_WORDS.has(bare)) { out += quoteMark(element, which, bare, quotes, domPath); continue; }
    throw new CasterError(`caster: content: ${bare} on ${domPath}${which} is not one this printer can express. Strings, counter(), counters(), attr() and the quote words are.`, { element: domPath });
  }
  return out;
}

/** The four quote words of `content`. */
const QUOTE_WORDS = new Set(['open-quote', 'close-quote', 'no-open-quote', 'no-close-quote']);
/** Whether a computed `content` holds a quote word outside its strings. */
const holdsQuote = (content: string) => /(?:^|\s)(?:no-)?(?:open|close)-quote(?:\s|$)/.test(content.replace(/"(?:[^"\\]|\\.)*"/g, '""'));

/** The style containment scope an element's pseudo-elements count their quotes in: the nearest element up, itself included, whose `contain` holds `style`, or null for the document's. */
function containmentOf(view: Window, element: Element|null): Element|null {
  for (let up = element; up; up = up.parentElement) if (/\b(?:style|strict|content)\b/.test(view.getComputedStyle(up).contain)) return up;
  return null;
}

/** The depth a scope stands at, which a scope met for the first time takes from the scope around it. */
function depthIn(view: Window, quotes: QuoteState, scope: Element|null): number {
  let depth = quotes.depths.get(scope);
  if (depth === undefined) quotes.depths.set(scope, depth = scope ? depthIn(view, quotes, containmentOf(view, scope.parentElement)) : 0);
  return depth;
}

/**
 * The text one quote word paints, and the depth it leaves (CSS Generated Content 3 §2.2).
 *
 * @remarks
 * The pairs are the pseudo's computed `quotes`: its strings, none for `none`, and for `auto` the marks Chromium renders in the element's language ({@link marksOf}). A depth past the last pair takes the last, and a `close-quote` at depth zero paints nothing, as Blink's `LayoutQuote` does.
 *
 * @throws {CasterError} A `quotes` value or a language this printer has no marks for.
 */
function quoteMark(element: Element, which: string, word: string, quotes: QuoteState, domPath: string): string {
  const view = element.ownerDocument.defaultView as Window;
  const scope = containmentOf(view, element);
  const depth = depthIn(view, quotes, scope);
  const opens = word.endsWith('open-quote');
  quotes.depths.set(scope, opens ? depth + 1 : Math.max(0, depth - 1));
  quotes.made = true;
  if (word.startsWith('no-') || (!opens && depth === 0)) return '';
  const value = view.getComputedStyle(element, which).quotes;
  let pairs: readonly string[];
  if (value === 'none') return '';
  if (value === 'auto') pairs = marksOf(languageOf(element), domPath, which);
  else {
    pairs = [...value.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => unescapeCss(match[1]!));
    if (pairs.length === 0 || pairs.length % 2 !== 0) throw new CasterError(`caster: quotes: ${value} on ${domPath}${which} is not one this printer can express. auto, none and pairs of strings are.`, { element: domPath });
  }
  const at = Math.min(opens ? depth : depth - 1, pairs.length / 2 - 1);
  return pairs[at * 2 + (opens ? 0 : 1)]!;
}

/**
 * The language whose marks `quotes: auto` paints on an element's pseudos: the `lang` of the nearest element up, through a shadow root to its host, or the empty string where none is given.
 *
 * @remarks
 * A `<q>` or a `<blockquote>` takes its marks from the language around it, not its own: measured 2026-11-07 in the pinned Chromium's print, `<div lang="de"><q lang="fr">` paints `„ “` and `<div lang="de"><p lang="fr">` with an `open-quote` paints `«`, and the same holds for a `<blockquote>`; a quote nested in it then speaks its language.
 */
function languageOf(element: Element): string {
  const quotation = element.namespaceURI === 'http://www.w3.org/1999/xhtml' && (element.localName === 'q' || element.localName === 'blockquote');
  const start = quotation ? element.parentElement ?? ((element.getRootNode() as ShadowRoot).host ?? null) : element;
  for (let up: Element|null = start; up; up = up.parentElement ?? ((up.getRootNode() as ShadowRoot).host ?? null)) {
    const lang = up.getAttribute('lang');
    if (lang !== null) return lang;
  }
  return '';
}

/**
 * The four marks `quotes: auto` paints in a language, open and close at the first depth and then the second.
 *
 * @remarks
 * Looked up in the table read off Chromium (`quoteMarks.ts`, written by `scripts/quote-marks.ts`) under the tag and then under each shorter tag, as ICU falls back from a locale to its parent. No language, or one Blink has nothing for, paints `“ ” ‘ ’`. Every primary language of two and three letters was asked, so only a longer one, or a private or grandfathered tag (`x-…`, `i-…`), is a language whose marks are not known.
 *
 * @throws {CasterError} A primary language subtag that is not two or three letters.
 */
function marksOf(lang: string, domPath: string, which: string): readonly string[] {
  const tag = lang.trim().toLowerCase().replace(/_/g, '-');
  if (tag === '') return BASIC_QUOTES;
  for (let at = tag; at; at = at.slice(0, Math.max(0, at.lastIndexOf('-')))) {
    const marks = QUOTE_MARKS[at];
    if (marks) return marks;
  }
  if (!/^[a-z]{2,3}(?:-|$)/.test(tag)) throw new CasterError(`caster: quotes: auto on ${domPath}${which} paints the quote marks of lang="${lang}", a language this printer has no marks for: the table read off Chromium holds every language of two and three letters. A quotes value of strings is one it can express.`, { element: domPath });
  return BASIC_QUOTES;
}

/**
 * A counter's value in a style's numerals, without the marker suffix `counterText` adds: generated content carries its own punctuation in the author's own string.
 *
 * @param on - The element and the pseudo that reads the counter, for the refusal.
 * @throws {CasterError} A style the document declares, one that needs an algorithm of its own, or an unknown name where a sheet could not be read.
 */
function spell(value: number, style: string, declared: DeclaredStyles, on: string, domPath: string): string {
  if (style === 'none') return '';
  if (style === 'decimal') return String(value);
  const { names, unreadable } = declared();
  const own = names.has(style);
  const text = own ? null : spellCounter(value, style);
  if (text !== null) return text;
  if (own || ALGORITHMIC.has(style) || unreadable) throw new CasterError(`caster: the counter style "${style}" on ${on} is one this printer cannot spell. Use decimal, or a roman, latin or greek style.`, { element: domPath });
  // A name nobody declares is decimal, the specification's own fallback.
  return String(value);
}

/** A quoted string's own text, or null for anything else. */
function literalOf( content: string) {
  if (!content || content === 'normal' || content === 'none') return null;
  const quoted = /^"((?:[^"\\]|\\.)*)"$/.exec(content.trim());
  if (!quoted) return null;
  return unescapeCss(quoted[1]);
}

/** The characters a serialised CSS string stands for: Chromium writes a control character as its code in hexadecimal and one space, and `"` and `\` behind a backslash. */
function unescapeCss(text: string): string {
  return text.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gis, (_, hex: string|undefined, character: string) => hex === undefined ? character : String.fromCodePoint(parseInt(hex, 16)));
}

/**
 * The marker `list-style-type` and a counter would produce, for the fallback D9 names.
 *
 * @remarks
 * The numbering systems the walk's `LIST_NUMBERING` table already knows, and `none`. The three bullet shapes and a summary's triangle are not text and never reach here: `shapeMarkerSpan` draws them. An unnamed type refuses by name rather than painting nothing.
 *
 * @throws {CasterError} A `list-style-type` outside `MATERIALISABLE`.
 */
function counterText( listStyle: string,  value: number, declared: DeclaredStyles, item: string) {
  if (listStyle === 'none') return '';
  // An unnamed type is a refusal and not an empty marker. The header promised a warning and none was ever written, so `list-style-type: lower-greek` or a `@counter-style` the author defined produced a silent `Lbl` with nothing in it — a list whose numbering the reader cannot see and the file does not admit to losing. The names of `MATERIALISABLE` are the ones `/ListNumbering` also knows; anything else is a marker only the engine can render, and there is no honest guess.
  if (!MATERIALISABLE.includes(listStyle)) throw new CasterError(`prepare: \`list-style-type: ${listStyle}\` is outside the table this printer can materialise (${MATERIALISABLE.join(', ')}); the marker it produces is one only the engine can draw`);
  return `${spell(value, listStyle, declared, `${item}::marker`, item)}. `;
}

/** The `list-style-type` values `counterText` can draw, for the refusal's own message. */
const MATERIALISABLE = ['disc', 'circle', 'square', 'decimal', 'decimal-leading-zero', 'lower-roman', 'upper-roman', 'lower-alpha', 'lower-latin', 'upper-alpha', 'upper-latin', 'none'];
