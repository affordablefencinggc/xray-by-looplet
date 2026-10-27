# A camera recorded before the model was turned to match the drawing is stale

No register row is ticked by this package. It closes a limit named in `proof/growth/2026-10-27-plan-orientation`: a camera recorded on the Render page (Record camera) before the orientation fix points at the other side of the building, and Restore camera would have applied it without a word.

## What changed (`src/studio/traceRecord.ts`)

- A recorded trace view is tied to its trace by a digest of the drawing's hash, the trace revision (page and framing) and the mode. The orientation fix changed how the model is laid out in the viewer but not that digest, so an old record would have matched and been applied.
- `TRACE_AXES_REVISION` ("north-up-1") is now part of every digest. A record taken before it carries the old digest, so `traceRestoreAction` returns "stale" for it and the viewer shows the existing stale note instead of moving the camera. The note now also says why: "...or it was saved before the model was turned to match the drawing...".
- The constant's own comment says to change it whenever the mapping from the drawing to the viewer changes.

## Proof

- **TypeScript:** `traceRecord.test.ts` (5 tests; 1 new): the digest as it was formed before the change (sha-256 of `<source>:6:0:trace:plan-trace`) differs from the new one, which equals sha-256 of the revision-prefixed string; a record with the old digest is "stale" against the new one and a record with the new digest is "apply"; the stale note names the reason; the revision is a named, numbered one. Source tests 4396 (4395 pass, 0 fail, 1 skipped), `npx tsc --noEmit` clean, `npm run build` ok, planning suites 34/34.
- **Red runs:** 3 rules undone alone, each fails 1 test (`steps/red-runs.txt`): the digest leaves the revision out; the revision is empty (this one first failed 0 tests, because an empty revision still leaves a leading colon that differs from the old string, so the numbered-form assertion was added); the stale note does not say why.

## Limits

- **No browser proof.** The restore path is pure functions (`traceRestoreAction`, `traceSceneDigest`) and is proved as such; a record taken in a real browser before the orientation fix was not made to compare with.
- A record saved after this change and before a later mapping change needs the revision bumped by hand; nothing checks that.
- No Jev review, and no production, native or hardware claim.
