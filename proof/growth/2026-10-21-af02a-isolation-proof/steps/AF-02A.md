# AF-02a — project-scope collision guard: fresh isolation proof

**Topic:** AF-02a project scope collision guard
**Recorded:** 2026-10-21
**Base commit for the browser runs:** the fix in §3 was found while working from
`a7b34898`. It is committed as **`6f373539`**, and the authoritative dev journey was
re-run against that commit (§5.1).
**Status:** **PASS — source fix, regression test and browser proof complete.**
Jev review: **pending** (no Jev tooling is available to this session, and `AGENTS.md`
defines no such process). No Jev approval is claimed.

Goal: *a copied project must never reveal, operate on, overwrite, or clear another
project's data, even where both projects contain a document with the same ID and
SHA-256.*

---

## 1. Result summary

| Gate | Result |
|---|---|
| Chrome Web Locks release probe | reproduced the defect: `immediate: "blocked"`, `afterYield: "acquired"` |
| New regression test against the **pre-fix** manager | **FAILS** with `actual: 'read-only'` — proves it guards the defect |
| Same regression test against the **fixed** manager | **PASS** |
| `npm run test:src` (8 batches) | **2687 passed, 0 failed, 0 skipped**, exit 0 |
| `npx tsc --noEmit` | exit 0 |
| `npx eslint` on the three changed files | exit 0 |
| `npm run build` | exit 0 |
| Dev A/B isolation browser proof, re-run at `6f373539` | **PASS 45/45**, 0 browser errors, 0 cleanup errors |
| Production-build switch proof (`preview.mode=built`) | **PASS 21/21**, 0 browser errors, 0 cleanup errors |
| A–Z row changed | **none** |

## 2. The defect

`createWorkspaceSessionManager().acquire(projectId)` released the outgoing session and
opened the incoming one in the same synchronous step:

```ts
previous?.release();
const opening = open(projectId);   // no wait for the browser to free the lock
```

`browserLockBackend()` hands out a grant whose `release()` only resolves the promise
that the `navigator.locks.request` callback is awaiting. Web Locks frees the lock when
that callback unwinds — on a later microtask/task, **not** synchronously. The immediate
`ifAvailable` re-request therefore saw the page's own departing lease as unavailable and
opened the new project in `read-only` mode.

Because nothing else held the lock, `foreignHolderId` was `null`: the recovery screen
named no holder, and **Take Over Session** returned `still-held` (there was no lease to
reclaim and no peer to answer). Any real project switch could strand the workspace in
editing-read-only until a reload.

`createMemoryLockBackend()` frees synchronously (`grant = null` inside `release()`), so
the existing tests could not observe this. That is why the AF-02a proof had not passed
since `865f69a2` introduced the session manager.

### Probe (real engine, synthetic)

`.temp/af02a/probe-weblocks.json`, run through Fast CDP:

```json
{"immediate":"blocked","afterYield":"acquired"}
```

Released a real Web Lock, re-requested with `ifAvailable: true` immediately (blocked),
then again after one macrotask (acquired). This isolates the race from the app and from
any fixture.

## 3. The fix

`LockGrant` now reports when the browser has actually freed the lock, and the session
manager waits for it:

- `src/studio/persistence/workspaceLock.ts`
  - `LockGrant.whenReleased(): Promise<void>` added.
  - `browserLockBackend()` resolves `whenReleased` from the `navigator.locks.request`
    promise, which settles only after the grant callback has unwound.
  - `createMemoryLockBackend()` resolves it immediately (unchanged timing).
  - `WorkspaceLockSession.whenReleased()` added; `openWorkspaceLock` records the freed
    grant on `release()` **and** on an explicit takeover yield.
- `src/studio/persistence/workspaceSessionManager.ts`
  - `acquire()` now `await`s `previous.whenReleased()` before opening the next project.
  - `release()` also awaits it, so `await manager.release()` means the lock is free.

No exclusivity rule was relaxed: `navigator.locks` remains the authority. The change
only waits for a release that was already happening.

## 4. Regression test and its discriminating power

Added to `src/studio/persistence/workspaceSessionManager.scope.test.ts`:

> `waits for the browser to actually free the Web Lock before opening the next project`

It uses a `createDeferredReleaseBackend()` that frees the grant on a later microtask,
mirroring Web Locks instead of the synchronous in-memory backend.

Discrimination was proven by extracting the **pre-fix** manager from `HEAD` and running
the same assertions against it:

```text
✖ strands Project B in read-only mode with no foreign holder
AssertionError [ERR_ASSERTION]: pre-fix manager opened Project B read-only
actual: 'read-only'
```

The committed test therefore fails on the old code and passes on the new code; it is not
a tautology.

## 5. Browser proof

### 5.1 Dev-server A/B isolation journey

Scenario: `.temp/af02a/scenario-r8-post-fix.json` (45 operations), derived from the
previously proven `scenario-r3-project-switch.json`, retargeted to the supported device
scope.

First pass, with the fix still uncommitted: `.temp/af02a/browser-r8/browser-results.json`.

**Authoritative pass, re-run against committed source `6f373539`**:
`browser-results-r10.json` in this directory. The run binding records
`sourceCommitSha: 6f373539172a313f34cbf63b9b6a5c8cb420ecc8` and
`scenarioSha256: 4f7d5d389c7900c10b081af49acf718f0d4f8b6dc55047becd8f3da4e7ebbdee`.
`sourceTreeClean` is still `false` because the three protected planning files
(`LEDGER.json`, `LEDGER.md`, `proof/master-plan.json`) carry pre-existing unstaged
edits; **no app source outside the commit was modified** during the run.

