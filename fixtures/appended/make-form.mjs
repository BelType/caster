// The appended-document fixture (caster#23, `specs/001-appended-document/`): a small filled form written with pdf-lib, nothing third-party in it. Run: node make-form.mjs (from anywhere; writes beside itself, reproducibly — no dates).
//   form.pdf  one tagged A5 page: a Document over an H1, a P and four Form elements, each owning its widget through an /OBJR; a flat ParentTree; /Lang it; /MarkInfo /Marked true. Four fields, filled: a text field, a comb text field of 5, a checkbox (on), an unsigned signature field; the first described by its /TU alone, the others' widgets by a /Contents. Every font Liberation Sans (OFL, from pdfjs-dist/standard_fonts), EMBEDDED whole, the values' appearances drawn in it.
//   refs.pdf  form.pdf with what a graft must keep of the tree: the P names the H1 by /Ref, and the H1 holds an associated file (/AF) described by its /Desc, as a formula holds its MathML.
// The refusals' variants are made from it by the tests, one change each (test/appended.test.ts); encryption reuses ../facsimile/encrypted.pdf.
import { PDFDocument, PDFName, PDFOperator, PDFString, rgb } from 'pdf-lib';
import * as fontkit from 'fontkit';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ttf = readFileSync(fileURLToPath(import.meta.resolve('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf')));

const doc = await PDFDocument.create({ updateMetadata: false });
doc.registerFontkit(fontkit);
const font = await doc.embedFont(ttf, { subset: false });
const ctx = doc.context;
const page = doc.addPage([420, 595]);
const pageRef = page.ref;

// The text, each run its own marked content: MCID 0 the heading, 1 the paragraph.
const marked = (tag, mcid, draw) => {
  page.pushOperators(PDFOperator.of('BDC', [PDFName.of(tag), ctx.obj({ MCID: mcid })]));
  draw();
  page.pushOperators(PDFOperator.of('EMC'));
};
marked('H1', 0, () => page.drawText('Modulo di prova', { x: 40, y: 540, size: 20, font, color: rgb(0, 0, 0) }));
marked('P', 1, () => page.drawText('Compilato per il test di Caster.', { x: 40, y: 510, size: 11, font, color: rgb(0, 0, 0) }));

const form = doc.getForm();
const name = form.createTextField('contribuente.nome');
name.setText('Mario Rossi');
name.addToPage(page, { x: 40, y: 440, width: 240, height: 24, font });
const code = form.createTextField('contribuente.cap');
code.setMaxLength(5);
code.enableCombing();
code.setText('00187');
code.addToPage(page, { x: 40, y: 390, width: 120, height: 24, font });
const agreed = form.createCheckBox('consenso');
agreed.addToPage(page, { x: 40, y: 340, width: 16, height: 16 });
agreed.check();
name.setFontSize(11);
code.setFontSize(11);
form.updateFieldAppearances(font);
name.acroField.dict.set(PDFName.of('TU'), PDFString.of('Nome e cognome'));
// pdf-lib draws the values in the font and names it in each /DA, but writes no /DR, and gives the checkbox a /DA with a font named dummy__noop: a reader looks a /DA font up in /DR, so the form names its font there and the checkbox, which draws no text, carries none.
form.acroForm.dict.set(PDFName.of('DR'), ctx.obj({ Font: { LiberationSans: font.ref } }));
agreed.acroField.dict.delete(PDFName.of('DA'));

// A signature field, unsigned: pdf-lib writes none, so by hand, with an empty appearance.
const sigAppearance = ctx.register(ctx.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 40] }));
const signature = ctx.register(ctx.obj({ FT: 'Sig', T: PDFString.of('firma'), Type: 'Annot', Subtype: 'Widget', Rect: [40, 260, 240, 300], F: 4, P: pageRef, AP: { N: sigAppearance } }));
form.acroForm.addField(signature);
page.node.addAnnot(signature);

// The tree: Document > H1, P, Form x 4. Page /StructParents 0; each widget /StructParent 1, 2, 3, 4.
const widgets = [...name.acroField.getWidgets(), ...code.acroField.getWidgets(), ...agreed.acroField.getWidgets()].map((w) => ctx.getObjectRef(w.dict));
widgets.push(signature);
const root = ctx.nextRef();
const docElement = ctx.nextRef();
const h1 = ctx.register(ctx.obj({ Type: 'StructElem', S: 'H1', P: docElement, Pg: pageRef, K: 0 }));
const p = ctx.register(ctx.obj({ Type: 'StructElem', S: 'P', P: docElement, Pg: pageRef, K: 1 }));
const forms = widgets.map((widget, n) => {
  ctx.lookup(widget).set(PDFName.of('StructParent'), ctx.obj(n + 1));
  // Every widget a description (PDF/UA-2 8.10.2.3): the name's from its field's /TU, which the writer copies; the others' a /Contents of their own.
  if (n > 0) ctx.lookup(widget).set(PDFName.of('Contents'), PDFString.of(['CAP', 'Consenso al trattamento', 'Firma'][n - 1]));
  return ctx.register(ctx.obj({ Type: 'StructElem', S: 'Form', P: docElement, Pg: pageRef, K: { Type: 'OBJR', Obj: widget, Pg: pageRef } }));
});
ctx.assign(docElement, ctx.obj({ Type: 'StructElem', S: 'Document', P: root, K: [h1, p, ...forms] }));
const nums = [0, ctx.obj([h1, p]), ...forms.flatMap((f, n) => [n + 1, f])];
ctx.assign(root, ctx.obj({ Type: 'StructTreeRoot', K: docElement, ParentTree: ctx.register(ctx.obj({ Nums: nums })), ParentTreeNextKey: forms.length + 1 }));
page.node.set(PDFName.of('StructParents'), ctx.obj(0));
page.node.set(PDFName.of('Tabs'), PDFName.of('S'));
doc.catalog.set(PDFName.of('StructTreeRoot'), root);
doc.catalog.set(PDFName.of('MarkInfo'), ctx.obj({ Marked: true }));
doc.catalog.set(PDFName.of('Lang'), PDFString.of('it'));

writeFileSync(join(here, 'form.pdf'), await doc.save({ useObjectStreams: false, updateFieldAppearances: false }));
console.log('wrote form.pdf');

const source = ctx.register(ctx.stream('<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math>', { Type: 'EmbeddedFile', Subtype: 'application/mathml+xml' }));
const attached = ctx.register(ctx.obj({ Type: 'Filespec', F: PDFString.of('title.mml'), UF: PDFString.of('title.mml'), Desc: PDFString.of('The heading as MathML'), AFRelationship: 'Supplement', EF: { F: source, UF: source } }));
ctx.lookup(h1).set(PDFName.of('AF'), ctx.obj([attached]));
ctx.lookup(p).set(PDFName.of('Ref'), ctx.obj([h1]));
writeFileSync(join(here, 'refs.pdf'), await doc.save({ useObjectStreams: false, updateFieldAppearances: false }));
console.log('wrote refs.pdf');
