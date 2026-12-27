# Plan 004: the display list as a contract, and forme

**Constitution check.** 1, the port is mechanical: no file is renamed, merged or split. 2, a behaviour question is recorded: every change here follows a ruling, or repairs a list that prints wrong or not at all. 3 and 5: types in TypeScript, prose in TSDoc. 4: `node:test`, no network, no new dependency. 6: forme's module is rebuilt by `scripts/bundle-forme.js` after all of forme's changes, for testing. The module that is released is bundled from forme's tag, as the command line's spec 001 says. *The same list prints the same bytes*: every committed list, `roads` and `vector-roads` included, stays byte for byte. No violation.

## Survey

| Fault | Where | What happens |
|---|---|---|
| Late answer | `ask`, `src/emit/forme.ts` | The page takes the next message on the port as its answer, with nothing to tell two requests apart. After a time-out the next print can receive the last one's file. |
| Deep drawing | `Parser::value`, `forme/src/read.rs` | The limit is 128 levels of JSON. Each `<g>` is two levels. An `<svg>` with some 70 nested `<g>` prints under the TypeScript writer; forme says "the display list is not JSON". |
| Half an emoji | `impl Read for String`, `forme/src/read.rs`; `impl Read for Attribute`, `src/list.rs` | A lone surrogate is refused in the members read as plain strings, such as an image's `alt`, a link's `uri`, an `id` and a `path`, and anywhere in an attribute object. An image's `alt` is copied from the page as it stands. |
| Trap | `text.rs`, `fonts.rs`, `vectors.rs`, `facsimile.rs` in forme | Arrays are indexed on trust. The module aborts on a panic, so the author reads a trap and no cause. |
| Same file twice | `embedFacsimiles`, `src/images/facsimile.ts`; `write`, `forme/src/facsimile.rs` | Forms are grouped by address and named by the count of distinct hashes, so equal bytes under two addresses use one name twice. Printed with red, the same red under another name, then blue: the TypeScript writer shows red, blue, blue; forme shows red, red, red. |
| Lost annotations, shown layers | `loadFacsimiles`, `src/images/facsimile.ts` | Only contents and resources are copied. The preview draws the annotations, the print drops them. A layer switched off is printed. |
| Undecodable content | `write_xobject`, `forme/vendor/hayro-write/src/lib.rs` | `if let Ok(data) = stream.decoded()` skips the stream in silence. |
| Lost `/Ref`, `/AF` | `IGNORE_KEYS`, `forme/vendor/hayro-write/src/primitive.rs` | The list was written for the facsimile and is applied to the graft too. |
| One name twice in `/DR` | `forme/src/appended.rs` | Only fonts are renamed; every other category is written as it comes. |
| Shared parent field | `inspect` and `loadAppended`, `src/images/appended.ts` | Only end fields are compared. Two top-level fields of one name reach the file. |
| Validator missing | `forme/tests/appended.rs` | `if let Ok(o) = Command::new("qpdf")`, and the same for veraPDF, passes when the tool is not there. |

## The corpus, first

Specs 002, 003 and 004 all prove themselves on `npm run identity -- check`, and it is red today. Run on Caster 0.2.16 with the command line 0.1.19 and Cicero 0.1.17, 18 of 20 documents differ; the two that match are those the TypeScript writer refuses. `replay` is green. There are three causes.
- When the file began to end on a line feed (2026-11-20) the PDFs were written again, but not the hashes in `corpus.json` nor the sizes in the reports. Every recorded hash is that of the file without its last byte.
- The lists of `paper`, `cast-divided-row` and `roads` have moved since they were recorded under Cicero 0.1.11. In `cast-divided-row` the columns of page 3 now have the widths of page 2, as ruled on 2026-11-16. In `roads` an internal link is now a `Reference`, as ruled on 2026-11-17, and the text of page 2 stands some 4 pt higher. In `paper` the raised and lowered signs of a formula are smaller, 7.9 pt for 8.75, and its line stands 2 pt higher. The last two were not traced; whoever records them says why.
- `beltype print` can no longer equal the recorded file, because the `/ID` is a digest of the whole file, its dates included.

*Tried in a private copy:* recorded again, with `/ID` left out of that one comparison, `check` is green under both writers, `beltype print` equals the door, and the suites that read the lists pass. One forme test turns red, *a PDF 1.7 list writes a PDF 1.7 file*: it makes an older list out of `roads`, which now names a namespace. With the two members taken off it is green, and so is the rest of forme's suite.

## Design

**One answer per request.** `ask` opens a `MessageChannel`, sends one end in the request as `reply`, and listens on the other. `formeShared.ts` answers on `data.reply`. `ask` closes its end in `finally`, so a late answer has nowhere to arrive. No numbers to compare, and two pages sharing one port are safe as well. `FormeSharedRequest` and `FormeKeptRequest` gain `reply: MessagePort`. Both sides ship in one package.

**Depth.** The limit becomes 1 200 levels and its sentence *the display list nests deeper than 1200 levels; a drawing's groups stand too deep inside one another, and it must be flattened*. `list::parse` keeps "is not JSON" for text that is not JSON. Chromium 153 was asked: 700 nested `<g>` parse to a depth of 512. 512 groups need about 1 040 levels; a mask adds three and what it refers to.

The reader, the validator and the writer all recurse, so the limit needs stack. Measured in Node with drawings of nested groups, on the module built from forme `767f7b4` with the limit lifted:

| Stack in the module | Result |
|---|---|
| 1 MiB, today's | 280 groups written, 300 trap |
| 16 MiB | 512 and 1 000 groups written; at 2 000 the JavaScript engine's own stack ends |

