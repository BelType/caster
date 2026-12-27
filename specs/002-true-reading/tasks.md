# Tasks 002: Caster reads the pages truly

**Order in Caster:** 004 A to D, then 002, then 003 groups 1 and 2. In forme: 004 D, E and F, then 003 group 3. Then 004 G, which vendors the module once, then 003 group 4.

Run `pnpm run build` before a browser test: the tests serve `dist/`. Write each test first and see it fail for the reason given. "Today" is what 0.2.16 does.

After A, these can run at the same time, because they share no source file and no test file:

- group B, in order;
- C1 with C2, which add tests only;
- D1;
- D2, then D3, which share `src/walk/structure.ts`.

The rest wait. C3, C4, C6, C7 and C8 go in order after B3 and D3. There is no C5. They share `src/measure/conservation.ts`, and C7 touches `src/walk/structure.ts` too. C1 undoes its trial edits to `src/index.ts` before C3 begins. C9 goes after B, because both touch `src/adapters/cicero.ts`. D4 goes after B and C7, because it touches `src/adapters/reify.ts` and `src/walk/structure.ts`. D5 goes after C8, because both touch `src/measure/textMeasure.ts` or `src/index.ts`. D6 goes after C9, D4 and D5, and D7 after D6.

Some cases need Cicero 0.1.18, and Caster is pinned to 0.1.17 until it is out. They are marked **(next Cicero)**. Each is written as `todo: next Cicero`, never skipped: it runs, and its failure does not fail the suite. The step of the command line's spec 001 (tasks, group E) that packs Cicero from its main runs Caster's suite over it and reads each of them by name. The marks go when the pin moves.

## A. The ground

- [x] A1. `test/cut.ts`: a helper, `cutAndPrint(body, css, flags)`, that serves a page with Cicero's client and Caster, calls `rewriteDocumentSheets`, awaits the fonts, then `prepare`, `run`, `settled` and `print`. It answers the bytes and the report, or the refusal. Copy the server from `test/printedAgain.test.ts`. It also exports `printStrip(body, pages)` for a hand-made strip, from `test/blockLink.test.ts`. *Proof: a two-page document prints two pages.*
- [x] A2. Record the bytes of the corpus before any change: `npm run identity -- check` is green.

All page tests below use a page of 300 by 260 px with margins of 30 px and lines of 20 px, so ten lines fit.

## B. Generated text (`src/adapters/`)

