# Spec 002: Caster reads the pages truly

**Why.** Caster prints the pages an engine presented. In several ordinary documents it reads something else than what those pages show. A Greek counter prints in decimal. A line break in generated text prints as the letter `a`. A running footer prints the document's last number on every page. A footer fixed to the page is missing from a page that ends early. Lines a box hides are in the file, where a search finds them. A table cell can be lost whole, and nothing says so. A contents link lands on the wrong place, half of a link that crosses a page is dead, and a screen reader hears a section after the text that follows it. Seven legal shapes of HTML stop the print, one of them with a bare `TypeError`. A paragraph of short lines over three pages is one, and a page that begins inside an italic is another. In none of these cases does the author learn what went wrong.

**Ruling.** The rulings of 24 December 2026 bind this round: *repairs are released before features*, *css that prints the wrong words is refused by name*, and *the number of the list moves at a breaking change*. The display list stays at version 8, and no member is added to it.

The rule this spec applies everywhere: **what the page shows is what the file says**. Where the browser can be asked, it is asked. Where it cannot, Caster follows the specification the browser follows, and a test holds the two together. Where neither is possible, the print is refused by name.

## Requirements

**Generated text** (DESIGN.md S49, *reification is one primitive with two moments*; S79, *a pseudo that reads a value the engine delivers is made real after the run*)

1. Generated text prints the characters the author wrote. A line break, a tab, a quote, a backslash and a comma inside a string all survive, in `content`, in `quotes` and in the separator of `counters()`.
2. A counter prints in the numerals its style names: Greek, Georgian, Arabic-Indic and every other predefined style of CSS Counter Styles 3 that is a plain list of symbols. This holds for `counter()`, `counters()` and margin boxes. List markers keep the styles they have, spelled by the same function.
3. A counter style Caster cannot spell is refused by name, and never printed as decimal. These are the Hebrew, Armenian, Chinese, Korean and Ethiopic numerals, which need an algorithm of their own, and every style the document declares with `@counter-style`. A name nobody declares prints in decimal, because that is the specification's own fallback. Where a style sheet cannot be read, an unknown name is refused too.
4. A counter shows the number the page shows. A running footer reads its own page's value, and a list cut by the page goes on with the right number. So the author's counters are counted over the flat tree, as the browser counts them: a page's own elements, then what stands in its slots. An original that no page shows counts nothing, and neither does a list item that Cicero keeps on a page without showing it.
5. A counter raised on a `::before` or an `::after` is raised in the file too.
6. Generated text that depends on its page waits for the pages. This covers `counters(page, …)` as well as `counter(page)`, a list marker that reads either, and any counter read inside a running or fixed box, which the engine copies to many pages.

**Words and paper** (S22 and S69, the clip of a page; S61, *the conservation of words*; S70, *a word divided at the cut is one word*; S71, *an interval is a marked-content sequence*)

7. A notice fixed to the page, or placed against it, prints on every page that shows it, also where the page ends early. The cut of a page binds what is laid out in that page's flow, and nothing else.
8. A line prints on the page that shows it. Where the letters' box is taller than the line, as with many fonts at a tight `line-height`, a line that begins exactly at the cut is taken today for the last line of the page before, and prints in its bottom margin. The test is made on the top of the line, not on the top of the letters' box.
9. A word the engine leaves off the paper, past its foot or its right edge, or out of every page, is Cicero's to count, through `words()`. The host asks it before it prints and refuses on its answer. Caster adds no check of its own for the edges of the paper. On a strip that a host made by hand such a word is still lost without a sentence, as today: that was accepted.
10. A word that crosses a page foot is one word, however many pages it takes, and whether or not a page between holds only a picture. A `<br>` ends a word. Today it joins two words into one, so a paragraph of short lines over three pages is refused, and so is any float or table cell of such lines that the page cuts.
11. A box sliced by the page edge has its words counted once, wherever the box stands: at the top level, in a section, in a paragraph. Each slice must hold the same words as the box, or the print is refused.
12. A line that a box hides whole by its own `overflow` is not in the file: a search does not find it and a screen reader does not read it.
    - `auto` and `scroll` hide too. Paper does not scroll, so the box shows what it shows before anybody scrolls it. Today its hidden lines are painted over the text below.
    - A box hides only what it is the containing block of (CSS Overflow 3, 3). Today a box placed against the page is cut by a box it only happens to be written in.
    - A heading hidden whole gets no bookmark, and a hidden link no annotation. A link to hidden text lands on the nearest box around it that shows something.
    - A box of one pixel by one keeps its words. Authors use it to speak to a screen reader alone.
