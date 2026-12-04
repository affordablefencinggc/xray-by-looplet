# P-02 supplier and regional search

The Estimate form accepts a location and reports the submitted filters and completion time. The current UI hides other suppliers even when an older server includes them. Loading the proposed server change in memory also retains the first eligible catalogue link when the user requests one result. P-02 remains partial. The chief owns the physical adapter change, its X-14 re-proof and register integration. [P-02 walkthrough](steps/P-02.md) · [Register wording](REGISTER-TEXT.md)

Pin: Code commit `506dafcd63aec1674dc5c83aae47e1e88b544520`. Code: `src/studio/pricing/PricingResearchPanel.tsx`; `src/studio/pricing/pricingResearch.ts`; `src/studio/pricing/pricingResearch.css`; `src/studio/procurement/supplierResearchFilters.ts`; `src/studio/procurement/supplierCandidateScope.ts`. Re-proof: `python proof/growth/2026-12-04-p02-supplier-region/verify.py`.

The physical feature branch passed the type check and production build. Of 6,606 source tests, 6,605 passed, one was skipped and zero failed. The two new product suites were registered temporarily by the stock test wrapper and its original manifest was restored byte for byte. Two subsequent assertions made the exact rejected URLs explicit. The three affected suites passed all 24 tests on that final test revision. All 42 planning tests and 16 register-tool tests passed. All 25 package proofs and 77 other verified proofs remained current. The separate export comparison retains three pre-existing acceptance-text differences at C-13, D-14 and T-10. [Gate receipts](gates.json)

The twelve archived captures span the original form, the updated form with an older server and the proposed server hook. The six heavy gate receipts record the Windows Job's 20% aggregate CPU limit and zero remaining owned processes. The successful browser runs reported zero page errors. The browser blocked external font requests. The optional location is a provider search preference. Actual availability for a town or region needs live supplier evidence. [Request and response receipts](receipts/proposed-hook.json) · [Independent service reproduction](../2026-12-04-p02-supplier-region-verification/README.md)

## Replay

From the retained feature branch, the commands below check the archive and replay the actual adapter entry with the exact change held in memory. Without the loader, the independent service reproduction returns five failures. The production file stays pinned on disk. The browser modes each need a new evidence directory on the Windows host.

```powershell
python proof/growth/2026-12-04-p02-supplier-region/verify.py
git apply --check proof/growth/2026-12-04-p02-supplier-region/chief-adapter.patch
node --import ./proof/growth/2026-12-04-p02-supplier-region/register-adapter.mjs proof/growth/2026-12-04-p02-supplier-region-verification/verify.mjs
python proof/growth/2026-12-04-structural-studies/run-capped.py browser C:/repos/xray-p02-replay/legacy --p02-legacy
python proof/growth/2026-12-04-structural-studies/run-capped.py browser C:/repos/xray-p02-replay/hook --p02
```