- [ ] B1. `test/generatedText.test.ts`, strings. Print `p::after { content: "Via Roma\A 00100"; white-space: pre }`, a string holding `\9`, one holding `\"` and `\\`, and `li::before { content: counters(i, ", ") " " }` on a nested list. *Today the file reads `Via Romaa 00100` and `11 y`. After: two lines, and `1, 1 y`.* Add `quotes: "\201C\A" "\201D"`. Then write `unescapeCss` and the argument split.
- [ ] B2. Same file, counter styles against the browser. For every plain predefined style, and for the values −10000, −1, 0, 1, 2, 9, 10, 26, 27, 100, 1066, 3999, 4000 and 20000, `spellCounter` equals the text Chromium paints, read through `Accessibility.getFullAXTree` as `scripts/quote-marks.ts` does. *Today there is no such function.* Then write the table and `spellCounter` in `src/adapters/counterStyles.ts`.
- [ ] B3. Same file, in a print. `h2::before { content: counter(s, lower-greek) }` at 2, and `@bottom-center { content: counter(page, lower-greek) }`. *Today `2` and `1`. After `β` and `α`.* `counter(s, hebrew)` is refused, and the message names `hebrew` and the element. *Today it prints decimal.* The same for a style the document declares, for one it declares under the name `lower-greek`, and for one declared inside `@media`. `counter(s, nosuch)` prints decimal. Then `declaredStyles`, the refusal, and the end of `counterValueText`. List markers are spelled through the same function, and the declared names are passed from `marginTextsOf` and `unmadeGeneratedText`. *`test/reifyMarkers.test.ts` and `test/prepare.test.ts` stay green.*
- [ ] B4. `test/reifyPageCounters.test.ts`, counting. A running footer `"Annex " counter(al) ", page " counter(page)` over three pages, each opened by a heading that raises `al`. *Today `Annex 3` on all three. After 0, 1, 2, which is what the pages show: a margin reads the counter at the page's start.* A nested list cut across two pages with `counters(i, ".") " p" counter(page)`. *Today `2.4 p1` stands in the bottom margin of page 1, and page 2 begins with `7 p2`, on an item that is not there. After, page 2 begins `2.4 p2`, `2.5 p2`.* The outer item after them reads `3` only with the next Cicero **(next Cicero)**. A flat list of fourteen items with `counter(i) " p" counter(page)`: *today `11 p1`, `23 p2` and `24 p2` stand alone, and `w11` reads `25 p2`; after it reads `11 p2`.* Compare with the numbers written here, not with Cicero's own page: Caster's inline style spoils that page too. Then the class for `display: block`, the walk over the flat tree, and the end of `flatTreeReset`. *The existing tests on slotted hosts stay green without it.*
- [ ] B5. Same file, a pseudo's own counter. `h2::before { counter-increment: s; content: counter(s) " " }` and `.x::after { content: counter(s) " p" counter(page) }`. *Today `0 p1` and `0 p2`. After `1 p1` and `2 p2`.* Then `NOT_COPIED` and the span's operations.
- [ ] B6. Same file, what waits. `content: counters(page, ".")` in the flow: *today empty, after the page's number.* `li::marker { content: "p" counter(page) " " }` over two pages: *today `p0` on every item, after `p1` and `p2`.* A running footer that reads `counter(al)` alone: *today `Annex 0` on every page, after 0, 1, 2.* Then `waitsForPage`.

## C. Words and paper (`src/measure/conservation.ts`, `src/index.ts`)

- [x] C1. `test/conservation.test.ts`, the refusals that exist, each through `print()` on a hand-made strip so that removing the call turns the test red. An HTML label in an SVG `<foreignObject>`: "never handed to the measurement". Loose text in the body beside the strip: "beside the pages". A `p::before` on a document never prepared: "no element carries it". These pass today. *Proof: comment out each call in `src/index.ts`, see its test fail, and put it back.* *Done: `test/conservation.test.ts`, the three refusals of the census; each red with its call removed.*
- [x] C2. `test/tiling.test.ts`, the same way, with the strip's `intervals` written by hand. One paragraph `abcdef` whose interval covers `abc`: "presented on no page", three characters. The same text shown on two pages with intervals 0 to 6 and 3 to 6: "presented on more than one page". And the exact cover prints. *Done: `test/tiling.test.ts`, "characters no interval covers…", "characters two intervals cover…", "an exact cover prints".*
- [ ] C3. `test/conservation.test.ts`, the cut. A `position: fixed; bottom: 0` notice on a two-page document whose first page ends three lines early, because a block that may not break moved on. *Today the notice is missing from page 1 with no refusal. After it is on both.* An absolute box at the foot of the same page: *today missing, after printed.* An absolute box inside a `position: relative` block of a divided section is still printed once. Then `above` and `outsideFlow`, in both clips.
- [ ] C4. `test/slicedBox.test.ts`, the top of a line. On the small page, `<div style="display:inline-block"><p>` with fourteen lines after one line in the body. *Today `t11` is on page 2, below the text area. After it opens page 3, as in Chromium's print.* Lines with a `<sub>` and a `<sup>` of `line-height: 0`, over five pages, keep every word where it was. Then `lineTop`, in `inClip` and in the two calls of `clipped` for text.
- [ ] C6. `test/appended.test.ts`: a body of two pages and an appended form. *Today the report says 2 pages. After it says what the file has.* Then set `report.timing.pages` from the list.
- [ ] C7. `test/conservation.test.ts`, what a box hides. Five paragraphs `t1` to `t5` in `<div style="overflow: hidden; height: 60px">`, then `t99`. *Today the file has six words. After it has four: `t1`, `t2`, `t3`, `t99`.* These cases too:
  - `overflow: auto`. *Today the hidden lines are painted over `t99`.* A box of 70 px shows the top of `t4` and keeps its word.
  - One paragraph of sixty words in the box. *Today refused: "presented on no page". After, the words of three lines.*
  - An absolute box at `top: 100px`, written in a clipping box that is not positioned. *Today its word is in the file under a clip that hides it. After, the clip is gone.* In a positioned one the word is hidden.
  - A hidden `<h2>`, a hidden link, and a link to a hidden paragraph. *Today one bookmark too many and an annotation on nothing. After neither, and the link's destination is the box.* veraPDF passes `ua2`.
  - A box of 1 px by 1 px keeps all its words, also where they wrap.
  - **(next Cicero)** `height: 300px` around 25 paragraphs, over two pages. *Refused with 0.1.17 by Cicero itself. After, no hidden word and no word twice.*

  Then `lineWindows` and `hiddenLine`, new in `src/measure/conservation.ts`, their use in the two calls of `measureText` and in the tiling, `clipsOverflow` and `ancestorClips` in `src/vectors/cssBoxes.ts`, and `hiddenWhole` in the walk.
