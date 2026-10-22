# Structural work: S-01, S-02, S-03, S-13 (launch scope, 2026-10-22)

Lane: Chat 3 (new engines), orchestrator session xray-engine-b0. Built by the orchestrator from `planning/industry-work/structural-ledger.md` after OpenCode was not started on it. Branch `codex/automatic-live-plan-trace-20261017`.
Scope: `src/studio/industries/structural/**`, this file and `scripts/src-test-files.json` (own lines only). No UI, persistence, dependencies or register ticks.

All results are draft arithmetic over supplied records. They run no analysis, check no member, hold no load factor, strength, density or standard, and a licensed structural engineer must review before any use. The register still requires a validated solver or licensed adapter plus qualified review before any S row can be called verified.

Every module sums in exact integers (BigInt millimetres, grams or thousandths), never in floating point. Each engine's suite carries a test on 1.005, which floating point stores as 1004.9999999999999, so truncating instead of rounding is caught. On the first three engines that break stayed green until the test was added; on the bar schedule it was written first.

## SC-01 Model connectivity (S-01) [implemented; integration open]
- [x] `modelConnectivity.ts`: nodes and members as supplied. Reports duplicate node and member ids, a member naming a node that does not exist, a member of zero length (the same node at both ends, or end nodes at identical coordinates), different nodes at identical coordinates (never merged; near-identical ones are not reported), a node no member uses, and parts that are not connected, with each component listed. Member length is the exact straight-line distance. A model with no members has a null total length, never zero.
- [x] 10 tests. Break-on-purpose: dropping the zero-length check, dropping the disconnected-model check, dropping the coincident-node check, dropping the unused-node check, a 2D instead of 3D distance, and a zero total instead of null each turned a test red.
- Open: no sections, materials, supports, restraints or loads; no stability check; no UI. S-01 stays gap.

## SC-02 Member schedule (S-02, S-13) [implemented; integration open]
- [x] `memberSchedule.ts`: members totalled by section: count, total length in exact millimetres, order length rounded UP to a whole metre per section (an exact whole metre is not bumped), mass from the supplied mass per metre. A section without one has unknown mass (null, never zero) and a later member cannot make it known; total mass is given only when every section used has a known mass. A section nobody uses has no row.
- [x] 10 tests. Break-on-purpose: floor instead of ceiling, mass where none was supplied, an any-known total mass, and the always-add-mass branch each turned a test red. Truncating instead of rounding the millimetre and gram conversions stayed green until the 1.005 test was added.
- Open: no section selection or checking, no stock-length cutting list or offcuts, no density or table held; no UI. S-02 and S-13 stay gap.

## SC-03 Load combinations (S-03) [implemented; integration open]
- [x] `loadCombinations.ts`: factor x load summed per combination in exact integers at a fixed scale. A negative magnitude is an opposing action. A mass becomes a weight in kN using only the gravity the designer supplies (a mass with no gravity is refused; no 9.81 is held). A combination that mixes units, names an unknown case, or repeats a case is reported and its total is null, never summed across units and never zero; one blocked combination does not block another. A case no combination uses is reported.
- [x] 11 tests. Break-on-purpose: ignoring the factor, dropping the mixed-unit check, un-nulling a blocked total, dropping the unused-case check, a hard-coded gravity, and truncating the thousandths conversion (after the 1.005 test was added) each turned a test red.
- Open: it holds no load factor, combination rule or standard, determines no load, and checks no member; no UI. S-03 stays gap.

## SC-04 Reinforcement bar schedule (S-13) [implemented; integration open]
- [x] `barSchedule.ts`: bars totalled by diameter in ascending order: bar count, total length in exact millimetres (count x cut length), order length rounded UP to a whole metre per diameter, mass from the supplier's mass per metre for that diameter. A diameter with no library entry has unknown mass (null, never zero) but its length is still totalled; a later bar cannot make it known; total mass only when every diameter is known. A repeated mark is reported and counted once; marks match as exact text.
- [x] 9 tests. Break-on-purpose: floor instead of ceiling, mass for an unknown diameter, truncating the millimetre conversion, ignoring the bar count, allowing duplicate marks, an any-known total mass, and removing the sort each turned a test red on the first run.
- Open: no laps, cover, hooks or bending allowances (the cut length is the detailer's), no stock lengths or cutting patterns, no density, no design check; no UI. S-13 stays gap.

## Open before any row tick
No UI, assistant tool, persistence, or source-binding adapter. No qualified structural review. No standard, jurisdiction, factor or table encoded. No register tick is made from this work.
