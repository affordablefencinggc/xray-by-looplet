# X-Ray Engine Finish Line — Deep Analysis & Parallel Agent Mapping

**Generated**: 2026-12-04  
**Current HEAD**: `464fdc6f3` — wave 152, 102 of 375 verified  
**Target**: Wednesday 18 November 2026 (39 working days from 23 September 2026)

---

## 1. Current Status Snapshot

### Git State
- **Branch**: `codex/automatic-live-plan-trace-20261017` (integration branch)
- **Current tip**: `464fdc6f3` — wave 152 merge (T-14 + Z-01 ticked)
- **12 open lanes** working in parallel (see Lane Map below)
- **13 retirement clones** awaiting cleanup per section 9 of handover

### A-Z Register Coverage (2026-10-29 reconciliation)
| State | Rows | % | Notes |
|-------|------|----|-------|
| **verified** | **102** | 27.2% | Ticked rows with full proof |
| partial | 107 | 28.5% | Implemented with named boundary |
| gap | 188 | 50.3% | Capability not implemented |
| dependency-blocked | 19 | 5.1% | Account/service credential pending |
| failed | 1 | 0.3% | Q-13 installed-app verification |
| **Total** | **375** | 100% | Across 28 categories, 68 profiles |

**Key observation**: 109 rows expired in waves 73-90 and re-proved; waves 73-89 added 24 verified rows via expiry re-runs.

---

## 2. Finish Line — All 6 Conditions Must Be True

From `FINISH-LINE.md` Section "The finish line (all must be true)":

| # | Condition | Status | Critical Path |
|---|-----------|--------|---------------|
| 1 | **Closeout ledger SC-01..20 all [[done]]** | 14 done, 4 partial, 2 pending | ✅ Partially complete |
| 2 | **Signed installer passes DAY-01..08 at 1024×768/768×1024** | Q-13 currently failed | ❌ Blocking Section 6 |
| 3 | **Clean shutdown — native graceful-shutdown gate passes** | Currently fails | ❌ Blocking Section 1 |
| 4 | **LATEST-VERIFIED-BUILD.md points at signed build** | Points at 8e14ac427 from 9 Sep | ❌ Needs update |
| 5 | **Fence → quote chain with real job, gate hardware prices** | Missing hardware prices, acceptance cases | ⚠️ In progress, Section 3 exit |
| 6 | **All in-scope TODOs ticked, rest moved to POST-V1-BACKLOG** | Partial — many still open | ⚠️ Ongoing |

---

## 3. Finish Line Timeline (Working Days Only)

```
Day 0:  Thu 24 Sep  — Ledger hygiene & scope freeze
Day 1-4:  Fri 25 Sep – Wed 30 Sep  — Stability blockers (Section 1)
Day 5-11:  Thu 1 Oct – Mon 12 Oct   — Industry worksheets closeout (Section 2)
Day 12-19:  Tue 13 Oct – Thu 22 Oct  — Fencing & estimating (Section 3)
Day 20-27:  Fri 23 Oct – Tue 3 Nov   — Everyday workspace & recovery (Section 4)
Day 28-34:  Wed 4 Nov – Tue 10 Nov   — Assistant reliability (Section 5)
Day 35-39:  Wed 11 Nov – Wed 18 Nov  — Release (Section 6) ← TARGET DATE
```

**Critical risk**: Code-signing certificate (OV: 1–5 biz days, EV: 1–2 weeks) — **only external item on critical path**.

---

## 4. Maximum Parallel Agents — Lane Map & Safe Commit Points

### Agent Structure (from HANDOVER-CHIEF-2026-10-31.md Section 2)

