# P-14 Receiving, returns and reconciliation, with F-09's recorded rejection reason (w-field, 2026-10-29)

Requirements:

- **P-14 Receiving, returns and reconciliation** - Ordered, delivered, returned and invoiced quantities reconcile.
  Before: gap (assessed 2026-09-10: "Receiving, returns and invoice reconciliation are not implemented").
- **F-09 Delivery docket and receiving** - Received quantities reconcile order and damaged/rejected goods. Before: partial
  (2026-10-24); remaining "Orders and dockets are typed, not read from a supplier system or a scanned docket, and rejected goods
  are a number, not a recorded inspection. Short and over are shown, not judged."

The register status of both is the chief's call; nothing here claims verified, and Jev review is pending.

## What changed (code commits `d3e3f78d` and `055efeeb`, branch `feature/field-p14-receiving-returns`, on top of F-10 `8101590b`)

- `construction/deliveryReceiving.ts`:
  - Returns to the supplier (header: number, order, date; lines: item, unit, quantity, reason) and supplier invoices or credit
    notes (header: number, order, date, invoice or credit note; lines: item, unit, quantity).
  - Kept is accepted minus returned. Position and outstanding now follow kept (identical to before when there are no returns).
    Invoiced is invoices minus credit notes, compared with kept: matches, not invoiced yet, or over.
  - New findings: invoiced more than kept; returned more than accepted (shown, not clamped); a return dated before any delivery on
    its order; credited more than invoiced. Duplicate numbers, a document for an unknown order, an item not on the order and a line
    in another unit are reported and not counted, never converted.
  - F-09: a docket line may carry the receiver's rejection reason. A rejection with no reason is reported, and every rejection
    is listed with its docket, date, receiver, quantity and reason.
- `construction/constructionForm.ts`: the form gains returns, return lines, invoices and invoice lines (header-and-lines like
  dockets, with the same refusals in plain words) and the docket line's rejection reason; all default to empty, so older drafts
  open unchanged.
- `ConstructionDraftPanel.tsx`: Add return, Add return line, Add invoice or credit note (with an Invoice type list), Add invoice
  line, and "Docket line rejection reason". `ConstructionDraftResult.tsx`: a receiving table (ordered, delivered, rejected,
  accepted, returned, kept, position with "Short by" or "Over by") and an invoicing table (kept, invoiced, invoice position), plus
  the list of rejections. `055efeeb` split the first draft's single twelve-column table, which the desktop capture showed spilling
  past the worksheet column (550 px of table in 496 px) and hiding the invoice position.
