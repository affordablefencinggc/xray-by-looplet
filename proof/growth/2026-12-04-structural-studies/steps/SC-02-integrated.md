# Eight structural register rows in the running Studio

Product commit `c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74` contains two four-row deliveries. Open **Estimate > Industry worksheets > Structural** and use the **Structural worksheet** selector. The four original schedule calculations share their original entry. Seven additional studies open from that selector. The modal study also owns the S-12 asset check. Each row has a partial assessment awaiting the register owner. [Proposed wording and individual engineering limits](../../2026-12-04-structural-register-audit/REGISTER-TEXT.md)

| Row | What the synthetic project showed |
| --- | --- |
| S-05 | The one-storey test displayed natural frequency 0.3183099 Hz and damped frequency 0.2546479 Hz. Known-answer tests also covered two storeys and the bounds of a supplied spectrum. |
| S-06 | For ST-24 the worksheet showed bending as governing at 0.75 and shear at 0.25, with their load and capacity sources. |
| S-07 | PC-14 showed 300 mm2 of supplied reinforcement and 38.25 kN of effective prestress, with the service and detailing references. |
| S-08 | Timber member TM-2 showed a demand/capacity ratio of 0.66666667, the named R3 method and the dry-assembly limitation. |
| S-09 | CON-1 linked M-1 and case L-1 in the currently reviewed project to a supplied signed axial force of -3.25 kN, revision R6. |
| S-10 | The 400 kN service load on 4 m2 gave 100 kPa bearing, 20 kPa below the supplied limit. Interpolation gave 10 mm settlement, 2 mm below the limit, at Table 4 / whole F1. A separate four-pile case gave 100 kN per pile. |
| S-11 | The retained-side minus excavation-side pressure was +21 kPa at Cut A and -25 kPa at Cut B. The direction labels changed with the sign. |
| S-12 | Selecting Bridge displayed the asset refusal. Tests also refused tank, tower and other unsupported, blank or unrecognised asset selections. Specialty design remains open. |

## Browser observations

The read-only audit loaded pre-saved synthetic project inputs through the normal Studio. It compared every result and the refusal before and after reload on three viewport sizes. It recorded 80 rendered observations, six byte-identical storage reload checks and two normal Studio second-window notices. The 43 retained PNGs matched their recorded dimensions and SHA-256 hashes. The audit recorded zero browser errors. It blocked external fonts by design. [Browser manifest](../browser.json)

| View | What was inspected |
| --- | --- |
| Desktop, 1280 x 800 | The foundation result cites the settlement table once. The connection force and unit and the modal numbers occupy one line. [Foundation](../captures/desktop-foundation.png) / [Connection](../captures/desktop-connections.png) / [Modal](../captures/desktop-modal.png) |
| Phone, 390 x 844 | The connection table shows its sideways-scroll cue and keeps the signed force and unit together. Each retaining stage has its own readable capture. [Connection](../captures/phone-connections.png) / [Cut A](../captures/phone-retaining.png) / [Cut B](../captures/phone-retaining-second-stage.png) |
| Tablet, 834 x 1112 | Both pressure directions, elevations and sources are visible together. The steel result identifies the governing check. [Retaining](../captures/tablet-retaining.png) / [Steel](../captures/tablet-steel.png) |

The simultaneous audit used the production panel beside a 390 x 844 phone frame and an 820 x 1180 tablet frame. A second full Studio attached to the same profile showed its editing-lock notice. Separate browser contexts supplied the normal full Studio observations at each size. [Desktop with phone](../captures/desktop-with-phone-connections.png) / [Desktop with tablet](../captures/desktop-with-tablet-retaining.png) / [Normal second-window notice](../captures/studio-with-phone.png)

The audit navigated between views and scrolled. Draft edits and writes were exercised independently through the production persistence API. Eight exclusive lock requests included six successful writes and two stale-write refusals. Separate project-binding checks opened both specialist records, changed the underlying schedule, tested a different project and restored the original bytes. [Persistence check](../../2026-12-04-structural-project-storage/steps/STORE-01.md) / [Two project-bound records](../../2026-12-04-s09-s10-project-reviews/README.md)

## Verification on the committed source

| Check | Observed result |
| --- | --- |
| TypeScript and local production web build | Both exited 0. Database migration was skipped with no database URL configured. |
| Stock source runner with the local suite additions | 6,567 tests, 6,566 passed, zero failed, one opt-in test skipped. The runner restored the original suite-manifest bytes. |
| Focused structural suites | 144 passed, zero failures. |
| Planning and register tooling | 42 planning tests and 16 tooling tests passed. |
| Strict proof expiry | 25/25 package proofs and 77/77 other verified proofs current. The export still has the three earlier acceptance-text differences in C-13, D-14 and T-10. |

Each of the four measured Windows jobs ran with a verified 20% aggregate CPU cap and five allowed CPUs and ended with zero owned processes. The source, types and build ran on the product commit above. The final browser ran at `87919daf9bab25de6561b8adea8034ad6dc30ce5`, whose product sources are identical. The preceding audit counted separate React text nodes on one visual line as three lines. Measuring distinct vertical positions fixed that test. The previous run and the earlier environment-related failures are preserved alongside the successful logs. The web checks used synthetic inputs. Installed Windows acceptance and independent engineering review remain open. [Gate receipts and raw-log digests](../gates.json) / [Planning and expiry](../../2026-12-04-structural-register-audit/steps/GATE-01.md) / [First four-row run](SC-01-first-group.md)

Replay the manifest and all image checks with `python proof/growth/2026-12-04-structural-studies/verify.py` in this checkout. The script also checks raw log digests when the local run directory is available. [Recorded replay](../verification.log)
