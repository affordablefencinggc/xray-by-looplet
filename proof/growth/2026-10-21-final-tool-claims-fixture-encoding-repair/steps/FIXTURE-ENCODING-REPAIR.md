# finalToolClaims fixture encoding repair

**Scope:** the last corrupted line in a tracked source file.
**Recorded:** 2026-10-21
**Status:** repaired and re-tested. No A-Z row is affected.
**Reviewer:** Codex, 2026-10-21. Jev review is **pending**; no approval is claimed.

---

## 1. Why this file needed its own slice

The walkthrough encoding pass repaired 203 lines in `walkthrough.md` and left two
groups alone on purpose:

- 48 lines in historical proof artifacts, because rewriting delivered evidence
  would falsify it (they need an annotation pass, not a silent rewrite);
- 1 line in `src/studio/assistant/finalToolClaims.test.ts`, because it is a
  source file with behavioural effect and needed its own tested change.

This record covers the second group.

## 2. The fault and the repair

`src/studio/assistant/finalToolClaims.test.ts:51` held the verbatim
`observedQsFinal` fixture - the full Markdown from a failed live QS turn. It had
been double-encoded: the UTF-8 bytes of three characters were decoded as cp1252
and the result saved back as UTF-8. The line was repaired with the same
exact-inverse transform used in the walkthrough pass: encode the displayed
characters back to cp1252 bytes, then decode those bytes as UTF-8.

The repair changes 25 characters in one line (1777 -> 1752 characters):

| Repaired character | Corrupted form (code points) | Occurrences |
|---|---|---|
| em dash `—` | `U+00E2 U+20AC U+201D` | 5 |
| right arrow `→` | `U+00E2 U+2020 U+2019` | 2 |
| superscript two `²` | `U+00C2 U+00B2` | 11 |

Nothing else in the file changed (`git diff` is one insertion, one deletion).

## 3. Exactness

For the changed line the repair is not a best guess:

- `repairSegment(beforeLine) === afterLine`;
- `forwardCorrupt(afterLine) === beforeLine` - re-applying the fault reproduces
  the committed original exactly;
- the line is pure cp1252 (the transform returned a value, not `null`), so no
  character was silently dropped;
- residual corruption signatures in the file: **0**;
- U+FFFD replacement characters in the file: **0**.

`repair-summary.txt` binds both states by SHA-256
(`f6dec5c1...` before, `386f2281...` after) and records the mapping above.
The evidence deliberately does **not** embed the corrupted text, so committing
it cannot re-introduce the defect into a future encoding audit.

## 4. Behaviour is unchanged

The fixture is input to `unsupportedFinalToolClaims`: the test asserts that a
fabricated `classify_draft_quantities` receipt is rejected when only
`read_workflow_route` ran and failed.

| Run | Command | Result |
|---|---|---|
| Before (corrupted fixture) | `node --experimental-strip-types --test src/studio/assistant/finalToolClaims.test.ts` | **6 pass / 0 fail** |
| After (repaired fixture) | same | **6 pass / 0 fail** |

The same six tests pass in the same order with the same names, so the repair
corrects presentation only. `npx tsc --noEmit` exits 0.

## 5. Limits

- One line in one test file. The 48 corrupted lines in historical proof
  artifacts remain, deliberately, for an annotation pass that does not rewrite
  delivered evidence.
- No application code changed, no test expectation changed, and no A-Z row
  moved. Verified app completion remains 11 / 375.
- This is an encoding correction, not a content review of the historical live
  turn the fixture reproduces.
- Jev review remains pending.

## 6. Artifacts in this directory

- `steps/FIXTURE-ENCODING-REPAIR.md` - this record.
- `audit-before.txt`, `audit-after.txt` - line counts, hashes and corruption
  counts for the file before and after.
- `repair-summary.txt` - character mappings, hashes and inverse assertion.
- `changed-line.txt` - the repaired line only.
- `focused-tests-before.log`, `focused-tests-after.log` - UTF-8 test output.
