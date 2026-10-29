# N-10 current-integration browser recheck

Requirement: ports, fibres, splices and loss budgets remain traceable.

Tested source pin: b614b730c6094de2b12fa9868b89c87b63eecc19.

## Results

- Focused source tests: 94 passed, 0 failed. The suite covered telecom schedule calculation, telecom CSV parsing, form joins, issue text, and the shared CSV table reader.
- Expected red: the prior no-telecom review baseline was absent as expected at 1280x800 and 834x1112. Each run passed 17 operations with zero browser errors.
- Green: the b614 worksheet journey passed 97 operations at desktop 1280x800 and 88 operations at tablet 834x1112, with zero browser errors.
- The green journey entered typed ports, fibres and splices, imported CSV rows with physical source lines, calculated supplied-input budgets, reloaded the saved draft, and added a duplicate splice. The duplicate is named as a finding; the affected F-01 budget is withheld while F-02 remains calculated.
- All 20 captures from the expected-red run, the failed r3 attempt, and the passing r4 run were opened and read. See capture-review.md.
- The tested branch changes only this proof package. The five files temporarily switched for the red run were restored to the b614 blobs before green.

## Hand calculation

The synthetic inputs use a supplied route length of 2.5 km, a supplied loss rate of 0.2 dB/km, and a supplied loss rate of 0.05 dB per splice.

- F-01: 2.5 x 0.2 = 0.50 dB; two listed splices add 2 x 0.05 = 0.10 dB; total 0.60 dB.
- F-02: 2.5 x 0.2 = 0.50 dB; one listed splice adds 1 x 0.05 = 0.05 dB; total 0.55 dB.
- Adding a second record with splice id S-01 makes F-01 ambiguous, so its budget is withheld. F-02 remains 0.55 dB.

These figures are exactly the supplied synthetic values. No typical or standards-based attenuation value is added.

## Multi-view audit

The desktop green run injected the multi-view-audit overlay using CDP. Its phone frame (390x844) and tablet frame (820x1180) both displayed the app's existing Read-Only Mode screen because another window held the workspace lease. The lease was not taken over. The failed r3 capture showed a transient session reference; its committed copy was redacted and the raw image was preserved outside the repository. The passing r4 MVA screenshots show the shorter Read-Only Mode text with no session reference displayed.

The direct feature journey passed at desktop and the required 834x1112 tablet size. The MVA phone and tablet frames do not verify the N-10 feature at those sizes. Their screenshots show the desktop page and the Read-Only Mode device frame together.

## Limits

N-10 remains partial and unchecked. The journey uses invented identifiers and supplied synthetic operands. It does not validate actual ports, devices, installed fibres or splices, a live route, a licensed attenuation table, optical performance, a standard, design, safety, compliance, installation, production, native behavior, hardware, or qualified engineering sign-off. The chief owns the register and the row remains Jev review pending.
