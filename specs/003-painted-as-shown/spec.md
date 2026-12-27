# Spec 003: Caster paints what the browser painted

**Why.** Caster measures the page the browser drew and writes it again as a PDF. In the places below it writes something else, and mostly nobody is told. Faded text prints at full strength. A Hebrew word with a number in it prints the number backwards. A colour written as `oklch()` prints near-black. A picture taller than a page runs into the bottom margin, and its second half is on no page. Each fault behind requirements 1 to 16 was seen in a print of 24 December 2026 beside Chromium's own, and the pictures a box hides (the second part of 16) on 26 December. Those behind 17, 18 and 19 were read in the code, not seen on paper.

**Ruling.** Four records of 24 December 2026 in `codeberg.org/BelType/decisions` govern this spec.

- *Faded ink keeps its opacity*: `opacity` on HTML content prints as the browser paints it, in both writers. Text at zero opacity is invisible text.
- *CSS that prints the wrong words is refused by name*: where the words would come out wrong the print stops. Anything else Caster cannot paint is named in the report, and the print goes on.
- *The number of the list moves at a breaking change*: the display list stays at version 8.
- *Repairs are released before features*: nothing here adds an option.

They stand on two older records, *transparent text is invisible text* (DESIGN.md S110) and *the same list prints the same bytes* (S102).

## Requirements

### Faded things

1. **An element whose computed `opacity` is below 1 is painted as one group.** Its background, borders, text, pictures, drawings, list markers, underlines and collapsed table borders are put together first, and the result is faded once (CSS Color 4, section 3.3). Two overlapping things inside a faded card do not show through each other.
2. **A faded element inside a faded element fades inside it.** The opacities multiply because the groups nest.
3. **A faded element divided between pages is one group on each page.**
4. **At zero opacity nothing is drawn and no word is lost.** Text can still be searched, copied and read aloud, as S110 rules for transparent text. Paint that means nothing to a reader is left out. A picture with alternative text keeps its place in the tree.
5. **Reading order does not change.** A screen reader meets the content of a faded element where it stood before.
6. **A screen reader still finds every word of a faded passage, in its place, and the file still passes veraPDF** under every standard Caster can claim (ISO 32000-2, 14.7.5.2 and 14.7.5.4).
7. **A faded press ink is still printed with that ink.** A declared CMYK or spot ink is never converted to RGB on its way to the page.

### Words

8. **A run that mixes directions is refused.** Caster shapes a run in one direction. A run that holds a letter of a right-to-left script together with a decimal digit or a letter of a left-to-right script stops the print. This holds until direction runs are built. The sentence is: `caster: the word "ב-2024" at p[1] mixes right-to-left letters with digits or left-to-right letters, and this printer sets a word in one direction, so part of it would print backwards. Put the number or the Latin word in an element of its own.` A word the font fallback already divides into runs of one direction prints right today, and still prints. So does a word with a letter that several scripts share, such as the stroke that lengthens an Arabic word (tatweel).
9. **Case and shaping follow the language.** `text-transform` in Turkish, Azeri, Lithuanian and Greek uses that language's rules (CSS Text 3, 2.1.1): `istanbul` becomes `İSTANBUL`. The nearest `lang` is handed to the shaper, as the browser does.
10. **A family split by `unicode-range` is one composite face.** Each cluster is set in the face whose range holds it. Where ranges overlap the last rule declared wins (CSS Fonts 4, *composite faces*). Today every word is set in the first face that has the glyph, and words collide, because the browser gave them the width of another face.
11. **A run in a fallback face stands on the line's baseline.** The baseline comes from the element's first available font, not from the fallback face.
12. **SVG text is painted with its own paint.** `fill: none` is not painted black. `fill-opacity` and `opacity` count.

### Colour, masks, pictures

13. **Every colour the browser can compute is read.** `oklch()`, `oklab()`, `lab()`, `lch()`, `color()` and what `color-mix()` returns print as their sRGB value, clipped to sRGB, with their alpha. This holds wherever a colour can stand: text, boxes, gradients and shadows.
14. **A shape with a mask keeps it when its fill is a translucent gradient.** Today the gradient's own transparency replaces the mask.
15. **A picture or a drawing that crosses the edge of the page area is cut there, and its rest is on the next page.** This holds for `<img>`, `<canvas>` and `<svg>`. A word in a cut drawing is printed once, whole, on the page that holds its top.
16. **A picture the browser does not show is not painted.** An `<img>`, a `<canvas>` or any other picture whose computed `visibility` is not `visible` puts no ink on the page and has no place in the structure tree. Today it prints in full.
    The same holds for a picture that a box hides by its `overflow`. Hidden whole, above or below the box, it puts no ink on the page and has no place in the tree. Hidden in part, it is cut at the edge of the box, rounded corners included. This holds for `<img>`, `<canvas>` and `<svg>`. Which boxes hide, and whom, is what spec 002 says for lines (its requirement 12): `auto` and `scroll` hide too, and a box of one pixel by one keeps its picture in the tree. *Today:* in a box with `overflow: hidden; height: 60px`, a picture 100 px tall is painted whole, behind the words of the paragraph that follows, and so is a picture under three lines that fill the box.

### The report

17. **What is not painted is named.** `text-shadow`, `-webkit-text-stroke`, `font-size-adjust` and a stroke on SVG text are listed in the report's `deferred`, each with its element and what was painted instead. Text whose fill is none or transparent and which has a stroke is painted in the stroke's colour, so an outlined word does not vanish.

### Without a change on paper

18. **A second print in the same page does not remember the first one's fonts.** The space glyph, the ascent and the answer about small capitals are forgotten when a print starts.
19. **The cost of building the list grows with the document, not with its square.** The list is the same.

## What may change in documents that print right today

Every committed list prints the same bytes under both writers. A document with none of the things above prints the same file.

These change on purpose:

- A box with `opacity` and its own background moves from a group of its own into the group of the whole element.
- A document that declares one family twice with the same descriptors takes the last declaration, as the browser does. Caster took the first.
- A font with forms of its own for a language, such as Serbian or Romanian, prints those forms.
- A document with a Hebrew or Arabic word holding a digit is refused, where it printed the digits backwards.
- A hidden picture leaves the page and the structure tree. The room it takes stays. So does a picture that a box hides whole by its `overflow`.
- A picture that sticks out of a box that hides its overflow is cut at the box, and in a rounded box at its corners. A picture that stands whole inside a box with square corners keeps its bytes.
- A figure that shows on more than one page no longer states a box for itself. The standard asks for that box only when the figure is on a single page.

## Out of scope

- Direction runs inside a word. A bracket alone in a right-to-left run is not mirrored; it is neither repaired nor refused here.
- Drawing the strokes and shadows of text, which are features.
- `mix-blend-mode` and `filter` on HTML content that holds text or pictures.
- A faded SVG group that holds both shapes and `<text>`. Its text and its shapes fade by the right amount but as two groups, so text over a shape in that group lets the shape show through.
- `capitalize` for the Dutch `ij`.
- The colour space a mask is read in. By the standard, a mid grey read through the document's colour profile lets through about a fifth and not half (ISO 32000-2, 11.5.3), so a file with a profile should name `/DeviceGray` there. poppler, mupdf and macOS Quartz let half through either way, Acrobat and Chromium's reader were not tried, and the change would move two reference prints.
