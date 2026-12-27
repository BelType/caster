/**
 * `images/appended.js` — a PDF the document appends after its body, whole: its pages, its structure tree and its live fields (*an appended document is grafted by the writer from the list*, `codeberg.org/BelType/decisions`, 2026-12-16; caster#23, `specs/001-appended-document/`).
 *
 * Caster's own. The author writes `<object type="application/pdf" data="form.pdf" data-print="append">` with a fallback `<img alt>`. The preview shows it as a facsimile; the print drops the pages that show it and grafts the source's own pages after the body. Two phases, as for a facsimile (DESIGN.md S80): {@link setAside} cuts the strip before anything measures it, and {@link loadAppended} fetches, opens and refuses before the list. The writer grafts (forme); the TypeScript writer refuses.
 *
 * @packageDocumentation
 */
import { capability } from '../capabilities.ts';
import { CasterError } from '../errors.ts';
import { firstUnembeddedIn } from './facsimile.ts';

import type { PDFContext, PDFDict, PDFDocument } from 'pdf-lib';
import type { PageStrip } from '../adapters/strip.ts';
import type { Gateway } from '../host/gateway.ts';

/** The author's original: `<object type="application/pdf" data-print="append">`. */
export function isAppended(element: Element): boolean {
  return element.tagName === 'OBJECT' && (element.getAttribute('type') ?? '').trim().toLowerCase() === 'application/pdf' && element.getAttribute('data-print') === 'append';
}

/** One appended object as the document names it. */
export type AsideObject = {
  element: Element;
  /** The source, absolute, any fragment dropped: the whole file is appended. */
  url: string;
  /** The fallback `<img>`'s `alt`, trimmed: the outline entry's title. */
  alt: string;
  domPath: string;
  /** `--pdf-page-label` declared on the object, verbatim; `''` where none is. */
  label: string;
};

/** What {@link setAside} returns: the strip cut to the body, the objects in document order, and the page elements it dropped, which the walk does not enter. */
export type SetAside = { strip: PageStrip; aside: AsideObject[]; dropped: ReadonlySet<Element> };

/**
 * Cut the strip before the first page that holds only appended objects, and name those objects.
 *
 * @remarks
 * A flow element is the appended object itself or a copy whose twin is (Cicero's `<object is="beltype-facsimile">`); margin furniture, and an element with no text and no picture in it, count as nothing; anything else is the body's content. Every page from the first appended one on holds appended objects or nothing, and every page before it holds no appended object: otherwise the print is refused by name. A strip with no appended object is returned as it came, the same object, so no other print changes (SC-004).
 *
 * @param pathOf - The element's DOM path, for the refusals.
 * @throws {CasterError} An appended object inside other content, beside content on its page, or followed by content; a document with no body page; an object that names no PDF.
 */
