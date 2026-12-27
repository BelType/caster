# Plan 002: Caster reads the pages truly

## Constitution check

- Principle 1 (the port is mechanical): these are changes of behaviour, so each has a red test first. Nothing is renamed, split or moved for its own sake.
- Principle 2: the bare `TypeError` on a long `rowspan` was recorded in DESIGN.md P9 and pinned by a test. This round repairs it, so P9 and the pin both change.
- Principle 3 and 5: strict TypeScript, prose in TSDoc.
- Principle 4: `node:test`, no network, no new dependency.
- Principle 6: nothing new in `vendor/` or `profiles/`.
- One new source file, `src/adapters/counterStyles.ts`, a table and two functions. It has callers in three files.

## Survey

**What the browser can be asked.** A page can read a pseudo-element's computed `content`, but not the text it paints. `innerText` leaves pseudo-elements out, and no API returns a counter's value. The accessibility tree does hold the painted text, but only a debugger can read it, not the page Caster runs in. So Caster asks the browser for the declarations and spells them itself, and the *tests* ask the accessibility tree whether the spelling is right. `scripts/quote-marks.ts` already reads quote marks that way.

**Strings.** Chromium writes U+0001 to U+001F and U+007F as a backslash, the code point in hexadecimal and one space. It writes `"` and `\` with a backslash before them, and everything else as it is (`SerializeString`, `third_party/blink/renderer/core/css/css_markup.cc`). `resolveGenerated`, `quoteMark` and `literalOf` in `src/adapters/reify.ts` each drop the backslash alone, so `\a ` becomes `a `. `resolveGenerated` also splits arguments at every comma, so the separator of `counters(i, ", ")` is lost.

**Counter styles.** `counterValueText` knows nine names and answers decimal for all others, without a word. `counterText` knows the same nine for list markers and refuses the rest. Chromium defines its predefined styles as `@counter-style` rules (`ua_counter_style_map.cc`). Forty-nine are plain. Eleven use an internal algorithm, and two more extend one of those. The plain ones need five of the specification's systems: numeric, alphabetic, additive, cyclic and fixed. None is symbolic, one pads (`decimal-leading-zero`), and only two take a fallback other than decimal. An author may declare a style under a predefined name such as `lower-greek`, so the names a document declares must be known, though not what they say.

**Counting.** `reify`'s walk goes down `element.children`, the light tree. Cicero keeps every original there and appends its copies after them. So after the cut the walk counts each divided block twice, and a running footer's copy stands after everything and reads the last total. `flatTreeReset` answers `page` and `pages` from the flat tree, and only those two. Blink counts over the flat tree (`counters_attachment_context.cc`). Cicero resets the author's counters on each page's flow and margin cells for that reason (`setCounters`, `cicero/src/chase.ts`).

**An item put away.** Cicero keeps the items of other pages in a list's fragment, marked `away`, and hides them by a rule with `!important` in a layer. Caster writes `display: block !important` in the item's own `style`, to take the browser's marker away, and nothing in a sheet outranks that. So the items of page 1 stand on page 2, empty, and count again. A list of fourteen items cut after the tenth reads `23 p2`, `24 p2` and then `25 p2` at its eleventh item, and `11 p1` in the bottom margin of page 1. It shows where a number waits for its page.

`copyStyle` never copies `counter-reset`, `counter-increment` or `counter-set`. The suppressed pseudo no longer counts and its span does not either, so an increment written on a `::before` is lost to the browser, to Cicero and to the second walk.

**A running box.** `position: running()` is dropped by the parser until Cicero rewrites the sheets, and the command line calls `prepare()` before that. So Caster cannot see that a box is running. A footer that reads only an author counter is frozen before the cut and prints `0` on every page.

**The cut.** Two places compute the clip: `clipToPage` in `src/index.ts` and `renderedTextNodes` in `src/measure/conservation.ts`. Both take the foot of `.flow` for every element that is not in a margin, and both compare it with the top of the letters' box. A fixed box stands in another slot, and an absolute box whose containing block is outside `.flow` is not clipped by it (CSS Overflow 3, 3: overflow clips the boxes whose containing block chain includes the element). Both are dropped when they stand below the cut. Because the census uses the same clip, nothing is refused.

**The top of a line.** A glyph rectangle is as tall as the font's ascent and descent, and it hangs over the line box by half the difference on each side. At 16 px on 20 px the test font's box is 22 px tall, so the line that begins at the cut has a rectangle that begins 1 px above it. The page before keeps the line and prints it whole, below the text area. Cicero blanks such lines in an ordinary fragment, so the fault shows where it does not: in the slices of a box taller than a page.

**The paper.** Where a page ends at a forced break or at the document's end, `.flow` has no height of its own and grows with its content, a float included. Its foot is then below the paper, and nothing compares it with the paper's foot. The words are measured, written outside the page and counted. On Cicero's pages `words()` names them now (its spec 005), so nothing is designed for them here.

**Hidden lines.** `measureText` measures every line of a block and writes it with the clips of its ancestors, so a line below a box's `overflow` is in the file, clipped away. `ancestorClips` in `src/vectors/cssBoxes.ts` clips at `hidden` and `clip` alone, so the hidden lines of a scroll box are painted over what stands below. It also walks up the parents and not the containing blocks, so a box placed against the page is clipped by a box that does not hold it: its word is in the file and nobody sees it. One paragraph of sixty words in a box of three lines is refused, because the tiling finds words on no page.

**A cell lost whole.** `tileOf` in `src/measure/tiling.ts` checks the sources the record names, and `deriveIntervals` in `src/adapters/intervals.ts` names a source only where a page shows some of its text. An element whose whole text lies below the cut is in no interval, so nobody asks for it. `<table style="height:200px">` with two rows, after four lines, prints without its second row, and the print succeeds. On pages that Cicero cut, its own count now names the row first (its spec 005).

**Words over the pages.** `verifyPartitions` in `src/adapters/cicero.ts` counts a block's words over its fragments. It joins the halves of a divided word only between two neighbouring fragments that hold words. S70 records the word over three fragments as not settled. `joinedWords` joins words across a `<br>`, so twenty short lines are one word of twenty parts. Where other words follow the lines in the block, a float or a cell of such lines has its halves in the middle of a fragment, where no join looks. A sliced box holds all its words in every slice, and the count forgives that only where each clone is itself the slice wrapper. Cicero 0.1.18 puts the wrapper inside a paragraph, a section or a row as well.

**The wrapper.** Cicero marks it with the word `shell`. It holds one element, the sliced box, which answers `sourceOf`. Four places read it. `pairTrees` steps through it only when its tag differs from the source's, so a sliced `<div>` is compared with its own wrapper. The two clips take its top as the head of the page, also on the first slice, where nothing was shown before it, and so lose the first line. `visit` in `src/walk/structure.ts` asks whether a continuation's parent is a continuation, finds the wrapper, and refuses.

**The first letter.** `firstLetterSpan` in `src/adapters/reify.ts` makes a span where the computed style of `::first-letter` differs from the block's. The letter inherits from the element that holds it, an `<i>` or an `<a>`, and not from the block (CSS Pseudo-Elements 4, 2.2). While no rule reaches the letter, Chromium answers with the block's own style and nothing differs. After the cut, Cicero's sheet has a rule that resets the first letter of every resumed piece. Then Chromium answers with the letter's real style, italic or blue, and Caster takes it for the author's. So the piece gets a span, its original has none, and `pairTrees` refuses. It happens with 0.1.17 to eighty words of italic text over two pages.

**Links.** `linkRects` takes a target's rectangle from the original, which no page shows once the block is divided. The rectangle is zero and the page is the first. After the walk only the first fragment of a divided link is annotated (`twinsOf.get(element)?.[0]`). In `src/displayList/structure.ts` an element holds one annotation (`objr`), so a second would replace the first. The list itself allows several: `children` may hold any number of `{ link }`, both validators check only the owner of each, and both writers loop over the children.

**Reading order.** `domOrderOf` in `src/measure/textMeasure.ts` ranks elements by the light tree. `paintOrderOf` already puts the top-level boxes in the order the pages show them (S76, amended 2026-11-07). The rank that sorts the structure tree does not.

**Tables, lists.** `buildTableModel` grows its grid past the last row and then looks for a row that does not exist. `visitAsListItem` and three other places find a marker with `querySelector('.marker')`. The `<dl>` branch visits the children of a `<div>` with the general visitor, which refuses a `<dt>`.

## Design

### Generated text

`unescapeCss(text)`, in `reify.ts`: `text.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gis, …)`, the code point or the character. It replaces the three copies there.

`src/adapters/counterStyles.ts` holds:

- The table. For each plain predefined style, its system and its symbols, from CSS Counter Styles 3, sections 6 and 7, with a range and a fallback where the specification gives one. An alias (`lower-latin`, `khmer`, `urdu`) names its style.
- `spellCounter(value, style)`: one `switch` over the five systems. A value outside the style's range, or one the system cannot write, takes the fallback. A negative number gets a hyphen-minus in the systems that use one. It answers `null` for a style that is not in the table.
- `declaredStyles(doc)`: the names of the document's `CSSCounterStyleRule`s, read once per reification, at the first style that is not `decimal` or `none`. It walks `doc.styleSheets` and `doc.adoptedStyleSheets`, and every rule that holds rules or a sheet. A sheet whose rules cannot be read is remembered as such.

A style the document declares is refused. So is one of the thirteen that need an algorithm, and an unknown name where a sheet could not be read. Any other unknown name is decimal.

The refusal: `caster: the counter style "hebrew" on h2::before is one this printer cannot spell. Use decimal, or a roman, latin or greek style.`

In `reify.ts`:

- `resolveGenerated` splits arguments with `/"(?:[^"\\]|\\.)*"|[^,\s]+/g`, and its outer pattern lets a function's argument list hold a string with a bracket in it. It takes the declared names as an argument. Its callers are the pseudo and marker roads in `reify.ts`, `marginTextsOf` in `cicero.ts` and `unmadeGeneratedText` in `conservation.ts`.
- `counterValueText` goes. `counterText` keeps its list of names and its refusal, and spells through `spellCounter`. `roman` and `alpha` go too, with their re-export in `prepare.ts`; the two assertions in `test/prepare.test.ts` that call them move to `spellCounter`.
- The walk's children become the flat tree's: a shadow root's children, or a slot's assigned elements (its own children where none is assigned), or the element's children. No span is made for an element inside a shadow tree, because the suppressing sheet does not reach it. `flatTreeReset` goes.
- The three writes of `display: block !important` on an item become one class, `caster-block`, and one rule in the sheet that already holds the suppressing classes. The rule stands in no layer, so Cicero's outranks it.
- A generated or marker span is not entered, but its counter operations are applied. `NOT_COPIED` keeps `content` alone.
- `READS_PAGE` becomes `/\bcounters?\(\s*pages?\s*[,)]/`. One predicate, `waitsForPage`, answers for pseudo-elements and for markers. It also answers yes to any counter inside a box that `isCopiedPerPage` names. That function moves from `cicero.ts` to `reify.ts` and is asked of each ancestor.

