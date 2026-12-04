# P-04 accepted product match to priced worksheet

The action prices one named accepted match at its original supplier book, revision and source line, using the requested item's full quantity. The line stores both the accepted match ID and the requested item ID. Archived books, approved alternatives and changed or unstated requirements are refused. Unrelated requests may share a rate. A second full price for the same request is refused while its first line is active or restorable.

The wave review is `4c6b1e20be1e0e727b363f43d43cd678e3b6fb30`. The action, link validator and six focused tests landed at `27b5e98e0d57ab1fa33894e9afa64429c7cd6906`. The precise chief hook and byte-linked synthetic CSV are at `0e7c719c0f9fb1f8f01fc544e30db84b8c1d7bcd`. The source tip used for the final run is `cd870794152f52474ee42a4497fb9ffcf723bb65`, including protection against reusing a restorable line ID.

## Storage and approval boundary

The normal worksheet schema rejects undeclared properties. The optional field, library relationship check and save-time identity protection require the proposed change to `src/studio/pricing/priceBooks.ts`. This file is named by 14 ticked register rows and nine ticked package rows. `src/studio/pricing/priceBookApply.ts` gains a skip for a reviewed match when applying a different catalogue revision. These two files on disk remain at Git blobs `1bf68e1f086b163dcfe06cc3c2a86943d74df8c0` and `c4460e89de736f4cdb33fd05ec33b3d7d6fc8d93`. The exact two-file diff is `../chief-worksheet.patch`. Its replay checks both blobs. The action reports unavailable in the current production schema. Applying the diff and re-proving the pinned rows belong to the chief.

While an active or restorable line refers to a match, its original item, checker, attributes, source and quantity are preserved. The existing revision-apply planner skips the linked line under the proposed hook. To use another accepted revision, remove the priced line and price the newly reviewed match. An ordinary individual line removal releases the relationship. A bulk removal retains the relationship for undo. The same rule covers old single-removal and newer multi-removal histories.

RFQs still freeze requested item ID, quantity, unit and attributes through `prepareRfq`. A purchase order takes its item ID, rate and supplier from the selected RFQ and offer. It rechecks equivalence before an order is accepted and retains its separate approval and issue history. This milestone supplies no catalogue match ID for a purchase order. The register remains partial and the combined browser and release work belongs to the coordinator.

## Executed checks

All checks used local Node v24.19.0 and synthetic data. The [machine receipt](../checks.json) records the exact commands, statuses, counts, failed test names and TAP hashes. Running `node proof/growth/2026-12-04-p04-accepted-match-pricing/record-checks.mjs` exercises the eight campaigns against the source in the current checkout.

| Evidence | Outcome |
| --- | --- |
| Unmodified host with ordinary procurement, price books, revision apply, project duplication and the new six-test domain suite | 71 passed, 0 failed, 0 skipped |
| Unmodified host with the seven normal-storage contracts | 1 legacy generic-price test passed. Six linked cases failed with `This worksheet version cannot save an accepted product match.` |
| Exact proposed host and the same five suites plus the seven storage contracts | 78 passed, 0 failed, 0 skipped |
| Scoped strict TypeScript on the host as checked out | Exit 0 |
| Scoped strict TypeScript compiling both exact source transformations in memory | Exit 0 |
| `git apply --unidiff-zero --check` on the proposed change and a Git comparison of the on-disk central sources to the branch base | Exit 0 for both |

The two synthetic brackets both cost AUD 12.00 per item before tax. The 101-byte CSV has SHA-256 `65b88edc4343e582bfd5edc0ecf887df7cd3f94d2e9b392026b3ad436a365647`. Selecting West first gave match ID ending 013 and item ID ending 003. East retained match 012 and item 002. Both requested three items, priced at AUD 36.00 each, AUD 72.00 combined. Both links survived `persistPriceBooks`, a new `readPriceBooks` session and a separate duplicate-project record. A stale second writer was refused and the original bytes stayed intact.

A generic Grade B line still priced three at AUD 7.00 for AUD 21.00 and carried no match ID. When the supplier's matching stock code changed to AUD 18.00 in revision 2, the linked line kept AUD 36.00 at revision 1, and an adjacent generic line moved to AUD 54.00. Ordinary undo restored the prior worksheet. A separately accepted revision-2 match could price the request after individual removal. The decimal case preserved the exact requested quantity 0.125 and rounded 0.125 times 14.60 from 1.825 to 1.83. Corrupt stored relationships blocked saving and preserved the original bytes.

| Deliberate source change against the 13 focused domain and store checks | Failed checks |
| --- | ---: |
| Select the first accepted record for every requested match ID | 7 |
| Drop the accepted match identity from the new worksheet line | 5 |
| Remove the library relationship check | 3 |
| Allow an existing worksheet line to change its saved match | 1 |
| Apply a newer stock-code price to an existing accepted match | 1 |

The original [wave predictions](WAVE-0.md) preceded implementation. A second assignment check was added for deliberate same-source reassignment. The negative controls use `../register-break.mjs` and change only in-memory module source.

## Reproduce from the checkout root

```powershell
$p04 = './proof/growth/2026-12-04-p04-accepted-match-pricing'
$suites = 'src/studio/pricing/procurement.test.ts', 'src/studio/pricing/priceBooks.test.ts', 'src/studio/pricing/priceBookApply.test.ts', 'src/studio/pricing/projectDuplicatePriceBooks.test.ts', 'src/studio/procurement/acceptedMatchPricing.test.ts'
node --test $suites
node --test "$p04/worksheet-contract.test.mjs"
node --import "$p04/register-worksheet.mjs" --test $suites "$p04/worksheet-contract.test.mjs"
node "$p04/check-worksheet-types.mjs"
git apply --unidiff-zero --check "$p04/chief-worksheet.patch"
```

For one negative control, set `$env:P04_BREAK = 'first-match'`, run the command below, and remove that task-specific environment variable afterwards. Other control names are `omit-identity`, `skip-relation`, `allow-reassignment` and `reprice-match`.

```powershell
node --import "$p04/register-worksheet.mjs" --import "$p04/register-break.mjs" --test src/studio/procurement/acceptedMatchPricing.test.ts "$p04/worksheet-contract.test.mjs"
```

The chief's manifest entry for the ordinary source suite is `src/studio/procurement/acceptedMatchPricing.test.ts` (six tests). The seven storage contracts under this proof directory deliberately exercise the proposed hook. No screenshots were taken for this domain step.