| Lane | Clone Location | Topic Ownership | Status 2026-10-31 |
|------|---------------|-----------------|-------------------|
| **chief** | `C:\repos\xray-engine-b0` (scratch merge clone) | merge, gates, register, counts | Running — waves 41–52 merged |
| **w-editor** | `C:\repos\xray-engine-w-editor` | drawing editor C/D rows, T-02/06/14/15 | Active: C-02 SPLINE import |
| **codex-1** | `C:\repos\xray-engine-codex-1` | imports & exchange (I rows) | Active: I-10 branch; 4 deliveries waiting |
| **codex-b** | `C:\repos\xray-engine-codex-b` | electrical N-01 to N-14 | Active: N-06; proof-only deliveries |
| **codex-t2** | `C:\repos\xray-engine-codex-t2` | independent review | Idle — owes review waves 36–40 |
| **chrome-qa** | `C:\repos\xray-engine-codex-chrome` | browser checks | Idle — 5 checks queued (Section 6) |
| **w-services** | `C:\repos\xray-engine-w-services` | 3D review R-03, R-09, R-12 | NOT RUNNING (killed 2026-10-31) |
| **w-assistant** | `C:\repos\xray-engine-w-assistant` | support report, X-10, Z-11 | Not running |
| **w-quality** | `C:\repos\xray-engine-w-quality` | pricing E rows, quote PDF | Not running |
| **w-lifecycle** | `C:\repos\xray-engine-w-lifecycle` | Z-01, Q-11, Z-13 | Not running |
| **w-plan** | `C:\repos\xray-engine-w-plan` | plan-trace, wall framing | Not running |
| **w-field** | (reuse clone) | construction F rows, 3D viewers | Not running |

### Port Allocation
- **Lanes**: ports 8121–8139 (19 ports for 12 lanes, some shared)
- **Chief dev server**: port 8140 (re-runs)
- **chrome-qa**: port 8135

### Disk Throttle
- **Free disk**: ~74 GB of 1.9 TB
- **Per clone**: ~3–4 GB with node_modules
- **Maximum live clones**: 8 (keeps ~32 GB free)
- **Cleanup rule**: Delete merged clones immediately (section 9)

---

## 5. Safe Commit Checkpoints (Per Handover Rules)

### Rule 8 from Handover: Every commit/push/merge ends with:
```
# checkpoint: <label>
```

### Chief Loop Safe Points (Section 3):

| Step | Action | Checkpoint Label | What Must Pass |
|------|--------|-----------------|----------------|
| 3.1 | Merge a wave | `# checkpoint: merge-<x>` | tsc 0, `run-src-tests.mjs` 0 fail, `npm run build` 0, proof-expiry N/N current |
| 3.2 | Tick a new row (verified) | `# checkpoint: H1` | Proof package with README + pin line; chief re-run on merged tree |
| 3.3 | Re-pin expired row | `# checkpoint: re-run <date>` | Lane re-runs harness unchanged; pin line added; `--register` N/N |
| 3.4 | Integration merge | `# checkpoint: wave<N>-...` | `git merge --ff-only` from scratch clone; `git push github` |
| 3.5 | Gates script | `gates.sh` runs: tsc, src-tests, build, proof-expiry, proof-expiry --register | All rc.txt must say "done" |

### Per-Row H0/H1/H2 Pattern (from CLAUDE.md):

| Phase | Description | Checkpoint |
|-------|-------------|------------|
| **H0** | Code + test commit. Register new suite in `scripts/src-test-files.json`. Break fix on purpose — new test goes red. | `# checkpoint: H0-<row>` |
| **H1** | Proof + tick commit. Create proof record first, edit row, run planning suites, commit proof package (checked rows must name tracked paths). | `# checkpoint: H1-<row>` |
| **H2** | Commit-pinned `verify.mjs` + `verification.log`, then push. | `# checkpoint: H2-<row>` |

### Board Claim Safe Points (from `scripts/coord/board.mjs`):

| Action | Command | Safe When |
|--------|---------|-----------|
| **Claim files** | `claim --chat <name> --paths a,b --plan "..." --branch <feature>` | No clash from other chats; STALE if >12 h old |
| **Check conflicts** | `check --chat <name> --paths a,b` | Exit 0 if no other chat claimed paths |
| **Release on commit** | `release --chat <name> [--paths a,b]` | Files freed for other agents |

---

## 6. Parallelization Strategy — Maximum Efficiency

### Current Active Lanes (Priority Order from Handover Section 7):

