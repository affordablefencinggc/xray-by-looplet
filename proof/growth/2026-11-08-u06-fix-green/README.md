# U-06 fixes, the collecting journey AFTER the fix (2026-11-08)

Green half of the pair that starts in `../2026-11-08-u06-fix-red` (the same script, byte for byte: `cmp` reports no difference; the same real taps, the same dev server of my own clone on port 8127). Proof only, nothing here ticks a row; Jev review is pending and nothing here is an approval. The reading of the numbers, the cost at 360x740 and the header measurements are in `../2026-11-08-u06-fix/README.md`.

- **Against what:** the fix, HEAD `2fc69edee` (two CSS changes in `src/styles.css`, tests in `src/studio/touchTargets.test.ts`, test first); each result file records that commit and an empty `changes` list for `src/styles.css` and `takeoffClassification.css`. The chain script that ran it is `../2026-11-08-u06-fix/chains/final-chain.log` (the log of `chain-u06fix-final.sh`).
- **Runs** (console `browser/u06-collect-<tag>.out.txt`, result `browser/u06-collect-<tag>.json`): `green-tap-desktop-tablet`, `green-tap-phones-414-390-375` and `green-tap-phone-360` (with a capture of every scanned screen under `runs/green-tap-phone-360/phone-360x740/`).
- **Result, before (red) and after (green)** (`../2026-11-08-u06-fix/probe/matrix.out.txt`):

| viewport | steps red / green | HARD-clipped red / green | under 24 px red / green | screens clean by the cited rule red / green |
|---|---|---|---|---|
| desktop 1280x800 | 15 / 15 | 0 / 0 | 1 / **0** | 8 of 9 / **9 of 9** |
| tablet 834x1112 | 15 / 15 | 0 / 0 | 1 / **0** | 8 of 9 / **9 of 9** |
| phone 414x896 | 15 / 15 | 0 / 0 | 1 / **0** | 0 of 9 / 0 of 9 |
| phone 390x844 | 15 / 15 | 9 / **0** | 1 / **0** | 0 of 9 / 0 of 9 |
| phone 375x812 | 15 / 15 | 9 / **0** | 1 / **0** | 0 of 9 / 0 of 9 |
| phone 360x740 | 15 / **14** | 9 / **0** | 1 / **0** | 0 of 9 / 0 of 9 |

  "HARD-clipped" is a control cut off by the screen or an ancestor with no scroller that reaches it: "Log in" on all nine screens at 390, 375 and 360 before, none after. The control under 24 px was "Choose Run 01 18x18"; none after. The phone rows read "0 of 9 clean" on both sides because the cited rule also counts a control inside a strip a person can swipe (the workflow tabs, the sub-tabs, the wide Takeoff table) as clipped; the reach classification of the collecting copy tells the two apart, so read the HARD column.
- **One step is lost at 360x740 and it is reproducible, not a flake:** the first green run (commit `da66cfd35`) and this one (`2fc69edee`) both fail "the run measures about 20 m" with the same tap landings (the first tap on the "Finish trace" button, the second on the tool palette row; `tapNotes` in `browser/u06-collect-green-tap-phone-360.json`). The cause is the 52 px taller header; see the main README.
- **Captures opened:** `runs/green-tap-phone-360/phone-360x740/screen-8-checks.png` (Checks at 360: "Trace at least one takeoff run." printed over the "Entity decisions / Takeoff runs and openings" heading: the traced overlap, finding (e); the header above it is on two rows with "Log in" whole). **Not opened:** the other eight screens of that run and the `01-after-measure` and `02-estimate-at-the-end` captures of every run.
- **What this does not prove:** Chromium's mobile emulation is not a finger on glass; the nine screens are scanned only after the journey; the cover probe tests control centres; and that nothing else on a phone changed: only the header, the Choose box and the journey were compared. The "covered" counts are information, not a verdict: 4 at 1280x800 before and after; at 414 they go from 7 to 8 (the Checks overlap grows from none to 3.1 px, see the main README); at 360 from 9 to 6 (the run is not traced there on the fix, so the screens differ); 8 and 8 at 390 and 375; some of them are the page under the Settings modal.