- `constructionIssueText.ts`: a sentence for each new finding.
- Tests: in the existing `deliveryReceiving.test.ts` (5 new; the first test's rejection now has a reason) and
  `constructionDeliveryForm.test.ts` (5 new; the first test's rejection now has a reason). No new test file.

## Tests first and red

- Written before the code: `unit/deliveryReceiving-red-before-fix.txt` (8 pass, 6 fail) and
  `unit/constructionDeliveryForm-red-before-fix.txt` (the file could not load: the new form helpers did not exist).
- Breaking the fix on purpose (the over-invoice check disabled): 1 fail in each file (`unit/*-red-fix-broken.txt`). Restored:
  14 of 14 and 13 of 13 (`unit/*-green.txt`).

## Browser journey (`browser/p14-receiving-returns.mjs`)

Installed Chrome, headless, a fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112, locator clicks, typing and
native select choice. Dev server 127.0.0.1:8137 from this clone at `055efeeb` (evidence `source.commit`, `srcChanges` empty).
Synthetic figures only.

1. Order PO-1 (2026-10-10): 100 lm TIMBER-90, 10 box NAIL-60. Docket D1 (2026-10-12, Storeman): 110 lm delivered, 4 lm rejected
   with no reason; 10 box. Return R1 (2026-10-15): 6 lm TIMBER-90, Surplus. Invoice INV-1 (2026-10-16): 110 lm, 10 box.
2. Calculate. Receiving: TIMBER-90 100 / 110 / 4 / 106 / 6 / 100 / Complete; NAIL-60 10 / 10 / 0 / 10 / 0 / 10 / Complete.
   Invoicing: TIMBER-90 kept 100, invoiced 110, "Over by 10"; NAIL-60 "Matches kept". Sentences: "Docket D1 rejects 4 of TIMBER-90
   with no reason recorded." and "Order PO-1 is invoiced for 110 lm of TIMBER-90, more than the 100 lm kept after rejections and
   returns." Both tables fit their column at both sizes (checked: no horizontal overflow).
3. Enter the reason "Split lengths" and credit note CN-1 (2026-10-18, Invoice type "Credit note") for 10 lm. The result clears on
   the edit. Calculate: TIMBER-90 invoiced 100, "Matches kept"; "No issues reported by this check."; the rejection reads "Docket D1
   (2026-10-12, received by Storeman): 4 lm of TIMBER-90 rejected, reason: Split lengths."
4. Reload: the credit note type, the reason and the same result are kept.

Result `browser/p14-receiving-returns.json`: **PASS**, 4 checks and 5 captures at each size, 0 browser errors.

### Expected red

The same journey with the over-invoice check disabled (`browser/p14-receiving-returns-expected-red.json`, captures under
`runs-p14-receiving-returns-expected-red/`): **FAIL** at step 2 on desktop, as it should: the invoicing table showed 110 against
100 but no sentence reported it. (The red run stops at its first failure.)

### Captures (all read)

`runs/desktop-1280x800/` and `runs/tablet-834x1112/`:

- `01-return-and-invoice-entered.png`: return line 1 (6 lm, Surplus) and the invoice rows.
- `02-over-invoiced.png`: both tables fully visible; Over by 10; the three sentences (rejection listed without a reason, the
  missing reason, the over-invoice).
- `03-credit-note-entered.png`: Invoice 2, CN-1, type Credit note.
- `04-reconciled.png`: invoiced 100 matches kept; the rejection with its reason; no issues.
- `05-after-reload.png`: the same after a reload.

## Numbers checked by hand

- Accepted 110 - 4 = 106; kept 106 - 6 = 100 = ordered, so Complete and nothing outstanding.
- Invoiced 110 - 0 = 110 > 100 kept: over by 10. After the credit note 110 - 10 = 100: matches.
- NAIL-60: 10 delivered, 0 rejected, 0 returned, 10 kept, 10 invoiced: matches.

## Gates on `055efeeb`

- `node scripts/run-src-tests.mjs`: 5083 tests, 5082 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 44 ticked rows current, 0 expired; 15 verified rows current.
- This tip changes files the F-02, F-13 and F-10 rows list, so their journeys were re-run on `055efeeb`: all three PASS, 0
  browser errors, `srcChanges` empty (`proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-055efeeb.json`,
  `proof/growth/2026-10-29-field-F-13/browser/f13-claims-measured-at-055efeeb.json`,
  `proof/growth/2026-10-29-field-F-10/browser/f10-approved-hours-at-055efeeb.json`; captures under `runs-...-at-055efeeb/`, the
  result captures read). If the whole stack is merged together, F-02, F-13, F-10, F-09 and P-14 can all cite Code commit
  `055efeeb`.

## Limits (stated, not hidden)

- Orders, dockets, returns and invoices are typed: nothing is read from a supplier system, a purchase order register or a
  scanned docket. When purchase orders exist in the project (P-12), the orders here can be bound to them.
- A rejection is a recorded reason with the docket's receiver and date, not an inspection with photographs.
- Short, over and under-invoiced are shown, not judged; amounts (prices) are not reconciled, only quantities.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **P-14 Receiving, returns and reconciliation** - Ordered, delivered, returned and invoiced quantities reconcile. State:
> partial (assessed 2026-10-29, w-field; Jev review pending). The construction worksheet's delivery receiving takes orders,
> dockets, returns to the supplier and supplier invoices or credit notes; per item it gives delivered, rejected, accepted
> (delivered minus rejected), returned, kept (accepted minus returned) and invoiced (invoices minus credit notes) in exact
> thousandths, says whether the order is complete, short or over and whether the invoices match what was kept, and reports an
> over-invoice, a return beyond what was accepted or before any delivery, a credit beyond what was invoiced, and documents for an
> unknown order, an item not on the order or another unit (not counted, never converted). Proved at desktop 1280x800 and tablet
> 834x1112 with real events in headless Chrome, 0 browser errors, 10 captures read, with a green run and an expected-red run.
> Remaining: all documents are typed, not read from a supplier system, purchase orders or scanned dockets; quantities are
> reconciled, not prices. No standard is encoded, no qualified review has been done and Jev review is pending; no production,
> native or hardware claim. Code commit `055efeeb`. Code: `src/studio/industries/construction/deliveryReceiving.ts`;
> `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`;
> `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/deliveryReceiving.test.ts`;
> `src/studio/industries/construction/constructionDeliveryForm.test.ts`. Proof: `proof/growth/2026-10-29-field-P-14/README.md`.

> - [ ] **F-09 Delivery docket and receiving** - Received quantities reconcile order and damaged/rejected goods. State: partial
> (re-assessed 2026-10-29, w-field; Jev review pending). [The 2026-10-24 text stays, plus:] A rejected quantity carries the
> receiver's reason; a rejection without one is reported, and each rejection is listed with its docket, date and receiver.
> Returns reduce what is kept, and the position follows what is kept (see P-14). Remaining: orders and dockets are typed, not read
> from a supplier system or a scanned docket; a rejection is a recorded reason, not an inspection with photographs; short and over
> are shown, not judged. No standard is encoded, no qualified review has been done and Jev review is pending; no production,
> native or hardware claim. Code commit `055efeeb`. Code: as P-14. Proof: `proof/growth/2026-10-29-field-P-14/README.md`.
