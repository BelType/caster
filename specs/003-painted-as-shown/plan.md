# Plan 003: Caster paints what the browser painted

**Constitution check.** Principle 1 does not apply, since no language changes. Principle 3: TypeScript strict, no `enum`. Principle 4: every test is `node:test` with a fixture from this repository, no network. Principle 5: the reasons go in the TSDoc of the functions named here. DESIGN.md takes one new section, S115, for faded things. S110's list of what is not done loses three items. No new dependency and no new option.

## Survey

**Can a picture or a run of text stand in a group item today? No.** `GroupItem.items` is `VectorItem[]` in `src/displayList.ts`: paths, groups, forms and raster fallbacks. forme's `VectorItem` in `src/list.rs` reads the same four. Both writers write a group through the vector writer, which knows no fonts, images or marked content.

**Widening the group would touch everything that counts items.** The tree names its content by `{ page, item }`, an index into the flat `page.items`. So do `origins`, the pens, the image uses, the MCIDs of `WriterRecords`, `checkItems` and `recordsOf`. The list already has a flat way to say "from here to there": the `tag` pair. The design uses the same form.

**The structure of such a file was tried by hand.** The middle of a one-page Caster print was moved into a transparency group painted at `/ca 0.2`. Its tree entries became `/MCR` dictionaries with `/Stm`. The form got its own `/StructParents`. veraPDF passes the file under `ua2`. Under `ua1` it fails only the rule on the missing PDF/UA-1 identifier, which the original fails too. Under PDF/A-4 and PDF/A-2 the original claims nothing and has no output intent, so those runs prove little. poppler's `pdfinfo -struct-text` finds the same tree. poppler, mupdf and Quartz draw it alike.

**A masked drawing inside a faded box was tried too, under a colour profile.** The box holds a shape under a mask of mid grey and a gradient that ends in nothing. Its part of a Caster print was moved into a group painted at `/ca 0.5`, and the masks were left as Caster writes them. poppler, mupdf and Quartz give the same colours, and the first two agree with Chromium's print within 2 of 255. Leaving out the group's `/CS`, as an ink asks, changes nothing there. veraPDF passes the files under `ua2`, `ua1`, `4` and `2b`. So the group needs no change to the masks. The files came from Caster's own writer; forme's was not moved by hand.

**Where each fault sits.**

| Fault | Function |
|---|---|
| Opacity | read in `src/vectors/cssBoxes.ts` for a box's own paint, and nowhere for text, pictures or descendants |
| Mixed directions | `shapeWord` in `src/fonts/hbShaper.ts` gives the whole string one direction with `guessSegmentProperties` |
| Colours | `parseRgb` and `alphaOf` in `src/measure/textMeasure.ts` take the first three numbers of any notation; two more copies of `parseRgb`; `groundOf` in `src/adapters/cicero.ts`. Two places decide by the spelling what is a colour: `parseBoxShadow` misses `oklch()` and paints a grey shadow, and `cssGradient` takes a radial gradient's first stop for its shape |
| Fallback baseline | `ascentPx(fontString)` in `measureText`, whose string names the fallback face |
| SVG text | `measureSvgText`: a `fill` that does not start with `rgb` becomes `color` |
| Language | `transformCase` calls `toUpperCase()`; every `shapeWord` call passes no language |
| Split families | `matchFace` in `src/fonts/fontResolve.ts` returns one face; `fallbackParts` accepts the first face without asking its range, then resolves the chosen face again by family name and loses it |
| Lost mask | `path()` in both writers sets the mask, then a second graphics state for the gradient's alpha whose `/SMask` replaces it |
| Hidden pictures | the images loop of `measureText` never asks whether the element is shown; boxes, text, drawings and list markers do |
| Pictures a box hides | the images loop of `measureText` and `collectSvg` ask for the page's clip and never for an ancestor's. A line of text gets them, through `textClips` in `src/vectors/cssBoxes.ts` |
| Cut pictures | `aboveClip` and `clipped` use the rule for a line of text, which belongs whole to the page that holds its top. A picture has no such page |

