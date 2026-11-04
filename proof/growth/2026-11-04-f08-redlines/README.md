# F-08 Redlines: a superseded issue, a drawing with no confirmed current issue and a deleted plan object, each said in a sentence (wk-f08, 2026-11-04)

Requirement: **F-08 Field markups and as-built capture** - Redline links to source and proposed changed object.

Before: partial (re-assessed 2026-10-29, w-field). The 2026-10-29 journey (`proof/growth/2026-10-29-field-F-08`, steps 1 to 6) linked
redlines only to the current issue (R1 on current P2, plus R2 for the conflict). A redline on a superseded issue, on a drawing with no
confirmed current issue, and on an object or mark no longer on the issue were unit-only
(`asBuiltMarkup.ts` lines 80 to 97 and `constructionAsBuiltForm.test.ts`), and nothing was pinned to the current tip. This package
drives all three in a browser at both sizes, pinned to the tip. It is proof only: no application source was changed (the
deliberate breaks of the expected-red runs were restored byte for byte, see below). The register status is the chief's call;
nothing here claims verified, and Jev review is pending.

Branch `feature/proof-f08-1104`, from `origin/codex/automatic-live-plan-trace-20261017` at
`0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Dev server 127.0.0.1:8124 from this clone (`C:/repos/xray-engine-w-plan`).

## What I ran

1. **The old harness, unchanged, first.** `browser/f08-redlines.mjs` is a byte-for-byte copy of the 2026-10-29 harness (`cmp`
   identical). `node f08-redlines.mjs http://127.0.0.1:8124/ f08-baseline` at `0454f5cbb`: **PASS**, 7 checks and 5 captures at each
   size, 0 browser errors (`browser/f08-baseline.json`, captures `runs-f08-baseline/`; `srcChanges` empty). The harness and the app still
   agree at this commit, so the current-issue story is re-pinned to the tip.
2. **The new journey, green.** `browser/f08-redline-cases.mjs`, installed Chrome headless, a fresh on-disk profile per run, desktop
   1280x800 then tablet 834x1112, real pointer events (`page.mouse` down and up on the drawing) for the scale, runs and marker,
   locator clicks, typing and native select choice for the forms, the app's own Remove button for deletions. Result
   `browser/f08-redline-cases.json`: **PASS, 50 of 50 checks at each size, 16 captures per size, 0 browser errors**.
   `source.commit` = `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`, `source.changes` = `""` (the harness refuses to run green with
   anything changed under `src`). The evidence also records the sha256 of the harness file that ran.
3. **The new journey, expected red, four named breaks, each run at both sizes.** `--expect-red` applies one break, waits until the dev
   server serves the changed module, runs the whole journey, requires that exactly the checks tagged for that break fail (every other
   check stays green, 0 browser errors), restores the source, waits until the served module is the original again, and records
   `git diff -- src` (0 bytes) and the blob hash of each touched file against `HEAD`. Each check carries tags naming the breaks that
   change it, written before the runs; the harness compares the failing set with the tagged set. All four: **RED-AS-EXPECTED** at both
   sizes (`browser/f08-redline-cases-red-<name>.json`).

   | Break | What was broken (and why every layer) | Failing at each size |
   |---|---|---|
   | `superseded` | `asBuiltMarkup.ts`: the superseded-revision check never fires (line 89) AND the target-in-drawing check never fires (line 94). Layer 2 matters: with layer 1 alone the next layer still refuses a superseded issue's object, in other words (see the last row). | 14 of 50 |
   | `unconfirmed` | `asBuiltMarkup.ts`: a redline on a drawing with no confirmed current issue is counted as linked instead of reported (line 82). | 13 of 50 |
   | `removed` | `constructionForm.ts`: the missing-object check (line 822) AND the missing-mark check (line 823) never fire; `asBuiltMarkup.ts`: the target-in-drawing check (line 94) AND the move-needs-from-and-to rule (line 33) never fire, so neither the next layer nor the schema refuses the unresolved redline. | 11 of 50 |
   | `superseded-layer1-only` | Only `asBuiltMarkup.ts` line 89 (superseded check). Not a full break: it shows what the next layer does. | 9 of 50 |

   What the app showed under each break (read from the page text in the evidence and from the captures):
   - `superseded`: "4 redlines, 3 linked"; R3 is counted as linked and its sentence is gone (only R4's sentence remains).
   - `unconfirmed`: "4 redlines, 3 linked"; R4's sentence is gone (only R3's remains).
   - `removed`: R5 (object deleted) is listed as "removes an object no longer on the issue" and counted as linked, R1 (mark deleted) as
     "moves Run 01 from (150, 120) to ." and counted as linked, and neither sentence appears.
   - `superseded-layer1-only`: R3 is still not linked, but the sentence changes to "Redline R3 changes object
     run:run-28e8935c-44cf-466a-a89e-c584bf168f38, which is not in that drawing. It is not linked." (the app's internal key in a
     sentence). So the second layer masks a lost first layer in the count but not in the words; the checks on the words catch it.
