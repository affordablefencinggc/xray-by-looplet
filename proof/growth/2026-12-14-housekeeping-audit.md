# Repo, Sibling Clone & Coordination-Board Housekeeping Audit (#48)

**Date:** 2026-12-14  
**Auditor:** Worker C3 (`C:\repos\xray-engine-codex-t1`)  
**Policy:** Read-only sibling repository audit — **zero folders deleted**. Stale coordination-board claims (`> 12h`, Oct–Nov 2026) released via `node scripts/coord/board.mjs release --chat <name>`, keeping active Sprint C / peer claims intact.

---

## 1. Executive Summary (`C:\repos\xray-engine*`)

- **Total sibling folders audited:** `33`
- **Total disk footprint:** **`189.95 GB`** (`194,507.6 MB`)
- **Classification breakdown:**
  - **(a) Active repo (`1` folder, `19.70 GB`):** `xray-engine-codex-t1` (`feature/architect-stair-direction-dec12`) — active Sprint A/B/C hardening workspace.
  - **(b) Dirty or Unpushed (`25` folders, `148.44 GB` — DO NOT DELETE without Daniel's review):**
    - `16` folders with uncommitted/untracked changes (`Dirty > 0`), including active peer `xray-engine-opencode` (`feature/assistant-full-app-control`, `opencode-fullapp` on coordination board).
    - `9` folders with clean working tree (`Dirty = 0`) **but `1` to `241` unpushed local commits** (`Unpushed > 0`).
  - **(c) Clean & Fully Merged / Empty (`7` folders, `21.81 GB` — exact safe removal candidates for Daniel's approval):**
    - `3` clean Git clones (`Dirty = 0`, `Unpushed = 0`, **`21.76 GB`** total): `xray-engine-codex-t1-atrium-build`, `xray-engine-codex-t1-office-build`, `xray-engine-codex-t1-viz-build`.
    - `4` non-Git scratch/archive directories (`NO_GIT`, `Dirty = 0`, `Unpushed = 0`, **`0.05 GB`** / `53.8 MB` total): `xray-engine-codex-b-n13-n08-diagnostics-2026-10-30`, `xray-engine-codex-b-scratch-20261026`, `xray-engine-n11-reproof-retries`, `xray-engine-proof-archive-20261019`.

---

## 2. Classification Tables

### (a) Active Repository (Keep)

| Folder | Size (MB / GB) | Git | Branch | Dirty | Unpushed | Notes |
|---|---:|---|---|---:|---:|---|
| `xray-engine-codex-t1` | 20,172.6 MB (19.70 GB) | OK | `feature/architect-stair-direction-dec12` | 7* | 322 | Active Sprint A/B/C repository (*in-flight Sprint C worker files) |

### (b) Dirty or Unpushed — DO NOT DELETE (Requires Daniel's Review)

#### (b1) Uncommitted / Untracked Changes (`Dirty > 0`)

| Folder | Size (MB / GB) | Branch | Dirty | Unpushed | Notes / Sample Unpushed |
|---|---:|---|---:|---:|---|
| `xray-engine` | 9,262.2 MB (9.05 GB) | `codex/automatic-live-plan-trace-20261017` | 1 | 62 | `37218035f chore(security): add repo .githooks/pre-push...` |
| `xray-engine-b0` | 6,802.3 MB (6.64 GB) | `merge/wave-1108af` | 2 | 2250 | `464fdc6f3 docs(register): wave 152: T-14 and Z-01...` |
| `xray-engine-codex-1` | 5,620.2 MB (5.49 GB) | `feature/proof-r09-1105` | 47 | 9 | `316873caa proof(R-09): picked distance read...` |
| `xray-engine-codex-b` | 4,459.3 MB (4.35 GB) | `feature/electrical-n01-alias-model` | 151 | 0 | Uncommitted electrical alias work |
| `xray-engine-codex-b-electrical` | 3,903.5 MB (3.81 GB) | `feature/electrical-n01-alias-model` | 13 | 0 | Uncommitted electrical work |
| `xray-engine-codex-b-n13` | 4,169.1 MB (4.07 GB) | `feature/electrical-n11-security-schedule` | 1 | 34 | `afecf588f proof(N-11): pin wave 31 recheck...` |
| `xray-engine-codex-chrome` | 4,282.1 MB (4.18 GB) | `feature/chrome-checklist-audit` | 53 | 71 | `d1ac9059c qa: clarify Revision Delta footprint rows` |
| `xray-engine-codex-t2` | 10,495.2 MB (10.25 GB) | `feature/electrical-handover` | 861 | 14 | `5c5d9525e Merge integration e6fe47a5` |
| `xray-engine-opencode` | 7,328.6 MB (7.16 GB) | `feature/assistant-full-app-control` | 9 | 0 | **Active peer** (`opencode-fullapp` on coordination board) |
| `xray-engine-proof-archive-20261020` | 1,023.4 MB (1.00 GB) | `codex/automatic-live-plan-trace-20261017` | 21 | 0 | Archived proof snapshot with uncommitted files |
| `xray-engine-w-assistant` | 6,727.5 MB (6.57 GB) | `feature/proof-r14-r09-tick-1111` | 1 | 7 | `a85df493a proof(R-09): both expiry checks...` |
| `xray-engine-w-editor` | 6,822.7 MB (6.66 GB) | `feature/proof-u02-tick-1111` | 4 | 410 | `194721276 proof(U-02 tick): the journey...` |
| `xray-engine-w-lifecycle` | 6,705.5 MB (6.55 GB) | `feature/proof-b08-x10-tick-1111` | 47 | 2 | `16d542105 proof(B-08): corrected prediction...` |
| `xray-engine-w-quality` | 6,785.1 MB (6.63 GB) | `feature/proof-z03-analysis-1110` | 12 | 705 | `69d77cad4 Merge integration tip d622c1c63...` |
| `xray-engine-w-reprove` | 6,770.3 MB (6.61 GB) | `feature/proof-z01-1110` | 1 | 14 | `c7bd72975 proof(Z-01 analysis): the identity census...` |
| `xray-engine-w-services` | 6,769.3 MB (6.61 GB) | `feature/proof-i07-1110` | 5 | 403 | `045fa9b5e Merge integration tip d622c1c63...` |

#### (b2) Clean Working Tree (`Dirty = 0`) with Unpushed Local Commits (`Unpushed > 0`)

| Folder | Size (MB / GB) | Branch | Dirty | Unpushed | Sample Unpushed Commit |
|---|---:|---|---:|---:|---|
| `xray-engine-claude` | 2,866.6 MB (2.80 GB) | `feature/engine-framing-fit-claude-1110` | 0 | 2 | `77c248246 Add an explicit single stud row option...` |
| `xray-engine-codex-actionlog` | 2,929.6 MB (2.86 GB) | `feature/p09-compiled-preview-smoke-dec04` | 0 | 229 | `9eebffd20 Add isolated loopback smoke...` |
| `xray-engine-codex-coverage-generate` | 6,781.5 MB (6.62 GB) | `feature/finish-line-register-parity-trial` | 0 | 1 | `43e40849a proof(register): preserve the locally...` |
| `xray-engine-codex-coverage-review` | 6,824.1 MB (6.66 GB) | `feature/p09-cancel-census-dec04` | 0 | 115 | `54f2acab0 Propose and verify the P-09 cancellation...` |
| `xray-engine-codex-p09-stock-check` | 6,833.7 MB (6.67 GB) | `feature/p09-stock-check-fixture` | 0 | 1 | `f41198539 test(P-09): stage the two integration...` |
| `xray-engine-codex-t1-walk-build` | 7,425.6 MB (7.25 GB) | `feature/python-cad-local-preview` | 0 | 1 | `4bcfaaaf4 Generate and inspect service routes...` |
| `xray-engine-codex-t3` | 6,797.9 MB (6.64 GB) | `feature/p10-transport-independent-dec04` | 0 | 241 | `708f70115 proof(P-10): record passing three-case...` |
| `xray-engine-oc-a` | 6,848.0 MB (6.69 GB) | `feature/oc-u01-q05` | 0 | 26 | `f6907cba6 proof(Z-11): the README and the tick-ready...` |
| `xray-engine-w-plan` | 6,783.8 MB (6.62 GB) | `feature/proof-d11-review-1110` | 0 | 17 | `2e16ab0be proof(D-11): proof-expiry on the committed...` |

### (c) Clean & Fully Merged / Empty — Exact Safe Removal Candidates for Daniel's Approval

All `7` folders below have **`Dirty = 0`** and **`Unpushed = 0`** (reclaiming **`21.81 GB`** once approved):

| Folder | Size (MB / GB) | Git State | Branch | Dirty | Unpushed | Safe Candidate Reason |
|---|---:|---|---|---:|---:|---|
| `xray-engine-codex-t1-atrium-build` | 7,439.1 MB (7.26 GB) | OK | `feature/office-studio-preview` | 0 | 0 | Old build clone; 0 uncommitted, 0 unpushed |
| `xray-engine-codex-t1-office-build` | 7,422.0 MB (7.25 GB) | OK | `feature/python-cad-office-preview` | 0 | 0 | Old build clone; 0 uncommitted, 0 unpushed |
| `xray-engine-codex-t1-viz-build` | 7,422.1 MB (7.25 GB) | OK | `feature/python-office-viz-preview` | 0 | 0 | Old build clone; 0 uncommitted, 0 unpushed |
| `xray-engine-codex-b-n13-n08-diagnostics-2026-10-30` | 2.2 MB (0.00 GB) | NO_GIT | — | 0 | 0 | Empty/scratch diagnostics folder (Oct 30) |
| `xray-engine-codex-b-scratch-20261026` | 40.2 MB (0.04 GB) | NO_GIT | — | 0 | 0 | Scratch artifact folder (Oct 26) |
| `xray-engine-n11-reproof-retries` | 3.6 MB (0.00 GB) | NO_GIT | — | 0 | 0 | Old reproof retries folder |
| `xray-engine-proof-archive-20261019` | 7.8 MB (0.01 GB) | NO_GIT | — | 0 | 0 | Old proof archive snapshot (Oct 19) |

---

## 3. Coordination Board Pruning (`C:\repos\xray-coordination\board.json`)

Executed `node scripts/coord/board.mjs release --chat <name>` for all 5 stale (`> 12h`, Oct–Nov 2026) claims:
- `codex-1` (since `2026-10-31T14:00:22.046Z`) → **Released**
- `wk-r14` (since `2026-11-09T19:02:19.283Z`) → **Released**
- `wk-ph01` (since `2026-11-10T12:04:32.721Z`) → **Released**
- `wk-b12` (since `2026-11-09T19:29:18.446Z`) → **Released**
- `wk-t14z` (since `2026-11-10T15:42:37.935Z`) → **Released**

Verified `node scripts/coord/board.mjs status` after pruning retains only the two active Dec 14 claims:
1. `gemini-sprint-a-hardening` (`feature/architect-stair-direction-dec12`, since `2026-12-14T15:59:04.045Z`) — **Intact**
2. `opencode-fullapp` (`feature/assistant-full-app-control`, since `2026-12-14T15:44:38.187Z`) — **Intact**