## Design

### A. Faded things

**The list.** One new item in `page.items`, a pair like `tag`:

```ts
/** Everything up to its end is composited as one isolated group and painted at `opacity`. */
export type FadeItem =
  | { kind: 'fade', start: { opacity: number, path: string } }
  | { kind: 'fade', end: true };
```

A pair stands outside every `tag` pair and may hold other `fade` pairs. `opacity` is from 0 up to but not including 1. The version stays 8: a list with no faded element is unchanged. A forme that does not know the kind already refuses it: `an item of kind "fade", which the schema does not name`. `checkItems` in `src/displayList/validate.ts` and forme's own check refuse a pair that is not closed, closes nothing, or stands inside a tag.

**Measuring.** One helper, `fadeOf(element)`, walks up to the page element, SVG ancestors included, and answers the innermost faded element with its parent fade. It is memoised per print. Everything collected carries the answer: runs (a part of the key in `groupLines`), colour clusters, paints, pictures, box, SVG and marker vectors, collapsed borders, underlines. The box's own `opacity` in `cssBoxes.ts` goes away, or it would count twice. `opacity` on the inner elements of a drawing stays where it is, in `svgGeometry.ts`. Only SVG `<text>` takes it from the chain, because it leaves the drawing.

**Building.** In `buildDisplayList`:

1. `readingRank` is computed first, exactly as today. The tree's order comes from it.
2. A run in a faded inline element takes that element's paint index, since `opacity` makes a stacking context. Its background already has it. Today the background is painted over the text.
3. Units are grouped by owner as today, and a change of fade also ends a group.
4. Fade pairs open and close around the tag pairs as the chain changes. In painting order the content of a stacking context is contiguous, so each element opens one pair a page.
5. At zero: a run is given `alpha: 0` and no pair. Artifact paint is dropped. A picture owned by a `Figure` stays in a pair at opacity 0.

**Writing, the same in both writers.** At a start the writer closes the open line and sends its operators to a new stream. At the end it closes the line, writes the stream as an isolated transparency group with the page's media box as `/BBox`, and paints it with `q /GTn gs /Fmn Do Q`. That line stands in no marked content.

- MCIDs go on counting through the page, whatever stream they stand in. They are then unique in each stream, and `WriterRecords.mcids`, the report and its readers do not change.
- A content item inside a form is `<< /Type /MCR /Pg … /Stm … /MCID … >>`. One on the page stays as it is.
- A form that holds a content item has `/StructParents`. Its entry in the parent tree is an array as long as its highest MCID plus one, with `null` where the MCID stands in another stream. The page's array has `null` in the opposite places.
- Those keys come after the links' keys, which come after the pages'. `/ParentTreeNextKey` moves with them. In forme the first `offset` in `src/appended.rs` and the last line of `src/tree.rs` move too, so an appended document's keys start after the forms'.
- The form's `/Resources` hold the page's fonts and colour spaces and only the states and XObjects its own content names. They are written once the colour objects are finished. Under PDF/A-2 they hold `/DefaultRGB` too (S111).
- The page's own `/Group` is decided only by blends outside a pair. A pair isolates the ones inside.
- `/CS` is what S109 says, unless the pair holds a CMYK or spot ink, or black text turned to `K`. Then the entry is left out and the group takes the page's space. `vectorCmyk` in `validate.ts` already asks this of a vector item, and is widened to text, rectangles and pictures.

*Rejected:* multiplying the opacity into each item's own alpha. It is smaller, and wrong wherever two things overlap: a white word on a blue card would let the blue through.

### B. Words