export function setAside(strip: PageStrip, pathOf: (element: Element) => string): SetAside {
  const originalOf = (element: Element): Element|null => {
    if (isAppended(element)) return element;
    const twin = strip.twinOf(element);
    return twin && isAppended(twin) ? twin : null;
  };
  const blank = (element: Element) => strip.inMargin?.(element) === true || ((element.textContent ?? '').trim() === '' && !element.querySelector('img, svg, canvas, object, video, picture, math'));
  const pages = strip.pages.map((page) => {
    const appended: Element[] = [];
    let content: Element|null = null;
    for (const element of page.flow) {
      const original = originalOf(element);
      if (original) { appended.push(original); continue; }
      const inside = [...element.querySelectorAll('object')].map(originalOf).find(Boolean);
      if (inside) throw new CasterError(`caster: the appended document at ${pathOf(inside)} is inside other content, at ${pathOf(element)}; an appended document stands alone after the body, on pages of its own`, { element: pathOf(inside) });
      if (!blank(element)) content ??= element;
    }
    return { appended, content };
  });
  const first = pages.findIndex((page) => page.appended.length > 0);
  if (first < 0) return { strip, aside: [], dropped: new Set() };
  for (const [index, page] of pages.entries()) {
    if (index < first || !page.content) continue;
    const named = page.appended[0] ?? pages[first].appended[0];
    throw new CasterError(`caster: the appended document at ${pathOf(named)} ${page.appended.length > 0 ? `shares page ${index + 1} with the body's content, at ${pathOf(page.content)}` : `is followed by the body's content, at ${pathOf(page.content)} on page ${index + 1}`}; an appended document stands alone after the body, on pages of its own`, { element: pathOf(named) });
  }
  if (first === 0) throw new CasterError(`caster: the appended document at ${pathOf(pages[0].appended[0])} is on the first page, so the document has no body to append it to`, { element: pathOf(pages[0].appended[0]) });
  const originals = [...new Set(pages.slice(first).flatMap((page) => page.appended))];
  const aside = originals.map((element): AsideObject => {
    const domPath = pathOf(element);
    const data = element.getAttribute('data') ?? '';
    if (data.trim() === '') throw new CasterError(`caster: the appended document at ${domPath} names no PDF in its data attribute, so there is nothing to append`, { element: domPath });
    const view = element.ownerDocument.defaultView;
    return {
      element,
      url: new URL(data.split('#')[0], element.baseURI).href,
      alt: (element.querySelector('img')?.getAttribute('alt') ?? '').trim(),
      domPath,
      label: view ? view.getComputedStyle(element).getPropertyValue('--pdf-page-label').trim() : '',
    };
  });
  const kept = strip.pages.slice(0, first);
  const dropped = new Set<Element>(strip.pageElements.slice(first));
  return {
    strip: {
      ...strip,
      pageElements: strip.pageElements.slice(0, first),
      pages: kept,
      pageOfNode: new Map([...strip.pageOfNode].filter(([, page]) => page < first)),
      backgrounds: strip.backgrounds.filter((background) => background.page < first),
      ...(strip.intervals ? { intervals: strip.intervals.filter((interval) => interval.page < first) } : {}),
    },
    aside,
    dropped,
  };
}

/** One appended document, fetched, opened and checked, as the builder and the report read it. */
export type LoadedAppended = {
  url: string;
  domPath: string;
  alt: string;
  label: string;
  /** The file as fetched: the list's blob. */
  bytes: Uint8Array;
  pages: number;
  /** The top of the first page's CropBox, in its own points: the outline destination's `y`. */
  topPt: number;
  /** Every terminal field's fully qualified name. */
  fields: string[];
  /** The widgets with a `/TU` and no `/Contents`, which the writer gives one. */
  tuRepairs: number;
  /** The unsigned signature widgets with no appearance, which the writer gives an empty one (ruled 2026-12-17). */
  sigRepairs: number;
  /** The fields with no `/TU` whose widget has a `/Contents`, which the writer gives a `/TU` from it (second round, 2026-12-17). */
  contentsRepairs: number;
  /** The signed signature fields, which arrive unsigned beside the signed original, attached (second round, 2026-12-17). */
  unsigned: number;
  /** The source's `RoleMap`, name to name. */
  roleMap: Record<string, string>;
  /** The keys of the source's `IDTree`. */
  ids: string[];
  /** The names in the source's `ClassMap`. */
  classMap: string[];
  /** The source's named destinations, `/Names /Dests` and the older `/Dests`. */
  dests: string[];
  warnings: string[];
};

/**
 * Fetch, open and check every appended document, before the list (FR-005 to FR-009, FR-012).
 *
 * @param tagged - Whether the print claims PDF/UA (`ua-2` or `ua-1`): a source with no structure tree or not marked is refused under it and warned under `'none'`.
 * @throws {CasterError} Each refusal of the spec's FR-007 and FR-012, naming the element.
 */