For the last case the host must rewrite the sheets before `prepare()`, with Cicero's exported `rewriteDocumentSheets`, and wait for the fonts. The command line does it, and its spec 001 says how, with what becomes of the `notices` that call returns. A host that does not rewrite first keeps today's behaviour for a running box that reads only an author counter.

### Words and paper

In `src/measure/conservation.ts`:

- `outsideFlow(element, container)`: whether the climb by `above` leaves the strip. `clipToPage` and `renderedTextNodes` both ask it beside `inMargin`, and give no clip where it answers yes.
- `lineTop(top, height, element)`: the top plus half of what the rectangle has over the computed `line-height`, where it has any. `line-height: normal` changes nothing. `inClip` uses it at the foot and at a slice's head. `measureText` uses it in its two calls of `clipped` for text, and not in the one for pictures.
- `sliceAbove(element)`: the wrapper around the element, if its box begins above it, and else nothing. `renderedTextNodes` and `sliceTopOf` in `src/index.ts` ask it instead of looking for the wrapper themselves, so a first slice has no head of its own.
- `above(element)`: the next box whose `overflow` binds this one. That is the parent, or `offsetParent` for an absolute box, or nothing for a fixed one. `outsideFlow`, the windows below and `ancestorClips` all climb by it.
- `lineWindows(container)`: for an element, the top and bottom its boxes leave to a line, kept for each element asked. Any `overflow-y` but `visible` narrows it to the padding box, with `overflow-clip-margin` for `clip`. The slice wrapper does not, nor does a box of one pixel by one. A piece of a divided box does not narrow it at an edge the cut made, so nothing is hidden there without a word.
- `hiddenLine(window, rect, element)`: the line's top is at or past the window's foot, or its foot at or before the window's top. `measureText` drops such a line, text and emoji. The tiling counts it as presented, because no other page will show it either. `unclaimedText` does not ask about it.
- `renderedTextNodes` tells its caller of each text that stands whole outside its page's clip. `deriveIntervals` gives the source of such a text an empty interval where no page shows any of it, and then `assertTiled` refuses with the sentence it has. A text in a divided box that hides its overflow is left out: what that box hides at its foot is not known on this page.

