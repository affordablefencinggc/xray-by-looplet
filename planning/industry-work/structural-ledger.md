# Ledger: Structural draft engine (S-01, S-02, S-03, S-13) and fire services (H-09)

Approved: handed to OpenCode on 2026-10-22 (Daniel: "find more work for it"). Approval covers writing the files below only. NOT commits, pushes or register ticks: those need a checkpoint named by Daniel.
Baseline commit: 1bfed416
Baseline branch: codex/automatic-live-plan-trace-20261017
Owner: OpenCode. Orchestrator: Claude session xray-engine-b0.
Copy the style of `src/studio/industries/plumbing/*.ts` and `electrical/*.ts`. Read `CLAUDE.md`, `AGENTS.md`, `.agents/skills/ledger/SKILL.md`, `planning/industry-work/plumbing-ledger.md` (your last ledger, same rules apply) first.

## Epic Goal
Pure draft-arithmetic modules for structural and fire-services records under `src/studio/industries/structural/` and `src/studio/industries/fire/`. No analysis, no design checks, no standards. They check and total what the user supplied. Nothing is verified or compliant.

## Scope Guardrails
- Allowed: `src/studio/industries/structural/**`, `src/studio/industries/fire/**`, `planning/industry-work/structural.md`, `planning/industry-work/fire.md`, your own lines in `scripts/src-test-files.json`.
- Forbidden: everything else, including `electrical/`, `construction/`, `plumbing/` (read only), `pricing/`, `architect/`, `CLAUDE.md`, the register, any `proof/**`, UI, persistence, new packages.
- Manifest is shared: re-read right before editing, add only your lines. Stage explicit paths only. No commit/push until Daniel names a checkpoint (`# checkpoint: <name>`).
- Invariants: strict zod; operands positive finite capped at MAX_SAFE_INTEGER with `sourceReference`; `status: "draft-unverified"`, `verifiedQuoteEligible: false`; unknown stays null never zero; no default load factors, material strengths, densities or standard tables; purchased lengths and masses round UP; ASCII synthetic fixtures. Per slice: tests, then break the rule on purpose and watch the matching test go red; a break that stays green means add the missing test.

## SC-00 — Policy files  [pending]
DONE (machine): `structural/structuralPolicy.ts` and `fire/firePolicy.ts` export draft labels ("not structural engineering sign-off", "not fire engineering sign-off; no standard encoded"). tsc clean.
Files: the two policy files. Depends on: none.

## SC-01 — Analytical model connectivity (S-01)  [pending]
DONE (machine): `checkStructuralModelDraft` in `structural/modelConnectivity.ts`. Nodes (id, x, y, z) and members (id, start node, end node). Report duplicate node/member ids, unknown end nodes, zero-length members (same node or coincident coordinates), two nodes at identical coordinates, orphan nodes with no member, and disconnected components. Member lengths from coordinates are computed exactly as sqrt of summed squares. Tests per issue kind plus a clean frame; break: removing the zero-length check goes red.
Files: structural/modelConnectivity.ts + test + 1 manifest line. Depends on: SC-00.

## SC-02 — Member library and cut list (S-02, S-13)  [pending]
DONE (machine): `calculateMemberScheduleDraft` in `structural/memberSchedule.ts`. Section library entries are supplied (id, mass per metre with source). Members reference a section id; total length and mass per section; mass is null if the section lacks a supplied mass per metre, never zero (and a later member with mass must not restore a number). Order length per section rounds UP to a whole metre; stock-length cut list is NOT in scope. Unknown section id is an issue. Breaks: ceil to floor; null guard removed.
Files: structural/memberSchedule.ts + test + 1 line. Depends on: SC-01 (may share types, no hard link).

## SC-03 — Load cases and combinations as supplied (S-03)  [pending]
DONE (machine): `combineLoadsDraft` in `structural/loadCombinations.ts`. Load cases (id, magnitude with source) and combinations whose factors the USER supplies per case. Output = sum(factor x magnitude) per combination, exact. A combination naming an unknown case is an issue; a case never used is reported; no default factors exist anywhere. Dead-weight mass to weight uses a supplied gravity operand, never a built-in constant. Breaks: ignoring a factor; defaulting a missing factor to 1.
Files: structural/loadCombinations.ts + test + 1 line. Depends on: SC-00.

## SC-04 — Reinforcement bar schedule (S-13)  [pending]
DONE (machine): `calculateBarScheduleDraft` in `structural/barSchedule.ts`. Bars (mark, diameter, supplied mass per metre, count, cut length). Total length and mass per diameter; mass null if the supplied mass per metre is missing; bar marks unique; counts integer; order length per diameter rounds UP to a whole metre. Breaks: floor for ceil; duplicate mark allowed.
Files: structural/barSchedule.ts + test + 1 line. Depends on: SC-00.

## SC-05 — Sprinkler and hydrant schedule (H-09)  [pending]
DONE (machine): `checkFireServicesDraft` in `fire/sprinklerSchedule.ts`. Heads and hydrants with id, zone, supplied coverage area, plus supplied zone areas. Report heads in unknown zones, duplicate ids, zones with no head, and total supplied coverage vs zone area as a plain comparison (equal is covered; no spacing rules, no hazard class, no design standard). Pipe length per zone totals with round-up order length. Breaks: `>=` to `>` on coverage; removing the no-head check.
Files: fire/sprinklerSchedule.ts + test + 1 line. Depends on: SC-00.

## SC-06 — Specs and work files  [pending]
DONE (machine): `planning/industry-specs/structural.md` from `TEMPLATE.md`; `planning/industry-work/structural.md` and `fire.md` in the layout of `electrical.md`. `node planning/industry-specs/validate.mjs` currently throws `unknown state: not-assessed` on a clean tree (known, pre-existing); do not fix it, state it.
Depends on: SC-01 to SC-05.

## SC-07 — Final gates  [pending]
DONE (machine): targeted `node --experimental-strip-types --test` for both folders green with counts; `npx tsc --noEmit` exit 0; `node scripts/run-src-tests.mjs` 0 failures every shard (quote total); `git diff --check` clean; `git status --short` shows only allowed paths plus other lanes' files you leave alone.
Depends on: SC-06.

## Open items to state in the report
No UI, adapter, persistence or qualified structural/fire review; no standard encoded; no register tick; S and H rows stay gap.

## Report after every slice
Slice id, changed paths, test counts, which break turned which test red, what is open.
