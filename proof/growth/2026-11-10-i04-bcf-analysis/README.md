# I-04 BCF issue exchange: analysis (proof only)

Row: I-04 "Viewpoint, object references and discussion survive a second application." (partial, stays partial; moved to POST-V1-BACKLOG by the v1 scope freeze). Written 2026-11-10 by wk-r14 on `feature/proof-i04-1110`, from integration tip `ddad18713`, merged with `c684ba814`. Analysis first, proof only: NO source file, test, register row or manifest was edited. The expected-red runs changed one served module in flight through a browser route; nothing on disk.

## 1. The cited journey, run unchanged on the tip

`cited/cwd-1030` holds byte-identical copies (checked with `cmp`) of `browser/i04-bcf.mjs` and `verify/read_bcf.py` from `proof/growth/2026-10-30-exchange-i04-bcf`, in a folder tree that makes the harness's own `process.cwd()` paths land inside this package, so the old package was not touched (the harness writes to a hard-coded `proof/growth/2026-10-30-exchange-i04-bcf` under the current directory).

| Cited harness | On the tip, unchanged | What drifted |
|---|---|---|
| `i04-bcf.mjs` (create a topic, reload, export, re-import the same GUID; BCF 3.0 refused with the store byte-identical) | PASS: 3 green journeys and 3 expected-red journeys at desktop, tablet and phone; the Python reader `read_bcf.py` PASS on all three archives; the multi-view frames show the workspace gate (read-only), as its own README says | nothing |

`tests/moved-words.mjs`: 14 of 15 UI strings the harness waits for are in the source; the one not found, "Imported 1 BCF topic", is built from a template (`Imported ${n} BCF topic${s}` in `BcfIssuesPanel.tsx`). `tests/renamed-words-search.txt` searches the harness and the reader for the words the chief listed (CSV headers, "Choose", "preview", placedLabel, "unlisted", strip and palette words, "Commands", "Ctrl+K"): "header" matches BCF's own `Header/File` element and "Choose" matches Playwright's `fileChooser`; no renamed UI word is used. Unit suites `bcfExchange.test.ts` and `adversarialCancelFiles.test.ts`: 15 tests, 15 pass (`drift/unit-bcf.log`).

## 2. What the cited proof asserted, and what it could not see

It read the exported archives with a standard-library reader and checked the topic, the comment, 22-character ids and the camera values "by hand": X 4.5, Y 3.0, Z 12.6. It never put the BCF next to the IFC the same app exports, and it never imported a file that another application wrote. Those are the two halves of "survive a second application", and this package does both: the other file for the identity, and independently authored packages for the import.

## 3. The new readers, fixtures and journey