13. A word that the cut of its page leaves out, and that no other page shows, stops the print. This holds also when it is all the text its element has. Today only an element that shows some of its text is checked. Where Cicero cut the pages, its own count speaks first and names the words (`words()`, its spec 005). This check is for the pages that Paged.js cut and for a strip a host made by hand. A table with a declared `height` can lose the words of a whole row, and the print reports success.
14. Each refusal that guards the words has a test that provokes it through `print()`: words no block claimed, words beside the pages, generated text nobody made real, a word on no page, a word on two pages.
15. The page count in the report is the count of the file, appended documents included (S112, *an appended document is grafted by the writer from the list*).

**Structure** (S29, *a continuation mirrors its source element by element*; S47, *the engine stopped showing the original*; S76, *the reading order after a divided table*)

16. A box taller than a page prints whatever its tag and whatever it holds. The wrapper Cicero puts round a sliced box is stepped through also when the box is a `<div>`, as the wrapper is. A floated picture taller than the page stands in that wrapper from its first page, and prints.
17. A link inside the document lands on the page and at the place where its target is first shown.
18. A link that crosses pages is live on each of them. Its annotations belong to one `Link` or `Reference` element (ISO 14289-2, 8.2.5.20: several link annotations for one target "shall be included in a single" such element).
19. A screen reader hears the document's top-level boxes in the order in which the pages show them, which is already the order they are painted in.
20. A `rowspan` ends with its row group, and `rowspan="0"` runs to the group's end (HTML, *algorithm for processing rows*). It is never an error.
21. An author's class `marker` is an author's class. Caster knows its own list markers by the attribute it writes on them.
22. A `<div>` that groups terms and definitions inside a `<dl>` is read through (HTML, *the dl element*).
23. The mark Caster puts on a first letter is put only where the author styled that letter. Today a page that begins inside an `<i>` or an `<a>` gets a mark its original does not have, and the print is refused.

**Same list, same bytes.** The writers are not touched. A document whose pages were read truly before prints the same file. The plan lists what may move.

## Out of scope

- An author's `@counter-style` rules, in generated text and in lists. Refused by name. A feature for later.
- String values for `list-style-type`, and Greek or other scripts as list markers. They are refused by name today and stay so. They are features too.
- The numeral systems of requirement 3 that need an algorithm of their own.
- Text placed to the left of the paper or above it. Authors hide text there on purpose. It stays as it is, and the report still counts the words at the sides. A word past the right edge is Cicero's to name (requirement 9).
- Words the engine leaves out of a page. Cicero counts them (`words()`) and Cicero repairs them. Requirement 13 is the net under pages that Cicero did not cut. The end of a float at a forced page break, a table of declared height that a page divides, and a sliced `inline-block` after a list marker or an empty padded inline lose words with 0.1.17. Cicero's spec 003 repairs all three.
- Lines hidden inside a float, in a box that hides its overflow and goes on over several pages. They print, because no page tells Caster where the box ends.
- Words hidden at the side of a box, as with `text-overflow: ellipsis`. They stay in the file. Only whole lines are left out.
- A picture that a box hides or cuts by its `overflow`. It is painted whole today, over what stands below. It is a fault of painting, and spec 003 repairs it (its requirement 16), with the windows and the clips this spec writes.
- A table cell that holds a block and loose text beside it, such as `<td><div>a</div>b</td>`. It is refused today on one page, by name, and stays so.
- Reifying again what a kept page already holds, when a mail merge reuses pages (S79, amended 2026-11-18).
- A line that the edge of a slice cuts through its letters. It prints whole on the page where it begins, as today (S69).
- An `inline-block` `<div>` that holds paragraphs and stands beside a paragraph. It is tagged as a paragraph holding a `Div`, and the file claims PDF/UA-2 while veraPDF refuses it. This happens today on one page, with nothing cut. It was seen while this spec was tried.
- What the command line does before Caster runs, and its `--check`. Its own spec 001 has them.
- The Paged.js road, whose suites live elsewhere. Nothing here is meant to change it.
