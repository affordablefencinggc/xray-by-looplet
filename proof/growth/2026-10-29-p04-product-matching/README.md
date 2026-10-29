# P-04 Variant and product matching (2026-10-29, worker w-quality)

Branch `feature/procurement-p04-p13` in `C:\repos\xray-engine-w-quality`, from `b8bb1d4e9` (merge/wave-1029c).

Commits:
- `8a9f47f99`: the code and tests.
- A test-only follow-up: two QS render harnesses now list `pricing/procurement.ts` among the files they transpile.

This follows the chief's option (b). The change expires 9 verified rows (see `gates/gates.txt`), which the chief re-pins at merge.

- New test file to register: `src/studio/pricing/procurement.test.ts`.
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The P-04 row is a gap: "There is no product or variant matching, so grade, size and finish substitution cannot be prevented." Its acceptance reads: "Different grade/size/finish cannot silently substitute requested item."

## What changed

**`procurement.ts`** (new): the schema and the pure checks.
- **Requested item.** A requested item has a description, a quantity, a unit and optional requirements: grade, size and finish.
- **Product match.** A product match ties an item to one supplier rate (book, revision, source line). It records what the supplier states about the product's grade, size and finish, who checked it, and when.
- **`checkProductMatch`.** It compares each requirement and gives one of four results:
  - "match": the same value, ignoring case and repeated spaces only;
  - "differs": any other value, including near ones such as C450 against C450L0;
  - "not-stated": the supplier does not state that requirement;
  - "not-requested": the item does not require it.

  The unit must also match. A match is allowed only when nothing differs and nothing required is unstated.
- **`procurementIssues`.** It re-checks every stored match against its item and its rate. A stored record that no longer meets its item is rejected on load, and so are one that points at a missing item or rate and one whose unit differs.

**`procurementActions.ts`** (new): add and remove items, preview a match, accept a match and remove a match. Each change is a new library revision.
- Accepting a match re-runs the check and refuses with the reason, for example "SHS post ... C350 galvanised cannot be matched to Fence post. Grade differs: requested C450, offered C350."
- Accepting a match needs the name of who checked it.
- The same rate cannot be matched to the same item twice.
- An item with matches cannot be removed until its matches are removed.

**`priceBooks.ts`**: one optional `procurement` field on the library, and the cross-check call. The records stay inside the existing price-book record, so there is no new storage key.

**`ProcurementSection.tsx`** (new): the "Requested items and product matching" section on the priced worksheet tab.
- An add-item form, with "Required grade, size and finish".
- Item cards that show their requirements and their matched products.
- A "Match a supplier product" form: item, supplier rate, what the supplier states, and who checked it.
- "Check match" shows a requirement table: requirement, required, supplier states, result. On a mismatch it shows the reason, and "Accept match" stays disabled.

**`PriceBookPanel.tsx`**: mounts the section.

This hook in `priceBooks.ts` and the mount in `PriceBookPanel.tsx` are the only changes to those two files. The later procurement rows (P-13, P-11, P-12) are planned to stay in the procurement files.

## Evidence

### Unit tests

All 19 pass (`gates/unit.log`). The five new tests are in `procurement.test.ts`. Their fixture is a synthetic steel schedule with a C450 post, a C350 post and a post priced per metre.

1. **An exact match.** The match ignores case. It survives a save and reload through `parsePriceBookLibrary`.
2. **A different value is refused.** A different grade, size or finish is refused, and the message names it. A near value (C450L0) is refused too.
3. **Unstated requirements, units and blank requirements.** A requirement the supplier does not state is refused. A different unit (ea against m) is refused. A blank requirement means not required.
4. **A tampered stored match is rejected on load.** This covers a changed grade, a moved rate with a different unit, and an orphan item.
5. **Managing items and matches.** Duplicate matches, a missing checker, removing a matched item, duplicate item names and a zero quantity are all refused.

All 10 break-on-purpose mutations turn the tests red (`gates/mutations.json`):
- in `procurement.ts`: loose prefix compare, case-sensitive compare, not-stated treated as a match, unit not checked, stored matches not re-checked, orphan match accepted;
- in `procurementActions.ts`: accept ignores the check, duplicate match allowed, matched item removable, blank requirement kept as a value.

### Browser runs

`browser/p04-matching.mjs` writes `browser/p04.json`: PASS, 2 runs, 14 checks, 6 captures, 0 browser errors, source `8a9f47f99`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time. Choosing the file goes through the file input; every other step uses real clicks and key presses.

1. Import `fixture/p04-synthetic-steel.csv` through Estimate > Import price sheet.
2. On the priced worksheet tab, add "Fence post", 24 ea, with grade C450, size 65x65x2.5 and finish Galvanised. The card reads "Required: Grade: C450 | Size: 65x65x2.5 | Finish: Galvanised".
3. Check the SHS-350 rate with the supplier stating grade C350. The grade row reads "Differs", the page shows "Not a match. Grade differs: requested C450, offered C350.", and Accept match is disabled.
4. Check the SHS-450 rate with no finish stated. The page shows "Finish Galvanised is required but the supplier does not state it.", and Accept match is disabled.
5. State the finish as "galvanised". Every row matches and Accept match is enabled. Accept it. The card shows "Matched: SHS post 65x65x2.5 C450 galvanised | checked by QA estimator | ...".
6. After a reload, the match is still there.

**Captures** (`runs/*`). I inspected all six:
- `01-grade-differs-refused.png`;
- `02-exact-product-matches.png`;
- `03-match-recorded.png`.

### Red runs

Both fail at both sizes, as expected:
- `browser/p04-red-not-stated-treated-as-match.json`: `procurement.ts` treats an unstated requirement as a match. Accept is enabled when the finish is missing.
- `browser/p04-red-accept-enabled-on-mismatch.json`: the section ignores the check result. Accept is enabled although the grade differs.

### Gates

See `gates/gates.txt`. The repo runner needs the new test file registered first, so it was run with the file added to its list.

## Limits

- **Three requirements only.** Grade, size and finish, as the acceptance names. There is no free-form attribute list.
- **Typed by the estimator.** Requirements and the supplier's statements are typed. Nothing is read from data sheets or inferred from descriptions.
- **Not yet linked.** Matches are not yet linked to priced lines, supplier comparisons, RFQs or orders. Those are the later procurement rows.
- **No approved alternative yet.** A refused product can only be replaced by a product that matches. Recording an approved alternative belongs to P-13.

## OWNER-QUESTIONs (safe defaults applied)

- **Should matching ignore punctuation as well as case**, so that "65x65x2.5" equals "65 x 65 x 2.5"? Default: no. Only case and repeated spaces are ignored, so a different spelling must be confirmed by the estimator.
- **Should a requirement the supplier does not state be accepted when the estimator ticks "confirmed by phone"?** Default: no. The supplier's statement must be typed, which leaves a record.

## Proposed register wording

**P-04: gap to partial.**

Proposed text: "A requested item states the grade, size and finish it needs. A supplier product is matched to it only when the supplier states the same value for every requirement, ignoring case only, and the units agree. A different value or an unstated requirement is refused with its reason, and Accept stays disabled. Stored matches are re-checked on load. In the browser the C350 post is refused for a C450 requirement, a post with no finish stated is refused, and the C450 galvanised post is accepted and kept after a reload."

- Code: `8a9f47f99`.
- Proof: `proof/growth/2026-10-29-p04-product-matching/README.md`.
- Remaining: "Requirements are limited to grade, size and finish and are typed. Matches are not yet linked to priced lines or orders."
