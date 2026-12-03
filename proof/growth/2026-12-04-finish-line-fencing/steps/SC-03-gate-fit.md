# SC-03 Fencing gate fit at the source-engine boundary

The fencing closeout needs a correctly fitting gate before a real-job quote can use its hardware. This local regression checks the existing gate-width rule at the public source CLI, using the tracked synthetic 2,000 mm double-gate fixture. It checks the result file returned by the subprocess. The exact test diff is commit `3e7a3131351222c335cfb377d41ca8eef13ab375`. [Product ledger](../../../../FENCING-IMPROVEMENTS-TODO.md) · [Protocol test](../../../../engine/python/xray/test_bom_protocol.py)

## Result

| Hardware model width | Opening width | Result of `python -m xray job-to-bom` |
|---:|---:|---|
| 2,000 mm | 2,000 mm | The entire response equalled the existing expected response. Its gate entries contain two leaves, two hinge sets, one latch, one drop bolt and one opening. |
| 1,999 mm | 2,000 mm | Returned the domain error `unsupported-configuration` at `gates.0.hardwareModelId` and no bill of materials. |
| 2,001 mm | 2,000 mm | Returned the same domain error and no bill of materials. |

Each request carries a newly calculated input digest. A domain refusal is a valid transport response with process exit 0. The test asserts the returned decision and checks the request ID.

## Executed verification

From the repository root on Windows, set `PYTHONPATH` to the absolute `engine/python` directory. These commands ran under a Windows job whose 10% aggregate CPU hard cap and process membership were queried before starting test children.

```text
python -B -m unittest -v xray.test_bom_protocol.BomProtocolTests.test_gate_hardware_requires_a_model_matching_the_opening_width
Ran 1 test in 1.452s
OK

python -B -m unittest xray.test_job_bom xray.test_job_bom_contract_boundary xray.test_job_bom_selected_acceptance xray.test_bom_protocol
Ran 51 tests in 21.312s
OK (skipped=1)
```

The protocol suite skips its symlink case when Windows does not permit creating the link. A separate control copied only the required source modules, schema and synthetic fixture to a temporary directory, then removed the width comparison from the copied kernel. The focused test failed for **both** mismatched widths with `AssertionError: True is not false`. It retained the correct result for the matching width. After the run reported `FAILED (failures=2)`, the control directory was removed.

The request file SHA-256 was `0cf6d6eb3d917ad106f36991a88e1bb894d8b445eaa5390ff80a05fde0102c04`. The expected response was `4c3cfed76a696f6b6cb93d49184a1ec6344b24d2da5fd6bb9b98e97aea3dddf4`. [Synthetic request](../../../../engine/fixtures/bom-contract/colorbond.request.json) · [Expected response](../../../../engine/fixtures/bom-contract/colorbond.response.json)

This establishes a source-engine width check on one declared model. Supplier compatibility, price selection, installation clearances, real-site measurements and quote issue on a signed build require their own evidence. The fencing checklist stays open.
