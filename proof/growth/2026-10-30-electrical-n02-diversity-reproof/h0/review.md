# N-02 integrated-code review

- Reviewed row: N-02 Electrical load schedules.
- Base and application-code pin: b614b730c6094de2b12fa9868b89c87b63eecc19.
- Register state at this pin: partial, unchecked, Jev review pending.
- Branch purpose: proof-only recheck of the N-02 behavior on current integration. No application source, source-test manifest, register, coverage, package or lockfile is changed.
- Source paths inspected: `src/studio/industries/electrical/loadSchedule.ts`, `electricalForm.ts`, `electricalIssueText.ts`, `ElectricalDraftPanel.tsx`, `ElectricalDraftResult.tsx`, and their N-02 form, schedule and issue-text tests.
- Code behavior reviewed: the schedule preserves Unknown demand when diversity is missing; per-phase totals follow stated phase; the largest imbalance is `(heaviest - lightest) / heaviest * 100`; a user-entered 0-100 percent threshold requires a source; a breach identifies the board, phases, source, way and circuit. The UI renders the figures in board cards and states that no wiring standard is supplied.
- Historical test-first red: against historical baseline `ceefa8ad2e2aac772324a3aab9861e3401f82d6d`, 19 tests passed and 12 N-02 assertions failed as expected. See `expected-red-command.txt`, `expected-red-tests.exit` and `expected-red-tests.log`.
- Current integration focused tests: 110 passed, 0 failed, exit 0. The final restored-source rerun is `focused-tests-rerun.log`; the original run is `focused-tests.log`.
- H0 decision: keep N-02 partial and unchecked. These supplied inputs and arithmetic do not validate an independently checked design or a wiring standard.
