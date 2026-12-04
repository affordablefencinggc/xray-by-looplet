# Section revisions, applied loads and issued bar schedules

Open **Estimate > Industry worksheets > Structural** and choose **Section revision library**, **Applied loads and model mass** or **Bar schedule and issued drawing**. The three options update partial rows S-02, S-03 and S-13. The parent still accepts structural drafts saved before these fields existed. The combined product is `fd717fb507fea7c480a4ab88ce6b0cfd23072ec9`. [Register proposal and outstanding engineering requirements](../../2026-12-04-structural-milestone-two-register/REGISTER-TEXT.md)

| Row | Reproduced on the combined product |
| --- | --- |
| S-02 | Section SEC-A retained catalogue designation D-17, revision A, its source table and the original 10.000 lb/ft. The existing schedule used 14.882 kg/m and reported 29.764 kg over 2 m. A fresh project read and 172 independent conversion cases passed. [Section evidence](../../2026-12-04-s02-material-revisions/steps/S-02.md) |
| S-03 | 2,000 N plus the weight of a 100 kg member at the supplied 10 m/s2 contributed 3 kN to DL. W contributed -1 kN. The supplied factors 1.2 and 0.8 gave 2.8 kN. Independent checks covered 60 combinations and 340 component values. A changed schedule or foreign project withheld the bound result. [Load evidence](../../2026-12-04-s03-load-contributions/steps/S-03.md) |
| S-13 | Both schedules totalled 12 bars. B01 matched, B02 differed by -1 bar, +4 mm nominal diameter and -15 mm cut length. B03 appeared only on the schedule and B04 only on the drawing. A second reader independently matched the transcribed rows against the three rows in the one-page PDF. The product compares the supplied transcription. [Drawing evidence](../../2026-12-04-s13-bar-drawing/steps/S-13.md) / [Issued synthetic PDF](../../2026-12-04-s13-bar-drawing/SYN-S13-R2.pdf) |

## Browser and project storage

The audit set up a separate synthetic browser project for each viewport. It stored and hash-checked the actual 2,131-byte PDF, linked its registration to revision R2, and saved the project. It navigated to each study and reopened the project. The three results and the saved draft bytes were identical after each reload. A second read-only PDF read in each reopened project reproduced the same SHA-256 digest. The hash and the signed discrepancies were visible in the comparison. The Studio preview continued to show the active sample while the comparison used the other registered drawing.

| View | Direct inspection |
| --- | --- |
| Desktop 1280 x 800 | The applied section shows the original and converted units. The closed catalogue selector can truncate the trailing revision; the result below spells out revision A. The drawing result lists all four marks. [Section](../captures/desktop-section-revisions.png) / [Drawing](../captures/desktop-bar-drawing.png) |
| Phone 390 x 844 | The phone detail captures the signed B02 discrepancies and the schedule/drawing-only marks. The taller header leaves less room for the overview title. [Drawing detail](../captures/phone-bar-drawing-detail.png) / [Loads](../captures/phone-load-contributions.png) |
| Tablet 834 x 1112 | The two case totals, the sources of the member weight, the factors and the 2.8 kN total fit together. The bar comparison shows every mark. [Loads](../captures/tablet-load-contributions.png) / [Drawing](../captures/tablet-bar-drawing.png) |

The 18 PNGs were individually inspected and checked against their recorded hashes and dimensions. Their 41 observations comprise 30 rendered study results, three byte-identical draft reloads, six PDF readbacks and two read-only second-window notices. The simultaneous component views use a 390 x 844 phone frame and an 820 x 1180 tablet frame beside the desktop. Browser exceptions and reported console errors were zero. External fonts were blocked. The audit navigated and read pre-saved studies. It recorded no operator entry or editing journey. [Paired phone](../captures/desktop-with-phone-bar-drawing.png) / [Paired tablet](../captures/desktop-with-tablet-load-contributions.png) / [Browser record](../browser.json)

## Source gates

The complete source runner reported 6,589 tests, 6,588 passes, zero failures and one opt-in skip. All 166 structural tests passed. TypeScript and the local production web build exited 0. The absent database URL skipped migration. The 42 planning and 16 register-tooling tests passed; strict expiry found all 25 package proofs and all 77 other verified proofs current. The reports cite the actual harness commit for each gate. Each ran on product-identical source under a 20% aggregate Windows Job cap and exited with zero owned processes. [Gate receipts](../gates.json) / [Planning and expiry](../../2026-12-04-structural-milestone-two-register/steps/GATE-01.md)

The first browser attempt correctly refused to save a synthetic project whose active sample document had been dropped during setup. The corrected fixture appends the issued drawing, preserves the active document and re-reads the PDF after reload. The product source was identical between the two attempts. Installed release acceptance, broader engineering methods and qualified human review remain outstanding. [Replay script](../verify.py) / [Recorded replay](../verification.log)

Use `feature/structural-milestone-two-dec04` for this manifest. The earlier eight-row verifier checks its own product source against the current checkout and can be replayed on the retained `feature/structural-studies-dec04` branch. Its three nonbrowser gates ran at `c841e8dfd`; its browser ran on product-identical `87919daf9`. [Eight-row proof](../../2026-12-04-structural-studies/steps/SC-02-integrated.md)
