# Walkthrough encoding repair pass

**Topic:** evidence-trail encoding integrity
**Recorded:** 2026-10-21
**Status:** **PASS — the living log is repaired with an exact-inverse transform; historical
evidence snapshots were deliberately not rewritten.**
Jev review: **pending** (no Jev tooling is available to this session, and `AGENTS.md` defines
no such process). No Jev approval is claimed.

---

## 1. The fault

`walkthrough.md` was written through a pipeline that decoded UTF-8 bytes as cp1252 and then
saved the resulting characters back as UTF-8. Each non-ASCII character therefore appears as
two or three characters:

| Intended | UTF-8 bytes | cp1252 rendering | UTF-8 size of the damaged form |
|---|---|---|---|
| `—` em dash, U+2014 | `E2 80 94` | U+00E2 U+20AC U+201D | 6 bytes |
| `–` en dash, U+2013 | `E2 80 93` | U+00E2 U+20AC U+201C | 6 bytes |
| `§` section, U+00A7 | `C2 A7` | U+00C2 U+00A7 | 4 bytes |
| `×` multiply, U+00D7 | `C3 97` | U+00C3 U+2014 | 4 bytes |
| `≥` greater-equal, U+2265 | `E2 89 A5` | U+00E2 U+2030 U+00A5 | 6 bytes |

The damage is **reversible with no information loss** because cp1252 is a total mapping over
the bytes that occur in UTF-8 text.

## 2. The transform

```js
// The fault, forward:
forwardCorrupt(text) === Buffer.from(text, "utf8") decoded byte-by-byte through cp1252

// The repair, inverse:
repair(text) === every cp1252 character back to its byte, then Buffer.from(bytes).toString("utf8")
```

A line is accepted only when **both** hold:

1. `repair(line)` returns a string with no U+FFFD replacement character.
2. `forwardCorrupt(repair(line)) === line`, byte for byte.

Condition 2 makes the repair provably content-preserving: re-applying the original fault to
the repaired line reproduces the damaged line exactly. A line that mixes correct non-ASCII
text with mojibake fails both conditions and is rejected rather than partially repaired.

## 3. Result

| Property | Before | After |
|---|---|---|
| Corrupted lines in `walkthrough.md` | **203** | **0** |
| Lines changed | — | **203** (203 flagged, 0 skipped) |
| Exact-inverse round trip | — | **203 / 203** |
| U+FFFD replacement characters | 0 | 0 |
| Residual signature sequences | 203 lines | **0** |
| Line endings | LF | LF (preserved) |
| File size | 210,946 bytes | 209,566 bytes |

The 1,380-byte reduction is the expected consequence of collapsing three-character mojibake
back to one character. No line was added, removed or reordered by the repair itself; the
only later edits are the entry that records this pass.

Raw evidence in this directory:

- `audit-before.txt` — tracked-text audit before the repair (`walkthrough.md` 203 flagged).
- `audit-after.txt` — the same audit after the repair (`walkthrough.md` absent; 11 files,
  49 lines remain elsewhere).
- `repair-summary.txt` — the repair run's own assertions.

## 4. What was repaired and what was not

The repository-wide audit covers tracked files only, filters by text extension and rejects
files containing a NUL byte in the first 8 KB, so binary proof artifacts (PNG, PDF, ZIP,
WASM, fonts) cannot produce false positives.

**Before:** 20,015 tracked files, 12,222 scanned as text, **12 affected files, 252 corrupted
lines, 252 repairable.**

### Repaired

`walkthrough.md` — the living, append-only proof ledger. Its purpose is current readability,
and the repair is exact, so repairing it restores intent without altering meaning.

### Deliberately not repaired (48 lines)

| File | Lines |
|---|---|
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-e173b12b942c/native-evidence.json` | 33 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-correction-e173b12b942c/delivered-answer.md` | 5 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34/prompt.txt` | 2 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34/supplied-evidence.json` | 2 |
| `proof/growth/2026-09-10-tool-audit/provider-fixed.json` | 1 |
| `proof/growth/2026-09-10-tool-audit/provider-verified.json` | 1 |
| `proof/growth/2026-09-13-industry-agents/hvac/final-tool-claims/changes.patch` | 1 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34/delivered-answer.md` | 1 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/bundled-native-review-7a55db807d34/sent-input.json` | 1 |
| `proof/growth/2026-09-13-industry-agents/quantity-surveying/native-bom-review-final-e173b12b942c/delivered-answer.md` | 1 |

These are **snapshots of what was actually submitted or received** by an industry-agent run.
Rewriting them would change the historical record to something that was never delivered, which
would weaken rather than strengthen the evidence. The correct remedy is a bounded annotation
or regeneration pass that states what the delivered bytes were and what they were meant to
say — not a silent byte rewrite in an unrelated commit.

### Not repaired, needs its own tested slice (1 line)

`src/studio/assistant/finalToolClaims.test.ts` — a synthetic fixture string containing one
corrupted dash. It is a source file with behavioural effect, so it must be changed with its
test run, not folded into a documentation commit.

### Out of scope

- `.vercel/output/**` — generated build output, not tracked source intent.
- `xray-engine/**` — a local duplicate mirror excluded by `.git/info/exclude`;
  `git ls-files` returns 0 entries for it. It is not a repository defect and was not touched.
- Binary proof artifacts — excluded by extension and NUL detection.

## 5. Verification

- The repair script asserts, before writing: every flagged line is repairable, every repair
  round-trips exactly, the flagged count equals the changed count, no U+FFFD is introduced,
  and no signature sequence remains. Any failed assertion aborts without writing.
- Post-write independent check: `signature matches: 0`, `U+FFFD: 0`.
- The audit re-run confirms `walkthrough.md` no longer appears among affected files.
- A reviewer can reproduce the claim from git alone: for every changed line,
  `forwardCorrupt(newLine)` must equal the old line from the parent commit.

## 6. What this does not claim

- No A–Z row is ticked. Verified app completion is unchanged at **10 / 375 (2.7%)**.
- No claim that the remaining 48 historical evidence lines are correct or acceptable; they are
  recorded as an open defect with exact locations, not resolved.
- No claim of repository-wide encoding cleanliness: 11 tracked text files still carry 49
  corrupted lines, all listed above.
- No Jev approval is claimed; Jev review is pending.
