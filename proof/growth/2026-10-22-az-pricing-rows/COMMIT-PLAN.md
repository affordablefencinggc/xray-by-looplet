# Commit plan for the pricing, takeoff-saving and project-lifecycle rows (Chat 2)

Nothing here is committed yet. Every `git commit` below must carry `# checkpoint: <name>` and may only run after Daniel
names the checkpoint in the session that runs it. Stage explicit paths only; never `git add -A` or `.`.

## Why one code commit

The rows are entangled in code. `src/studio/pricing/priceBooks.ts` holds the schema for six rows, `PriceBookPanel.tsx`
mounts all of them and owns the shared `save()`, E-13 consumes E-04, E-10 and E-12 (`estimateComposition.ts`), E-07 reuses
E-04's conversion, and B-03, B-08 and B-14 share `ProjectLibrary.tsx` and the registry and persistence files. `git add -p`
is interactive and unavailable. A per-row code commit would need per-row intermediate file states and a full re-proof of
each. So:

- **H0** is one code commit for the whole lane: all code, tests, fixtures and this lane's manifest lines.
- **H1** is one proof and register commit per row, in the order below.
- **H2** pins the verifier per package after its H1 commit.

## Order

E-05, E-06, E-04, E-08, E-09, E-10, E-12, E-13, E-07, B-03, B-08, B-14, B-02. E-08 and E-09 share one package; the
package files go in with E-08's H1 and E-09's H1 adds `steps/E-09.md` and its register change.

Landing states (from each row's register acceptance text, quoted in its steps file):

| Row | State | Why |
|---|---|---|
| E-05, E-04, E-09, E-10, E-12, E-13, E-07 | verified (ticked) | The executed evidence covers the acceptance text as stated; the limits are listed in each steps file. |
| E-06 | partial | Lines priced from the material register are skipped, and there is no path that removes a whole book from measured quantities. |
| E-08 | partial | Plant now exists, but the row's own stated remaining boundary (broader assemblies, production or native) is untouched; the register text already said no tick. |
| B-02, B-03, B-08, B-14 | partial | Their stated limits contradict a full tick (other modules' records; module workspaces; projects only; backups). |

## Steps

1. **Stage H0.**
   `node proof/growth/2026-10-22-az-pricing-rows/tools/stage-h0.mjs` (dry run: prints the file list, the files left to
   other lanes, and the manifest lines it will and will not include), then `... --apply`. The manifest is built from HEAD
   plus only this lane's suite lines (`git hash-object` and `git update-index --cacheinfo`), so other lanes' manifest
   lines stay unstaged.
2. **Gate the staged tree** (typecheck, standing suite, build), then commit H0.
3. **Commit the tooling** (`rows.mjs`, `tools/`, this plan) as its own small commit, so the H1 commits and the verifiers can
   rely on it.
4. **Refresh the evidence on the committed tree.**
   `node .../tools/refresh-proof.mjs --h0 <H0>` refuses unless HEAD is H0 and the rows' code paths are clean, then
   re-runs typecheck, `vite build` (the database migration is NOT run and `DATABASE_URL` must be unset), the standing suite,
   each row's suites and every browser harness (a dev server must be listening on port 8080), and requires each browser
   result to be PASS with `source.commit` equal to H0 and no `source.changes`.
5. **For each row, in order:**
   - `node .../tools/gen-steps.mjs --h0 <H0> --rows <ID>` (steps file; shows `<H1>` until H2)
   - `node .../tools/tick-row.mjs --row <ID> --h0 <H0>`: rewrites the register row, moves the state table, reconciliation
     line, checked list, `validation.json` and the crosswalk expectations from the CURRENT counts, appends the walkthrough
     entry, regenerates `public/industry-coverage/*` and runs the planning suites, failing only on NEW failures. It refuses
     to run if the shared register files already have uncommitted changes (another lane's edit would land in this commit).
   - stage explicit paths: the package (`proof/growth/2026-10-22-<pkg>/` for the first row of a package, else only
     `steps/<ID>.md`), `PROFESSIONAL-A-Z-CHECKLIST.md`, `planning/professional-coverage/validation.json`,
     `planning/professional-coverage/audit-crosswalk.test.mjs`, `public/industry-coverage/`, `walkthrough.md`
   - commit H1: `proof(<id>): <state> ...`
   - `node .../tools/pin-verify.mjs --rows <ID> --h0 <H0> --h1 <H1>`, which writes the package `verify.mjs`, runs it into
     `verification.log` and rewrites the steps file with the H1 hash; stage those three paths and commit H2.
6. Do not run the countdown refresh and do not edit `CLAUDE.md`; Chat 1 owns both.

## Known risks and notes

- **Planning suites.** An earlier stale pin in the industries profile test (it listed the checked rows) was fixed by Chat 1 in `11f900ea`. `tick-row.mjs` now refuses to edit anything unless the planning suites (all of `planning/professional-coverage/*.test.mjs` plus `planning/industry-work/coordination.test.mjs`) pass first, and after the tick any failure fails it. Current baseline: 41 of 41 pass.
- **Evidence is taken on the working tree, not an isolated checkout.** Other lanes' uncommitted files exist on disk while
  the harnesses run. `source.changes` is checked for this lane's code paths only. If an H1 commit needs to be proven in a
  clean checkout, that is a separate step.
- **The E-03 browser harness** presses Mark as issued without an approval, so it would fail if re-run after E-13 lands. Its
  commit-pinned verifier reads blobs and is unaffected; E-13's steps file records this.
- **Frozen historical copies** of `PriceBookPanel.tsx` under `proof/growth/2026-09-07-*` still carry the old worksheet
  sentence; they are records and are not edited.
- If the register's counts have moved by the time a row is ticked (other lanes commit ticks in between), `tick-row.mjs`
  reads the files as they are and adjusts; the steps and walkthrough text quote the counts of that moment.
