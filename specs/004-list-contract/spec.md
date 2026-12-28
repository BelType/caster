# Spec 004: the display list as a contract, and forme

Covers Caster and `codeberg.org/BelType/forme`, as spec 001 did.

**Why.** forme becomes the default writer in the release after this one. Today it refuses or traps on lists the TypeScript writer prints, and both writers can put the wrong picture in a file without a word. The list between them has a validator that passes lists a writer cannot write, and no written rule for when its number moves.

**Rulings** (Egildo, 2026-12-24; the records go in `codeberg.org/BelType/decisions` first)
- *a facsimile refuses what it cannot show*: a copied PDF page that carries annotations or hidden layers is refused by name.
- *the number of the list moves at a breaking change*: an optional member added now keeps version 8.
- *repairs are released before features*: nothing here is a feature.
- *a release proves its dependants first*: a release fails where a validator is missing.

They stand beside *the same list prints the same bytes* (DESIGN.md S102), S80 (the facsimile), S104 (the warm writer) and S112 (the appended document).

## Requirements

**The list**
1. The header of `src/displayList.ts` says what moves the list's number, in the words below. `forme/src/list.rs` cites it and does not repeat it. When the definition moves to `common` the sentence moves with it (*a definition is proved by two strangers*).
2. A list that cannot be written is refused in a sentence that names the item or the resource at fault. Today forme stops without a cause. Both validators give the same sentence for each case: glyph and segment arrays that do not agree, a font with no units per em, a form that is not held or that reaches itself, a nested raster that is not held, a facsimile with no file.
3. forme reads a drawing nested as deep as Chromium's HTML parser builds one, 512 elements. A deeper list is refused as too deep, and not as "not JSON".
4. Half an emoji (one half of a surrogate pair) in any text of the list does not stop the print. A reader of the file shows U+FFFD, the replacement character: a name or an address is written with it, and a description or a run keeps the half as the page holds it, in both writers. That includes the text inside an attribute object. A member that takes one of a few fixed words stays strict.

**The facsimile** (S80)
5. A facsimile page is refused by name, before anything is measured and so under either writer, when it carries an annotation a reader would paint, a link with a visible border included, or when its file has a layer that is not simply on. A link that paints nothing does not stop the print: the report says how many links the page carries and that they do not work on the copy.
6. Two files with the same bytes under two addresses are one file. Each facsimile shows its own page, in both writers.
7. A page whose content cannot be decoded is refused by name. Today forme leaves that content out.

**The appended document** (S112)
8. An appended document keeps its links from a contents entry to its heading, and the files attached to its formulas. The record's list of what a graft drops names neither.
9. Two appended forms that use one name for two different resources each keep their own. Today only fonts do; any other kind is written twice under one name, and the standard does not say which a reader takes.
10. Two sources that share the full name of any field, a parent included, are refused in the sentence that already refuses a shared end field.

**The writers**
11. An answer from the shared worker reaches only the request that asked for it. A late answer to an abandoned request is dropped.
12. forme's release fails, naming the tool, where qpdf or veraPDF is missing. A daily `cargo test` lists that check as ignored, with the tools it needs, and never as passed. Caster's own validators are in the command line's spec 001.

## What moves the number

This is the text for the header of `src/displayList.ts`:

> The number moves when a list recorded before the change would be refused or would be read differently. So it moves when a member is removed or renamed, when an optional member becomes required, when a type, a unit, a default, an order or the meaning of an absent member changes, and when a value once allowed is refused.
>
> The number stays when a list recorded before means exactly what it meant. So it stays for a new optional member, a new value or a new kind of item, provided its absence means what the list meant before it existed.
>
> A repair of a writer that changes the bytes of a list, and not what the list means, moves nothing. The corpus is recorded again and the changelog names it.
>
> A new member, value or kind is safe only with a reader that refuses what it does not know. A reader refuses an unknown member, value or kind by name and never passes over it. forme does. The TypeScript writer does not: it may read only the lists its own package builds.
>
> A validator that refuses a list no writer could write moves nothing.

How each reader treats a member it does not know, as read in the code:

| Reader | Unknown member | Unknown value or item kind |
|---|---|---|
| forme (`read_struct!`, `src/list.rs`) | refused by name, with its place | refused |
| TypeScript writer (`emitStructure`) | passed over in silence | passed over in silence |
| `validateList` | passed over, attribute objects apart | passed over |
| `recordsOf` | passed over | passed over |

Under this rule versions 7 and 8 would each have kept the number before it. Nothing is renumbered.

## What forme allows for faded ink

The opacity of HTML content is spec 003's. These are the limits it meets here.
- An opacity group as a new optional member or a new kind of item keeps version 8. An older forme refuses it by name.
- A `group` item holds only vector items today: shapes, groups, forms, raster fallbacks. Text, images and tags stand only on the page's own list. The validators, the font usage, the numbering of marked content and `listItem` all address an item by page and index, so text nested in a group would be seen by none of them.
- Marked content opens and closes in one item list and never across a saved graphics state (S71).
- The module and its glue are 1 709 761 bytes against a budget of 1 750 000. That leaves 40 239 bytes for this spec and spec 003 together. This spec should take a few thousand (an estimate). Raising the budget is Egildo's word.

## No change needed

An appended file whose name tree or number tree points back at itself prints today. The reader keeps the chain of objects it is inside, and an object already in the chain reads as nothing (`IndirectObject::read` in forme's copy of `hayro-syntax`), so the walk ends at the first repeat. Four such files were printed.

## Out of scope

- forme as the default writer, and the end of the TypeScript writer.
- Showing a facsimile's annotations or layers.
- `data-field-prefix`, ruled and waiting for a document that needs it.
- Moving the list's definition to `common`.
- Making the TypeScript writer refuse unknown members: it leaves in two releases.
