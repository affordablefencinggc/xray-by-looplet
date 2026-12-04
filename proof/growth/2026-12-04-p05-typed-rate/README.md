# P-05 price basis and availability

The manual rate form accepts optional pack size, stock or lead time, and delivery conditions. The price-book catalogue and worksheet exports retain them with the rate revision. [P-05 walkthrough and screenshots](steps/P-05.md) · [Register proposal](REGISTER-TEXT.md) · [Combined gates](../2026-12-04-p04-priced-line/README.md)

The independent fixture reproduced the original defect and exercised a stock-only change, an identical repeat, a genuine blank and an existing supplier import. The normal workbook export retained 15 text condition cells and five numeric line amounts. The separate card patch makes the typed terms visible directly on a priced worksheet card. Earliest October clients and the client immediately preceding this feature handle a populated book differently. [Three-version check](../2026-12-04-p05-client-history/client-history.json) · [Workbook results](workbook.json) · [Worksheet display patch](../2026-12-04-p05-typed-conditions/chief-worksheet.patch)

Pin: Code commit `e5f44f495f8fd834eaf7a5a930c61f6f500a0f65`. Code: `src/studio/pricing/TypedRateForm.tsx`; `src/studio/pricing/typedRate.ts`; `src/studio/pricing/typedRateDraft.ts`; `src/studio/procurement/typedRateConditions.ts`; `src/studio/procurement/typedRateConditions.css`. Re-proof: `python proof/growth/2026-12-04-p05-typed-rate/verify-workbook.py`.