**Mixed directions.** One function, `refuseMixedDirections(text, path)`, called just before the two `shapeWord` calls that make a segment, in `measureText` and `measureSvgText`, and before the one in `textOutline`. It tests for a letter of a right-to-left script and for a decimal digit or a letter of a left-to-right script. Scripts are read by `Script_Extensions`, and a letter whose script is Common or Inherited counts for neither side: the tatweel is a letter to Unicode and belongs to no single script. The digits of N'Ko and Adlam run right to left and do not count. It is asked of the string that is shaped, after the fallback has divided the word, because a word divided by face already prints right.

**Language.** `languageOf(element)` reads `closest('[lang]')`. `transformCase` passes the language to `toLocaleUpperCase` only for `az`, `tr`, `lt` and `el`, so an invalid tag cannot throw and every other document takes today's call. `shapeWord` already has a `language` parameter and keys its cache by it.

**Composite faces.** `matchFaces(table, family, request)` answers every face of the family with the descriptors of the matched one, last declared first. `matchFace` becomes its first face whose range holds the space, or its first face. That is the browser's *first available font*. `resolveWord` tries the faces in order, and its runs carry the `FaceMatch` they chose. `fallbackParts` keeps its fast path only when the range of the first face holds the whole word. `measureSvgText` divides its words by the same function. `filterStretch` must not drop faces of equal stretch.

**Baseline.** In `measureText` and in the shifted case of `measureSvgText`, the string given to `ascentPx` names the element's whole `font-family`. The canvas then answers the ascent of the same font the browser placed the line with. The glyphs still come from the fallback face.

### C. Colour, masks, pictures

**One parser.** `parseCssColor` in `src/vectors/vector.ts` keeps its path for `rgb()`. Any other colour notation is set as `color(from <colour> srgb r g b / alpha)` on one probe element and read back, clipped to 0 to 1. The probe is attached to the document's root with `display: none`, outside the pages, because a detached element has no computed colour. It is removed as soon as it is read, and the answer is kept by its text, so a print that stops leaves nothing behind. This was tried in Chromium with `oklch`, `lab`, `display-p3` and `color-mix`: the answer agrees with a canvas pixel. The three copies of `parseRgb`, `alphaOf`, `groundOf` and `parseBoxShadow` call it. What counts as a colour is one function beside it, `isCssColor(token)`, which knows the notations by name. What it does not know is refused as today. `parseBoxShadow` looks for the token it accepts, and the radial branch of `cssGradient` asks it of the first argument, where a bare name still counts as today. Values are rounded to whole 255ths, as `rgb()` values are.

**SVG text.** `measureSvgText` reads `fill` through the same parser, `none` as alpha 0, and multiplies by `fill-opacity`. A `url()` fill keeps today's fallback and its line in the report.

**The lost mask.** In `shapeNode` (`svgGeometry.ts`) a masked shape whose fill is a gradient with alpha stops takes the road a shape with markers already takes: a group that carries the mask, with the bare shape inside. No writer changes.

**Cut pictures.** A picture is kept on every page where it overlaps the window: from the slice's top, or the page box, down to the foot. If it crosses an edge it gets the window as a clip. `aboveClip` keeps its rule for text. The images loop of `measureText` and `collectSvg` ask one new function, `windowOf(area, y, h)`, which answers `'out'`, `'in'` or the rectangle. It keeps the tolerance of 0.01 px the line rule has, so a picture a hair past the edge gains no clip and its bytes stay. A vector item has a list of clips already. `ImageItem` gets an optional `clips`, the type a text item has, applied before `clip`, because a rounded picture already uses that one.

**The words of a cut drawing.** `measureSvgText` asks nothing about the page's edges today. It will ask the rule for lines, with the top it already uses, the baseline less the font size. Each word goes whole to the page that holds that top. Chromium cuts through a word that lies on the edge, so there the two prints differ.

**The box of a cut figure.** Today `figureBoxes` in `buildDisplayList` keeps the last picture's box and joins the boxes of drawings on different pages. The rule becomes: a `Figure` on one page has the box of what shows there, cut by the window; one that shows on several pages has no `/BBox`. ISO 32000-2 (Table 373) asks for the box of a figure that is whole on a single page, and ISO 14289-2 (Table B.2) says that a box encloses all the visible content, which no box can do on two pages. veraPDF passes a print with the key taken out, under `ua2` and `ua1`.

