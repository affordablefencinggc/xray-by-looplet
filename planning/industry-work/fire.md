# Fire services work: H-09 (launch scope, 2026-10-22)

Lane: Chat 3 (new engines), orchestrator session xray-engine-b0. Built by the orchestrator from `planning/industry-work/structural-ledger.md` SC-05. Branch `codex/automatic-live-plan-trace-20261017`.
Scope: `src/studio/industries/fire/**`, this file and `scripts/src-test-files.json` (own line only). No UI, persistence, dependencies or register ticks.

All results are draft arithmetic over supplied records. They apply no hazard class, spacing rule, design density, water supply requirement or standard, and a qualified fire services designer must review before any use.

## SC-05 Sprinkler and hydrant zones (H-09) [implemented; integration open]
- [x] `sprinklerSchedule.ts`: zones, heads and hydrants as supplied. A zone is covered when the summed coverage the designer states for its heads is at least its area (equal is covered), summed in exact hundredths of a square metre. A zone with no heads is reported and is never treated as covered; its covered area is unknown (null). Pipe length per zone with an order length rounded UP to a whole metre, unknown (null, never zero) when none was recorded. Heads and hydrants in an unknown zone are reported and not counted. Duplicate ids are reported and counted once; ids match as exact text.
- [x] 8 tests. Break-on-purpose: `<` to `<=` on coverage, truncating instead of rounding the area and length conversions, floor instead of ceiling on the pipe order length, zero instead of null for unrecorded pipe, treating a head-less zone as covered, and dropping the no-heads check each turned a test red on the first run (the 0.29 m2 and 1.005 m cases were in the tests from the start).
- Open: coverage comes only from the figures supplied, never from spacing; no hazard class, density, hydraulic calculation, water supply or hydrant flow; no UI, no persistence, no review. H-09 stays gap.
