# B-07 re-proof, 2026-10-28 (w-reprove)

Row: **B-07 Archive and restore projects** - Archived jobs leave the active
list and restore intact.

Why: the ticked row named no code commit (`no-pin`). Its 2026-09-11 proof was
a CDP scenario with script clicks. Daniel's decision of 2026-10-28: re-run on
current code and pin, or send back to partial.

Result: **PASS**.

## What was run

The same run as B-01: `proof/growth/2026-10-28-reprove-B-01/browser/b01-b07-project-library.mjs`
(new Playwright harness, real clicks and typing, 1280x800 and 834x1112),
exit 0 at 2026-10-28 14:40, evidence
`proof/growth/2026-10-28-reprove-B-01/browser/b01-b07-project-library.json`.
Code commit `6bdf2f330` (run at e60c8ef0, proof-only difference). See the
B-01 README for the harness note on state waits.

## Results (both sizes)

With project B open and A (revision 2, one drawing) parked:
- Archive on A's row, then Confirm archive in the review: A leaves the Active
  list ("Library proof archived. Its saved work is kept on this device.") and
  is listed under Archived. A reload keeps it out of Active.
- A's stored project record (`xray:project-shelf:v1:<A>`) is byte-identical
  before archiving, while archived and after restoring (desktop sha256
  of the record d8081d61...; tablet f05d5ea2...).
- The registry entry for A changes only in its `archived` marker: before
  {id, name, updatedAt, revision 2}; archived adds `archived: true`;
  restored `archived: false`; every other field equal.
- Restore from Archived puts A back in Active; opening it gives the same id,
  revision 2, the same document record and the same drawing bytes (sha256
  c0bfbc2a..., text identical to the fixture). Zero browser errors.

## Captures (opened and inspected)

`proof/growth/2026-10-28-reprove-B-01/runs/<size>/03-a-archived.png`
(Archived tab: Library proof, Revision 2, Restore and Move to bin; the
archived notice) and `04-a-restored-and-open.png` (A open with its drawing
and hash).

## Code the behaviour depends on

`src/studio/projectArchive.ts`; `src/studio/ProjectLibrary.tsx`;
`src/studio/assistant/projectSwitch.ts` (the row's own list) and
`src/studio/projectRegistry.ts` (the archive marker lives in the registry).

## Proposed register text (append to the B-07 row)

Code commit `6bdf2f33`. Code: `src/studio/projectArchive.ts`; `src/studio/ProjectLibrary.tsx`; `src/studio/assistant/projectSwitch.ts`; `src/studio/projectRegistry.ts`. Re-proof: `proof/growth/2026-10-28-reprove-B-07/README.md`.

## Limits

The refusal paths (current, unreadable and stale targets) rest on the unit
tests, not this run. Portable backup restoration is B-09. Headless Chrome.
No production, native, hardware or customer-data claim. Jev review pending;
not an approval.
