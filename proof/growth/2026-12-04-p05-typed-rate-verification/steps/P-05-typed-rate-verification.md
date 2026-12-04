# P-05 independent verification of estimator-entered supplier terms

The ordinary Estimate form accepts pack size, stock or lead time, and delivery terms. A fresh project read shows the saved wording on the correct library revision. Changing stock wording alone creates a revision at the original rate and quantity. Earlier worksheet lines retain their source, amount and tax basis. The stock worksheet card still omits estimator-entered conditions. A separate browser capture exercises the chief’s proposed display change in memory. [Stock report](../captures/stock/browser.json) · [Proposed-card report](../captures/proposed-card/browser.json)

## Source and arithmetic

Wave 0 predicted term loss at pre-feature source `15c90eee5e380bdc990ba9c2d6c469079864608c`. The existing pricing suites passed 38/38 on that source. The independent fixture passed the imported and legacy cases and failed the other three on source bytes, revision reuse and exported terms. All five passed with product `0319f7113f0ef04679348922de2bf3a74c3f72f6`. The existing suites plus six implementation cases passed 44/44. [Wave 0](WAVE-0.md) · [Before](../before.tap) · [After](../after.tap) · [Adjacent pricing tests](../../2026-12-04-p05-typed-conditions/adjacent.tap)

| Saved rate | Source bytes | SHA-256 | Expected worksheet amount |
| --- | ---: | --- | --- |
| Imported, carton of four, stock unstated, local delivery | 115 | `b2803ef144924f943020ee5f77ecfb7c35abdccf594b8dc4040defb01322fc4a` | 2 each × AUD 8.75 = AUD 17.50 tax included |
| Typed revision 1, all terms absent | 49 | `717efe00ef6b3843cc74851a03b948629d75142ad8e204839f32a61bb8286fd9` | 3 each × AUD 12.50 = AUD 37.50 tax excluded |
| Typed revision 2, `Box of 8, zinc`, `Collect at depot`, stock unstated | 109 | `60d8ded0a7005ddf9f5ffdbeeb5101c9019c0df545e051f1587c292c1cb39349` | 3 each × AUD 12.50 = AUD 37.50 tax excluded |
| Typed revision 3, stock changed to `Awaiting "Monday" count` | 136 | `14d234c07ce145ca6bd7ca323e3e04435d38ce7d5121822b1d5554b990fa407a` | 3 each × AUD 12.50 = AUD 37.50 tax excluded |
| Typed revision 3 reused with the same terms | 136 | Same revision 3 digest | 2 each × AUD 12.50 = AUD 25.00 tax excluded |

Blank and whitespace-only terms reproduced the 49 original bytes, three-column map and original SHA-256. Each fixture operation saved through `persistPriceBooks` and reopened through `readPriceBooks`. Python’s `csv.DictReader` independently read the revision and worksheet CSVs and verified the quoted comma, embedded quotation marks and missing stock. The subtotal for all four estimator-entered lines was AUD 137.50 tax excluded. [Fixture and source bytes](../fixture.mjs) · [Independent cases](../normal-rate.test.mjs)

## Read-only browser observations

The final stock run used harness `4b19a8f7b17db016dd67cdea42581bb2f24befc2` and product styling `e5f44f495f8fd834eaf7a5a930c61f6f500a0f65`. In the ordinary Estimate panel, the draft displayed `Draft tray of 6`, `Confirm stock Friday` and `Freight by arrangement` under their respective labels. On all three profiles, opening the project and then reloading it displayed the same draft and the same three saved catalogue revisions. The library showed the supplied terms, the estimator source hash and AUD 12.50 for each. [All 28 stock observations](../captures/stock/browser.json)

| View | Catalogue geometry | Screenshots |
| --- | --- | --- |
| Desktop, 1280 × 800 | The wrapper extended from x=292 to 848. Its visible and scroll widths both measured 554 px. | [Form](../captures/stock/desktop-typed-terms.png) · [Saved terms](../captures/stock/desktop-saved-terms.png) |
| Phone, 390 × 844 | The wrapper extended from x=20 to 370. Both widths measured 348 px. | [Form](../captures/stock/phone-typed-terms.png) · [Saved terms](../captures/stock/phone-saved-terms.png) |
| Tablet, 834 × 1112 | The wrapper extended from x=32 to 802. Both widths measured 768 px. | [Form](../captures/stock/tablet-typed-terms.png) · [Saved terms](../captures/stock/tablet-saved-terms.png) |
| Desktop with a 390 × 844 phone frame | Desktop pane 598 px and handset pane 364 px, each with matching visible and scroll widths. | [Form](../captures/stock/desktop-with-phone-typed-terms.png) · [Saved terms](../captures/stock/desktop-with-phone-saved-terms.png) |
| Desktop with an 820 × 1180 tablet frame | Both panes measured 598 px, with matching visible and scroll widths. | [Form](../captures/stock/desktop-with-tablet-typed-terms.png) · [Saved terms](../captures/stock/desktop-with-tablet-saved-terms.png) |

In all ten measured library views, `each`, `12.50`, the complete `Use rate` action and each of the nine header words occupied one line per text. The paired views mounted the production `PriceBookPanel` independently in both panes because the project shell has a second-window lock. The original broken phone layout is filed under `P/P-05/2026-12-04/20261204-typed-rate-wrap-baseline-other-green-phone-saved-terms.png`, SHA-256 `c66641909ad2ed6fa8621899477804ee4a1e769734c7432c61b302d4d315662a`. [Filing record](../filing.json)

On the stock worksheet the four typed cards omitted terms. The proposed-card run used harness `ca14932506facfd22b9f1016f49d7f785cfcda43` and the guarded chief patch on `PriceBookPanel.tsx`. It displayed revision 2 with stock unstated and revision 3 with the quoted Monday stock wording for the AUD 37.50 and AUD 25.00 lines. Revision 1 had a quiet card, and the imported card retained its carton and delivery wording. The chief owns applying the display change. Researched-rate adoption and customer quote PDF policy remain separate. [Proposed card](../captures/proposed-card/desktop-proposed-typed-card.png) · [Exact patch](../../2026-12-04-p05-typed-conditions/chief-worksheet.patch)

Both browser campaigns reported zero errors, zero protected writes and zero residual Job processes. Each project and draft retained its original stored bytes. The first startup attempt stopped before app inspection when the local dependency tree lacked a package. The successful runs used an existing complete local tree. The private clone’s original dependency junction was restored, and both original target directories were verified. Across all runs, the photo library indexed all 32 input images representing 28 unique hashes. It filed 27 new images and recognized five inputs already on file. The two final packages retain the 11 screenshots and their manifest hashes. [Stock process receipt](../captures/stock/browser.resources.json) · [Proposed-card process receipt](../captures/proposed-card/browser.resources.json) · [Photo hashes](../filing.json)

Run the independent check from the repository root with `node --test proof/growth/2026-12-04-p05-typed-rate-verification/normal-rate.test.mjs`.
