# S-09 and S-10 reviewed project records

Two numerical records share one structural schedule review. Existing integration tests cover partially entered specialist drafts and the schedule fingerprint. This check exercises two complete stored bindings together and verifies which figures survive independent edits.

The pinned combined code is `2309e810a4c864991751f39ed9aaf08de7260e0d`. The harness uses the [synthetic project schedule](../2026-12-04-s10-foundation-interaction/project-schedule.json) and [spread footing case](../2026-12-04-s10-foundation-interaction/fixtures.json). It records a named local review, binds a supplied 400 kN connection demand and a 400 kN foundation service load, and serializes the complete structural slot. It reopens each input through `parseIndustryDraftLibrary` and `structuralFormSchema`, the production parser used by the structural draft host.

| Change after both links were stored | Project schedule review | Connection demand | Foundation results |
| --- | --- | --- | --- |
| Reopen the same project bytes | Current | 400 kN | 100 kPa bearing and 10 mm settlement |
| Edit an unrelated concrete draft | Current | Available | Available |
| Edit only the connection direction or only the foundation ground condition | Current | Withheld on the connection edit | Withheld on the foundation edit |
| Change the scheduled force to 401 kN or replace its cited source | Out of date | Withheld | Withheld |
| Record a fresh review after either schedule change | Current new review | Old binding withheld | Old inputs withheld |
| Open from another project | Library refuses the original envelope | Runtime refuses the old link | Runtime refuses the old link |
| Reopen original bytes in the original project | Original review current | Original 400 kN restored | Original 100 kPa and 10 mm restored |

Run the following at the checkout root. [Executed output](verification.log) · [Reproduction script](verify.mjs)

```powershell
node --experimental-strip-types proof/growth/2026-12-04-s09-s10-project-reviews/verify.mjs
```

The harness executes production calculations and persistence parsing in Node. The synthetic draft bytes stay in memory. Browser layout, browser storage locks, source document authentication and engineering approval have separate acceptance requirements.
