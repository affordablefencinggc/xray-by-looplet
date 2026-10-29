# N-10 expected-red baseline

Requirement: ports, fibres, splices and loss budgets remain traceable.

The expected-red baseline is review commit cb536986c4137eb01f38643a32e10b5779ad7cc8, which predates N-10. The tested integration code pin is b614b730c6094de2b12fa9868b89c87b63eecc19.

switch-source.mjs baseline r2 temporarily copied only these five UI/form/result/style files from the no-telecom review baseline: ElectricalDraftPanel.tsx, ElectricalDraftResult.tsx, electricalForm.ts, electricalIssueText.ts, and industryDrafts.css. It verified their source blobs before and after. The expected-red browser journey then asserted that the N-10 worksheet was absent. The integration source was restored byte-for-byte from b614 and verified before the green run.

At desktop 1280x800 and tablet 834x1112, the expected-red browser run passed 17 operations in each viewport, produced one screenshot per viewport, and reported zero browser errors. The screenshots show the pre-N-10 estimate worksheet and no telecommunications section.

This is a historical absence baseline, not a counterfactual removal from the current integration tree. No product source change is part of this proof branch.