export async function loadAppended(aside: readonly AsideObject[], gateway: Gateway, tagged: boolean): Promise<LoadedAppended[]> {
  const out: LoadedAppended[] = [];
  const owners = new Map<string, string>();
  for (const object of aside) {
    const at = `the appended document at ${object.domPath} (${object.url})`;
    const refuse = (why: string) => new CasterError(`caster: ${at} ${why}`, { element: object.domPath });
    if (object.alt === '' && tagged) throw refuse('carries no alternative text, an alt on its fallback <img>; it titles the document\'s bookmark, and nothing but the author can say what the document is');
    const fetched = await gateway.getBytes(object.url);
    if (fetched.mimeType !== 'application/pdf') throw refuse(`is not a PDF (the bytes are ${fetched.mimeType})`);
    const { PDFDocument } = capability('pdf');
    let doc: PDFDocument;
    try {
      // Opened past its encryption and asked: the vendored pdf-lib's `EncryptedPDFError` is an ES5 subclass of `Error`, which `instanceof` does not see.
      doc = await PDFDocument.load(fetched.bytes, { updateMetadata: false, ignoreEncryption: true });
    } catch (error) {
      throw refuse(`cannot be read as a PDF: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (doc.isEncrypted) throw refuse('is encrypted; an encrypted file cannot be carried into the print, and the printer asks for no password. Append an unencrypted copy');
    const { parents, ...loaded } = inspect(doc, refuse, tagged, at);
    // A parent's full name is a key too: two of one name reach the file as two fields of one name.
    for (const name of [...loaded.fields, ...parents]) {
      const owner = owners.get(name);
      if (owner !== undefined) throw refuse(`has a field named ${JSON.stringify(name)}, and so has the appended document at ${owner}; a field's name is its value's key, so two cannot share one in one file`);
      owners.set(name, object.domPath);
    }
    if (object.alt === '') loaded.warnings.unshift(`caster: ${at} carries no alternative text, so it has no bookmark; the file does not claim PDF/UA`);
    const crop = doc.getPage(0).getCropBox();
    out.push({ url: object.url, domPath: object.domPath, alt: object.alt, label: object.label, bytes: fetched.bytes, pages: doc.getPageCount(), topPt: crop.y + crop.height, ...loaded });
  }
  return out;
}

/** What {@link loadAppended} reads off an opened source, and its refusals; `at` names the element in a warning. */
function inspect(doc: PDFDocument, refuse: (why: string) => CasterError, tagged: boolean, at: string): Pick<LoadedAppended, 'fields'|'tuRepairs'|'sigRepairs'|'contentsRepairs'|'unsigned'|'roleMap'|'ids'|'classMap'|'dests'|'warnings'> & { parents: Set<string> } {
  const { PDFDict, PDFArray, PDFName, PDFStream, PDFString, PDFHexString } = capability('pdf');
  const context = doc.context;
  const key = (name: string) => PDFName.of(name);
  const catalog = doc.catalog;
  const warnings: string[] = [];
  const text = (value: unknown) => (value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : undefined);

  if (catalog.lookupMaybe(key('Names'), PDFDict)?.has(key('JavaScript'))) throw refuse('carries document JavaScript (/Names /JavaScript), which Caster does not run and a reader would; save the form without it');
  const open = catalog.lookup(key('OpenAction'));
  if (open instanceof PDFDict && String(open.get(key('S'))) === '/JavaScript') throw refuse('runs JavaScript when it opens (/OpenAction), which Caster does not run and a reader would; save the form without it');
  if (catalog.has(key('OCProperties'))) throw refuse('carries optional content (/OCProperties), layers the print could not say were on or off; save it flattened');
  const acroForm = catalog.lookupMaybe(key('AcroForm'), PDFDict);
  if (acroForm?.has(key('XFA'))) throw refuse('is an XFA form, whose fields a PDF 2.0 file cannot carry; save it as an AcroForm');

  const seen = new Set<object>();
  for (const page of doc.getPages()) {
    const font = firstUnembeddedIn(context, page.node.Resources(), seen);
    if (font) throw refuse(`uses the font ${font}, which is not embedded in the file; every font program has to travel with the print. Embed the font in the source`);
  }

  const fields: string[] = [];
  const parents = new Set<string>();
  let tuRepairs = 0;
  let sigRepairs = 0;
  let contentsRepairs = 0;
  let unsigned = 0;
  // A widget's structure element, through its /StructParent, read only for a widget with no label of its own.
  let owners: Map<number, PDFDict> | undefined;
  const ownerOf = (widget: PDFDict) => {
    owners ??= new Map(parentTreeEntries(context, catalog.lookupMaybe(key('StructTreeRoot'), PDFDict)?.lookupMaybe(key('ParentTree'), PDFDict)));
    return owners.get(Number(String(widget.get(key('StructParent')))));
  };
  const hasLbl = (element: PDFDict | undefined) => {
    const kids = element?.lookup(key('K'));
    const all = kids instanceof PDFArray ? kids.asArray().map((kid) => context.lookup(kid)) : [kids];
    return all.some((kid) => kid instanceof PDFDict && String(kid.get(key('S'))) === '/Lbl');
  };
  const formDA = text(acroForm?.lookup(key('DA')));
  const fonts = acroForm?.lookupMaybe(key('DR'), PDFDict)?.lookupMaybe(key('Font'), PDFDict);
  const subsetWarned = new Set<string>();
  const visit = (field: PDFDict, prefix: string, inherited: { ft?: string; da?: string }) => {
    const own = text(field.lookup(key('T')));
    const name = own === undefined ? prefix : prefix === '' ? own : `${prefix}.${own}`;
    const ft = field.has(key('FT')) ? String(field.get(key('FT'))) : inherited.ft;
    const da = text(field.lookup(key('DA'))) ?? inherited.da;
    const kids = field.lookupMaybe(key('Kids'), PDFArray);
    const children = kids ? kids.asArray().map((ref) => context.lookupMaybe(ref, PDFDict)).filter((kid): kid is PDFDict => kid !== undefined) : [];
    // A kid with a /T is a field of its own; a kid without one is this field's widget.
    const subfields = children.filter((kid) => kid.has(key('T')));
    for (const kid of subfields) visit(kid, name, { ft, da });
    if (subfields.length > 0) { if (name !== '') parents.add(name); return; }
    fields.push(name);
    const widgets = String(field.get(key('Subtype'))) === '/Widget' ? [field] : children;
    // A signed signature field arrives unsigned: a signature is a hash over the source's bytes and cannot survive the copy, so the writer drops it, draws the widget empty and attaches the signed original (second round, 2026-12-17).
    const signed = ft === '/Sig' && field.has(key('V'));
    if (signed) {
      unsigned++;
      warnings.push(`caster: ${at} has a signed signature field, ${JSON.stringify(name)}, which arrives unsigned: a signature cannot survive the copy. The signed original is attached to the print, where it still verifies`);
    }
    if (!field.has(key('TU')) && widgets.some((widget) => widget.has(key('Contents')))) contentsRepairs++;
    for (const widget of widgets) {
      // Under a PDF/UA claim a widget needs words: its field's /TU, its /Contents or a Lbl in its Form element, and no repair can write words the file does not hold (second round, 2026-12-17).
      if (tagged && !field.has(key('TU')) && !widget.has(key('TU')) && !widget.has(key('Contents')) && !hasLbl(ownerOf(widget))) throw refuse(`has a field, ${JSON.stringify(name)}, with no words a reader could say: no /TU, no /Contents and no Lbl, which PDF/UA asks of every form field; give the field a tooltip in the source`);
      const normal = widget.lookupMaybe(key('AP'), PDFDict)?.lookup(key('N'));
      // An unsigned signature field with no appearance is the normal state of a form filled to be signed: the writer gives it an empty one (ruled 2026-12-17), and a signed one's too.
      if (ft === '/Sig' && (signed || !widget.has(key('AP')))) { if (!signed) sigRepairs++; continue; }
      if (!(normal instanceof PDFStream || normal instanceof PDFDict)) throw refuse(`has a field, ${JSON.stringify(name)}, with a widget that has no appearance (/AP /N), so a reader would draw it as it likes and the print as nothing; save the form with appearances`);
      const streams = normal instanceof PDFStream ? [normal] : normal.values().map((ref) => context.lookup(ref)).filter((s): s is InstanceType<typeof PDFStream> => s instanceof PDFStream);
      for (const stream of streams) {
        const font = firstUnembeddedIn(context, stream.dict.lookupMaybe(key('Resources'), PDFDict), seen);
        if (font) throw refuse(`draws the field ${JSON.stringify(name)} in the font ${font}, which is not embedded in the file; every font program has to travel with the print. Embed the font in the source`);
      }
      if (widget.has(key('TU')) || field.has(key('TU'))) { if (!widget.has(key('Contents'))) tuRepairs++; }
    }
    // FR-009: a value a reader types again is drawn in the /DA font, and a subset may lack its glyphs.
    const daFont = da?.match(/\/([^\s/]+)\s+[\d.]+\s+Tf/u)?.[1];
    const baseFont = daFont ? String(context.lookupMaybe(fonts?.get(key(daFont)), PDFDict)?.get(key('BaseFont')) ?? '') : '';
    if (/^\/[A-Z]{6}\+/u.test(baseFont) && !subsetWarned.has(baseFont)) {
      subsetWarned.add(baseFont);
      warnings.push(`caster: ${at} draws its fields' values in ${baseFont.slice(1)}, a subset: a value typed again in a reader may need a glyph the subset does not hold`);
    }
  };
  const roots = acroForm?.lookupMaybe(key('Fields'), PDFArray);
  for (const ref of roots?.asArray() ?? []) {
    const field = context.lookupMaybe(ref, PDFDict);
    if (field) visit(field, '', { da: formDA });
  }

  const tree = catalog.lookupMaybe(key('StructTreeRoot'), PDFDict);
  const marked = String(catalog.lookupMaybe(key('MarkInfo'), PDFDict)?.get(key('Marked'))) === 'true';
  for (const [missing, why] of [[!tree, 'has no structure tree'], [!marked, 'is not marked (/MarkInfo /Marked true)']] as const) {
    if (!missing) continue;
    if (tagged) throw refuse(`${why}, so its pages cannot be read in order under a PDF/UA claim; save it tagged`);
    warnings.push(`caster: ${at} ${why}, so its pages are grafted untagged; the file does not claim PDF/UA`);
  }
  const roleMap: Record<string, string> = {};
  for (const [name, value] of tree?.lookupMaybe(key('RoleMap'), PDFDict)?.entries() ?? []) roleMap[name.decodeText()] = String(value).replace(/^\//u, '');
  const classMap = (tree?.lookupMaybe(key('ClassMap'), PDFDict)?.keys() ?? []).map((name) => name.decodeText());
  const dests = [...nameTreeKeys(context, catalog.lookupMaybe(key('Names'), PDFDict)?.lookupMaybe(key('Dests'), PDFDict)), ...(catalog.lookupMaybe(key('Dests'), PDFDict)?.keys() ?? []).map((name) => name.decodeText())];
  return { fields, parents, tuRepairs, sigRepairs, contentsRepairs, unsigned, roleMap, ids: nameTreeKeys(context, tree?.lookupMaybe(key('IDTree'), PDFDict)), classMap, dests, warnings };
}

/** A number tree's entries, every leaf's, each value looked up as a dictionary. */
function parentTreeEntries(context: PDFContext, node: PDFDict|undefined, seen = new Set<object>()): [number, PDFDict][] {
  if (!node || seen.has(node)) return [];
  seen.add(node);
  const { PDFDict, PDFArray, PDFName } = capability('pdf');
  const nums = node.lookupMaybe(PDFName.of('Nums'), PDFArray)?.asArray() ?? [];
  const out: [number, PDFDict][] = [];
  for (let at = 0; at + 1 < nums.length; at += 2) {
    const value = context.lookup(nums[at + 1]);
    if (value instanceof PDFDict) out.push([Number(String(nums[at])), value]);
  }
  const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray)?.asArray() ?? [];
  return [...out, ...kids.flatMap((kid) => parentTreeEntries(context, context.lookupMaybe(kid, PDFDict), seen))];
}

/** The keys of a name tree, every leaf's, in order. */
function nameTreeKeys(context: PDFContext, node: PDFDict|undefined, seen = new Set<object>()): string[] {
  if (!node || seen.has(node)) return [];
  seen.add(node);
  const { PDFDict, PDFArray, PDFName, PDFString, PDFHexString } = capability('pdf');
  const names = node.lookupMaybe(PDFName.of('Names'), PDFArray)?.asArray() ?? [];
  const keys = names.filter((_, at) => at % 2 === 0).map((name) => (name instanceof PDFString || name instanceof PDFHexString ? name.decodeText() : String(name)));
  const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray)?.asArray() ?? [];
  return [...keys, ...kids.flatMap((kid) => nameTreeKeys(context, context.lookupMaybe(kid, PDFDict), seen))];
}
