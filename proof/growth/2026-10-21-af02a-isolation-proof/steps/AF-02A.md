# AF-02a — project-scope collision guard: fresh isolation proof (BLOCKED)

**Topic:** AF-02a project scope collision guard
**Recorded:** 2026-10-21
**Source baseline:** `f6759a08`
**Status:** **BLOCKED — no A/B browser isolation pass is claimed.**
Jev review: **pending** (no Jev tooling available; `AGENTS.md` defines no such process).

Goal: *a copied project must never reveal, operate on, overwrite, or clear another
project's data, even where both projects contain a document with the same ID and
SHA-256.*

---

## 1. Result summary

| Gate | Result |
|---|---|
| AF-02a focused source tests at `f6759a08` | **123 passed, 0 failed, 0 skipped** |
| Previous A/B browser proof (`browser-r3`) | PASS 42/42, but at commit `c0a82570` — **before** the session guard landed |
| Fresh A/B browser proof at `f6759a08` | **FAIL** — blocked by the workspace session lock at operation 16 of 46 |
| Browser errors | 0 |
| A–Z row changed | **none** |

**AF-02a remains 0% verified.** The source guards exist and are committed (`865f69a2`),
but the end-to-end isolation journey has not passed since the session-ownership contract
was introduced.

## 2. Why the previous proof is stale

| Run | Commit | Timestamp | Session guard present |
|---|---|---|---|
| `browser-r2` | `bea1d054` | 2026-10-20 12:03 UTC | no |
| `browser-r3` | `c0a82570` | 2026-10-20 12:25 UTC | no |
| `865f69a2` | `865f69a2` | 2026-10-20 23:43 local | **yes — adds `src/studio/persistence/workspaceSessionManager.ts`** |
| `browser-r6` / `browser-r7` (this record) | `f6759a08` | 2026-10-21 | yes |

`git log --diff-filter=A -- src/studio/persistence/workspaceSessionManager.ts` →
`865f69a2`. Every passing A/B run predates it. This is exactly the gap the
`XRAY-LIVE-DELIVERY-TODO.md` item *"Fresh isolated browser proof using synthetic-only
Project A/B data"* exists to catch.

## 3. What the fresh run actually exercised

Scenario: `.temp/af02a/scenario-r7-session-lock-aware.json`, derived from the proven
`scenario-r3-project-switch.json`, retargeted to the supported device scope
(desktop **1280×800**, tablet **834×1112** — phone excluded).

Operations 0–13 passed, covering:

- an isolated empty profile with no imported source;
- synthetic **Project A** and **Project B** holding the **same document ID and the same
  SHA-256** (the collision case);
- an assistant draft in Project A, verified rendered before the switch;
- a **real UI** switch: *Add to assistant → Projects → New project*;
- the assertion that Project A's assistant draft and document name **do not** appear in
  Project B, and that Project A-owned source bytes are **not** rendered while Project B is
  visible.

## 4. The blocker

After the real UI switch, `WorkspaceStartup` mounts the read-only session screen instead of
Studio:

`[data-workspace-access="read-only"]`, heading
`Project is currently open in another window (Read-Only Mode)`.

Clicking **Take Over Session** (real pointer click, not a programmatic DOM click) returns
`still-held`, and the app shows:

> The other window still has this project open. Editing stays locked.

`scripts/fast-cdp.mjs` observed the workspace never returns to `ready`, so the remaining
30 operations cannot run.

### Isolation behaviour under the lock — this part is correct and is real evidence

The read-only screen was asserted to leak **nothing** from the foreign project:

- Project A's assistant draft text is **absent**;
- Project A's synthetic document name is **absent**;
- the editing UI (`#live-assistant-prompt`) is **not mounted** behind the guard.

The app also fails closed rather than opening anyway. That is the intended
`fail-closed` posture and is genuine AF-02a evidence.

### What is NOT established

- Whether this is reachable by a real user is **not** established. The fixture writes
  project state directly through `useStudio.setState(...)` plus `saveCurrentProject()`,
  which bypasses the normal lease-acquire path. That is an artificial way to reach the
  state, so this is **not** claimed as a product defect.
- However, one detail warrants investigation: the screen read
  *"Editing tools stay closed in this window."* **without naming a holder**
  (`foreignHolderId === null`, per `src/studio/workspaceRecoveryScreen.ts`), yet
  `requestTakeover()` still returned `still-held`
  (`src/studio/persistence/workspaceLock.ts:440`). A read-only workspace with no
  identifiable holder and no in-session recovery is a possible liveness gap. This is
  recorded as an **open question**, not a finding.

## 5. Evidence retained

| File | What it shows |
|---|---|
| [`../project-a-before-ui-switch.png`](../project-a-before-ui-switch.png) | Project A assistant draft rendered, desktop 1280×800, before the switch |
| [`../project-b-readonly-session-guard.png`](../project-b-readonly-session-guard.png) | Read-only session guard after the real switch, with no Project A content |
| [`../project-b-takeover-still-held.png`](../project-b-takeover-still-held.png) | After a real "Take Over Session" click: *"The other window still has this project open."* |
| [`../browser-results-r7.json`](../browser-results-r7.json) | Full runner result: `verdict: FAIL`, 16/46 completed, 0 browser errors, 0 cleanup errors |

All fixtures are synthetic: synthetic project ids, a synthetic 16×16 SVG, synthetic
SHA-256 values and synthetic assistant text. **No customer plan, address, model, document
or imagery is used or shown.**

## 6. Failed runs kept out of the completion claim

| Run | Outcome | Kept |
|---|---|---|
| `.temp/af02a/browser-r5` | no results — preview port 8092 already occupied by a stale server from 2026-10-20 21:52 | untracked, for diagnosis |
| `.temp/af02a/browser-r6` | FAIL at op 12 — first isolation-agnostic wait | untracked, for diagnosis |
| `.temp/af02a/browser-r7` | FAIL at op 16 — session-lock-aware | evidence retained above |

No run was made to pass by weakening, skipping or deleting an assertion.

## 7. What the next slice must do

1. Decide the session contract for a fixture (or a real user flow) that changes the mounted
   project: either the fixture acquires/releases its lease legitimately, or the A/B proof is
   restructured to create both projects through the app's own project-creation flow rather
   than by writing store state directly.
2. Answer the open liveness question above: a read-only workspace with no named holder
   should not be unrecoverable in-session.
3. Re-run the full 46-operation journey to a real PASS at desktop + tablet.
4. Only then update `XRAY-LIVE-DELIVERY-TODO.md`. **No A–Z row is to be ticked** — this is
   a source/proof slice, and the checklist explicitly notes it "does not check a broad A–Z
   row".

Verified app completion is unchanged at **10 / 375 (2.7%)**.