In `src/vectors/cssBoxes.ts`, `clipsOverflow` answers yes to every value but `visible`, and `ancestorClips` applies an `overflow` only where it climbs by `above`. `clip-path` and `clip` go on binding everything below them.

`report.timing.pages` is set from `displayList.info.pageCount` once the list is built.

In `verifyPartitions`, `src/adapters/cicero.ts`:

- `joinedWords` ends a word at a `<br>`, except one that Cicero wrote inside a word (`break`).
- The halves of a word. Fragments with no word are left out first. Then the last word of a fragment is joined with the first word of the next, and with the one after it while the fragment between holds that one word only. Each join is tried with and without the last character of its first part, as today, and is dropped as soon as no missing word begins with it, its own last character aside. Without that, a word over many pages would double the tries at each page.
- Words in a slice. The sliced boxes are the sources of the elements that stand in a wrapper anywhere in the block's fragments. `joinedWords` gets an optional second argument that tells it when it meets such a box. The first time the box's words are counted. After that they are compared with the box's own words and left out. A sliced box is also the end of a word, in the fragments and in the original, because the wrapper lays it out as a block. The exemption for a block that is itself sliced stays as it is, for a host that answers no `sourceOf`. Its `.map(joinedWords)` becomes an arrow, or the index would arrive as the second argument.

