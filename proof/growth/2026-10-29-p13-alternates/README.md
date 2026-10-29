# P-13 Lead times, alternates and substitutions (2026-10-29, worker w-quality)

Branch `feature/procurement-p04-p13` in `C:\repos\xray-engine-w-quality`. Code commit `41d0c9612`, test commit `326315199`, evidence after them. It sits on top of the P-04 delivery (`fb9949e06`).

- P-13 touches only the procurement files, so it expires no verified row of its own.
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The P-13 row is a gap: "Lead times, alternates and substitutions are not implemented." Its acceptance reads: "Approved alternative retains original specification and decision."

## What changed

**`procurement.ts`**
- A product match can now carry:
  - an optional `leadTime`, kept in the supplier's own words;
  - an optional `substitution` record: `original` (the item's requirements, copied when the alternative is approved), `reason`, `approvedBy` and `approvedAt`.
- **`alternativeRefusal`** gives the two cases that are never alternatives:
  - A product that already matches is a match, not an alternative.
  - A product priced in a different unit is a different quantity basis.
- **Checks on load.** Every stored alternative is re-checked when the library loads:
  - it must still be a real difference in the same unit;
  - its `original` must equal the item's requirements;
  - a match whose approval was removed is held to the normal match rule again, so it fails.

**`procurementActions.ts`**
- `approveAlternative` records a product that does not meet the item as an approved alternative.
  - It needs a reason and the name of who approved it.
  - It copies the item's requirements into the record and leaves the item unchanged.
  - It refuses with the action's own wording, for example "SHS post per metre cannot be recorded as an alternative for Fence post. Unit differs: ...".
- `acceptProductMatch` takes an optional lead time.
- A plain match keeps its exact stored shape: no lead time or substitution field unless one is given.

**`ProcurementSection.tsx`**
- The match form gains "Supplier lead time (optional)".
- When a product does not match but an alternative is possible, an "Approve as an alternative" form appears with "Why this alternative is acceptable", "Approved by" and the "Approve alternative" button. That button stays disabled until both are filled.
- An approved alternative's card line reads:
  "Approved alternative: <product> | checked by ... | supplied <values> | original requirement <values> | approved by <name> on <date> | reason: ... | lead time: ..."
- Every match shows its lead time, or "not stated".
- The item card keeps its "Required" line unchanged.

## Evidence

### Unit tests

All 8 pass (`gates/unit.log`): the 5 P-04 tests and 3 new P-13 tests.

1. **The approval record.** An approved C350 alternative for a C450 item keeps:
   - `original` equal to the item's requirements;
   - the reason, the approver and the time;
   - the offered C350;
   - the lead time "In stock".

   The item's own requirements are unchanged after a save and reload.
2. **What an approval needs.** A blank reason or approver is refused. So is a different unit, and so is a product that already matches. An unstated requirement can be approved, and the record keeps that requirement.
3. **Tampering on load.** A stored alternative is rejected on load if its original requirement was rewritten, its approval was removed, its approver is blank, or its product now matches exactly. A plain match has exactly the P-04 fields.

All 9 break-on-purpose mutations turn the tests red (`gates/mutations.json`):
- in `procurement.ts`: unit not checked, exact match allowed, original requirement not re-checked, substitution not validated on load;
- in `procurementActions.ts`: reason optional, approver optional, original taken from the offer, lead time dropped, refusal ignored.

### Browser runs

`browser/p13-alternates.mjs` writes `browser/p13.json`: PASS, 2 runs, 16 checks, 6 captures, 0 browser errors, source `326315199`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time. Choosing the file goes through the file input; every other step uses real clicks and key presses.

The setup is the same as P-04: the P-04 synthetic steel fixture, and "Fence post" 24 ea requiring C450, 65x65x2.5 and Galvanised.

1. **Checking the C350 post.** The supplier states C350, 65x65x2.5 and Galvanised, with lead time "In stock, 2 working days". Accept match is disabled, and the approval form appears with Approve alternative disabled.
2. **Approving it.** Type the reason "C450 not available for six weeks. Engineer accepts C350 for a 1.8 m fence." and "Site engineer", then approve. The card reads "Approved alternative: SHS post 65x65x2.5 C350 galvanised | checked by QA estimator | supplied Grade: C350 | ... | original requirement Grade: C450 | ... | approved by Site engineer on 2026-... | reason: ... | lead time: In stock, 2 working days". The item still reads "Required: Grade: C450 | Size: 65x65x2.5 | Finish: Galvanised".
3. **The per-metre post.** Checking the post priced per metre shows "Unit differs: requested ea, the rate is per m. Choose a product that meets every requirement." No approval form is offered.
4. **After a reload,** the approved alternative's line is identical.

**Captures** (`runs/*`). I inspected all six:
- `01-alternative-approval-form.png`;
- `02-approved-alternative-recorded.png`;
- `03-different-unit-no-approval.png`.

### Red runs

Both fail at both sizes, as expected:
- `browser/p13-red-original-requirement-not-kept.json`: `procurementActions.ts` copies the offer instead of the requirement. The library's load check refuses the record, the page shows "The approved alternative for Fence post no longer records the item's original requirements.", and no alternative is recorded.
- `browser/p13-red-approval-offered-for-different-unit.json`: the section offers approval for the per-metre post as well.

Captures: `runs-red-*`.

### Gates

See `gates/gates.txt`. The repo runner needs `procurement.test.ts` registered first, so it was run with the file added to its list.

## Limits

- **Free-text lead time.** Lead time is in the supplier's own words. There are no dates, no lead-time arithmetic and no schedule link.
- **Approved alternatives only.** Only approved alternatives are recorded. A rejected alternative is simply not saved, so there is no log of rejections.
- **Removal is not audited.** Removing an approved alternative removes its record. The library revision changes, but no audit entry is kept.
- **Same person allowed.** The approver can be the same person as the checker; see the owner question below.

## OWNER-QUESTIONs (safe defaults applied)

- **Must the approver be a different person from the checker?** Default: not enforced. Both names are recorded.
- **Should rejected alternatives be kept as a log?** Default: no. Only approvals are recorded.

## Proposed register wording

**P-13: gap to partial.**

Proposed text: "A supplier product that differs from a requested item's grade, size or finish (or leaves one unstated) can be used only as an approved alternative. That needs a reason and the name of who approved it. The record keeps the item's original requirement, what is supplied, the reason, the approver and the date, and the item's own requirement is unchanged. A product in a different unit, or one that already matches, is never recorded as an alternative. Every match can record the supplier's lead time in their words. Stored alternatives are re-checked on load. In the browser a C350 post is approved for a C450 requirement with a reason and an approver, and is shown with both specifications and the lead time after a reload."

- Code: `41d0c9612`, `326315199`.
- Proof: `proof/growth/2026-10-29-p13-alternates/README.md`.
- Remaining: "Lead times are text, not dates. Rejected alternatives and removals are not logged. Alternatives are not yet carried into orders (P-12)."
