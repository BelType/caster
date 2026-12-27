# Tasks 004: the display list as a contract, and forme

**Order in Caster:** 004 A to D, then 002, then 003 groups 1 and 2. In forme: 004 D, E and F, then 003 group 3. Then 004 G, which vendors the module once, then 003 group 4.

Each test is written first and run red. A, B, C and D can run at the same time: they share no file. E and F come after D, and can then run at the same time but for their lines in `NOTICE`. G is last.

**Before**
- [ ] The two records in `codeberg.org/BelType/decisions`: *a facsimile refuses what it cannot show*, *the number of the list moves at a breaking change*.
- [x] (`npm run identity -- check` and `-- replay` green; forme's half is forme's) The corpus, recorded again on main before any other change, in a commit of its own. *Today `npm run identity -- check` is red with nothing changed: 18 of the 20 documents differ.* First, in `cliVerdict` (`scripts/identity.ts`), leave the trailer's `/ID` out of the comparison. Then `npm run identity -- record --list-out`. In forme's `tests/corpus.rs`, the test of the PDF 1.7 list takes `namespace` and `refs` off the elements of `roads`, in both places where it makes that list an older one. The command prints through a built checkout of the command line, `../cli` or the one `BELTYPE_CLI` names. It is `npm run`, not `pnpm run`: pnpm hands the `--` on to the script, which then prints its usage and checks nothing. Proof: `check` and `replay` are green, `corpus.json` says `same` for `beltype print` on `paper` and `cast`, and forme's `cargo test` is green. The commit names what moved in `paper`, `cast-divided-row` and `roads`, and why.

**A. The late answer** (`src/emit/forme.ts`, `src/emit/formeShared.ts`)
- [x] `test/forme.test.ts`: a port whose first answer comes after the time-out, then a second write on the same port. *Today the second receives the first one's file.* The test moves the page's clock past the time-out. The wrapper around `postMessage` in the kept test passes its transfer list on. Test: `test/forme.test.ts`, *an answer that comes after its request timed out is dropped*.
- [x] `reply` in both requests, answered in the worker, closed in `ask`. Proof: the new test, and the two shared worker tests as they were. Test: the same, and the two shared worker tests.

**B. The facsimile, in Caster** (`src/images/facsimile.ts`, its call in `src/index.ts`)
- [x] `fixtures/facsimile/make-pdf.mjs` gains `stamped.pdf` (a stamp with an appearance), `linked.pdf` (two links with border 0), `bordered.pdf` (a link with no border entry), `hidden-layer.pdf` (a layer in `/OFF`), `layers-on.pdf`, and `red.pdf`, `blue.pdf`. Test: `test/facsimile.test.ts`, its fixtures.
- [x] A new `test/facsimile.test.ts`: `stamped`, `bordered` and `hidden-layer` refused, naming the element. *Today all three print.* `linked` and `layers-on` print, and the report of `linked` says that its page carries 2 links that do not work on the copy. *Today it says nothing.* `red.pdf`, the same bytes at a second address, and `blue.pdf`, under both writers: each figure draws its own page, and two names stand for two forms. *Today red, blue, blue and red, red, red.* The forme half stays red until the module is rebuilt in G. Test: its three cases; under `CASTER_WRITER=forme` *the same bytes at a second address* stays red (red, red, red) until G.
- [x] The guard and the count of links in `loadFacsimiles`; the hash looked up across groups in `embedFacsimiles`. Test: the same.

**C. The field names** (`src/images/appended.ts`)
- [x] `test/appended.test.ts`: two sources with a parent `form1` and different end fields, refused in the existing sentence. *Today they print.* The report's count of fields does not move. Test: `test/appended.test.ts`, *two sources with a parent of one full name and different end fields are refused*.
- [x] Every node's name out of `inspect`, compared in `loadAppended`. Test: the same.

