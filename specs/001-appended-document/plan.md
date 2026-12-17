# Implementation Plan: An appended document, story 1

**Branch**: `001-appended-document` | **Date**: 2026-12-16 | **Spec**: [spec.md](spec.md)

## Summary

Story 1: a filled form, named by `<object type="application/pdf" data-print="append">`, prints after the body with its pages, tree and live fields. Caster sets the form's presented pages aside before anything measures them, inspects the source and refuses by name before the list, and puts the source in the list as a blob, a `resources.appended` entry and a fragment element. forme grafts it. The TypeScript writer refuses. The list stays version 8, amended.

One plan file stands for spec-kit's `research.md`, `data-model.md`, `quickstart.md` and `contracts/`: the contract is the list amendment below, and it is short enough to live here.

## Technical Context

**Language/Version**: TypeScript (strict, `erasableSyntaxOnly`, run by Node) in caster; Rust in forme, built to WebAssembly and vendored into caster.

**Primary Dependencies**: pdf-lib 1.17.1 in caster, which already opens a facsimile's source; forme's vendored `hayro-syntax` 0.7.2 and `hayro-write` 0.7.0, and `pdf-writer` 0.15.0.

**Testing**: `node:test` in Chromium through `test/launch.ts`, with veraPDF and qpdf skipped by name where absent, as `test/pdfua.test.ts` does; `cargo test` in forme over caster's `fixtures/lists/`.

**Constraints**: no list without an appended document writes a different byte (SC-004); forme's module and glue stay within 1 600 000 bytes, about 69 kB of headroom as measured on 2026-11-16; same list, same bytes.

**Scale/Scope**: one or a few sources per document, each a few pages; the F24 is one page, 279 widgets, 374 kB.

## Constitution Check

- **The port is mechanical**: not a port; no file is renamed, merged or split. Pass.
- **A behaviour question the checker raises is recorded, not fixed**: holds as written. Pass.
- **TypeScript strict, run by Node; `node:test`, no framework, no network**: the fixtures are generated and committed; the F24 is read from a local path. Pass.
- **TSDoc carries the prose**: each new member documented where it is declared. Pass.
- **The `.js` the package ships is what the page loads**: forme's module is rebuilt and vendored by `scripts/bundle-forme.js`. Pass.

No violation, so no complexity table.

## The contract: display list version 8, amended

In `src/displayList.ts`, beside the S111 amendment in the header's version history:

```ts
export type Resources = {
  // … as now …
  /** The documents grafted after the last page, in document order: each source's PDF as a key into `blobs`. Absent where there is none. Version 8, amended 2026-12-16, optional. */
  appended?: AppendedSource[];
};

export type AppendedSource = {
  /** Key into `blobs`: the source PDF as fetched (filled, in story 2, before the list). */
  blob: string;
  /** The URL the document named, for a refusal's sentence. */
  url: string;
  /** The source's page count; its pages follow the body's and every earlier source's. */
  pages: number;
};

export type StructElement = {
  // … as now …
  /** Where this element stands for a source in `resources.appended`, by index: its type is `DocumentFragment` (`Part` in a 1.7 list), it has no children in the list, and the writer grafts the source's tree as its kids. Version 8, amended 2026-12-16, optional. */
  appended?: number;
};
```

forme's `src/list.rs` and `src/read.rs` take the same two members, optional, with the serde names `appended`.

