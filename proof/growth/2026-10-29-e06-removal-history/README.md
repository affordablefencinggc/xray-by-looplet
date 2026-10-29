# E-06 Removal history and archiving the removed book (2026-10-29, worker w-quality)

Branch `feature/pricing-e06-removal-history` in `C:\repos\xray-engine-w-quality`, from integration `07a71cc8d`.

Code commits:
- `53730aae9`: the removal history and the archive option.
- `4c361b60a`: the archive checkbox size.

The evidence follows them.

- **Row:** E-06 ("Apply and remove a price book"). It stays partial (see Limits).
- **Expiries:** 9 rows, because the shared library schema `priceBooks.ts` and the stylesheet `priceBooks.css` change. They are verified E-01, E-02, E-04, E-05, E-07, E-10, E-11 and E-12, and ticked E-03. See `gates/gates.txt`. The chief re-pins them (option b).
- **No new test file.**
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

E-06's last update (`2f91fa015`, `proof/growth/2026-10-29-pricing-p06-e06/README.md`) said: "Remaining: only the last removal can be undone, and the removed book is not archived."

## What changed

### More than the last removal can be undone

`src/studio/pricing/priceBookApply.ts`, with the schema in `priceBooks.ts`.

- **The history.** Each removal of a price book from the priced lines is kept in `removals`, oldest first. The 10 most recent are kept (`PRICE_BOOK_REMOVAL_HISTORY`); an older one drops out, and its lines stay removed.
- **Undo, newest first.** "Undo last removal" undoes the newest removal, then the next, and so on. Each undo puts that removal's lines back exactly where they stood, so after undoing all of them the worksheet is byte for byte as it started.
- **Refusals.** Undo still refuses, changing nothing, if a removed line's identity is already back.
- **Old records.** A removal saved before the history existed (the single `lastRemoval` field) still loads and undoes as before. The next removal moves it into the history, as the oldest entry.
- **What the estimator sees** (`RemovePriceBookSection.tsx`): the section lists "Removals you can undo, newest first", each with the book, the number of lines, the date, and "the book was archived" when it was. The help text says how many removals are kept.

### The removed book can be archived

- **Archiving with the removal.** The preview has "Archive the book after removing". Ticking it removes the lines and archives the book in one step, and the button reads "Remove N lines and archive".
- **Undo.** Undo of that removal also makes the book active again.
- **When archiving is refused.** Archiving hides a book from every rate picker, so it is offered only when nothing would still be priced from the book. It is refused, with the reason shown under the checkbox, when:
  - a line the estimator keeps still uses the book;
  - a line priced from the material register still uses it;
  - a material register mapping still uses it;
  - the book is already archived.

  A refused archive removes nothing.

### Found on the way

The new checkbox sits directly in the removal section rather than inside a line card, so the existing rule that sizes the keep checkboxes did not reach it. It drew as a 44 px box with its label pushed to the far side. `priceBooks.css` now sizes it the same way (`4c361b60a`).

## Evidence

### Unit tests

`src/studio/pricing/priceBookApply.test.ts` (`gates/unit.log`) gains 5 tests:
1. **Undo in order.** Three removals over two books are undone newest first, after a save and reload. Each undo gives the worksheet exactly as it was before that removal, and the last gives the original.
2. **The cap.** With 11 removals, only the 10 newest are undoable; the first removed line stays removed.
3. **Archive and undo.** Archive with the removal, then undo: the lines are back, and the books are exactly as before.
4. **Refusals.** Each of the four refusals has its own message, and a refused archive changes nothing.
5. **The old record.** The legacy `lastRemoval` record undoes as before and is folded into the history by the next removal.

Two existing tests changed to read the history instead of `lastRemoval`, and the wiring test checks the new controls and the checkbox rule.

**Fails today.** Against the code at `07a71cc8d`, 7 of the 17 tests fail (`gates/tests-before-fix-at-07a71cc8.log`).