The refusal: `caster: the block beginning on page 1 holds a box cut by the page edge, and a later part of it has "zz" where the box has "t3".` It ends with the sentence the other refusals of that function end with.

### Structure

- `pairTrees` steps through an element that carries `shell` and holds one child, before it compares tags. It asks for `shell` alone: `isEngineMark` also answers yes for `split`, which every fragment carries.
- `askedSource(root, element)` in `src/adapters/cicero.ts` answers `sourceOf`, and for a `shell` with one child the source of that child. `originalOf` and `pairContinuation` both ask it. Cicero 0.1.17 shows the original of a floated picture on its first page. The next Cicero shows a wrapped copy there, and without this the print is refused with *the first fragment on page 1 names no original*.
- In `visit`, a continuation's parent is the nearest ancestor that has a twin or is not transparent. The order matters, since a fragment is transparent by its word `split` and has a twin.
- `twinsOf` answers for a target as it does for a link. In the loop over `internalTargets`, a target no page shows takes page and place from its first fragment that has a rectangle.
- Every fragment of an unshown anchor that has a rectangle is annotated. In `displayList/structure.ts` `objr` becomes a list, in its five places. Where a PDF 1.7 file wraps a `Reference`'s annotations in a `Link`, all of them move together.
- `hiddenWhole(element)` in the walk: every line of the element, on every page that holds it, is hidden. Such a heading leaves the outline and the report's list, and such a link gets no annotation. A target like that gives its place to the nearest ancestor that is not hidden, for the page, the corner and the structure element. The check that headings skip no level still reads all of them.
- `firstLetterSpan` compares the letter with the block and with the element that holds it. It makes a span only where some property differs from both.
- `presentedChildren(container, presented)` is lifted out of `paintOrderOf`, which keeps calling it. `domOrderOf` takes `presented` as an optional third argument and ranks the top-level boxes in that order. `measureText` receives the pages' flows from `print()`.
- `buildTableModel` counts the rows of each group first, over all fragments, repeated rows left out as the model leaves them out. A cell's span is the smaller of what it declares and what is left. Zero means what is left.
- `markerOf(element)` in `reify.ts` returns the direct child whose `data-beltype-generated` is `marker`. It replaces every search by class: four in `walk/structure.ts`, three in `reify.ts`, one each in `intervals.ts` and `pagedjs.ts`. The class stays on the span, because hosts may style it.
- The `<dl>` branch becomes a function over a parent. It calls itself for a `<div>`, with the same `L` and a fresh item.

### What may move in documents that print correctly today

| Repair | What may move |
|---|---|
| Counter styles | A document that printed decimal for a numeral system Caster cannot spell, or for a style of its own, is refused now. Its page showed other numerals. |
| Counting over the flat tree | Nothing where the numbers were right. |
| Counter operations kept | A counter raised on a pseudo-element and read elsewhere prints its real value. |
| The cut line | A fixed or absolute box below the cut appears. It was missing. |
| Items put away | In a list cut by the page, whose numbers read `counter(page)`, the numbers of the later pages become right, and the empty numbers at the edges of the pages go. |
| The top of a line | In a sliced box, a line that stood in the bottom margin moves to the page that shows it. |
| Words over the pages, slices, first letters | Nothing. The documents they touch are refused today. |
| Hidden lines | The file loses words a box hides whole, and with them their tags, bookmarks and links. The hidden lines of a scroll box leave the paper too. |
| Whom a box clips | A box placed against the page appears. A box it was only written in cut it away. |
| A cell lost whole | A document that lost words without a sentence is refused. The likely one is a table with a declared `height` that crosses a page. |
| Reading order | Only the tree of a page that shows a whole copy of a block. The marks on the page do not move. |
| Links | A link that was dead on its second page gains an annotation. |
| Markers | An item whose text held an author's `.marker` gains its number or bullet. |