4. **Restore, byte for byte.** After every red run `git diff -- src` is 0 bytes, `git status` shows only this untracked folder, and
   `git hash-object` equals `git rev-parse HEAD:<path>` for both touched files (`asBuiltMarkup.ts`
   `e8dd6e5c3a37f4029ec53615b166099a47ce5f05`, `constructionForm.ts` `68df81d25fb0912413ad4f7d1f4da23648e41211`). Checked again by
   hand after the last run. The restore results are inside each red JSON (`restore`).
5. **The unit suite on the same tip:** `node --experimental-strip-types --test src/studio/industries/construction/constructionAsBuiltForm.test.ts`
   green, 12 of 12 (`unit/f08-unit-green.txt`, tick symbols replaced by `[pass]` and `[info]` to keep the text ASCII). Not break-tested
   here; the 2026-10-29 package holds the unit reds.

Earlier scout runs of the new harness were discarded and are not evidence. They found that (a) the app refuses to lock a scale or draw
on an issue that is not the confirmed current one (see Limits), so the journey draws on each issue first and supersedes or unconfirms
it afterwards, and (b) my first served-module comparison treated Vite's `?t=` import suffix as a source change; the harness now
ignores that suffix. Both were harness fixes, not application changes.

### The journey, per size (every step through the screen)