**Mutations.** All 10 break-on-purpose mutations of `priceBookApply.ts` turn the tests red (`gates/mutations.json`). Among them:
- only 1 removal kept;
- the oldest kept instead of the newest;
- undo taking the oldest;
- the legacy record dropped;
- undo leaving the book archived;
- the archive option ignored;
- each refusal dropped;
- a blocked archive still removing.

### Browser runs

`browser/e06-history.mjs` writes `browser/e06-history.json`: PASS, 2 runs, 22 checks, 14 captures, 0 browser errors, source `4c361b60a`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time and real clicks and key presses.

1. **Setup.** Estimate > Price a line with your own rate: "Synthetic post" 3, "Synthetic rail" 4, "Synthetic post" 5. This makes two typed-rate books, "Typed rate: Synthetic post (each)" and "Typed rate: Synthetic rail (each)".
2. **Remove and archive the rail book.**
   - The rail book's preview offers the archive option.
   - Ticking it shows "Remove 1 line and archive".
   - After removing, the rail line is gone and the book is archived.
   - In the Library, Show archived lists the rail book and the active list has only the post book.
3. **Archiving refused.** In the post book's preview, keeping the quantity-5 line disables the archive option with "1 line you keep still uses Typed rate: Synthetic post (each), so it stays active." Removing takes 1 line.
4. **The history.** The section lists both removals, newest first, the rail one marked "the book was archived".
5. **Reload.** After a reload both removals are still listed.
6. **First undo.** The post line comes back, and only the rail removal is left.
7. **Second undo.**
   - The rail line is back in its original place, so the three lines are exactly as they started.
   - Nothing is left to undo.
   - The Library shows both books active and "No archived price books".

**Captures** (`runs/*`). I inspected all fourteen:
- `01-remove-and-archive-offered.png`
- `01b-rail-book-under-show-archived.png`
- `02-archive-refused-kept-line.png`
- `03-history-after-reload.png`
- `04-after-first-undo.png`
- `05-after-second-undo.png`
- `06-library-archived-view-after-undo.png`

### Red runs

Both fail at both sizes, as expected. Each was made by breaking one line in the working tree and restoring it with `git checkout`, and I inspected their failure captures.
- **`browser/e06-history-red-only-last-removal.json`.** Only one removal is kept, as before this change. After the second removal the history holds only the post removal, so the rail removal can no longer be undone.
- **`browser/e06-history-red-undo-keeps-archived.json`.** Undo does not make the book active again. After the second undo the Library's Show archived view still lists the rail book (`06-library-archived-view-after-undo.png` in that folder).

  The status line in that broken build still says the book is active again, because its wording comes from the removal record. In the real build the code makes it true.

### Gates

See `gates/gates.txt`.

## Limits

E-06 stays partial; the acceptance speaks of measured quantities.
- **Material register lines.** Lines priced from the material register are skipped by a removal (their mapping decides), as before.
- **Manual rates.** There is still no manual-rate concept on a worksheet line; "manual override" means a line the estimator chooses to keep.
- **Undo order.** Undo goes back one removal at a time, newest first. An older removal cannot be undone on its own while newer ones stand.
- **The cap.** Only the 10 most recent removals are kept.
- **Archiving.** Archiving is offered only with a removal that leaves nothing using the book. A book is still archived or restored by hand in the Library as before.

## Proposed register wording

**E-06:** stays partial. Append:

"Update 2026-10-29 (w-quality; stays partial): The 10 most recent removals of a price book are kept with the project and undone one at a time, newest first, each putting its lines back exactly; a removal saved before this keeps working. A removal can archive the book it emptied; this is offered only when no kept line, material-register line or mapping still uses the book (the reason is shown otherwise), and undo makes the book active again. In the browser at both sizes the rail book is removed and archived (listed under Show archived), then a post line is removed with archiving refused because a kept line still uses the book; after a reload both removals are listed, and two undos restore the three lines in their original order with both books active. Code commits `53730aae9`, `4c361b60a`. Proof: `proof/growth/2026-10-29-e06-removal-history/README.md`. Remaining: lines priced from the material register follow their mapping and are not removed; no manual-rate concept on a line; undo is newest first and limited to the 10 most recent removals."
