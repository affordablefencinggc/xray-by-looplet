# Delivery — `feature/review-issues`

Integration base fetched for this delivery: `6bdf2f330dcec6a0a9e8db6d5990a4e8ad1ec2a3` (`codex/automatic-live-plan-trace-20261017`), already an ancestor of this branch. U-04 H2 proof tip before this note: `f9b5b3ec420771df53f4444e3327d5b3dcd93861`. The branch includes the Topic 3 work in the order requested, with U-04 last. The chief re-gates and merges; this note does not change the chief-owned register, coverage or test manifest.

## Row recommendations for the chief's re-gate

The checklist at this branch base records R-03/R-09/R-10/R-11/R-12/R-13 as gaps; R-04 through R-08 and R-14 are partial. No before/after state was written to the checklist by Codex B. Based on the evidence below, the proposed after-state for each is partial; no row is claimed closed here.

| Row | Before | Proposed after | Remaining boundary |
|---|---|---|---|
| R-03 | gap | partial | Open and non-manifold cuts are uncapped; authored settings persist by project revision rather than a camera snapshot. |
| R-04 | partial | partial | Source and catalog schemas lack discipline/phase data; authored visibility is not part of the camera snapshot. |
| R-05 | partial | partial | An authored element exposes its parameters, not source drawing evidence; catalogued reconstruction opens its source region. |
| R-06 | partial | partial | Mesh scan uses documented face/pair caps and tolerance and detects a limited class of duplicate/floating faces. |
| R-07 | partial | partial | Current saved-camera PNG proof covers the bundled Ruffles reconstruction; it does not establish general lighting/render parity across model types. |
| R-08 | partial | partial | Snapshot restore is proven within the supported source-matched viewer path; no general multi-model or production workflow claim. |
| R-09 | gap | partial | Accuracy reports the locked/verified scale source and mesh-rounding bound; source-scale, plan-reading and pointer-location uncertainty remain unquantified. No imperial units or saved issue markup. |
| R-10 | gap | partial | Typed author names are not accounts; exports are JSON/CSV, not BCF; storage and local backup/restore are proven. |
| R-11 | gap | partial | Comparison is baseline-to-current by stable identity; arbitrary saved-revision pairs and shared history remain open. |
| R-12 | gap | partial | Federation proof is an extent preview using catalog models, not a combined mesh, clash check or real external model set. |
| R-13 | gap | partial | Presentation records are on this device; typed decisions are not signatures or legal acceptance and the workflow is not multi-user. |
| R-14 | partial | partial | PNG and keyboard paths are proven; video export and screen-reader use were not exercised. |
| U-04 | chief tracker | evidence submitted | Synthetic 13-page drawing and 1,180-object model only; device-frame audit reached the same-session read-only screen. |

## Gates and evidence

- U-04 verifier: PASS at proof H2; 18 browser captures have checked hashes and dimensions. Evidence: `proof/growth/2026-10-28-u04-closeout/`.
- U-04 green and expected-red heavy-plan runs and model-navigation run: desktop 1280×800 and tablet 834×1112. See `proof/growth/2026-10-28-u04-closeout/steps/U-04.md` for actual metrics and limits.
- Multi-view audit: desktop 1280×800, phone frame 390×844 and tablet frame 820×1180 were captured together. The device frame showed “Project is currently open in another window (Read-Only Mode)”. No takeover or retry action was used. The audit is partial for the loaded workspace; the heavy-plan/model journeys are covered by the separate viewport runs.
- R-01/R-02 current reproof packages: `proof/growth/2026-10-28-r01-current-reproof/` and `proof/growth/2026-10-28-r02-current-reproof/`. Their tested app code pin is `006b19edc6de9f0427574385adebaa573a90bd64`; the affected viewer files have no changes from that code pin through U-04 H1.
- R-03: `proof/growth/2026-10-28-r03-sections/`; R-04: `proof/growth/2026-10-28-r04-visibility/`; R-05/R-06: `proof/growth/2026-10-28-r05-r06-integrity/`; R-09: `proof/growth/2026-10-28-review-measure/`; R-10: `proof/growth/2026-10-28-r10-issues/`; R-11/R-12/R-13: `proof/growth/2026-10-28-review-3d-review/`.
- Current-code R-07/R-08/R-14 evidence is in `proof/growth/2026-10-28-r07-current-reproof/`, `proof/growth/2026-10-28-r08-current-reproof/` and `proof/growth/2026-10-28-r14-current-reproof/`.
- `node scripts/proof-expiry.mjs` output is in `proof/growth/2026-10-28-u04-closeout/steps/proof-expiry.log`. It exits 1: across the wider register, 15 verified rows have 13 current and 2 expired pins; 43 partial rows with pins have 17 fresh and 26 stale pins. U-04 is fresh. In this lane, the chief-owned register still has R-01/R-02 expired pins and R-07/R-08/R-14 stale pins. Separate current-code reproof packages are linked above: R-01/R-02 use code pin `006b19edc6de9f0427574385adebaa573a90bd64`; R-07 source baseline `e96d7d04efdf2418c5488b4683381859ffb0d844`; R-08 code pin `a4e6ae8e46f3615eb0ebc70033324078fd6dcd2b`; and R-14 code pin `e13086e0a1d5d5f4eec3c5f806dd20521bf6081c`. The covered viewer and restore source paths have no changes from those pins through this branch tip. These packages do not change the register pin status; chief re-gating and repinning remain outstanding. The checklist and coverage files were not edited.
- The integration tip fetch reported no merge needed. No package was installed. No production, native or hardware claim is made.

## Shared code files changed in this lane

The branch diff from integration touches the shared 3D viewers (`SourceModelViewer.tsx`, `SourceBuildingViewer.tsx`, `LiveWireframeViewer.tsx`, and `architect/Architect3D.tsx`), review/render/snapshot/backup modules, `MagicPencilDraftsman.ts`, and the related tests. The full changed-file list is the branch diff; chief-owned register, coverage and test-manifest files are unchanged.

## Review wording

Jev model review receipt r3: approve, lowest confidence 0.49; source receipt: `proof/growth/2026-10-27-r08-r07-recorded-view-backup-export/review/jev-delivery-r3-receipt.json`. Jev review remains pending in the register until Daniel says a Jev model review receipt counts. The fresh exact-content delivery review receipt will be linked in the outbox line.

## Decisions taken and limits

- Kept the register states at their existing values and supplied proposed partial states for the chief to re-gate.
- Preserved the U-04 multi-view result as partial because the device frame displayed the session lock; the review-only audit did not take over the active project.
- The plan and model timing results belong to the documented synthetic fixtures and local budgets. They are not product service levels or hardware guarantees.