1. **chief** — merge waves, run gates, maintain register
2. **w-editor** — C-02 SPLINE import (feature/editor-c01-c02-followups), then D-12 features
3. **codex-1** — I-10 (referenced files), I-08 (sheet exports), I-04 (BCF)
4. **codex-b** — electrical N rows (proof-only, stays partial)
5. **w-quality** — E rows (quote PDF, Amount column fix)
6. **w-lifecycle** — Z-01, Q-11, Z-13 lifecycle
7. **w-plan** — plan-trace, wall framing
8. **w-assistant** — X-10, Z-11, Z-08
9. **w-services** — R-09 scale check, R-03, R-12 Float32
10. **w-field** — construction F rows (13 of 14 left: F-01, F-03 first)

### Idle Lanes (awaiting triggers):
- **codex-t2** — review only; resumes after each wave pair
- **chrome-qa** — runs after each pair of waves (Section 6)
- **w-services** — restart when Daniel permits (killed 2026-10-31)
- **w-assistant** — restart when needed
- **w-quality** — restart when needed
- **w-lifecycle** — restart when needed
- **w-plan** — restart when needed
- **w-field** — restart when needed

### Maximum Parallel Efficiency Rules:

| Rule | Source | Consequence |
|------|--------|-------------|
| **One writer per shared file** | Handover §2 invariant 4 | `PROFESSIONAL-A-Z-CHECKLIST.md`, `scripts/src-test-files.json`, `package.json` claimed by chief only |
| **Never rebase integration branch** | §2 invariant 2 | Only `git merge --ff-only`; rebase blocked |
| **Claim before edit** | §3 rule 3 | `board.mjs claim` must succeed; STALE >12h = wait |
| **No worktrees ever** | §2 invariant (working rules) | Blocked; use separate clones in sibling folders |
| **Max 8 live clones** | §8 throttles | Disk: 74 GB free, ~3–4 GB per clone |
| **Headless only** | §8 throttles | Browser evidence at desktop 1280×800, tablet 834×1112 |
| **Every commit ends `# checkpoint:`** | §3.5 template | Mandatory for gate scripts and chief loop |

---

## 7. Critical Path & Safe Point Summary

### Current Bottlenecks (in finish-line order):

| Priority | Blocking Item | Owner | Safe Point to Unblock |
|----------|--------------|-------|----------------------|
| 1 | **Code-signing certificate** | External | Order OV (1–5 days) or EV (1–2 weeks) — **by Fri 25 Sep deadline** |
| 2 | **Section 1: Hydration defect (SC-09)** | Chief | Fix dev reload 135/135; graceful-shutdown gate pass |
| 3 | **Section 2: HVAC SC-12/13/14** | w-services / w-quality | Ruling on mass without velocity; SC-13 depends on SC-12 |
| 4 | **Section 3: Gate hardware prices** | w-quality | Add to Looplet CRM price list — by Fri 9 Oct |
| 5 | **Section 3: Real fence job** | w-field | Provide drawing + site notes — by Fri 16 Oct |
| 6 | **Section 4: 10-tab audit + DAY-TO-DAY** | w-plan / w-field | Complete all SC-01..08 (minus SC-05 SC-06 → backlog) |
| 7 | **Section 5: Assistant MCP SC-02..07** | w-assistant | MiniMax roofing/QS turns pass |
| 8 | **Section 6: Signed exe + installed-app verification** | chief | Q-13 fix, Z-02/Z-03 verification |

### Parallelization Opportunity Matrix:

| Workstream | Can Run In Parallel With | Requires First |
|------------|-------------------------|---------------|
| **Codex I-08 / I-14 sheet exports** | codex-1 I-10 | Integration base must include C-02 spline import |
| **Electrical N-rows (codex-b)** | w-quality E-rows | No shared files; separate clones |
| **3D review R-rows (w-services)** | w-lifecycle lifecycle rows | Requires 3D viewer fixes first |
| **Price PDF E-rows (w-quality)** | w-editor C-11 wall params | No file collision; separate concerns |
| **Browser QA (chrome-qa)** | Any lane | Runs after wave pair merges |
| **Proof expiry re-runs** | All lanes | Runs when chief detects expirations (§3.3) |

---

## 8. Recommended Immediate Actions (Next 5 Safe Points)