- `verify/read_bcf_deep.py`: Python standard library only (zipfile, ElementTree, hashlib): every entry with its SHA-256, header, topic fields, comments, viewpoints, cameras, selected components. `verify/read-ifc-deep.mjs`: the web-ifc deep reader from the I-03 package (meshed boxes, attributes, relationships, GlobalIds).
- `fixture/make_second_app_bcf.py`: writes the packages the way another program does (hand-written XML, standard library, nothing of X-Ray's writer): a full package (every optional topic field, two viewpoints, one with a perspective camera, coloring, visibility exceptions, a line, a clipping plane and a PNG snapshot; two comments; components with IfcGuid, OriginatingSystem and AuthoringToolId, one of them unknown to the design) in two forms, with and without the XML namespace declarations, plus four defective-looking variants. The XSD files are not in the repository and no network was used: THE FILES WERE NOT VALIDATED against the BCF 2.1 schema, and which elements are optional is as I know the schema.
- `browser-new/i04-bcf-deep-journey.mjs` (real clicks, the demonstration design): S1 five parts ticked and a topic and a comment created; S2 Export BCF and Export IFC of the same design; S3 cross-format identity and the camera in the IFC's coordinate system; S4 six imports through the real file chooser (the page is reloaded before each so an earlier refusal cannot be mistaken for the next), then a re-export, then a comment added in the app and a third export.

Results at desktop 1280x800 and tablet 834x1112: 18 of 21 checks each; the same 3 fail at both, and they are FINDINGS, not harness faults (section 4); everything else passes, 0 console errors. Phone 390x844 (a plain-viewport look, the same stages as observations): 29 readings, the same 3 noted. After merging the newest tip the journey was run again at desktop and tablet (tag `green-merged`): the same 36 of 42.

What passes: the BCF header names the project by the GlobalId the IFC gives it; each of the five selected components (storey, Wall 3, D01, slab, roof) is, by IfcGuid, the same element web-ifc reads from the IFC export by design id or storey name; the archive is version 2.1 with one topic, one viewpoint and five components; the camera looks straight down, north up, above the model top. The full second-application package (without namespace declarations) is accepted ("Imported 1 BCF topic: 1 new, 0 matched by GUID"); its card lists Wall 3 and D01 as "linked to this design" and the unknown part as "Unmatched IFC component ... not present in this design"; the NEXT EXPORT returns its markup, both viewpoint files (perspective with coloring, exceptions, a line and a clipping plane; orthogonal) and the PNG snapshot byte for byte (identical SHA-256); a comment typed in the app is added beside the two original comments (unchanged in guid, text, date, author and viewpoint link) and priority, index, labels, modified date and author, due date, assignee, reference link and description all stay.

## 4. Findings (each on the tip, none fixed)

1. THE BCF CAMERA IS IN THE DESIGN'S FRAME, THE IFC FILE IS IN THE MIRRORED ONE. `buildViewpointXml` puts the camera at the design plan centre (4.5, 3.0 m) but the IFC export negates plan y (the I-03 reading showed it: file y = -design y). In the IFC file of the same design the walls and slab span y -6.08 to 0.08 m, centre (4.5, -3.0): the camera is 6.00 m from the model centre. A square of side ViewToWorldScale (9.9 m, the most generous reading of the scale) centred on the camera spans y -1.95 to 7.95 m, so most of the model is outside the view. A second application that opens this IFC and applies this viewpoint would look at the wrong place: not run, no second application was available, but the arithmetic is on files the app exported. The panel's own report says the viewpoint is "a plan-view camera over the design": true in the design's frame, not in the IFC's. The unit test checks only X and the scale; the cited reader hand-checks Y = 3.0, so a fix contradicts it (break R4 shows both: the two failing checks turn green and the Y = 3.0 check turns red). Cost of a fix: `bcfExchange.ts` is named only by the unticked I-14.
2. A PACKAGE WITH XML NAMESPACE DECLARATIONS IS REFUSED, WITH THE WRONG MESSAGE. `xmlns:xsi` and `xmlns:xsd` on the root element are what .NET XML serializers write (I believe the buildingSMART sample files are the same; I had no sample to check), and the importer refuses the whole package with "BCF XML attribute is missing an equals sign." The code does mean to refuse namespaces ("Namespaced BCF XML is not supported by this exchange path"), but its attribute-name pattern has no colon, so that line is never reached and the parser stops at the colon. The store stays byte-identical. Break R8 (the attribute pattern allowing xmlns: names, served in flight) turns the refusal into "Imported 1 BCF topic: 1 new, 0 matched by GUID"; what the stored topic then looks like after a re-export was not run (the journey restores the store).
3. THREE KINDS OF TOPIC THAT I BELIEVE THE 2.1 SCHEMA ALLOWS ARE REFUSED, each in words and with the saved store byte for byte unchanged, and a package with one such topic is refused as a whole (the good topic in it is not imported): a topic with no viewpoint ("BCF topic <guid> has no viewpoint; nothing was imported."), a topic with no Description ("BCF topic description is missing from BCF markup."), and a selected component named only by an AuthoringToolId ("BCF selected component GlobalId must be a 22-character IFC GlobalId."). Breaks R5, R6 and R7 (one string each, served in flight) make each of them accepted: the app answers "Imported 1 BCF topic: 1 new, 0 matched by GUID" (R5's two-topic package: "Imported 2 BCF topics"). What such a topic does on a later export or in a comment was not run, because the journey puts the saved store back after an accepted variant.
4. A comment typed in X-Ray is attached to the topic's LAST viewpoint (here the orthogonal plan view), without asking; the two imported comments keep their own links.
5. The BCF header names its IFC "Courtyard-studio-demonstration.ifc" (isExternal true) while the IFC downloaded from the same screen is "architect-design.ifc".
6. The BCF panel shows every referenced part with its IFC GlobalId (captures opened). This corrects one sentence of the I-03 package, which says no GlobalId is shown in the app (the I-03 README says "not searched exhaustively"); the chief may want that clause adjusted.
7. At 390 px a long author name wraps mid-word ("reviewer.one@example.invali" / "d", phone capture opened).

## 5. Expected-red: eight one-string breaks of the served `bcfExchange.ts` (`browser-new/run-breaks.mjs`, `breaks-result.txt`)

`predictions-breaks.json` (committed first, `94d8ebbed`) lists for each break ALL checks predicted red, including the three baseline findings. All 16 runs (8 breaks x 2 sizes) matched exactly, including R5 and R6 which I had flagged as uncertain. The changed module was served in every run.

| Break | Predicted and found red (each size) |
|---|---|
| R1 a wall's component id made wrong | 6: the 3 baseline, both S3 identity checks, the S4 "Wall 3 recognised on import" check |
| R2 the header's project id wrong | 4: the 3 baseline and the S3 project check |
| R3 the viewpoint written with an empty selection | 6: the 3 baseline, S2 archive, both S3 identity checks (a weakness: the S4 "first topic keeps its five ids" check compares two empty lists and stays green) |
| R4 camera y negated (FIX PREVIEW) | 2: the S4 namespace check and the Y = 3.0 hand-check; the two camera findings turn green |
| R5 text-only topic accepted (preview) | 5: the 3 baseline and the two S4 refusal checks that involve a text-only topic |
| R6 description optional (preview) | 4: the 3 baseline and the no-description refusal |
| R7 component without IfcGuid skipped (preview) | 4: the 3 baseline and the no-IfcGuid refusal |
| R8 namespace declarations allowed (FIX PREVIEW) | 2: only the two camera findings remain |

One capture per size per red run (`S4-second-application-topic-imported`).

Every non-duplicate capture is also filed in the screenshot library `C:/Users/danie/Pictures/xray/xray/I/I-04/2026-11-10/` with `shot-filer.mjs` (labels bcf-deep, bcf-merged, cited-1030, break-R1 to break-R8).

## 6. Who lists which file (`node scripts/who-lists.mjs`)

`bcfExchange.ts`: only the unticked I-14. `BcfIssuesPanel.tsx`: unticked B-12, B-13, I-13, I-14. `bcfExchange.test.ts`: no row. So the three fixes above expire no ticked row. `ArchitectWorkspace.tsx` (the BCF tab sits in it): ticked C-03, C-04, C-05, C-06, C-07, C-09, C-14, I-10, R-03, T-07, T-12 (do not edit without a re-proof plan).

## 7. What was opened and what was relied on

Opened and read (image): desktop S4 (the imported second-application topic with its three parts and two comments), tablet S1 (the five referenced parts with their GlobalIds), phone S4 (also the mid-word wrap). Not opened: the other captures of the green runs, the 15 other break captures, the cited harness's own captures (its README says it opened all nine). The identity, camera and byte claims come from the archives and files the runs keep (`runs/green/*.bcf`, `*.ifc`, `*-second-app/`), read by independent readers, not from pixels. The multi-view frame was not used (it only shows the read-only gate; taking over would write); phone is a plain 390x844 viewport.

## 8. Owner questions

- Should the BCF viewpoint be written in the IFC file's coordinate frame (camera y negated)? It is a small change with no row to re-prove, but it contradicts the 2026-10-30 reader's hand-checked Y = 3.0.
- Should packages with XML namespace declarations be accepted (they are what other applications write), and the refusal message say what it means? Today none of them can be imported.
- Should topics with no viewpoint, no description, or a component without an IfcGuid be accepted (the schema, as I know it, allows them), or stay refused and be named in the panel's "does not carry" text?
- Is a real second BCF application available to open the exported archive and apply its viewpoint to the exported IFC? That is the row's own remaining boundary; installing one is for you to approve.

## 9. Limits

Synthetic demonstration; hand-written fixtures NOT validated against the BCF 2.1 schema (no XSD offline), so "valid" here means "as I know the schema"; the camera finding rests on arithmetic over two files the app exported, not on a viewer; no second BCF application was run; headless Chromium at two sizes plus a plain phone look; Jev review is pending and nothing here claims approval; no production, native or hardware claim.

Pin: Code commit `68f8cc568e5a6ebbfc1f21623f0ea1af0bb89228`. Code: `src/studio/architect/ifc.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/bcfExchange.ts`; `src/studio/architect/bcfExchange.test.ts`; `src/studio/architect/BcfIssuesPanel.tsx`; `src/studio/architect/bcfIssuesPanel.css`. Re-proof: `proof/growth/2026-11-10-i04-bcf-analysis/README.md`.
