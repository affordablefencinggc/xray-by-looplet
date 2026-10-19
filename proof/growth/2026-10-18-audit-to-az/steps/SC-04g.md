# SC-04g — source-bound Takeoff to Model part links

## Requirement
Let an operator associate a measured Takeoff run with a part from the active project's generated source model while keeping measured quantity, origin, and project/drawing identity independent. Stale references must remain visibly stale and must not be exported as current part IDs.

## Change
The source part picker publishes parts only from the exact active project and verified drawing revision. A saved link records project ID, document ID, source SHA-256, model fingerprint/version, part ID, and type. Validation rejects missing, stale, or cross-project/source associations; link changes are recorded in revision history. The evidence CSV includes a part ID only while the active source, model, and part still match. Linking never creates or changes a quantity or origin.

The Measure table now scrolls within its own horizontal viewport on constrained layouts and gives the model-part column a 220 px minimum width, keeping status and controls readable without widening the page.

## Verification
- Synthetic source drawing: `evidence-sc-04g-model-part-association/synthetic-rectangular-plan.pdf`, SHA-256 `276325FE1D54A50578F24F10C65E89AEA68DD4E8F45CDF4152F5A31AF3B1457F`.
- Focused model-link and Takeoff tests: 58 passed, 0 failed; log SHA-256 `4C884B535E6172520C55B0BECAD9D70CB2ABFD708703B871253EAE979D893681`.
- Full source test suite: 2,419 passed, 0 failed, 0 skipped across seven batches; log SHA-256 `CC0B7F265417A618BEAF00227DA116AE74F6537985B8F8503D4282EA3CE23B1E`.
- `npm run typecheck`: exit 0; the exit status is recorded in `evidence-sc-04g-model-part-association/model-linking-final-r5/typecheck.exit-code.txt`, SHA-256 `5FECEB66FFC86F38D952786C6D696C79C2DBC239DD4E91B46729D73A27FB57E9`.
- `git diff --cached --check`: exit 0 for the exact 14 source paths.
- Isolated raw-CDP run r6: 26/26 operations passed with 0 browser errors and 0 cleanup errors. It generated 214 tagged framing parts from the synthetic drawing, linked `wall-h-1` to a 2.00 m Manual run, confirmed the quantity and origin did not change, and confirmed the current part ID appears in the evidence CSV. After a synthetic source revision change, the link is visibly stale, its old part ID is omitted from CSV, and the measurement is uncounted while its recorded Manual origin remains unchanged.
- At 1024 × 768, the model-part column is 220 px, its table viewport is 553 px wide for an 884 px table, the stale reference remains visible, and page width remains 1024 px.
- Browser screenshots: `evidence-sc-04g-model-part-association/raw-cdp-r6/01-generated-source-model.png`, `02-measurement-model-link-picker.png`, `03-current-model-part-link.png`, `04-stale-source-link.png`, `05-stale-link-tablet.png`. Browser report SHA-256 `242CB9717E84B3279CC05F9CCBDDFC1A3DD261E3EDDA2C0800FED8D088887E53`; scenario `scenarios/sc-04g-model-part-association-r6.json` SHA-256 `79DA581CD0BB04128887F44A463C2DA3BDBB5BC73D14416B0BC9CBB33F4A571F`.
- Exact 14-file source diff: `evidence-sc-04g-model-part-association/model-linking-final-r5/source-diff.patch`, SHA-256 `E1D62107480A85A4BF5A052877BC7D99F210FFA84A6AAED3FB57CB5088364D73`.

## Limits
This is an operator reference between a measurement and a matching model part. It does not create model-derived Takeoff quantities; T-12 remains partial and unchecked, and no A–Z checkbox changed. No customer source was used. The isolated preview stderr contains three status-500 aborted-request/ECONNRESET traces with unestablished cause, although the browser and cleanup reports are clean. No production/native build, deployment, engineering approval, or code-compliance claim is made.

## Checkpoint
`takeoff-model-part-links`.
