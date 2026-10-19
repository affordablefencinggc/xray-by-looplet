# Wall framing generated-piece reconciliation — pre-commit report

## Requirement
Keep generated wall-framing members, their tagged fixings, their quantities, and their stock-order rows in agreement. Do not return a recipe estimate when it disagrees with the generated assembly.

## Change
`engine/python/xray/wall_framing_protocol.py` now reconciles stud-to-plate fixings against the generated fixing tags across all fixed stud-like members, including corners, junctions, kings, jacks, and cripple studs. It adds explicit counted quantity rows for generated corners, junctions, kings, and jacks, and rejects any fixing-row mismatch. The previous formula covered opening members only and omitted generated corner/junction rows, understating totals and orders.

`engine/python/xray/test_wall_framing_geometry.py` adds regression coverage for corner and junction quantities/IDs, generated fixing totals, order rows, and openings with corner members.

## Evidence
- `focused-pytest.log`: 11 tests passed, 0 failed.
- `synthetic-framing-run.log` and `synthetic-framing-summary.json`: the automatic tracer output from the synthetic-only rectangular PDF was converted into four wall runs; framing returned 214 individually tagged parts with reconciled totals and `PASS`.
- The synthetic run reports 94 studs, 73 linear metres of plates, 86 noggins, 440 fixings, and 16 corner studs. These are recipe/output counts from this synthetic regression, not a claim about a customer project.
- `diff-check.log`: `git diff --check` exit 0.
- `source-diff.patch` SHA-256: 4A3D5E5FF9F930A66CF5CB6AB55B43C0B12EFFC6CA40FD1ABF7BC79078F474F3.

## Scope and limits
This is an engine reconciliation checkpoint discovered while preparing the separate SC-04g model-part linking proof. It does not implement or claim model-part linking, does not feed takeoff quantities, and does not complete or check off T-12 or any A–Z requirement. It is not structural engineering, code compliance, or construction certification. No customer drawing was used. No production/native build or deployment is claimed. Commit and push are pending review.