### Safe Point 1 — Certificate Acquisition (Today)
```
# Action: Order code-signing certificate
# Deadline: Fri 25 Sep 2026 (per FINISH-LINE.md decisions table)
# Impact: Unblocks entire Section 6 release path
# Owner: Chief (or delegate)
```

### Safe Point 2 — Section 1 Stability Fix (This Week)
```
# Action: Fix hydration measurement SC09RR-RELOAD-11 on Dans1
# Action: Fix native graceful-shutdown gate (window-close after share/email/CDP)
# Checkpoint: SC-09 passes 135/135 dev reload; app closes 10/10 clean
# Owner: Chief + w-editor (hydration) + w-services (shutdown gate)
```

### Safe Point 3 — Wave 41 Delivery (Next Merge Window)
```
# Action: Merge codex-1 I-08 (sheet exports) + I-14 (loss reports)
# Checkpoint: `# checkpoint: merge-41` → gates all pass → push github
# Impact: Frees C-02 for editor; expires D-03 D-07 D-08 D-13 D-15 rows
# Owner: codex-1 chief merge
```

### Safe Point 4 — Gate Hardware Prices (Fri 9 Oct)
```
# Action: Add gate hardware + timber double-gate prices to Looplet CRM
# Checkpoint: `# checkpoint: prices-added` → Section 3 exit clear
# Owner: w-quality
```

### Safe Point 5 — Fence Job Evidence (Fri 16 Oct)
```
# Action: Capture real fence job with drawing + site notes
# Checkpoint: `# checkpoint: fence-job` → Section 3 exit → Section 4 starts
# Owner: w-field + w-editor (drawing integration)
```

---

## 9. Parallel Agent Coordination Protocol

### Daily Rhythm (per Handover §12):

1. **09:00** — Chief runs `board.mjs status`; reads outbox tail
2. **Every 10 min** — While lanes work: `board.mjs status`, `git log --oneline -3`, `df -h /c`
3. **Nudge idle lanes** — Message if stale >12h or not starting
4. **End of day** — Chief appends to `FINISH-LINE.md` line 5; runs `node progress-page.mjs`

### Collision Avoidance:

| Scenario | Resolution |
|----------|------------|
| Two agents claim same files | Wait for first to release; message chat |
| Agent's claim goes STALE (>12h) | Message before assuming freedom |
| File collision during edit | Stop immediately; message owner |
| Integration merge conflict | Chief resolves via `git merge --ff-only`; lanes re-merge before next piece |

### Evidence Standards (what "done" means at each safe point):

- **Code diff + executed test/log** — H0
- **Red test first, fix, deliberate breaks caught** — H0
- **Browser journey green at 1280×800 and 834×1112** — H1
- **Expected-red run documented** — H1
- **README with limits + pin line** — H1
- **Chief re-run on merged tree** — H1 tick
- **Proof expiry check green** — H1 sustainability
- **Registered paths only in proof** — No synthetic fixtures in public proof

---

## 10. Final Finish Line Projection

**Current velocity**: 3.57 rows verified / day (calendar time, last 7 days)  
**Rows remaining to verify**: 273 (375 - 102)  
**Estimated finish (proof only)**: ~76 days from 11 Nov 2026 → **~26 Dec 2026**

**But critical path items can accelerate or delay**:

| Scenario | Impact on Finish Date |
|----------|----------------------|
| Code-signing certificate ordered today | No delay (1–5 days OV) |
| Section 1 hydration fix this week | Moves all later sections forward |
| Gate hardware prices by 9 Oct | Unblocks Section 3 → Section 4 earlier |
| All 19 dependency-blocked rows resolved | Removes clock stop on A, V, Z categories |
| **Optimal**: All above + code-signing on day 1 | **Finish: Wed 18 Nov 2026 (target)** |
| **Worst**: Certificate delay + SC-09 slip | **Finish: Late Jan 2027** |

**Conclusion**: The finish line is achievable by 18 Nov 2026 **if and only if**:
1. Code-signing certificate ordered immediately (Fri 25 Sep deadline)
2. Section 1 hydration defect fixed within first week
3. Gate hardware prices supplied by 9 Oct
4. No further unexpected blockers in Sections 4–6

---
*Mapping complete. Next: initiate certificate acquisition and Section 1 hydration fix at first safe point.*