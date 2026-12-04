# P-05 pack, stock and delivery on an estimator-entered rate

Under **Price a line with your own rate**, the estimator can enter pack size, stock or lead time, and delivery terms. The saved price book keeps the entered wording with the source revision. Changing only a term creates a new rate revision. Earlier worksheet lines retain their wording, amount and tax basis. The source continues to identify the estimator. [Typed form](../../../src/studio/pricing/TypedRateForm.tsx) / [Rate and revision logic](../../../src/studio/pricing/typedRate.ts)

The fixture priced 3 ea at AUD 12.50 exclusive. Four successive term sets all produced AUD 37.50. The first revision recorded a quoted carton description, a three-day lead and collection. The second changed only delivery. The third kept only the lead time, and the fourth omitted all terms. The reopened worksheet used revisions 1, 2, 3 and 4 respectively. Repeating the fourth rate reused revision 4. The normal revision and worksheet exports carried the stated terms and identified individual missing terms as `not stated`. [Regression cases](../../../src/studio/procurement/typedRateConditions.test.ts) / [Six passing checks](green.tap)

| Check | Observed result |
| --- | --- |
| [Before the change](red.tap) | All six new cases failed on the ordinary typed-rate and draft paths. The [compressed raw transcript](red.tap.gz) preserves Node's whitespace padding. |
| [Existing and new pricing suites](adjacent.tap) | 44 passed, zero failed or skipped. Focused strict TypeScript checking of the form and new suite exited 0. |
| [Typed source preservation](green.tap) | The blank historical Walls CSV retained SHA-256 `cbc4cb86cf94d18f4fbb242cb04216a93f72ebc118c3ceb69167605f5f32dd83`. The fully stated fixture produced 121 bytes, SHA-256 `c92c466e998d3e943ab727cf0ea74814b0f306d832269ccb2f093953b8568f98`. |
| [Form submission and draft](form.log) | A refused save retained all three entries. A successful ordinary save and reopen preserved them on the line and cleared them from the draft, keeping the unit and tax. |
| [Worksheet card rehearsal](worksheet.log) | The physical rendered arm omits typed conditions. The proposed arm displayed stated terms and named the missing stock value. Blank typed rows and both imported cases rendered identically in both versions. |

The existing library rate table and exports already read the row conditions. The priced-line card in the pinned `PriceBookPanel.tsx` requires the chief's small display change. `git apply --check` passed. The card proof transpiles and renders the exact conditional JSX from each version with production-resolved rows. The form proof calls the real input and submit handlers with in-memory hook state and project storage. Full-page browser observations have their own receipt. Quote printing remains an owner decision, and researched-price terms remain open. [Chief patch](chief-worksheet.patch) / [React card replay](verify-worksheet.mjs) / [Form replay](verify-form.mjs)

Run from the repository root with existing dependencies.

```sh
node --test --test-concurrency=1 src/studio/pricing/typedRate.test.ts src/studio/pricing/priceBooks.test.ts src/studio/procurement/typedRateConditions.test.ts
node proof/growth/2026-12-04-p05-typed-conditions/verify-form.mjs
node proof/growth/2026-12-04-p05-typed-conditions/verify-worksheet.mjs
git apply --check -- proof/growth/2026-12-04-p05-typed-conditions/chief-worksheet.patch
```

Baseline `70bd7a1517f4ab1767d2500ea96487de5456d33a`, wave 0 `2009add14`, product `0319f7113f0ef04679348922de2bf3a74c3f72f6`. The new six-case suite is `src/studio/procurement/typedRateConditions.test.ts`. [Wave 0](WAVE-0.md) / [Earlier imported-rate evidence](../2026-10-29-p05-price-conditions/README.md)