| Property | Value |
|---|---|
| Verdict | **PASS** |
| Operations | **45 / 45** |
| Browser errors | **0** |
| Cleanup errors | **0** |
| Viewports | desktop **1280×800**, tablet **834×1112** (phone excluded) |

Exercised end to end with **synthetic** projects that share one document ID **and** one
SHA-256:

- fixture creates Project A and a shared synthetic document;
- **real UI** switch A→B via *Add to assistant → Projects → New project*;
- assertion that the **read-only guard never mounts** on that switch;
- Project A-owned source bytes injected while B is visible are **not rendered** by B;
- B renders a model only after its own bytes become active;
- Project A's assistant draft, camera, render direction, evidence highlight and component
  read are **not** visible in B; component writes stay isolated; Magic Pencil rejects the
  foreign scope;
- B's own draft is written and stays scoped;
- **real UI** return B→A via the project drawer;
- Project A's draft is restored, Project B's draft is not present;
- assertion that the **read-only guard never mounts** on the return either.

### 5.2 Production build

Scenario: `.temp/af02a/scenario-r9-built-switch.json` (21 operations).
Raw evidence: `.temp/af02a/browser-r9d-built/browser-results.json`.
`launcher-results.json` records `preview: { mode: "built", uri: "http://127.0.0.1:8103/" }`.

The dev A/B fixture imports app source modules, so it cannot run against `dist`. This
second scenario proves the fixed path in the **built** app without module imports: it
reads the persisted project identity (`xray:fencing-job:v2`) and performs two consecutive
real project switches.

| Property | Value |
|---|---|
| Verdict | **PASS** |
| Operations | **21 / 21** |
| Browser errors / cleanup errors | **0 / 0** |
| Distinct project identities | 3 (`job-f9423b0b…` → `job-32eef127…` → `job-680061e7…`) |
| Read-only guard on either switch | **absent** |

### 5.3 Screenshots (inspected)

| File | Viewport | What it demonstrates |
|---|---|---|
| [`../project-b-real-ui-switch-complete.png`](../project-b-real-ui-switch-complete.png) | 1280×800 dev | Workbench mounted immediately after the real A→B switch; no read-only guard. |
| [`../project-b-foreign-state-hidden.png`](../project-b-foreign-state-hidden.png) | 1280×800 dev | Project B active with its own empty assistant prompt; Project A's draft is absent. |
| [`../project-a-after-ui-return.png`](../project-a-after-ui-return.png) | 1280×800 dev | Project A restored after the real B→A return, showing only its own draft. |
| [`../project-a-return-tablet.png`](../project-a-return-tablet.png) | 834×1112 dev | Tablet layout after the return: draft restored, no foreign draft, no overflow. |
| [`../built-switch-2.png`](../built-switch-2.png) | 1280×800 built | Production build after the second real switch; workbench live, no read-only guard. |

All fixtures are synthetic: synthetic project ids, a synthetic 16×16 SVG, synthetic
SHA-256 values and synthetic assistant text. **No customer plan, address, model, document
or imagery is used or shown.**

## 6. History — this record supersedes a BLOCKED conclusion

Commit `a7b34898` recorded this topic as **BLOCKED**, with the read-only screen treated as
a possible fixture artefact and *not* claimed as a product defect. That conclusion is now
**superseded**:

- the defect is in the product's own release→acquire sequence, not in the fixture;
- it is reproduced independently of the app by the Web Locks probe in §2;
- it is fixed and regression-tested in §3–§4;
- both browser proofs now pass.

The earlier evidence is retained unchanged:
[`../project-b-readonly-session-guard.png`](../project-b-readonly-session-guard.png) (the
guard, leaking nothing), [`../project-b-takeover-still-held.png`](../project-b-takeover-still-held.png)
(`still-held` after a real Take Over click) and
[`../browser-results-r7.json`](../browser-results-r7.json).

One part of the earlier record stands and is itself positive AF-02a evidence: under the
read-only guard the app exposed **none** of the foreign project's draft, document name or
editing UI, and failed closed.

## 7. What this does **not** claim

- **No A–Z row is ticked.** AF-02a is a source/proof topic; the live delivery note states
  it "does not check a broad A–Z row".
- No claim of broad project isolation, production readiness, code compliance or
  engineering validity.
- The dev A/B journey proves isolation for the states it exercises. It is not an
  exhaustive proof over every studio surface.
- Multi-window takeover across two real tabs is not re-proven here; the built proof uses
  sequential switches in one window.

## 8. Remaining limits

- The authoritative dev journey was re-run after committing, at
  `sourceCommitSha: 6f373539`. The runner still records `sourceTreeClean: false`, because
  the three protected planning files (`LEDGER.json`, `LEDGER.md`,
  `proof/master-plan.json`) carry pre-existing unstaged edits that this topic must not
  touch. No app-source file outside `6f373539` was modified during that run.
- `scripts/run-fast-cdp.ps1` still exits 1 at its final `sha256-manifest.json` step
  because `Get-FileHash` is unresolvable in this PowerShell session. The browser verdict,
  run binding, screenshots and counts are written before that step; only the launcher's
  final manifest is affected.
- Verified app completion is unchanged at **10 / 375 (2.7%)**.
