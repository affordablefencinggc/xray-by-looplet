# Walk 39 D proof-driver attempts

- The first source-validation test exposed that a new row could be saved with an empty load source. The rule was added and the test then passed.
- The first aggregate assertion ran after FAN-1, the long-id row, and the repeated AUX-1 import had been added. It read 5.7 kW, which correctly included those 1.4 kW of additional loads. The assertion was moved to immediately after the LIGHT-1 edit: 3.7 kW before and 4.3 kW after. The final schedule still asserts 5.7 kW.
- Visual inspection showed the long id was clipped while its title remained complete. A browser assertion recorded `clip` before the CSS correction; the final run asserts `ellipsis` and the full title.

These attempts corrected proof assumptions and an observed small layout defect. The final proof run is recorded separately in `green-harness.json` and `green-harness-run.log`.