- [ ] C8. `test/tiling.test.ts`, an element lost whole. On a hand-made strip, a paragraph whose only word lies below the flow's foot. *Today it prints without the word and says nothing. After it is refused, "presented on no page", and the message names the paragraph.* The same word shown on the next page prints. The same word in a box that hides its overflow and goes on to the next page prints. Then the empty interval in `deriveIntervals`.
- [ ] C9. `test/dividedWord.test.ts`. A paragraph of twenty lines `t1<br>t2<br>…` over three pages. *Today refused: "not partitioned by its 3 fragments". After it prints, every line once.* Fourteen such lines in a float, with a paragraph after it. *Today refused, after every line once.* One word of 900 letters with `overflow-wrap: anywhere`. *Today refused.* A word with a soft hyphen at the cut prints as before. Through `verifyPartitions` itself, imported as `test/reifyPageCounters.test.ts` imports `pairTrees`: three fragments `t1`, a picture alone, `t2`, for the source `t1<br><img><br>t2`: *today refused, after accepted.* The same three with `t2` taken out: refused, "on no page". **(next Cicero)** `t1<br><img height="400"><br>t2` through Cicero, under both writers. *Refused under Cicero 0.1.18 without this.* Then the `<br>` in `joinedWords` and the join in `verifyPartitions`.

## D. Structure (`src/walk/`, `src/displayList/structure.ts`, `src/measure/textMeasure.ts`)

