# N-01 paste source names review

Review date: 2026-10-26.
Branch baseline: 18572b27e770660e2fb61031e30dddfd90b86224.
Register row: N-01, Circuit identity is consistent across drawings and schedules. The row is already partial and unchecked; this review does not complete its full acceptance sentence.

## Observed behavior

The shared CsvImportBox runs its parser with the literal name "pasted CSV" when the user pastes text. The board, mention, and containment imports use that component. TestResultImportBox also supplies "pasted CSV" for pasted text. Each parser stores the supplied name with its line reference and rejects another import with a duplicate source name.

LoadScheduleImportBox already uses nextPastedCsvName and passes its current source references, so repeated load-schedule pastes can be named pasted CSV 1, pasted CSV 2, and so on. The other four boxes do not use that helper or pass their current source references for name selection. Their second distinct paste can therefore be refused as an already imported source, even though the paste has no file picker name to change.

## Code and row comparison

Reviewed CsvImportBox.tsx, TestResultImportBox.tsx, LoadScheduleImportBox.tsx, csvTable.ts, ElectricalDraftPanel.tsx, and the board, mention, containment, test-result, and load-schedule CSV parsers. The parser-level duplicate refusal is appropriate for a repeated upload with the same file name. The paste path needs a fresh per-box source name while upload names stay unchanged.

N-01 already records source lines for imported mentions and checks circuit identity against schedule data. Giving each batch a distinct source preserves that provenance and allows a second different paste to be reviewed. It does not prove source drawing or CAD extraction, reconciliation to a physical installation, alias handling, or qualified electrical review, so the row remains partial and unchecked.

## Planned proof

Run an expected-red browser journey on the uncorrected integration baseline and a corrected journey at desktop 1280x800 and tablet 834x1112. Use synthetic CSV rows only. Paste twice in all five import boxes, verify two distinct source names per box, save and reload the draft, and check for no browser errors or failed application requests. Keep upload file names, duplicate-upload refusal, all-or-nothing parsing, and load-schedule naming behavior covered. The earlier untracked red-baseline attempts are exploratory and are not accepted as this wave's proof.
