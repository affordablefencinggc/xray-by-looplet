# E-03 re-proof on the wave 32 tree (2026-10-30, re-proof worker for the chief xray-engine-ad)

Row: **E-03 Named price books and revisions**

Why: wave 32 changed files this row lists or depends on since its last pin (`c6f26bfe`): src/studio/pricing/quotePdf.ts (wave 32 changes; the same wave also touched Studio.tsx). Harness reaches Project pricing (library revisions), the worksheet line, the issued quote panel and the issued quote PDF it generates and reads back.

Result: **PASS at desktop 1280x800 and tablet 834x1112, 0 browser errors, first attempt.**

## What was run

- Code commit `f18496c0` (HEAD of the clone C:/repos/xray-engine-b0, branch `merge/wave-1030s`, the chief's merge clone). No product code changed for the run: the harness evidence records the source tree clean under src (where it records it). Nothing installed. The chief's dev server on 127.0.0.1:8140; installed Chrome or Playwright Chromium as the harness chooses, headless; real pointer and keyboard input; TEMP and TMP inside the clone, throwaway profiles removed by the harness.
- Harness: `browser/e03-chrome-audit.mjs`, copied unchanged (cmp identical) from `proof/growth/2026-10-30-wave18-reprove-E-03/browser` (byte-identical to the `2026-10-30-codex1-reprove-E-03` copy, which is the package the register's last pin line names).
- Command: `node proof/growth/2026-10-30-wave32-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8140/ f18496c0`; exit 0 at the first attempt; log `browser/e03-chrome-audit.log`; evidence `browser/e03-price-book-revisions.json`; per size 4 captures plus the issued quote PDF in `runs/`.

## Results and hand checks

Both sizes: an estimate issued on price book revision 1 reproduces after revision 2 is imported and after a reload (revisions=2, issued Q-E03-R1 on basis revision 1, the worksheet line keeps revision 1 at rate 18.50, total 61.05, 0 errors). The issued quote PDF (1 page, read back with the PDF reader) reads ISSUED QUOTE, Reference Q-E03-R1, line 'Synthetic treated pine post 100x100x2400mm (QA-POST)' 3 ea x 18.50 = AUD 55.50, tax 10% AUD +5.55, total AUD 61.05; hand check 3 x 18.50 = 55.50, 55.50 x 0.10 = 5.55, 55.50 + 5.55 = 61.05. It also states the basis ('Price library revision: 2', 'QA supplier rates revision 1 ... effective 2026-10-21 ... SHA-256 ec7e6a50...') and a content hash. Fonts embedded: Liberation Sans, regular and bold (random subset prefixes).

## Against the previous evidence

Compared with `proof/growth/2026-10-30-wave18-reprove-E-03/browser/e03-price-book-revisions.json` with the volatile keys dropped: the only differences are the recorded code commit and commit subject, and the random subset prefixes of the embedded font names (MUNKMW+/PRRLLP+ then, TEHENE+/IJWZMS+ now, at desktop and tablet respectively). The run log is the same line for line once job ids, font prefixes and the sha are masked. Every figure, the PDF text read-back, page count and totals are identical, so the quotePdf.ts change did not alter the issued quote PDF this harness reads back.

## Captures

Opened with the Read tool: desktop-1280x800/03-issued-quote.png (Estimate > Costs & pricing: 'Approved estimate | R1' with Subtotal AUD 55.50, escalation, discount, contingency and margin all +0.00, Tax 10% +5.55, Total AUD 61.05, 'Approved by QA synthetic reviewer', the content hash and 'Seal verified: the content still matches its hash and the total reconciles.'; the right column shows 'No drawing required for a price book') and tablet-834x1112/04-issued-quote-pdf-page-1.png (the issued quote PDF page 1 drawn to a PNG: ISSUED QUOTE with 'Frozen issue record', customer, site, reference Q-E03-R1, the single line 3 ea at 18.50 = AUD 55.50, tax AUD +5.55, total AUD 61.05, exclusions None, 'Basis of this issued quote', record details and 'Issued quote Q-E03-R1 - page 1 of 1'). Other captures were not opened individually.

## Limits

As in the row. Headless browser on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval. The chief applies the register text.

## Proposed register text (append to the row)

Re-run and pinned 2026-10-30 on the wave 32 tree (quotePdf.ts changed): PASS in headless Chrome at desktop 1280x800 and tablet 834x1112, 0 browser errors; the issued quote reproduces on its original price book revision, and the issued quote PDF reads back with the same lines and totals as the previous pin.

Code commit `f18496c0`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`. Re-proof: `proof/growth/2026-10-30-wave32-reprove-E-03/README.md`.