Fixture (synthetic SVG, written by the script, imported through the app's own import function): three issues, each a 400-unit scale
bar marked 10 m (0.025 m per unit) and a 300 x 200 room. Order is forced by the app's measurement gate:

1. **Empty:** the construction worksheet with nothing entered says "Nothing entered yet." and shows no as-built section; a blank redline
   row is ignored; the blank row is removed.
2. **S-101 P1** is registered, confirmed (the only issue, so Current), opened in Measure, scale locked from the bar, Run 01 traced along
   the top wall.
3. **S-102 A** is registered, confirmed, drawn on (scale locked, Run 01), then its metadata review is reopened: it reads **Needs review**.
4. **S-101 P2** is added as the revision that supersedes P1, both confirmed, P2 set current: P2 **Current**, P1 **Superseded** (checked
   from the register's status chips). P2 is drawn on: two runs (Run 01 top wall, Run 02 bottom wall) and a marker (Mark 01) inside the room.
5. **Worksheet, four linked redlines, all chosen from the project (no typed drawing, revision or position):**
   - R1: S-101 P2 (current), move Run 01 to Mark 01.
   - R3: S-101 P1 (superseded), remove its Run 01. The object list for P1 holds only P1's own run.
   - R4: S-102 A (needs review), remove its Run 01.
   - R5: S-101 P2 (current), remove Run 02.

   The issue picker names each issue's status in its option text ("S-101 revision P1 (superseded) - Synthetic-S101-P1.svg" and so on).
   The stored draft (read from localStorage, not the screen) holds every link. Calculate gives "4 redlines, 2 linked to a current drawing
   and object." with R1 and R5 described as linked on the current issue, and exactly two sentences: "Redline R3 marks up drawing S-101
   revision P1, but the current revision is P2. It is not linked." and "Redline R4 marks up drawing S-102, which has no confirmed current
   issue in the project's drawing register, so it is not linked."
6. **Reload:** every select value is read back and equals what was chosen; the same lines, the same two sentences, the same count.
7. **The register decides:** S-102 A is confirmed in the register (status Current): R4 is now "the current issue: removes Run 01.",
   its sentence is gone and the count reads "4 redlines, 3 linked". Reopening the review puts the sentence and "2 linked" back.
8. **Delete the object:** P2 is reopened in Measure and Run 02 is removed with the app's own Remove button (confirmation accepted; the
   plan holds one run and the marker). Calculate: "Redline R5 changes an object that is no longer recorded on that drawing issue, so it
   is not linked." (before the superseded and unconfirmed sentences), R5 has no line, R1 stays linked, "4 redlines, 1 linked". The
   object picker for R5 reads "An object no longer on this issue" and the stored draft still holds the deleted run's key. A reload
   keeps all of it.
9. **Delete the mark:** Mark 01 is removed. Calculate: "Redline R1 takes its position from a mark that is no longer on that drawing
   issue, so it is not linked.", "4 redlines, 0 linked".
10. **Self-walk** (below), then a final reload showing all four sentences (superseded, unconfirmed, object removed, mark removed).

## What I read myself

Every capture below was opened and looked at. D = desktop 1280x800, T = tablet 834x1112.

Baseline (the unchanged old harness), `runs-f08-baseline/` (5 per size, all ten opened): `01-measure-run-and-marker.png` (P2 in Measure,
lineage CURRENT, scale locked, Run 01 7.50 m and the numbered marker), `02-redline-linked.png` (R1 with the issue, Move, Run 01 and Mark
01 chosen), `03-r1-linked.png` (the move sentence, "No issues reported by this check."), `04-conflict.png` ("Redlines R1, R2 all change
Run 01. They are reported, not merged."), `05-after-reload.png` (same as 04). T shows the same at 834 wide with the selects full width.

Green, `runs/desktop-1280x800/` and `runs/tablet-834x1112/` (16 per size):
- `01-measure-p1-run-while-current.png`, `02-measure-s102-run-while-confirmed.png`: opened in the scout runs of the same journey (same
  flow, different random ids), not re-opened from the final run; their facts are asserted from the store in the JSON (`found.drawn`).
  They show P1 / S-102 with lineage CURRENT, scale locked, Run 01 7.50 m on the top wall.
- `03-measure-p2-two-runs-and-marker.png` (D, T): P2 lineage CURRENT, two runs (top wall blue, bottom wall selected) and Mark 01; the
  list under the sheet shows Run 01, Run 02, Mark 01 (T shows the three rows).
- `03a-register-p1-superseded.png` (D, T): the S-101 P1 card with the "Superseded" chip; the P2 card below it carries "Current".
  `03b-register-s102-needs-review.png` (D, T): the S-102 A card with the "Needs review" chip and "This issue is explicitly selected as
  current; its metadata or lineage still needs review."
- `04a-redline-r3-on-the-superseded-issue.png` (D, T): Redline 2 (R3), issue select "S-101 revision P1 (superseded) - ..." (cut at the
  select's edge at D, full at T), change Remove, object Run 01, position mark None. `04b-redline-r4-on-the-needs-review-issue.png`
  (D, T): Redline 3 (R4), "S-102 revision A (needs review) - ...".
- `05-result-superseded-and-unconfirmed.png` (D, T): "4 redlines, 2 linked", the four lines (R1 moves, R3 "superseded in the
  register", R4 "not confirmed in the register", R5 removes Run 02) and the two sentences "not linked". `06-result-after-reload.png` is
  byte-identical to 05 in both runs (same sha256 in the JSON), so reading 05 reads 06.
- `07-s102-confirmed-r4-linked.png` (D, T): "4 redlines, 3 linked"; R4's line now says "the current issue"; only R3's sentence remains.
- `08-measure-run-2-removed.png` (D, T): P2 after Run 02 was removed: the top-wall run and the marker remain, the markup list holds
  Mark 01 and Run 01 only (measurements 2 at D).
- `09-result-object-removed.png` (D, T): "4 redlines, 1 linked"; R5's sentence in words, no R5 line, R1 still linked.
  `10-after-reload-object-removed.png` is byte-identical to 09 in both runs, so reading 09 reads 10.
- `11-result-mark-removed.png` (D, T): "4 redlines, 0 linked"; R1's mark sentence, R5's object sentence, R3 and R4 as before; no linked line.
- `12-final-reload-all-four-sentences.png` (D, T): "5 redlines, 1 linked" (R6, the 2000-character-note redline on P2, is the linked one) and the
  four sentences.
- `13-linked-redline-with-no-id-refused.png` (D, T): "Redline 5 id: enter the identifier." under Calculate.

Expected red, 3 per size per break under `runs-red-<name>/` (24 files): opened `runs-red-superseded/*/05-...` (D, T: "3 linked", no
R3 sentence), `runs-red-unconfirmed/*/05-...` (D, T: "3 linked", no R4 sentence), `runs-red-removed/*/09-...` (D: R5 "removes an object
no longer on the issue" listed as linked, "2 linked", no R5 sentence) and `runs-red-removed/tablet-834x1112/11-...` (R1 "moves Run 01 from
(150, 120) to ." listed, "2 linked"), `runs-red-superseded-layer1-only/*/05-...` (D, T: "Redline R3 changes object run:run-..., which is
not in that drawing. It is not linked."). The other red captures (`superseded` and `unconfirmed` 09 and 11, `removed` 05 and desktop 11,
`superseded-layer1-only` 09 and 11) were filed but not opened; I rely on the JSON for them (`browser/f08-redline-cases-red-*.json`, the page
text of every failing check).

No overflow, clipped control or overlapping text seen at either size except the app's existing sticky "Report a problem" bar over the
bottom of the scroll area and a long select option cut at the select's edge at D (04a, 04b).

Also read: all five JSONs (`f08-redline-cases.json`, the four red files, `f08-baseline.json`): every check with its id, pass flag, tags and the
text it saw, the source block, the harness hash, and 0 browser errors outside the duplicate-id step (below).

## What I relied on

- The app's own rules, read in the code to choose the fixture and the expected words: `asBuiltMarkup.ts` (superseded, unconfirmed,
  target and conflict checks), `constructionForm.ts` lines 783 to 878 (the register decides the current issue; linked redlines resolve
  their object and mark from the issue; binding issues), `projectRecords.ts` (objects are read only from the exact issue's workspace,
  open or saved), `constructionIssueText.ts` (every sentence is the app's printed text; the expected words were typed into the harness
  from reading it and are compared with what the page printed), `sourceDrawingRevisionStatus.ts` (status chips) and `calibrationRevision.ts` (Measure's fail-closed
  gate: only a confirmed current issue can be measured).
- The worksheet's per-project draft save (`draftStorage.ts`, localStorage `xray.industry-drafts.v1:<project id>`): the harness reads the
  stored redlines independently of the screen.
- The 2026-10-29 harness for the register, Measure and worksheet steps (copied in shape; its own run is the baseline above).
- The unit suite (12 of 12) for the cases the browser does not drive.
- Playwright and installed Chrome headless; nothing installed or upgraded.

## Limits

- The redline is a proposal: nothing approves or applies it, it never edits the drawing or the model; marks are Measure markers or
  traces, not a cloud or dedicated redline tool; nothing is placed on the 3D model. (The register's own remaining boundary, unchanged.)
- A superseded or unconfirmed issue cannot be measured (the app says "This drawing issue is not confirmed as current ... Select the
  current issue before measuring" and keeps Lock scale disabled). So a redline can only name objects recorded on an issue while it was
  the confirmed current one; the journey does exactly that (draw first, then supersede or reopen the review). It cannot test "draw on a
  superseded issue".
- "A link no longer in the register" (`redline-revision-missing`) and typed redlines are not driven here (unit-only, as before).
- The superseded case drives a remove, the object-removed case a remove and the mark-removed case a move; a move whose object was deleted
  is unit-level.
- Deletion goes through the Measure list's Remove button and its confirmation, not the Delete key; Undo (which would bring the object
  back) is not run.
- 2001-character fields were not tried here (the F-03 package records the shared 2000-character schema cap and its raw message).
- One browser (installed Chrome 155.0.8059.82, headless), one machine, per-project localStorage drafts; no backup or restore; no other device.
- Desktop 1280x800 and tablet 834x1112 only, as the brief and the project rule fix. The global multi-view-audit phone frame was not run:
  this is an unattended headless proof run with no UI change. No phone result is claimed.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

Observations (none falsifies the acceptance sentence; nothing was fixed):
1. Lines for a superseded or unconfirmed redline ("Redline R3 on drawing S-101 revision P1 (...), superseded in the register: removes Run
   01.") appear in the same bullet list as the linked ones, and the count and the next bullet say "not linked". The line names the
   register status, so it is true, but a skim could read R3 as accepted.
2. Two linked redlines sharing one id (the duplicate step: R3 on P1 and a second R3 on P2) make React log "Encountered two children with
   the same key, `R3`" (2 console errors per size), because the result list keys each line by redline id
   (`ConstructionDraftResult.tsx` line 68). The duplicate sentence is shown and the count is right; the second line is listed though
   not counted. The harness records these two messages apart (`found.duplicateStepConsoleErrors`, with its own check that they are
   only duplicate-key warnings) so that every other part of the run has 0 browser errors.
3. By reading `asBuiltMarkup.ts` (not run in a browser): a redline skipped at binding (its object or mark is gone) never enters the
   duplicate-id set, so a later redline reusing its id is not reported as a duplicate.
4. The sentence "changes object run:run-..., which is not in that drawing" (internal key) is unreachable in normal use for a linked
   redline (it appears only when the superseded check is broken, `superseded-layer1-only`); typed redlines use the typed id.

## Self-walk

- **Empty:** nothing entered gives "Nothing entered yet." and no as-built section; one blank redline row changes nothing
  (`empty-worksheet-says-nothing-entered`, `blank-redline-row-is-ignored`); a linked redline with no id is refused in words,
  "Redline 5 id: enter the identifier." (`linked-redline-with-no-id-is-refused-in-words`, capture 13).
- **Duplicate:** a second redline with the id R3 gives "Redline R3 is listed more than once. Only the first entry is counted." and the
  count does not grow (`duplicate-redline-id-is-reported`, `duplicate-redline-id-is-not-counted-twice`); see observation 2.
- **Huge:** a 2000-character note on a linked redline is accepted, the redline is linked and the note comes back unchanged after a
  reload (`note-of-2000-characters-is-accepted`, `reload-2000-character-note-is-kept`). 2001 characters were not tried (see Limits).
- **Reload:** three times: with the four redlines (every link read back, same sentences), after deleting the object (the picker keeps
  "An object no longer on this issue" and the same sentence), and at the end with the note (all four sentences). The stored draft is
  read before the first reload and after the deletion (`stored-draft-holds-every-link-before-reload`,
  `stored-draft-still-points-at-the-deleted-run`).

## Proposed register wording (for the chief)

Is the WHOLE acceptance sentence ("Redline links to source and proposed changed object") demonstrated? **Yes.** A redline is linked to a
register issue, its changed object is chosen from what is recorded on that issue's plan and its position from a mark drawn there, in a
browser at both sizes with real pointer events (the baseline and the new journey), and the register's refusals are now each shown in a
browser too: superseded issue, drawing with no confirmed current issue (and flipping when the register is confirmed or reopened), object
no longer on the issue and mark no longer on the issue, each in a sentence, never linked, with the links kept through reloads.
The expected-red runs make each refusal fail at every layer that would mask it, and the checks on the words and on the count go red
exactly as tagged. What is still not shown in a browser is the register line's smaller cases (a link no longer in the register, typed
redlines; unit-only) and the register's own stated boundary (a proposal that nothing approves or applies, Measure markers rather than a
redline or cloud tool, nothing on the 3D model, no qualified review). I would keep the state **partial** unless the chief decides that
boundary sits outside the acceptance sentence.

> Update 2026-11-04 (wk-f08): re-proved on the tip and extended in a browser. At desktop 1280x800 and tablet 834x1112 in headless Chrome
> with real pointer events, a redline on a superseded issue (S-101 P1, replaced by P2), on a drawing with no confirmed current issue
> (S-102 A, review reopened), on an object deleted from the plan afterwards and on a mark deleted afterwards is each reported in the
> app's sentence and never linked ("4 redlines, 2 linked", then "1 linked", then "0 linked"), while the redlines on the current issue stay
> linked; confirming S-102 in the register makes its redline linked and reopening the review puts the sentence back; the choices are the
> same after a reload, before and after the deletions, and the stored draft holds them. 50 checks per size, 0 browser errors, 42 captures
> opened (see the README), with a green run, the unchanged 2026-10-29 harness re-run green (7 checks) and four expected-red runs (superseded
> broken at two layers, unconfirmed, object and mark removed broken at four layers, superseded at one layer) in which exactly the tagged
> checks fail (14, 13, 11 and 9 of 50 at each size). Remaining: the redline is a proposal that nothing approves or applies; marks are
> Measure markers or traces, not a dedicated redline or cloud tool; nothing is placed on the 3D model; a link no longer in the register and
> typed redlines are unit-tested only; an issue can only be drawn on while it is the confirmed current one. No standard is encoded, no
> qualified review has been done and Jev review is pending; no production, native or hardware claim. Code commit
> `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Proof: `proof/growth/2026-11-04-f08-redlines/README.md`.

## Files

- `browser/f08-redline-cases.mjs` (the journey; `--expect-red[=superseded|unconfirmed|removed|superseded-layer1-only]`,
  `--viewport=desktop|tablet`, `--tag=name`), `browser/f08-redline-cases.json` (green), `browser/f08-redline-cases-red-<name>.json` (four
  expected-red runs).
- `browser/f08-redlines.mjs` (unchanged copy of the 2026-10-29 harness) and `browser/f08-baseline.json`.
- `runs/`, `runs-red-<name>/`, `runs-f08-baseline/` (captures), `unit/f08-unit-green.txt`.
- The five `f08-redline-cases*.json` files were re-saved once after the runs with a JSON unicode escape (backslash, u, 2014) in place of the one non-ASCII character they
  held (an em dash inside React's duplicate-key console message), to keep the proof text ASCII; parsed content is identical.
- Captures were also filed in the screenshot library under `C:/Users/danie/Pictures/xray/xray/F/F-08/2026-11-04/` (labels
  `f08-baseline`, `f08-redline-cases`, `f08-red-superseded`, `f08-red-unconfirmed`, `f08-red-removed`, `f08-red-superseded-layer1-only`;
  byte-identical files skipped by hash). One filing slip: the first pass used one label for all four red folders, so same-named files
  overwrote each other in the library; I deleted those six files (mine, filed minutes earlier) and re-filed each red folder under its own label.
- Server: started by me as PID 101952 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8124`, created 2026-11-04
  16:32:51 +10:00) with children cmd.exe 103272 and vite node 117704; stopped at the end after checking identity. Throwaway browser
  profiles removed.

Pin: Code commit `0454f5cbb0bd5d0a86f7d23c6125e6aee5b7ebd5`. Code: `src/studio/industries/construction/asBuiltMarkup.ts`; `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionAsBuiltForm.test.ts`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/sourceDrawingRevisionStatus.ts`. Re-proof: proof/growth/2026-11-04-f08-redlines/README.md.
