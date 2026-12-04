# P-09 local integration patches

At `28c479fa6d890f7102291761cba7b24600d5d76d`, the handoff listed 18 unregistered source suites. The manifest patch appends them after the 627 existing entries, bringing the total to 645 unique tracked suites. Both recorded full runs appended 11 structural suites sorted by path, four earlier procurement suites in gate order, then the budget store, dispatch and HTTP suites. [Original handoff list](../2026-12-04-p09-provider-budget/suite-registration.json)

From the repository root, check both patches together.

```sh
git apply --check proof/growth/2026-12-04-p09-local-integration/chief-suite-manifest.patch proof/growth/2026-12-04-p09-local-integration/chief-cancel-census.patch
```

Apply the checked pair in one command.

```sh
git apply proof/growth/2026-12-04-p09-local-integration/chief-suite-manifest.patch proof/growth/2026-12-04-p09-local-integration/chief-cancel-census.patch
```

The second patch is byte-identical to the previously shipped cancellation inventory amendment. Its verification also checks the projected inventory file against the original proof's SHA-256. [Original cancellation inventory proof](../2026-12-04-p09-cancel-census/README.md)

`verify.py` applied and reversed both patches in a temporary repository seeded with the two original Git blobs. The projected manifest matched the ordered audit list byte for byte and covered all 645 tracked source suites. Both original source logs matched their recorded SHA-256 and listed the same 18 paths in exactly that order. The local check left both checkout targets untouched. [Verification receipt](receipt.json)

```sh
python proof/growth/2026-12-04-p09-local-integration/verify.py
python proof/growth/2026-12-04-p09-local-integration/verify.py --recorded-logs C:/repos/xray-p09-evidence-20261204
```