**D. The list** (`src/displayList.ts`, `src/displayList/validate.ts`; `forme/src/read.rs`, `list.rs`, `validate.rs`). Not beside spec 003, which changes the same files. This goes first.
- [x] The rule for the number in the header of `src/displayList.ts`, cited from `forme/src/list.rs`. Test: none (prose); forme cites it in its own commit.
- [x] `test/displayList.test.ts`: the broken lists of the plan's table, each with its sentence. *Today `validateList` passes them.* Test: `test/displayList.test.ts`, *validateList refuses a list no writer could write*.
- [x] `forme/tests/corpus.rs`: the same lists, the same sentences. *Today forme panics.*
- [x] The checks, in both. Proof: both tests, and every committed list still passes. Test: the same, and `identity -- replay` (forme's half is forme's).
- [x] `forme/src/read.rs`: a lone surrogate in `alt`, in a link's address and in a form's key reads as U+FFFD; one in `kind` is refused. An attribute object with one in an entry of `Headers` reads, and the entry equals the `id` it names, read the same way; one in `Scope` is refused. *Today all are refused.* The comments that say only a text takes one, in `read.rs` and `list.rs`, are corrected.
- [x] `forme/tests/corpus.rs`: a list with 500 nested groups is written, on a thread of 64 MiB; one of 1 300 levels is refused as too deep. *Today both are "not JSON".* The reader's own unit test uses closed brackets: `"[".repeat(1200) + &"]".repeat(1200)` is read, and 1 300 opened and closed are refused with the "too deep" sentence. *Today both are refused, as "recursion limit exceeded".* The 130 unclosed brackets leave the list of bad texts: they fail at their end whatever the limit.
- [x] The limit, its sentence, the thread in `src/main.rs`.

**E. The facsimile, in forme** (`forme/src/facsimile.rs`, `forme/vendor/hayro-write/src/lib.rs`)
- [x] `forme/tests/corpus.rs`: two addresses with one blob, then a third file: names are distinct. A page whose content has a broken filter is refused. *Today one name serves two forms, and the page is blank.*
- [x] The search across groups; an error out of `write_xobject`. `NOTICE`.

**F. The appended document, in forme** (`forme/src/appended.rs`, `forme/vendor/hayro-write/src/primitive.rs`)
- [x] `fixtures/appended/make-form.mjs` writes a second file with an element that names another by `/Ref` and one with an `/AF`, its file described by `/Desc`. `form.pdf` does not move.
- [x] `forme/tests/appended.rs`: both keys are in the grafted file. Two sources with `/DR /Encoding /PDFDocEncoding`: each key once. *Today the first are gone and the second is there twice.* A facsimile still drops both keys.
- [x] The keys kept under a graft; the rename in every category; `NOTICE`.
- [x] The validators in a test of their own in `forme/tests/appended.rs`, and the release's command in forme's README. Proof, with no qpdf on the path: `cargo test --test appended` lists the test as ignored and says what it needs, and the same command with `-- --include-ignored` fails and names qpdf. The same with no veraPDF. *Today both pass.*

**G. Together, once** (after D, E, F and spec 003's forme work)
- [x] `-zstack-size=4194304` in `scripts/bundle-forme.js` and in forme's README recipe. The module rebuilt from a forme commit, for testing: the released one is bundled from forme's tag. Proof: the script prints the size under 1 750 000.
- [x] `test/forme.test.ts`: a page with an `<svg>` of 500 nested `<g>`, and one with half an emoji in an `alt`, print in the page's worker. *Today both are refused.*
- [x] `test/appended.test.ts`: the second form file, printed and read by veraPDF `ua2` and qpdf.
- [x] The gate. `npm run identity -- check` and `-- replay`: every committed list prints the same bytes, `roads` and `vector-roads` included. `check` names `fade`, which spec 003 wrote by hand, as left out.
- [x] `pnpm run check`, `pnpm test`, `cargo test -- --include-ignored`.
- [x] DESIGN.md: S113, the rule of the number; S80, S104 and S112 amended. CHANGELOG in both repositories; forme's README on what a graft keeps.
