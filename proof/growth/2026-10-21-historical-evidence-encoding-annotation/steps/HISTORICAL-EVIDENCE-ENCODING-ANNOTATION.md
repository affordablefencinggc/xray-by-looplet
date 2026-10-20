# Annotation of the 48 double-encoded historical evidence lines

**Scope:** the 48 corrupted lines left in delivered proof artifacts.
**Recorded:** 2026-10-21
**Status:** annotated, originals byte-unchanged. No A-Z row is affected.
**Reviewer:** Codex, 2026-10-21. Jev review is **pending**; no approval is claimed.

---

## 1. Why these lines were not rewritten

The walkthrough encoding pass repaired 203 lines in `walkthrough.md` and left
the 48 lines in historical proof artifacts alone on purpose: they are delivered
evidence, and silently rewriting their bytes would falsify what was delivered.
The correct treatment is an annotation pass that (a) preserves the artifacts
exactly, (b) makes their intended text readable, and (c) binds both states with
hashes and a reproducible transform.

The last corrupted source line - the `finalToolClaims.test.ts` fixture - was
repaired separately in `652df21c`. With that repair, the repository-wide audit
drops from 49 corrupted lines in 11 files to exactly 48 lines in 10 files.

## 2. Inventory

| Directory | Files | Lines |
|---|---|---|
| `proof/growth/2026-09-10-tool-audit` | 2 | 2 |
| `proof/growth/2026-09-13-industry-agents/hvac/final-tool-claims` | 1 | 1 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34` | 4 | 6 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-correction-e173b12b942c` | 1 | 5 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-e173b12b942c` | 1 | 33 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-final-e173b12b942c` | 1 | 1 |
| **Total** | **10** | **48** |

The affected files are a mix of Markdown answers, prompts, JSON evidence
captures, and one patch. The 33-line file is
`native-evidence.json`; its content is JSON, so the annotation also checks that
the decoded artifact still parses.

## 3. Method

Each corrupted line is decoded with the same cp1252 inverse used in the
walkthrough pass: encode the displayed characters back to cp1252 bytes, then
decode those bytes as UTF-8. The annotation adds two requirements:

1. **Exactness.** For a line decoded in `n` passes,
   `forwardCorrupt` applied `n` times reproduces the committed line byte for
   byte. A line that is not a pure round-trip is rejected.
2. **Completeness.** Decoding continues while a corruption signature remains,
   so a line that was corrupted twice is fully repaired rather than left
   half-decoded. A decoded line that still matches a signature, or that needs
   more than four passes, is rejected.

47 of the 48 lines are single-pass. One line -
`proof/growth/2026-09-10-tool-audit/provider-verified.json:58` - was corrupted
twice: the first pass yields the still-corrupted form of U+2026 (horizontal
ellipsis), and the second pass yields the intended `Working…`. The composed
inverse holds (`forwardCorrupt(forwardCorrupt(decoded)) === original`), the
second pass changes only that ellipsis, and the decoded file parses as JSON.

For the five affected JSON artifacts, the original and the decoded text are
both parsed with `JSON.parse` after stripping an optional UTF-8 BOM (one
artifact begins with a BOM). Both parse. This proves the annotation does not
turn a valid capture into invalid JSON.

## 4. What was added, and what was not

Added under
`proof/growth/2026-10-21-historical-evidence-encoding-annotation/`:

- `manifest.json` - per-file and per-line SHA-256 of the original and decoded
  text, plus the pass count. No corrupted text is stored.
- `decoded-lines.json` - the full decoded text of all 48 lines, keyed by file
  and line. Clean UTF-8; no corruption signatures.
- `decoded-lines.md` - a human-readable view grouped by file. Lines longer than
  400 characters are truncated with a pointer to the JSON, so the 9,176-character
  evidence line stays readable here.
- `decode.mjs` - a standalone, reproducible decoder and verifier. `--write`
  regenerates the package; `--check` re-runs the audit, proves every inverse,
  re-parses the JSON artifacts, and verifies the directory notes.
- `verify-summary.txt`, `verify.log`, `repo-audit-after.json` - captured results.
- One `ENCODING-ANNOTATION.md` in each of the six affected directories, pointing
  readers at this record and stating that the artifacts are unchanged.

Not done, deliberately:

- No historical artifact was modified. `git diff --name-only` for
  `proof/growth/2026-09-10-tool-audit` and
  `proof/growth/2026-09-13-industry-agents` is empty.
- No decoded copy replaces an artifact; the decoded view is a reading aid only.
- No A-Z row moved, no application code changed, and no test expectation
  changed.

## 5. Verification

| Check | Command | Result |
|---|---|---|
| Annotation self-check | `node proof/growth/2026-10-21-historical-evidence-encoding-annotation/decode.mjs --check` | exit 0: 48 lines, 10 files, 6 notes, originals unchanged |
| Repository audit (after) | tracked-text scan | 48 lines / 10 files; no new file flagged |
| Historical trees modified | `git diff --name-only -- ...` | empty |
| JSON artifacts parse | original and decoded, BOM-stripped | 5 / 5 both sides |
| Exact inverse | per line, composed `forwardCorrupt` | 48 / 48 |

`repo-audit-after.json` retains the per-file counts so the 33-line concentration
in `native-evidence.json` is visible rather than averaged away.

## 6. Limits

- The artifacts remain authoritative and still contain the corrupted bytes.
  This record explains them; it does not correct them. A future decision to
  repair the artifacts themselves would need its own provenance-preserving
  change and would move the audit count.
- The decoded view is text, not a re-serialization: it is not a JSON patch and
  must not be applied back to the artifacts.
- The verifier pins the snapshot at 48 lines / 10 files. It fails if the scope
  changes, which is intentional: a future repair must update this record rather
  than silently diverge from it.
- No claim is made about the historical content beyond its encoding. This pass
  did not re-review the delivered analyses, tool claims, or evidence captures.
- Jev review remains pending.

## 7. Artifacts in this directory

- `steps/HISTORICAL-EVIDENCE-ENCODING-ANNOTATION.md` - this record.
- `manifest.json`, `decoded-lines.json`, `decoded-lines.md` - bindings and
  reading view.
- `decode.mjs` - reproducible decoder and verifier.
- `verify-summary.txt`, `verify.log`, `repo-audit-after.json` - captured results.
