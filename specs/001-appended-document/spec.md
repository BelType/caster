# Feature Specification: An appended document

**Feature Branch**: `001-appended-document`

**Created**: 2026-12-16

**Status**: Draft

**Input**: [caster#23](https://codeberg.org/BelType/caster/issues/23), "Append a tagged, fillable PDF after the body with its structure and fields, not as a Figure", ruled on 2026-12-16 in five records of `codeberg.org/BelType/decisions`: *an appended document is grafted by the writer from the list*, *an appended document is refused under an archival claim*, *a form is filled before the list*, *the values of a form come as XFDF*, *a field is live unless the document says otherwise*. The records hold the reasons; this spec holds what is built and how it is proved. Where the two differ, the records win and this spec is corrected.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — A filled form prints after the body (Priority: P1)

An author of a public-administration document places a form that is already filled, the F24 as `effeventiquattrer` fills it, at the end of the document. The preview shows it as a facsimile. The print ends with the form's own page: its content untouched, its fields live and showing their values, its structure tree under the document's, and the file still PDF/UA-2.

**Why this priority**: it is the use case that convened the issue, and it needs no filler: `effeventiquattrer` fills the F24 today. Stories 2 and 3 build on its graft.

**Independent Test**: print a page whose last element is `<object type="application/pdf" data="filled.pdf" data-print="append">` under `writer: 'forme'`, and read the file with veraPDF, qpdf and pdf-lib.

**Acceptance Scenarios**:

1. **Given** a document whose body takes 3 pages and ends with an appended one-page form, **When** it prints under `writer: 'forme'` and `standard: 'ua-2'`, **Then** the file has 4 pages, the 4th is the form's page with its content stream unchanged, veraPDF `ua2` reports 0 failed rules, and qpdf `--check` is clean.
2. **Given** the same print, **Then** the form's fields are in the file's `/AcroForm`, as many as the source has, each with the value and the appearance it had, and the form's elements sit under a `DocumentFragment` that is the last child of the root `Document`, with no `Figure` standing for the form.
3. **Given** the same document under `writer: 'pdf-lib'`, **When** it prints, **Then** the print is refused by name, the sentence naming the element and `writer: 'forme'`.
4. **Given** an appended object that shares a page with body content, or one followed by body content, **When** it prints, **Then** the print is refused by name, the sentence naming the element.
5. **Given** the same document twice, **When** it prints twice with the same `created`, **Then** the two files are the same bytes.

---

### User Story 2 — Caster fills the form from the document's values (Priority: P2)

The author names an XFDF file with `data-values` and overrides single values with `<param>`. The preview and the print show the same filled form. Specified in its own round, after story 1, from *a form is filled before the list* and *the values of a form come as XFDF*.

### User Story 3 — A field is locked or flattened where the document says so (Priority: P3)

`<param name="…" data-field="read-only">` or `"flatten"`. Specified in its own round, from *a field is live unless the document says otherwise*.

### Edge Cases

- **A source of several pages.** The preview shows one facsimile page and the print shows every source page; the report warns by name that the preview has fewer pages than the print. Cicero owes the rest.
- **Two appended documents.** Each is its own fragment, in document order; their field names must not clash with each other (FR-012).
- **A source with no structure tree, under `standard: 'none'`.** Grafted, warned by name, and its fragment has no kids (FR-010, as *PDF/UA-2 is a flag, not a given* turns a refusal into a warning).
- **A source with its own outline.** Nested under the appended document's one outline entry.
- **A source page with `/Rotate`.** Grafted as it is; the viewer rotates it. The facsimile's refusal of rotation does not apply.
- **The F24's signature fields.** Unsigned, they are carried as they are and stay signable. A signed source is refused in this round (FR-011); what happens to one is proposed and not ruled.
- **An appended object in the middle of the body.** Refused (FR-002). Insertion mid-body waits for the second round.

## Requirements *(mandatory)*

### Functional Requirements

**The markup and the walk (caster)**

- **FR-001**: The walk MUST recognise an appended document by its original, `<object type="application/pdf" data="…" data-print="append">` with a fallback `<img alt>`, and MUST NOT print it as a facsimile `Figure`. Under Cicero the presenter's copy, `<object is="beltype-facsimile">`, is paired with that original as a facsimile's is, and is never drawn.
- **FR-002**: Every page whose flow holds an appended object MUST hold nothing else that is content (margin furniture is an artifact and does not count), and every such page MUST come after the last page that holds body content. Otherwise the print is refused by name, the element named by its DOM path.
- **FR-003**: The pages that hold only appended objects MUST NOT be walked, measured or put in `list.pages`. The source's pages take their place after the last body page.
- **FR-004**: The appended object's `alt` MUST be present and non-empty under `ua-2` and `ua-1`; under `'none'` its absence warns. It titles the outline entry (FR-008).

**The source, inspected before the list (caster)**

- **FR-005**: The source MUST be fetched through the gateway, same-origin only, as a facsimile is, and opened with pdf-lib before the list is built.
- **FR-006**: Under every archival member of `standard`, a document with an appended object MUST be refused by name.
- **FR-007**: The source MUST be refused by name, each refusal naming the element, where it is: encrypted; not a PDF; using a font that is not embedded, in its pages' resources, their forms' resources, or its widgets' appearance streams; carrying document-level JavaScript (`/Names /JavaScript` or a JavaScript `/OpenAction`); carrying XFA; carrying optional content (`/OCProperties`); carrying a widget with no normal appearance; signed (a `/Sig` field with a `/V`). Under `ua-2` and `ua-1` it MUST also be refused where it has no `StructTreeRoot` or is not `/MarkInfo /Marked true`; under `'none'` those two warn.
- **FR-008**: The source MUST be refused by name where its `RoleMap`, `ClassMap`, `IDTree` or named destinations clash with the body's: the same key mapped to something else.
- **FR-009**: A field whose `/DA` names a font embedded as a subset MUST be warned by name.

**The display list**

- **FR-010**: The list MUST carry each source as `resources.appended[n] = { blob, url, pages }`, `blob` its key in `resources.blobs`, and one structure element `{ type: 'DocumentFragment', appended: n }` (`'Part'` in a list with `info.pdf: '1.7'`) per source. The fragment elements are the last children of the root `Document`, in document order, and have no children in the list; the writer grafts their kids. `info.pageCount` counts the body's pages and every source's.
- **FR-011**: `OutlineEntry.page` and `PageLabelRun.page` MAY name a page past `pages.length`, and are validated against `info.pageCount`.
- **FR-012**: Field names across the sources MUST NOT clash: the same fully qualified name in two sources refuses the print by name, naming both elements. A prefix (`data-field-prefix`) is proposed and not ruled, and is not built in this round.
- **FR-013**: The list stays version 8, amended without a new number, as *the PDF 1.7 family joins the list* (S111) amended it (Egildo's ruling of 2026-12-16): `resources.appended` and a structure element's `appended` are optional and absent from every list recorded before, so the corpus reads and writes as it did. The amendment is said in `displayList.ts`'s version history. A writer that predates it refuses a list that holds an appended document, since its reader denies a member it does not know.

**The outline, the labels and the report (caster)**

- **FR-014**: Each appended document MUST have one outline entry, level 1, titled with the fallback's `alt`, its element the fragment, its page the source's first page, its `topPt` that page's height. The source's own outline is nested under it by the writer.
- **FR-015**: A page label for the appended pages MUST come from the author, as every page label does: `--pdf-page-label` declared on the appended object, in the grammar of `emit/pageLabels.ts` (`decimal start 1 "Allegato 1, p. "`). With none declared, the body's numbering continues. Caster MUST NOT write a word the author did not.
- **FR-016**: The report MUST carry, per appended document, its URL, its page count, its field count, how many widgets had `/TU` copied into `/Contents`, and its warnings.

**The writers**

- **FR-017**: The TypeScript writer MUST refuse a list that holds an appended document, by name, naming `writer: 'forme'`.
- **FR-018**: forme MUST graft each source as *an appended document is grafted by the writer from the list* says, point 5: pages whole; the root element retyped `DocumentFragment` (`Part`) with the source's `/Lang`, or a new fragment wrapping several roots; the source's namespaces joined to the root's `/Namespaces`; the `ParentTree` flattened and moved past the body's keys, every `/StructParents` and `/StructParent` renumbered, form XObjects' included; `RoleMap`, `ClassMap`, `IDTree` and named destinations merged; the `/AcroForm` merged (`/Fields`, `/CO`, `/SigFlags`, form-wide `/DA` and `/Q` copied down, clashing `/DR` font names renamed in `/DR` and every `/DA`); `/TU` copied into `/Contents` where a widget has neither that nor a `Lbl`; the source's outline nested; its fonts untouched. It MUST drop the source's `/Metadata`, `/Info`, `/ViewerPreferences`, `/OpenAction`, `/OutputIntents` and `/PageLabels`.
- **FR-019**: forme MUST write the same file for the same list (*the same list prints the same bytes*, S102): the copy's object order is a function of the source's bytes alone.

### Key Entities

- **Appended document**: one source PDF and the element that names it; its pages, tree and fields travel into the file whole.
- **`resources.appended` entry**: the source's blob key, its URL as the document named it, its page count.
- **Fragment element**: the structure element that stands for one appended document in the list's tree, `DocumentFragment` in a PDF 2.0 file and `Part` in a PDF 1.7 one, whose kids the writer grafts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On the synthetic fixture and on the F24, veraPDF `ua2` reports 0 failed rules and qpdf `--check` reports no error.
- **SC-002**: On the F24, the file's `/AcroForm` has 279 fields, and pdf-lib reads every one with the value the source has.
- **SC-003**: Each refusal of FR-002, FR-006, FR-007, FR-008, FR-012 and FR-017 is seen red with only that refusal removed, its sentence pinned.
- **SC-004**: `npm run identity -- replay` and the `displayList` and `determinism` suites pass on the committed corpus unchanged: no list without an appended document writes a different byte.
- **SC-005**: Two prints of one document with one `created` are the same bytes.

## Assumptions

- **The fixture.** A synthetic form, generated by a script in this repository and committed with it, stands for the F24 in `npm test`: a tagged page with a few text fields, one comb field, one checkbox and one unsigned signature field. The real F24 belongs to `effeventiquattrer`, a private repository with no licence, and runs as a local acceptance test that reads its path from `CASTER_F24` and is skipped where that is unset. Egildo has not ruled on publishing it; this is the default until he does.
- **Cicero.** Its presenter already shows `<object type="application/pdf">` as a facsimile, and is assumed to show the appended object so with `data-print` present. Not checked.
- **forme's `hayro-write`.** Its one reference map is assumed extensible to annotations, the structure tree and `/AcroForm` within forme's vendored copy. Not checked.
- **PDF 1.7.** That veraPDF accepts a source's elements under a `Part` in a 1.7 file is not checked; the spike printed 2.0 only. Story 1 is proved under `ua-2`; `ua-1` is tested and its verdict reported.
- **Out of this round**: filling (story 2), field modes (story 3), a signed source, field-name prefixes, and every item the records list for the second round.