About 3.7 kB a group, so 4 MiB holds more than 1 000: `scripts/bundle-forme.js` adds `-C link-arg=-zstack-size=4194304` to `RUSTFLAGS`, and forme's README recipe says so. 4 MiB itself was not built. The size of the module moved by under 1 kB. The native build needs 8 MiB for 512 groups in release, so `src/main.rs` and the test run the write on a thread of 64 MiB.

**Text.** `impl Read for String` turns `Value::Lone` into text with `String::from_utf16_lossy`, as `Utf16::lossy` does for the run's text. An object's key does the same, since a marker's `id` is a form's key. `str_of`, which reads the fixed words, stays strict. An attribute object has a reader of its own, `impl Read for Attribute`. There each entry of `Headers` is read the same way, so a cell still names its header by the `id` that header now has. Every other string in it is a fixed word, and half a pair there is still refused. Two form keys that differ only in such a half become one key; this is not guarded.

**Validators.** Added to `checkFonts` and `checkItems` in `src/displayList/validate.ts`, and to `check_fonts` and `check_items` in `forme/src/validate.rs`, the same words in both. `…` is the place as those checks already write it. Items inside groups, masks and forms are walked too, and the place is the page item they belong to.

| Case | Sentence, after `caster: ` |
|---|---|
| Segment arrays | `the text at … has segments of unequal or no length (F first glyphs, S starts, X positions, B spaces)` |
| Glyph arrays | `the text at … has I glyph ids, A advances and C clusters` |
| Segment order | `the text at … starts segment N at glyph G; the first starts at 0, none starts before the one before it, and none past its I glyphs` |
| No units per em | `the text at … is in the font KEY, whose instance holds no units per em` |
| Form not held | `the drawing at … names the form KEY, which resources.forms does not hold` |
| Form in itself | `the form KEY is drawn inside itself` |
| Nested raster | the existing sentence for a raster the resources do not hold |
| Facsimile | `the facsimile KEY (PATH) names no file` |

The form walk is one function with the chain of names it is inside. It must run before anything follows a form. All twenty committed lists were read against the array, units, form and raster rules, 486 text items: none fails.

**The facsimile's refusal lives in `loadFacsimiles`.** It runs before the list, for both writers, on a file already open. `setAside` takes the appended objects away first, so a form that prints with `data-print="append"` is not touched. forme gets no second check: its header already says such inspections are Caster's.
- *Annotations*: the page's `/Annots`. Passed over: `Popup`, one with the Hidden flag, and a `Link` with no appearance and a border of width 0, which paints nothing. Any other is refused: `caster: the facsimile at PATH names URL, whose page N carries an annotation (SUBTYPE) that a copied page cannot show; save it flattened`. A `Link` with no border entry has a border of 1 by the standard, so it is refused. The links passed over are counted, and `loadFacsimiles` adds one line to the report's `warnings` for each copied page that has any: `caster: the facsimile at PATH names URL, whose page N carries K links; they do not work on the copied page`.
- *Layers*: the catalog's `/OCProperties`. Refused when the default configuration has a base state other than on, a layer in `/OFF`, or automatic states in `/AS`, or when the file holds a membership dictionary (`OCMD`) with `/VE` or a policy of `AllOff` or `AnyOff`: `caster: the facsimile at PATH names URL, which carries layers that are not all shown (/OCProperties); save it flattened`. Layers that are all on print as today. The check reads the file and not the page, as the appended road's does.

**Same file twice.** The search for an equal hash looks through every group and not only the address's own, in both writers. Names stay the same in any document with no such pair, so its bytes do too.

**The graft.** In `write_dict_except`, under a graft, `/AF` is kept, and `/Ref` is kept unless the dictionary is a stream's, where it means something else. The facsimile still drops both. `NOTICE` says so. A `/Ref` may lead to an element the source's tree does not reach; it is then copied and hangs from nothing, as in the source.

**`/DR`.** A clashing name in any category takes the suffix fonts take, `_<n>`, tried until neither the host nor the source holds it. The `/DA` strings follow the fonts' renames only.

**Field names.** `inspect` returns every node's full name beside `fields`, which stays the end fields and the count the report gives. `loadAppended` compares all of them.

**The validators.** The two checks leave the graft's test for one of their own, marked `#[ignore = "needs qpdf and verapdf"]`, with `.expect` on each command naming the tool. Rust's test runner cannot skip a test while it runs, so the mark is what lets a daily run say it. A release runs `cargo test -- --include-ignored`, and forme's README says so.

## What may change in documents that print right today

- A facsimile page with visible links, a filled form or a comment is refused. It printed, without them.
- A facsimile page with links that paint nothing prints the same file, and the report gains a line.
- A facsimile file with one layer off is refused, even when the page shown does not use it.
- Two appended forms with a same-named parent and different end fields are refused.
- An appended document whose source holds `/Ref` or `/AF` prints other bytes. One with neither prints the same.
- Two appended documents that shared a name in `/DR` outside the fonts print other bytes.
- Nothing else. Every committed list, as recorded again first, prints the same bytes.

## Not checked

- veraPDF's verdict on a grafted `/Ref` and `/AF`. PDF/UA-2 asks an associated file for a `/Desc`; a source without one would now fail where the drop hid it.
- The deep drawing inside Chromium's worker. Its stack may differ from Node's.
- A page that meets a shared worker still running from the version before. That worker answers on the old port, so the print would end at the time-out until the worker is closed.
