# R-11 Design options and comparisons, R-12 Federated model coordination: analysis first, then proof only (wk-r11, 2026-11-06)

Acceptance (register):
- R-11: "Alternative model changes are inspectable against baseline."
- R-12: "Different origins, versions and disciplines align explicitly."

Both rows are partial in the register. No application source is changed or kept by this package (`git diff -- src` is empty before and after every run; the
only source edits are the temporary one-line breaks of the expected-red runs, restored byte for byte, see "Expected-red runs"). Nothing here edits the register.

## Decision, written before anything was built

I asked each acceptance sentence on its own, not the old Remaining clause.

### R-11: MET on this device (the whole sentence), with named limits

Read from the code first (`src/studio/modelComparison.ts`, `src/studio/ModelReviewControls.tsx`, `src/studio/modelReviewConcurrency.ts`):
- An "option" is a saved revision: per object its stable id, label and a signature of label, category, material, evidence, note, vertices and indices. Any number up
  to 20 can be saved per project and model; "Compare with current" takes ANY saved revision as the baseline, so A, B and C can each be compared with A and with each other
  (one of them being the model on screen). "Highlight in model" works for added and changed objects; removed objects are listed (they are not in the model to highlight).
- Reload: the list is read from `localStorage` (`xray:model-revisions:v1:<project>:<scene>`) on every mount.
- Backup: by reading `projectBackup.ts` the package records are `modelViews`, `modelIssues` and `modelFederation`; there is no revisions record. So the saved options
  would NOT travel in a project backup. I measured that rather than trust the reading (below): they do not.
- Both sizes: the existing package already showed one option at both sizes.

So the mechanism for two or more options compared against the baseline and against each other exists and what was missing was proof beyond one option. The sentence says
nothing about moving a project to another device, so I treat the backup gap as a measured boundary the chief can weigh, not as an unmet sentence. If the chief reads
"design options" as needing to survive a backup, R-11 is NOT met and the fix is a feature (see "What a backup of the options would need").

### R-12: MET (the whole sentence) for a pair of models, with named limits

Read from the code (`src/studio/modelFederation.ts`, `src/studio/ModelFederationControls.tsx`, `src/studio/federatedScene.ts`, `src/studio/projectBackupStorage.ts`): each model
has a typed version, a typed discipline, a typed origin (metres) and a typed rotation about X, Y and Z; the model's identity (SHA-256 of the scene it draws) is stated beside
them; the alignment is calculated and stated (versions, disciplines, revisions, origins, rotations, origin delta, extents, overlap or gap); a point typed in a model's own
coordinates is placed and drawn; the alignment is saved per project with identity, version, discipline, origin and rotation, is flagged out of date when a model changed, and
travels in the project backup. Origin, version and discipline are all explicit in the UI and all persisted. The Remaining items (no IFC, typed origins and not a georeference,
bounding-box overlap and no clash check, nearest-vertex point check, only a synthetic GLB) are about other formats and other features; none of them makes an origin, version or
discipline less explicit. Two limits the register does not name are in "Observations": exactly two models, and the stated extents are of the transformed bounds box.

## What I ran

- Code: `77b3fc60c9f74c78c5f3a0f485b78d9f93e7227e` (integration tip), branch `feature/proof-r11-r12-1106`, clone `C:/repos/xray-engine-w-plan`, clean tracked tree. Every evidence
  JSON records `source.commit` = that sha; the green ones have empty `source.srcChanges`, the red ones record the one-line break in `source.srcDiff`.
- Server: this clone's own vite dev server on `127.0.0.1:8124`: vite node pid 77940 (created 2026-11-06 10:41:36.685), its cmd.exe 70184 (10:41:36.654), launcher node 55900
  (10:41:36.213). Headless Playwright Chromium, a fresh context per size, real clicks, real typing into every field, pointer clicks on the plan, a real download and file chooser;
  desktop 1280x800 and tablet 834x1112 only.
- Board: claim `wk-r11` on the proof folders plus six source files that the expected-red runs break and restore; released at the end.
- Unit suites the rows name, run directly: `node --experimental-strip-types --test src/studio/glbFederation.test.ts src/studio/modelComparison.test.ts src/studio/modelFederation.test.ts src/studio/modelReviewConcurrency.test.ts`: 43 tests, 43 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 24 of 24 verified rows current, 71 of 71 ticked rows current, 0 expired (no source changed).