**Tried on a throwaway copy, 25 December 2026.** The design was put in a copy of 0.2.16 and printed through the command line, over a trial of the next Cicero and over 0.1.17. Three pieces were left out: the marker that waits for its page, the page count, and the unescaping and spelling inside `reify`. So requirements 1, 2, 3 and 15 are designed and not yet printed. The spelling was compared alone with Chromium's accessibility tree: every plain style agreed at 26 values. The table and the smaller function are not written yet. Spec 003's line that leaves a hidden picture out was in the copy too.

The words of each page were compared with those of Chromium's own print. Both writers gave the same result on every document.

| Document | Today | After |
|---|---|---|
| Five lines in a box of three with `overflow: hidden`, then one line | six words in the file | four, as in Chromium |
| The same with `overflow: auto` | the two hidden lines are painted over the line below | four words, nothing over anything |
| Sixty words in one paragraph, in a box of three lines | refused | the words of three lines |
| A word in an absolute box, written in a clipping box that is not positioned | in the file, not on the paper | on both |
| A hidden heading, a hidden link, a link to a hidden paragraph | a bookmark and annotations to nothing seen | none, and the link lands on the box |
| Eighty words in an `<i>`, or in an `<a>`, over two pages | refused, both Ciceros | Chromium's words on each page |
| `<i>t1 <img height="400"> t3</i>`, and the same in an `<a>` | refused with the next Cicero | Chromium's words on each page |
| Twenty short lines with `<br>`, eight to a page; one word of 900 letters; three words with pictures between them | refused | Chromium's words on each page |
| A sliced `inline-block`, `<div>` or `<span>`, alone, in a line, in a link, in a table cell, or one inside another | refused with the next Cicero | every word once. Chromium prints a line that the edge cuts on both pages, Caster on the first |
| A table of `height: 200px` whose second row the cut loses | prints without the row | refused, and the sentence names the cells |

342 documents that try Cicero's page cutting were printed over the next Cicero:

| | Today's Caster | After |
|---|---|---|
| Chromium's words on each page | 158 | 244 |
| The same words, some on another page | 37 | 62 |
| Other words | 33 | 8 |
| Refused | 114 | 28 |

- No document that printed Chromium's words lost any without a refusal. One became refused: the edge of the paper's text area cut its words, and nobody could have read them.
- Of the 28, seven are stopped by Cicero. Seven are tables whose words the cut loses, which Cicero's `words()` names. Four are cells with loose text beside a block. Nine are faults of the test documents themselves: a dead link, an element with no tag, no web font. The last is a floated picture taller than a page, which prints since `askedSource`.
- Of the 8, three print the hidden lines of a float, and one those after a forced break. Two differ by one word at the foot of a clipping box, one has the letters behind an ellipsis, and one moves two words of a float to the next page.
- The 62 were not looked at one by one.

Changing a word in a slice, taking one out of one slice or of all, repeating a word of the block, taking a line out, and shortening a part of a long word were each refused. Fifteen of the files pass veraPDF's PDF/UA-2 profile, from each writer. Caster's own suite of 600 tests ran on the copy with each writer. Two failed, and both pin what this spec changes: the long `rowspan`, and the element that keeps the later of two links. The eighteen files of the recorded corpus came out the same bytes as from an untouched build of 0.2.16. The composed mode and Paged.js in a browser were not run.

### DESIGN.md

- A new section, S114, *what the page shows is what the file says*: requirements 1 to 8 and 10 to 15, with the measurements the builder takes. It says that the words off the paper are Cicero's to count. It says what `overflow` hides, whom it binds, and why a box of one pixel is left alone.
- P9 is closed: a span ends with its row group.
- S49 and S79: which generated text waits, that the walk goes over the flat tree, and that the browser's marker is taken away by a class.
- S71: an element that no page shows a word of. S22 and S69: whom the cut binds, the top of the line instead of the letters' box, and that a first slice has no head.
- S70: the word over three fragments, which it leaves open, is settled, and a `<br>` ends a word. S29 and S47: the wrapper is known by its word, and a slice's words are counted once wherever it stands.
- S76: the tree's order follows the pages too, so its title sentence no longer holds.