**Hidden pictures.** The images loop of `measureText` skips a request whose element fails `checkVisibility({ visibilityProperty: true })`, the question the text loop already asks. This was tried: the picture and its `Figure` leave the file, a shown picture inside a hidden box still prints, and veraPDF passes under `ua2`.

**Pictures a box hides.** Spec 002 comes before and gives both answers. `hiddenLine` with the element's `lineWindows` (`src/measure/conservation.ts`), asked of the picture's rectangle, says that no part of it shows: the images loop and `collectSvg` then skip it, and it has no `Figure`. For the rest, `ancestorClips` gives the clips, by the same function a line uses, called from the picture's parent. An `ImageItem` carries them in the `clips` that cut pictures add; a drawing's root group gets them before its viewport. A square clip that the picture stands inside, within 0.01 px, is left out, so the bytes of such a picture stay. The windows know only top and bottom: a picture hidden at the side of a box has no ink, through the clip, and keeps its `Figure`, as words hidden at the side stay in the file.

*Seen on 0.2.16, 26 December 2026,* beside Chromium's print: a box of 60 px with an `<img>`, an `<svg>` and a `<canvas>` of 100 px, and an `<img>` below three lines that fill the box. All four are painted whole, the first three 40 px past their box, behind the words of the next paragraph. Each has a `Figure`, with a box as tall as the whole picture. An `<img>` in a box with `overflow: auto`, and one in a box with rounded corners, are painted whole in the same way. The repair was not tried.

It is painting and not reading, so it is here and not in spec 002: what is missing is a clip on a picture's item, which this spec adds to the list and to both writers.

### D. The report, the caches, the cost

- `deferred` lines come from the segments loop, once per element, and from `measureSvgText`.
- `measureText` clears `ascentCache`, `spaceCache` and `SMALL_CAPS_OF` when it starts.
- `buildDisplayList` sorts what it interleaves into pages once, keeps the first line of each heading in a map, and keeps the clusters of each line in a map.

### E. The gate and a list written by hand

`corpus.json` lists what the page printed. `fade` is written before the page can print it, so its entry carries `"by": "hand"` and has a list and a file but no report. Every reader of the corpus was tried with a stand-in entry of that kind, a copy of `vectors` with another title, under both writers:

| Reader | With the entry, today | With the change |
|---|---|---|
| `identity -- check`, both writers | fails: `1 recorded documents did not print` | names it as left out, green |
| `identity -- record`, whole or `--only` | drops the entry, no word (read in the code) | keeps it |
| `identity -- replay`, both writers | identical | the same |
| `identity -- compare` | stops: no `.report.json` | compares all but the report's members |
| `test/displayList.test.ts` | one test fails on the missing report | passes over it there |
| `test/determinism.test.ts`, `test/forme.test.ts` | green | the same |
| forme `tests/fonts.rs` | fails on the missing report | passes over it |
| forme `tests/corpus.rs` | fails on its count, 21 for 20 | the count moves |

The change is about ten lines. `check` with no such mark must go on failing where a recorded document does not print. The fixture of group 4, `fixtures/opacity/`, is what holds the measurement; the hand-written list stays for the writers alone.

## Order with the other packages

1. The hidden pictures land before Caster prints the pages of Cicero 0.1.18, which leaves a hidden copy of a floated picture on the page it moves away from. Caster would otherwise print that picture twice.
2. forme learns `fade`, `clips` on an image and the parent tree keys, after spec 004's change to the same files. Caster's own writer learns the same beside it.
3. Spec 004, group G, builds the module and vendors it once, for testing. Then `npm run identity -- compare` holds the two writers together. The module that is released is bundled from forme's tag.
4. Only then does the measurement start to write `fade`, and `clips` on a picture.