### Baseline: the newest harnesses, unchanged, at the tip (`proof/growth/2026-11-06-r11-r12-baseline/`)

Copied with `cmp` identical to the originals. SHA-256: `r11-design-option-button.mjs` 9ff3eb6d5d6f2e8ddddf91903899137ecf38bc2af650eb9be932847b58180b33, `button-lib.mjs`
7ccac80f44b4a8a6eda1d6911fae171e88841807a803e697d06c15e46420c920, `r12-federation.mjs` 7fc2ec3dbc89347b66dd5db7136eb10d2314a167fa4ed1528886a93dd347fc09, `r12-backup.mjs`
586147be39ac6d6496ec67cea7fc36dbcbb725407790146dc6a996fc1cf71fdc.

| Harness | desktop 1280x800 | tablet 834x1112 |
|---|---|---|
| R-11 `r11-design-option-button.mjs` (one option A to B) | PASS, 3 checks | PASS, 3 checks |
| R-12 `r12-federation.mjs`, attempt 1 | PASS, 10 checks | FAIL (see below) |
| R-12 `r12-federation.mjs`, attempt 2 (same file) | PASS, 10 checks | PASS, 10 checks |
| R-12 `r12-backup.mjs` | PASS, 7 checks | PASS, 7 checks |

Attempt 1 of `r12-federation.mjs` failed at tablet with "model B's identity is the SHA-256 of the Caroline scene file ... actual ''". It is the harness's own race: it waits until two
identities are 64-hex, which the previously loaded model B already satisfies, then reads them again after the switch to Caroline has started (identity is empty while the model loads).
`r12-backup.mjs` already carries the fix (it waits for Caroline's own hash). Evidence of the failed attempt is kept (`browser/r12-green-attempt1-FAIL-tablet-identity-race.json`,
`runs-r12-federation-attempt1-FAIL/`); the second run of the unchanged file passed. Not a product defect.

## The new harnesses (`browser/`)

All checks are soft (the journey carries on after one fails) and each reads stored state or page text, never only a screenshot. Each size is a fresh browser profile.

### R-11: `r11-options.mjs`, three options on one design (14 checks per size)

Options, all made with Design's own controls: A = the demonstration design as loaded (baseline, saved as "Option A"). B = A with Wall 3 raised to 3000 mm (typed in the inspector) and a
new wall drawn with two plan clicks, saved as "Option B". Undo in Design until the walls are A's again. C = A with Wall 2 deleted (its review dialog confirmed) and Wall 1 raised to
3300 mm, saved as "Option C". C2 = C with Wall 4 raised to 2900 mm (an edit made after C was compared and saved).

The ORACLE: the harness reads the design saved on the device (read only), builds each option's objects with the app's own scene function, hashes label, category, material, evidence,
note, vertices and indices per object id and works out added, removed and changed by plain equality (and "geometryOnly": changed objects whose only difference is geometry). The app's
lists must equal it id for id and label for label, with the counts, the "unchanged" figure and the baseline's name in the header.