**What both validators hold** (`src/displayList/validate.ts`, forme's `src/validate.rs`, in the same sentences, character for character): every `resources.appended[n].blob` names a blob; every entry is named by exactly one element's `appended`, and every `appended` names an entry; such an element is `DocumentFragment`, or `Part` with `info.pdf`, has no children, and is a child of element 0, after every child that is not one, in the entries' order; `info.pageCount` is `pages.length` plus every entry's `pages`; an outline entry's and a page-label run's `page` is below `info.pageCount`; no appended document under an archival claim. The TypeScript writer refuses a list that has `resources.appended` (FR-017) after validation, before writing.

## Where each requirement lands

### Caster

| File | Change | FR |
| :--- | :--- | :--- |
| `src/images/appended.ts`, new | `appendedOf(element)`: the original by `type` and `data-print="append"`, or a facsimile copy whose twin is one. `setAside(strip)`: finds the first page from which every page's flow holds only appended objects (no text, no other picture), refuses by name an appended object met before it or beside content, and returns the strip cut to the body (`pages`, `pageElements`, `pageOfNode`, `continuations`, `backgrounds`, intervals past the cut dropped) and the originals in order, each with its URL, `alt`, DOM path and `--pdf-page-label`. `loadAppended(aside, gateway, options)`: fetches through the gateway, opens with pdf-lib, and returns per source its bytes, page count, field names, `RoleMap`, `IDTree` keys and warnings, or refuses by name. The font walk is the facsimile's (`images/facsimile.ts`) extended to widgets' `/AP` streams | 001–009, 012 |
| `src/index.ts` | `setAside` right after `adaptStrip`, before `assertNothingBeside`; a document with no body page left is refused by name; `loadAppended` beside `loadFacsimiles`; the page-label strings extended past the body with each source's declaration on its first page; the loaded sources handed to the builder | 002, 003, 005, 015 |
| `src/walk/structure.ts` | `facsimileOf` returns `null` for an appended object, so a walk that meets one, which `setAside` should have made impossible, cannot draw it as a `Figure` | 001 |
| `src/displayList/build.ts` | after `resolveStructure`, whose pruning would drop an element with no content: one fragment element per source appended to `elements` and to element 0's `children`; `resources.appended`; `resources.blobs` keyed by SHA-256 as every blob is; one outline entry per source after the headings; `info.pageCount` the sum; the `RoleMap` and `IDTree` clash checks against the resolved tree | 008, 010, 011, 014 |
| `src/displayList.ts`, `src/displayList/validate.ts` | the amendment and its validation, above | 010, 011, 013 |
| `src/emit/structureEmit.ts` | the TypeScript writer's refusal | 017 |
| `src/report.ts` | `appended`: per source its URL, pages, field count, `/TU` repairs (counted by caster from the source, since forme makes them) and warnings | 016 |
| `src/options.ts` | the archival refusal sits with the other `standard` rules | 006 |
| `vendor/forme*`, `scripts/bundle-forme.js` | the rebuilt module, by the existing recipe | 018 |

### forme

| File | Change | FR |
| :--- | :--- | :--- |
| `vendor/hayro-write/src/lib.rs`, `src/primitive.rs` | a public `graft` beside `extract`: one `ExtractionContext` per source, with a preset reference map (the source's `StructTreeRoot` mapped to the host's `Document`, as the spike's `traversedObjects.set`), pages copied whole as page objects with `/Parent` the host's page tree and `/Annots` kept, `/StructParent` and `/StructParents` shifted by an offset rather than dropped (the `IGNORE_KEYS` entries made conditional), streams copied raw under their own filters, never decoded, and extra roots copied through the same map (the root element, the `ParentTree`'s values, `/AcroForm`, the outline). `NOTICE` says what changed | 018, 019 |
| `src/appended.rs`, new | per source: open with `hayro-syntax`, refuse an encrypted file as `facsimile.rs` does; the offset is the body's `ParentTreeNextKey` (`pages.len()` plus the link annotations, both read off the list) plus every earlier source's; call `graft`; retype the root element `DocumentFragment` in the 2.0 namespace (`Part` with no `/NS` in 1.7) with the source's `/Lang`, or wrap several roots; flatten a `ParentTree` with `/Kids`; merge `RoleMap`, `ClassMap`, `IDTree`, `/Dests` and `/Namespaces`; merge `/AcroForm` (`/Fields`, `/CO`, `/SigFlags`, `/DA` and `/Q` copied down, `/DR` names renamed in `/DR` and every `/DA`); copy `/TU` into `/Contents`; return the page refs, the fragment's ref, the `ParentTree` entries, the outline to nest and the form | 018, 019 |
| `src/lib.rs` | `appended::write` after the body's pages are allocated and before `tree::write`; the page tree's `/Kids` and `/Count` with the grafted pages; the catalog's `/AcroForm` and `/Names /Dests` | 018 |
| `src/tree.rs` | the fragment element written with the graft's kids and `/P` the root; the `ParentTree`'s extra entries and `ParentTreeNextKey`; an outline entry naming a grafted page or fragment, and the source's outline nested under it | 014, 018 |
| `src/list.rs`, `src/read.rs`, `src/validate.rs` | the amendment and its validation | 010, 011, 013 |

### Cicero

Nothing in this round. The presenter is assumed to show the appended object as a facsimile; the first test through Cicero checks it, and a finding becomes a Cicero issue, not a change here.

## Fixtures

- **`fixtures/appended/make-form.mjs`**, beside `fixtures/facsimile/make-pdf.mjs` and in its manner: pdf-lib writes `form.pdf`, a tagged page (`Document` over an `H1`, a `P` and three `Form` elements with `/OBJR`s, a flat `ParentTree`, `/Lang`, `/Marked true`) with two text fields, one of them comb, one checkbox and one unsigned signature field, every value font embedded whole; and one variant per refusal: no structure tree, not marked, an unembedded font in a widget's appearance, document JavaScript, XFA, optional content, a signed signature field, a widget with no appearance, a `RoleMap` mapping `Em` elsewhere, a field name `form.pdf` also has. Encryption reuses `fixtures/facsimile/encrypted.pdf`.
- **`fixtures/lists/appended.json`** and its blobs, recorded from a test page with one body page and `form.pdf` appended, the list forme's tests read.
- **The F24**: `CASTER_F24`, the path to a filled F24, read by one local acceptance; skipped by name where unset.

## Tests, in the order they go green

1. `test/appended.test.ts`, caster, no writer: `setAside` on host strips (S62), each misplacement refused by name, the cut strip's pages, intervals and backgrounds; each source refusal seen red with only it removed (SC-003); the archival refusal; the list's members and validation, each validation rule seen red.
2. The TypeScript writer's refusal (FR-017).
3. forme, `tests/appended.rs`: `fixtures/lists/appended.json` written; the file's pages, `/Kids`, `/Count`; the fragment under `Document`, last; every `/StructParent` resolving through the `ParentTree` to the widget's `Form` element; the fields, with values; `/TU` in `/Contents`; the same list written twice, the same bytes (FR-019); qpdf `--check` and veraPDF `ua2` where on the path.
4. `test/appended.test.ts`, end to end under `writer: 'forme'` in Chromium: SC-001, SC-002 (on `form.pdf`; on the F24 under `CASTER_F24`), SC-005; the outline entry and the author's page label; the 1.7 road under `ua-1`, its veraPDF verdict reported, not asserted (the spec's assumption).
5. `npm run identity -- replay`, `displayList` and `determinism` unchanged (SC-004); `npm run identity -- compare` taught that the oracle refuses `appended.json` by name, so the comparison expects the refusal.

## Order of work

1. **The contract**, both repos: types, readers, validators, the TypeScript writer's refusal. Green: tests 1's validation part and 2; the corpus replays.
2. **Caster's walk side**: `setAside`, `loadAppended`, the builder. Green: test 1 whole; `appended.json` recorded.
3. **forme's graft**: `hayro-write`'s `graft`, `appended.rs`, `lib.rs`, `tree.rs`. Green: test 3; the module rebuilt within budget and vendored.
4. **End to end**: test 4 and 5; the F24 locally.
5. **The record**: a DESIGN.md section for what was built and measured, CHANGELOGs in both repos, README usage; the records' status lines gain `Executed` where whole.

## Risks, named

- **`hayro-write` grows further from upstream.** The graft is a second entry beside `extract`, sharing its context; `NOTICE` lists every change.
- **The module's budget.** About 69 kB of headroom; the graft is measured when built, and exceeding the budget is laid before Egildo, not raised quietly. Measured 2026-12-16: 1 687 882 bytes, 87 882 over; laid before Egildo, who raised the budget to 1 750 000 the same day (*the Rust writer is built for speed*, amended).
- **A source stream under a filter forme cannot decode.** Copied raw, a stream is never decoded, so only what the graft must read (the `ParentTree`, the tree's dictionaries, `/AcroForm`) has to be readable; an object stream (`/ObjStm`) under such a filter is refused by name.
- **Cicero's presenter and `data-print`.** Assumed, checked by test 4's run through Cicero.
