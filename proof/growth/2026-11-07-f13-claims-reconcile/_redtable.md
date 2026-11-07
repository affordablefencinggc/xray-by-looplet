| Variant | The one-line break (file) | Harness | Checks red (of 17 per run; same at both sizes) |
|---|---|---|---|
| `half-up-becomes-truncation` | an amount is truncated to whole cents, not rounded half up (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, removing-four, restore, stateA, stateB, stateC, stateD, stateE, stateF, undo (12) |
| `this-claim-is-the-cumulative-amount` | a claim amount is the cumulative amount, not the difference (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, removing-four, restore, stateA, stateB, stateC, stateD, stateE, stateF, undo (12) |
| `over-contract-not-reported` | a claim over the contract quantity is not reported (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, restore, stateC, stateD, stateE, stateF, undo (9) |
| `falling-claim-not-reported` | a falling claim is not reported (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, restore, stateC, stateD, stateE, stateF, undo (9) |
| `unrestated-item-treated-as-zero` | an item left out of a claim counts as zero, not carried (`progressClaims.ts`) | H1 | after-refusals, 500-items, reload, restore, stateC, stateD, stateE, stateF, undo (9) |
| `over-claim-allows-one-thousandth` | a claim 0.001 over the measurement is accepted (`constructionForm.ts`) | H1 | after-refusals, 500-items, reload, restore, stateB, stateC, stateD, undo (8) |
| `first-claim-is-the-one-compared` | the first claim, not the latest, is compared with the measurement (`constructionForm.ts`) | H1 | after-refusals, 500-items, reload, restore, stateA, stateB, stateC, stateD, stateE, stateF, undo (11) |
| `measured-quantity-read-as-run-count` | the measured quantity is the number of counted measurements (`constructionForm.ts`) | H1 | after-refusals, 500-items, reload, restore, stateA, stateB, stateC, stateD, stateE, stateF, undo (11) |
| `measured-column-shows-claimed` | the Measured now column shows the claimed quantity (`ConstructionDraftResult.tsx`) | H2 | after-refusals, 500-items, reload, restore, stateB, stateC, stateD, stateE, stateF, undo (10) |
| `backup-drops-drafts` | a project backup no longer captures the industry drafts (`projectBackupStorage.ts`) | H1 | restore (1) |
| `draft-save-drops-links` | the saved draft stores every takeoff link blank (`draftStorage.ts`) | H2 | after-refusals, 500-items, reload, restore, stateD, stateE, stateF, undo (8) |