| Check | what it reads | desktop | tablet |
|---|---|---|---|
| a-baseline-saved | stored revision list: 1 revision "Option A", its object ids = the design's 15 objects; panel says 1 saved | PASS | PASS |
| b-vs-a | B vs A: 3 added (new wall's brick, plasterboard, stud), 0 removed, 1 changed (Wall 3), 14 unchanged = oracle | PASS | PASS |
| b-highlight-added-wall | roof off, Highlight on the added row: canvas `data-selected-part` is that id and the drawn pixels change | PASS | PASS |
| b-saved-next-to-a | stored labels [Option B, Option A], each with its own object ids; panel says 2 saved | PASS | PASS |
| back-to-baseline-shows-no-change | after Undo (2 presses) vs Option A: 0, 0, 0, 15 unchanged and "No object changes were found by identity" | PASS | PASS |
| c-vs-a | C vs A: 0 added, 1 removed (Wall 2), 2 changed (Wall 1 raised; Wall 3 re-formed corner, geometry only), 12 unchanged = oracle | PASS | PASS |
| c-vs-b | C vs B (one option against another): 0 added, 4 removed (B's new wall's 3 parts and Wall 2), 2 changed, 12 unchanged = oracle | PASS | PASS |
| c-saved-three-options | stored labels [Option C, Option B, Option A]; panel says 3 saved | PASS | PASS |
| edit-after-compare-clears-the-old-result | with a comparison on screen, Wall 4 is raised in Design and the latest design shown: no comparison is shown | PASS | PASS |
| c2-vs-c | C2 vs C: 0, 0, 2 changed (Wall 4 and a re-formed corner), 12 unchanged = oracle | PASS | PASS |
| reload-keeps-the-three-options | after a page reload: stored and listed labels [Option C, Option B, Option A]; panel says 3 saved | PASS | PASS |
| reload-design-is-still-c2 | the design after the reload is C2 (walls and heights) | PASS | PASS |
| reload-current-vs-b | after reload: current vs Option B: 0, 4 removed, 3 changed, 11 unchanged = oracle | PASS | PASS |
| reload-current-vs-a | after reload: current vs Option A: 0, 1 removed, 3 changed, 11 unchanged = oracle | PASS | PASS |

14 of 14 at each size, 0 browser errors, 20 captures per run (`runs-r11/`), evidence `browser/r11-options-green.json`, log `r11-options-green.log`.
Boundary probe (recorded, not a pass or fail): a project backup is saved and downloaded after the reload, then imported and restored in a fresh profile. The package records are
`architecture, bom, components, recipes, sourceTakeoff, connectionReview, materials, referenceRates, sheetMetadata, priceBooks, industryDrafts, modelViews, modelIssues, modelFederation`:
no revisions; the restored design is C2 but the panel reads "Model revision comparison | 0 saved" and no stored revision list exists. `carried: false` at both sizes.

### R-12: `r12-explicit.mjs`, both models carry origin AND X, Y, Z rotation, version and discipline (22 checks per size)

A = demonstration design: "Design rev A", Architecture, origin (-6, 0, 4) m, rotation (12, 35, -8) degrees. B = Caroline (bundled): "Caroline issue 1", Structure, origin (30, 0.5, -8) m,
rotation (-20, 90, 15) degrees. Known points: A's ground-slab corner (9, 0, 6) and Caroline's main ground-slab corner (7.3152, -0.254, 0). The hand calculation is written in the harness
as a 3x3 matrix product Rz.Ry.Rx plus the origin (not the app's sequential formula); extents are the box round the 8 hand-placed corners of each model's bounds, and the drawn mesh is
checked against the box round every hand-placed vertex (726 design vertices, 10,079 Caroline vertices).

| Check | what it reads | desktop | tablet |
|---|---|---|---|
| identities-b-is-the-file-hash | B's identity equals the SHA-256 of the Caroline file; A's is its own digest | PASS | PASS |
| every-stated-value-is-shown | summary text states both versions, disciplines, revisions, origins, 3-axis rotations, origin delta and angle delta | PASS | PASS |
| extents-equal-the-hand-calculation | stated extents of A and B equal the hand boxes (1.1 mm) | PASS | PASS |
| overlap-or-gap-equals-the-hand-calculation | stated gap (16.273, 0.000, 3.229 m) equals the hand relation | PASS | PASS |
| point-a-stated / point-a-drawn | A's corner lands at the hand point (4.4605, -2.7299, 3.6453) in the text and in data (1e-9); the 3D marker is there and A's nearest drawn vertex is 2e-7 m away | PASS / PASS | PASS / PASS |
| point-b-stated / point-b-drawn | B's corner lands at (30.1457, 0.2919, -15.3152): text, data, marker, nearest drawn vertex 6e-7 m away | PASS / PASS | PASS / PASS |
| drawn-meshes-match-the-hand-calculation | each drawn mesh's bounds equal the hand box of its vertices (1 mm), inside its stated extents, vertex counts equal | PASS | PASS |
| saved-record-holds-the-typed-values | stored record: both modelIds, scene SHA-256s, versions, disciplines, units, origins and rotations exactly as typed | PASS | PASS |
| reload-saved-list-states-everything | after a reload and Use saved alignment: each member line states version, discipline, origin, rotation, revision and "matches the model loaded now"; "still describes both" | PASS | PASS |
| reload-fields-are-back-exactly | the 14 field values (version, discipline, 3 origin, 3 rotation, per model) and both identities are the ones aligned | PASS | PASS |
| reload-points-stated / reload-points-drawn | both known points land at the same hand points, stated and drawn | PASS / PASS | PASS / PASS |
| edit-marks-the-saved-alignment-out-of-date | Wall 2 raised: A "model-changed", B "matches", "Out of date: align again and save ..."; design revision 2 to 3 | PASS | PASS |
| new-version-replaces-the-old-in-the-stored-record | A typed as "Design rev B", aligned, saved: stored A has the new version and new scene SHA-256, B's stored member byte-identical, A's discipline, origin, rotation unchanged | PASS | PASS |
| new-version-is-listed-as-matching | saved list: A "version Design rev B ... matches the model loaded now", B unchanged, "still describes both" | PASS | PASS |
| backup-package-holds-the-alignment | downloaded package `records.modelFederation` equals the stored bytes (807), versions and disciplines as typed, no geometry | PASS | PASS |
| restored-record-equals-the-sent-bytes | fresh profile after Restore: same key, same 807 bytes | PASS | PASS |
| restored-list-states-everything | restored profile lists both members with version, discipline, origin, rotation, revision, "matches", and the restored design has the saved revision | PASS | PASS |
| restored-points-stated / restored-points-drawn | after Use saved alignment and Calculate, both known points land at the same hand points, stated and drawn | PASS / PASS | PASS / PASS |

22 of 22 at each size, 0 browser errors, 26 captures per run (`runs-r12/`), evidence `browser/r12-explicit-green.json`, log `r12-explicit-green.log`.
Units: a model's units come from its file (bundled models and a GLB are metres) and are not typed, so a pair with different units cannot be made in the UI; the unit tests cover
mm and ft. I did not claim units.

## Expected-red runs (`browser/red-driver.mjs`)

The driver puts ONE one-line break in application source, runs the harness with `--expect-red --expect-fail=<the checks I predicted>`, and restores the file. The harness calls a
run RED-AS-EXPECTED only when, at BOTH sizes, the set of failed checks equals the predicted set exactly and the journey did not abort. After each run the driver records the blob
hash before and after, byte equality and `git status -- src` (`red-break-<name>.restore.txt`: blob equal, bytes equal true, clean for all). The break is in `red-break-<name>.diff`.

| Break (file) | what it does | failed checks, equal at both sizes | result |
|---|---|---|---|
| r11-geometry-ignored (`modelComparison.ts`) | a signature ignores vertices and indices | c-vs-a, c2-vs-c, reload-current-vs-a (11 of 14 pass) | RED-AS-EXPECTED |
| r11-baseline-choice-ignored (`ModelReviewControls.tsx`) | Compare always uses the newest saved option | back-to-baseline-shows-no-change, c-vs-a, reload-current-vs-a, reload-current-vs-b (10 of 14 pass) | RED-AS-EXPECTED |
| r11-history-keeps-only-newest (`modelReviewConcurrency.ts`) | history cap 20 changed to 1 | b-saved-next-to-a, back-to-baseline-shows-no-change, c-saved-three-options, c-vs-a, reload-keeps-the-three-options, reload-current-vs-a, reload-current-vs-b (7 of 14 pass) | RED-AS-EXPECTED |
| r12-drawn-rotation-ignored (`federatedScene.ts`) | meshes drawn without their stated rotation; the stated numbers (another function) stay right | drawn-meshes-match-the-hand-calculation, point-a-drawn, point-b-drawn, reload-points-drawn, restored-points-drawn (17 of 22 pass) | RED-AS-EXPECTED |
| r12-saved-discipline-from-a (`ModelFederationControls.tsx`) | the saved alignment stores A's discipline for B | saved-record-holds-the-typed-values, reload-saved-list-states-everything, reload-fields-are-back-exactly, new-version-is-listed-as-matching, backup-package-holds-the-alignment, restored-list-states-everything (16 of 22 pass) | RED-AS-EXPECTED |
| r12-backup-leaves-alignment-out (`projectBackupStorage.ts`) | the project backup is captured without the alignment | backup-package-holds-the-alignment, restored-record-equals-the-sent-bytes, restored-list-states-everything, restored-points-stated, restored-points-drawn (17 of 22 pass) | RED-AS-EXPECTED |

Files: `browser/r11-options-red-<name>.json`, `r12-explicit-red-<name>.json`, logs, and captures under `runs-r11-red-<name>/`, `runs-r12-red-<name>/`.

Two things went wrong and are kept, not hidden:
- The first geometry-ignored run was NOT as expected (`attempt1-NOT-AS-EXPECTED-*`, `attempt1-NOT-AS-EXPECTED-runs-r11-red-r11-geometry-ignored/`). I had predicted that every comparison with a
  changed object would fail (b-vs-a, c-vs-a, c-vs-b, c2-vs-c, reload-current-vs-a, reload-current-vs-b). Only three failed, at both sizes: a raised wall's `note` carries its height, so a
  signature of label, role and properties still catches the raised wall; only a change in vertices alone (a neighbouring wall's re-formed corner) goes unseen. I added "geometryOnly" to the
  oracle, re-ran the green run, read from its JSON which comparisons contain a geometry-only change (c-vs-a 1, c2-vs-c 1, reload-current-vs-a 1, all others 0), set the prediction from that,
  and re-ran. That is the run in the table. (That attempt used the earlier harness, before geometryOnly existed; the other two R-11 reds were re-run with the final harness too.)
- A probe that did NOT isolate a layer (`probe-no-effect-*`): breaking the effect that clears a shown comparison when the model revision changes (`ModelReviewControls.tsx`, dependency list
  made empty) fails no check at either size. The check `edit-after-compare-clears-the-old-result` passes in the real journey because going to Design and back unmounts the viewer, which also
  drops the comparison; the effect only matters when the design changes while the viewer stays mounted (for example by the assistant). So that check shows what a person sees, but is not a
  proof of that effect. I do not claim a red for it.

## What I read myself

Opened with the Read tool, full size, from the FINAL runs (the first development runs were replaced by the final ones, and I re-opened what I claim from the final folders).

R-11, `runs-r11/` (green):
- desktop `01-option-a-baseline-saved`: "Model revision comparison - 1 saved", Revision label box ("Revision 2" placeholder), Baseline revision list reading "Option A ..." beside Compare with current (the list ends under the bottom bar).
- desktop `02b-option-b-added-wall-highlighted`: roof off, the walled plan with the new inner wall; right column "Compared with Option A: 3 added, 0 removed, 1 changed, 14 unchanged", the three Wall 6 rows. The highlight colour is not obvious at this scale; the proof is `data-selected-part` and the pixel change in the JSON, and the tablet capture's Drawing evidence panel names it.
- tablet `02b-option-b-added-wall-highlighted`: the model with the roof off and the Drawing evidence panel headed "Wall 6 - Brickwork".
- desktop `03-undone-design-compared-with-a`: "Compared with Option A: 0 added, 0 removed, 0 changed, 15 unchanged" and "No object changes were found by identity."
- tablet `04-option-c-compared-with-a`: Compared with Option A: 0 added, 1 removed, 2 changed, 12 unchanged; Removed Wall 2 Brickwork, Changed Wall 3 and Wall 1.
- desktop and tablet `05-option-c-compared-with-b`: "Compared with Option B: 0 added, 4 removed, 2 changed, 12 unchanged"; removed rows for Wall 6's Brickwork, Plasterboard and Stud assembly (tablet also Wall 2), changed Wall 1 and Wall 3 (tablet).
- desktop `06-edited-c2-compared-with-c`: Baseline list "Option C"; "Compared with Option C: 0 added, 0 removed, 2 changed, 12 unchanged", Changed Wall 1 and Wall 4.
- desktop `07-after-reload-c2-compared-with-b`: after the reload, "Compared with Option B: 0 added, 4 removed, 3 changed, 11 unchanged"; the removed Wall 6 rows carry the same wall id as in captures 02b and 05 (stable id across edits and a reload).
- tablet `08-after-reload-c2-compared-with-a`: after the reload, Option A baseline, 0 added, 1 removed (Wall 2), 3 changed (Wall 3, Wall 1, Wall 4), 11 unchanged.
- desktop and tablet `09-restored-profile-revision-panel`: the fresh profile after the backup restore: "Model revision comparison - 0 saved", no baseline list.
R-11 reds: tablet `runs-r11-red-r11-geometry-ignored/04-option-c-compared-with-a`: "1 removed, 1 changed, 13 unchanged" (the oracle says 2 changed); tablet `runs-r11-red-r11-baseline-choice-ignored/03-undone-design-compared-with-a`: the list shows "Option A" while the result is headed "Compared with Option B: 0 added, 3 removed, 1 changed" (the screen contradicts itself); tablet `runs-r11-red-r11-history-keeps-only-newest/08-after-reload-c2-compared-with-a`: "Model revision comparison - 1 saved", only Option C listed.

R-12, `runs-r12/` (green):
- desktop `01v-a-point-in-the-3d-view`: federated view, teal design tilted, amber Caroline at right, the marker ring on the corner of the teal slab; desktop `02v-b-point-in-the-3d-view`: the same view, the marker ring now on Caroline.
- tablet `02v-b-point-in-the-3d-view`: both models tilted by their three-axis rotations, ring on Caroline, "The nearest drawn vertex of B is 0.000 m from the checked point: the point is drawn on the model where its stated placement puts it."
- desktop `03-stated-values`: versions, disciplines, revisions, origins (-6, 0, 4 and 30, 0.5, -8), rotations 12, 35, -8 and -20, 90, 15, "B-A origin delta 36.000 m, 0.500 m, -12.000 m", the extents and "The extents do not overlap: the gap is 16.273 m, 0.000 m, 3.229 m".
- tablet `06-design-edited-alignment-out-of-date`: A "has changed since this alignment was saved (saved revision c3c1db2220bb, now e212b66bce32)", B "matches the model loaded now", "Out of date: align again and save, or load the models it was saved with."
- tablet `09v-restored-b-point-in-the-3d-view`: the restored profile's federated view, both models placed as before and the ring on Caroline, 0.000 m line.
I did not open every one of the 26 captures per run; the checks that matter read text and data.
R-12 reds: tablet `runs-r12-red-r12-drawn-rotation-ignored/02v-b-point-in-the-3d-view`: Caroline drawn upright and the ring floating near it, "The nearest drawn vertex of B is 4.785 m from the checked point: the drawing does not put the point where its stated placement does."; tablet `runs-r12-red-r12-backup-leaves-alignment-out/08-restored-profile-saved-alignment`: the restored profile has no saved alignment, default fields ("Services"), Save alignment disabled; tablet `runs-r12-red-r12-saved-discipline-from-a/04-after-reload-saved-alignment`: B listed as "Architecture" (typed Structure) while the panel still says "This saved alignment still describes both loaded models."

Baseline captures (`proof/growth/2026-11-06-r11-r12-baseline/`): R-11 desktop and tablet `03-compared-with-option-a`; R-12 federation desktop `01-aligned-known-point` and tablet `04-design-changed-alignment-out-of-date`; backup desktop `04-recipient-known-point`; all as the earlier packages describe.
Self-walk captures: desktop `02-r12-empty-and-huge-entries` and tablet `01-r11-empty-duplicate-huge-labels`, `02-r12-empty-and-huge-entries`.

## What I relied on

- The harnesses' own reads of stored state (`localStorage` revision lists and federation records, the downloaded package JSON, `data-*` attributes on the canvases and panels) and page text. The captures corroborate, they are not the proof.
- The oracle uses the app's own scene function (`buildDesignedScene`) for the objects, so it is independent of the comparison code and of the fingerprint, but not of the scene builder; the comparison's job is to compare what the builder makes.
- The hand calculation for R-12 is independent of the app's rotation code (matrix product versus sequential formula) but a model's own vertices and bounds come from the model file or scene.
- The earlier packages for what they proved at their commits; this run re-proves on the current tip and extends.

## Observations (not fixed)

1. R-11: saved options are not in the project backup (measured: package has no revisions record; fresh profile reads "0 saved"). Local to the device only.
2. R-11: an option is a signature list (id, label, fingerprint per object), not a geometry copy: a saved option other than the one on screen can be compared, not opened in 3D, and Design keeps one current design plus undo history. Removed objects cannot be highlighted (the panel says so).
3. R-11: undoing back to Option A's exact walls moves the design revision number on (2 to 6 after two edits and two undos), so the model revision digest differs although the content is identical; the comparison by identity correctly says "no change". (By reading `showDesignInViewer.ts`, the digest is a hash of the project id and its revision number, so by the same rule the federation alignment would read "changed since aligned" after an edit and its undo; not run.)
4. R-11: a baseline list can hold two options with the same label (saving "Option A" twice stores both); they differ only by the hash and time in the list text (self-walk). In a session the baseline defaults to the first saved option (measured: "Compared with Revision 1" with 5 saved); after the viewer is mounted again it defaults to the newest saved (by reading `ModelReviewControls.tsx`, not measured). The harness always chooses explicitly.
5. R-12: with an empty Version the alert is a raw validation dump, not a sentence: `[ { "origin": "string", "code": "too_small", "minimum": 1, ... "path": [ "version" ], "message": "Too small: expected string to have >=1 characters" } ]` (`align()` in `ModelFederationControls.tsx` shows `failure.message` of the schema error). A non-finite or empty origin gets "Origin needs three finite numbers." (does not say which axis).
6. R-12: a 100-character unbroken Version at desktop 1280x800 makes the Federate panel column wider than the window: the Origin Y and Rotation Y boxes and the Save alignment button are cut off at the right edge (seen in the desktop self-walk capture, not measured; I did not look for it at tablet).
7. R-12: with rotation about axes other than vertical, the stated extents, and so the stated gap or overlap, are of the transformed bounds BOX (`transformFederatedBounds`: the 8 rotated corners of the model's bounds), which is larger than the model. In this run A's stated X range is -7.617 to 7.041 m but its drawn mesh spans -6.166 to 5.882 m; B's stated minimum X is 23.314 m but its mesh starts at 25.433 m. The stated X gap is 16.273 m; the gap between the drawn meshes is 19.551 m (Z: stated 3.229 m, mesh 4.440 m). It never hides an overlap, it can report one that the meshes do not have. For a plan rotation about Y only (the earlier proof) the two agree.
8. R-12: a federation is exactly two models (`validateFederationMembers`: "A federation alignment needs exactly two models"; the record is a 2-tuple). The register Remaining does not say so. Different origins, versions and disciplines are shown for a pair, not for three disciplines in one frame.
9. R-12: units are read from the model file and not typed (all current sources are metres), so "different units" is not something the UI can show.
10. The unchanged `r12-federation.mjs` has an identity-read race (see Baseline); the backup harness's wait is the fix.
Already known to the chief and not re-reported as new: the stale-window shape of the federation write and the recorded-view write (by reading), and "Saved on this device" after every refusal.

## What a backup of the options would need (only if the chief wants R-11 to cover it)

Mirror of the R-12 backup wave (`ee10d10b5`): an optional `modelRevisions` record in a new package format version (all revision lists of the project, one per scene, exactly as stored, never geometry) in `projectBackup.ts` (schema, default, format gates) and `projectBackupStorage.ts` (capture next to `modelFederation`), a validator in `modelComparison.ts` or a new module, restore planning in `backupRestorePreflight.ts`, a row and warning in `BackupRestoreReview.tsx`, tests and a browser proof. It is bigger than a small build and would expire the ticked rows that list those files (R-10 lists `projectBackup.ts`; four ticked rows list `backupRestorePreflight.ts`, three `BackupRestoreReview.tsx`, found by grepping the register), so I stopped at the analysis as the addendum asks.

## Limits

- Headless development-browser proof only: no production, native or hardware claim. Jev review is pending and nothing here claims approval.
- Synthetic design and bundled models only; no customer plans.
- The options are made on one demonstration design with walls; roofs, slabs and openings were not edited.
- Local storage on this device; no accounts.
- R-12: two models; typed origins (not a georeference); bounding-box relations (no clash check); nearest-vertex point check; IFC not supported; only synthetic or bundled models federated in this package (the earlier GLB package is not re-run here).
- The `edit-after-compare` check is not a proof of the clearing effect (probe above).

## Self-walk (`browser/selfwalk.mjs`, `selfwalk.json`, `runs-selfwalk/`, both sizes, identical results)

- Empty: R-11 shows no compare row before any option is saved; an empty or spaces-only label is saved as "Revision 1", "Revision 2". R-12 empty Version gives the raw validation dump (observation 5); empty or non-finite origin gives "Origin needs three finite numbers."; no summary is shown until the entry is fixed, then it is.
- Duplicate: R-11 two options named "Option A" are both stored and listed; R-12 the Model B list is the bundled catalogue without the current model (three entries when model A is the design), and by reading the schema refuses two models with the same identity.
- Huge: R-11 a 200-character label is held to 80 characters (stored 80); R-12 a 150-character Version is held to 100 characters, and a 100-character unbroken one overflows the desktop column (observation 6).
- Reload: both rows, in the main journeys (options and alignment come back, compare and points repeat).

## Proposed register wording (the chief decides; nothing is edited here)

R-11: whole acceptance sentence demonstrated, on this device. Proposed: "2026-11-06 (wk-r11) at `77b3fc60c`, desktop 1280x800 and tablet 834x1112: on the bundled demonstration design three options are made with Design's own controls and saved in the 3D viewer's Model revision comparison: Option A (baseline), Option B (Wall 3 raised to 3000 mm, a new wall drawn), Option C (Wall 2 deleted with its review dialog confirmed, Wall 1 raised to 3300 mm). B and C are each compared with A, C with B, an edit after the comparison (Wall 4 raised) with C, and after a reload with B and A; with Design undone to A's walls the comparison with A says no change. Every added, removed and changed list, its counts, its 'unchanged' figure and its baseline name equal what a separate oracle computes from the saved design, id for id and label for label (14 checks per size); Highlight in model selects the added wall; the saved options survive a reload. Red with geometry ignored (3 checks), the chosen baseline ignored (4), the history keeping only the newest option (7). Limits: the options are signature lists on this device and are NOT in the project backup (a restored project shows 0 saved); an option other than the one on screen can be compared, not opened; removed objects cannot be highlighted; one design with walls edited." Proof: `proof/growth/2026-11-06-r11-r12/README.md`.

R-12: whole acceptance sentence demonstrated, for a pair of models. Proposed: "2026-11-06 (wk-r11) at `77b3fc60c`, desktop 1280x800 and tablet 834x1112: both models carry a typed origin and a typed rotation about all three axes, a version and a discipline: design 'Design rev A', Architecture, origin (-6, 0, 4) m, rotation (12, 35, -8); Caroline 'Caroline issue 1', Structure, origin (30, 0.5, -8) m, rotation (-20, 90, 15). The stated extents, gap, and a known point on each model equal an independent hand calculation (matrix product), the 3D markers sit 2e-7 and 6e-7 m from the drawn vertices, and each drawn mesh fills the hand-placed box of its vertices. The saved alignment holds exactly the typed values and both identities, comes back after a reload, is flagged out of date after a design edit, is saved again with the new version 'Design rev B' (B's record unchanged), and in a fresh profile after a project backup is byte for byte the sent record, matches both models and places both points as before (22 checks per size). Red with the drawing ignoring rotation (5 checks), the saved discipline wrong (6), the backup leaving the alignment out (5). Limits: exactly two models; origins typed, not a georeference; bounding-box relations (for off-axis rotation the stated extents and gap are of the transformed bounds box, larger than the model); nearest-vertex point check; no IFC; only bundled models federated here; units come from the file."

## Files

`browser/` the new harnesses (`r11-options.mjs`, `r12-explicit.mjs`, `red-driver.mjs`, `selfwalk.mjs`, `button-lib.mjs` copied unchanged from `proof/growth/2026-10-30-review3d-design-button-components/browser/`, `cmp` identical, and the shared `walk-lib.mjs` of `proof/growth/2026-10-25-r01-orbit-pan-zoom-fit/browser/`, not copied), their JSON and logs; `runs-*` captures; `red-break-*.diff` and `.restore.txt`.
SHA-256: `r11-options.mjs` 29f9df5bf0e920a5122a47a5b8ca737f0d72a453e4b71322500a8112903443bf, `r12-explicit.mjs` ac3996e1be4d249822e37bd93d448138583aaf3ee1bf7699caa1faa410f7b3e1, `red-driver.mjs` c24afcc2bd1080d1442a9d5e7b967b14d587d870d9a49ca7c2748879f336d947, `selfwalk.mjs` 4b80b6c0924a6b021d54961f0c68055f7ed4a2e165d05ffebb24dbd32f26924c, `walk-lib.mjs` 6a8efe66fd233212d316b92688c0cdec746203d7c580189adf829fd1bbc4f14e.

Pin: Code commit `77b3fc60c9f74c78c5f3a0f485b78d9f93e7227e`. Code: `src/studio/modelComparison.ts`; `src/studio/ModelReviewControls.tsx`; `src/studio/architect/model.ts`; `src/studio/modelReviewConcurrency.ts`. Re-proof: proof/growth/2026-11-06-r11-r12/README.md.
Pin: Code commit `77b3fc60c9f74c78c5f3a0f485b78d9f93e7227e`. Code: `src/studio/modelFederation.ts`; `src/studio/federatedScene.ts`; `src/studio/FederatedModelView.tsx`; `src/studio/ModelFederationControls.tsx`; `src/studio/modelFederation.test.ts`; `src/studio/projectBackupStorage.ts`. Re-proof: proof/growth/2026-11-06-r11-r12/README.md.