- [x] D1. `test/tables.test.ts`: replace the test that pins the `TypeError`. A cell with `rowspan="3"` in a one-row group gets a span of 1, the grid has one row and nothing is padded. `rowspan="0"` in the first of three rows gets 3. A cell of `rowspan="3"` in a group of one row does not reach the next group. A group continued in a second fragment counts the rows of both. *Today a `TypeError`, or a cell counted across the group.* Then the span in `src/walk/tableModel.ts`. Independent of every other task. *Done: `test/tables.test.ts`, "a rowspan ends with its row group…".*
- [ ] D2. `test/definitionList.test.ts`: `<dl><div><dt>Term</dt><dd>Definition</dd></div><div>…</div></dl>`. *Today refused: "`<dt>` is outside a `<dl>`". After, one `L` with two `LI`, each a `Lbl` and an `LBody`.* The same list without the `<div>` gives the same tree. Then the `DL` branch in `src/walk/structure.ts`.
- [ ] D3. `test/dividedLinks.test.ts`. A link on page 1 to a heading on page 2, inside a section that begins on page 1. *Today the destination is page 2 at x −337.5, y 213. After, x and y are the heading's own corner.* A link of forty words that starts at the foot of page 3, under `a { color: inherit; text-decoration: none }`. *Today one annotation, on page 3. After two, on pages 3 and 4, both children of one `Link`.* With the browser's own blue the same link is refused until D7. The same in a PDF 1.7 file for a link inside the document: one `Reference` holding one `Link` holding both. Run it with both writers (`CASTER_WRITER=forme`). *Proof also: veraPDF passes `ua2`, and `ua1` for the 1.7 file.* `test/displayList.test.ts` pins that the later of two links replaces the first: it now expects both. Then the two loops at the end of the walk, and `objr` as a list.
- [ ] D4. After B. `test/reifyMarkers.test.ts`: `<ol><li>Use a <span class="marker">highlighter</span> here</li></ol>` as a direct child, and one inside a paragraph of a `<ul>`. *Today the first item has no number, and the author's words are tagged as its label. After it reads `1.` and the words stay in the `LBody`.* An item with no marker around a nested `<ol>` does not take the nested label. Then `markerOf` at every search by class, and the selectors `span.marker` in `test/cast-checks.ts` and `test/preview-unprepared.test.ts` by the attribute.
- [ ] D5. `test/readingOrder.test.ts`: a section holding a paragraph and a `position: fixed` stamp, then two paragraphs, all on one page. *Today the tree reads the second and third paragraph before the first. After, in the order of the page.* A table divided over two pages with a paragraph after it keeps the order it has. Then `presentedChildren`, `domOrderOf` and the option on `measureText`.
- [ ] D6. `test/slicedBox.test.ts`, the wrapper and its words, under both writers.
  - `<div style="display:inline-block">` holding two `<div>`s of seven lines each. *Today refused: "has 2 element children where its twin … has only 1". After, the words of each page are those of Chromium's print.*
  - **(next Cicero)** An `inline-block` `<span>` of 320 px with the word `inside`, in a paragraph with words before and after it; one of fourteen lines; the same with letters glued to it on both sides; and one holding a link. *Refused under Cicero 0.1.18 without this: "printed more often than the block holds them". After, every word once.*
  - **(next Cicero)** In the same print, before Caster runs, change a word in the last slice, then take one out of every slice. *Both refused, and the message names the first word that differs and the word the box has.*
  - **(next Cicero)** The same box after a list marker, `<li>a <span>…</span> b</li>`. *Refused with 0.1.17, and with an early build of 0.1.18 that left the box's first lines out. The joined build shows every line on its pages. Under Caster it is not tried yet.*
  - **(next Cicero)** Paragraphs `t1` to `t5`, an image of 60 by 400 px with `float: left` directly in the body, then lines `t6` to `t16`, on a page of eight lines. *Prints with 0.1.17. Refused with the next Cicero without this: "the first fragment on page 1 names no original". After, `1-8 | 9-16`, and the picture whole over its pages.*

  Then `askedSource`, the test for `shell` in `pairTrees`, `sliceAbove` in both clips, the slices in `verifyPartitions`, and the nearest ancestor in `visit`. *Proof also: `test/columnSlice.test.ts` stays as it is, and veraPDF passes `ua2` for the `<div>`, the word of 320 px and the link.*
- [ ] D7. `test/slicedBox.test.ts`, the first letter, under both writers.
  - `<p><i>` with eighty words, and `<p>x <a href="https://example.org/">` with eighty words, over two pages. *Today refused: "has 1 element children where its twin … has only 0". After, every word once.*
  - `p::first-letter { color: red }` on the same paragraph still colours the first letter, and only on the page where the paragraph begins.
  - **(next Cicero)** `<p><i>t1 <img height="400"> t3</i></p>`, and the same in an `<a>`. *Refused with the next Cicero without this.*

  Then the comparison in `firstLetterSpan`.

## E. Close

- [ ] E1. `pnpm run check`, `pnpm run build`, `pnpm test`, and `CASTER_WRITER=forme pnpm test`.
- [ ] E2. `npm run identity -- check` and `-- replay`. *Every document of the corpus is the same bytes. One that moves is explained by name in the changelog, against the table in the plan, before it is recorded again.*
- [ ] E3. DESIGN.md: S114, and the amendments the plan lists. CHANGELOG.md. The line on the `tiling` suite in CLAUDE.md.

The command line's two changes, the rewriting of the sheets before `prepare()` and `--check` with an appended form, are in its own spec 001, group A.
