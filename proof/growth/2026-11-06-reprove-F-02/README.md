# F-02 re-run after the F-11 hook-ins (wk-f-reprove, 2026-11-06)

Row: **F-02 RFIs** - Question links to exact drawing revision and tracks response/closure.

Why: the F-11 change (code commit `e46832517`, merged in wave 83) put one hook-in into `constructionForm.ts` (and one into `constructionIssueText.ts`, which F-02 does not list), and F-02 lists `constructionForm.ts`, so the register's proof-expiry check marks the row expired. The new code only ADDS two issue kinds to the SITE SAFETY list (a permit past its last day, an open low or medium observation not already named). The RFI register, its links to the project's drawing register and its sentences are not meant to change. This package re-runs the row's own harness, unchanged, at both sizes on a clean tree and compares the result with the last pinned run. I changed no application source. No expected-red run was made here: the row's standing expected-red run (the register's current issue ignored) is in `proof/growth/2026-10-29-field-F-02` and breaks `constructionForm.ts` lines the F-11 hook-in does not touch.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 9 checks at each size, 0 browser errors. Check ids, flags, counts and capture names are identical to the last pinned run.

## What I ran

- Code: branch `feature/reprove-f-rows-1106` in my own clone `C:/repos/xray-engine-w-quality`, from the wave tip `2a99900f2` (which contains `e46832517`) plus four commits that only add proof files (the copied harnesses, then the F-04, F-05 and F-12 re-proofs). HEAD for this run is `e908bf3f52f2793f6c591382068b6e00d5c37315`; `git diff 2a99900f2 HEAD -- src` is 0 bytes and the evidence records `source.srcChanges` empty.
- Harness: `browser/f02-rfi-register.mjs`, copied unchanged from `proof/growth/2026-10-29-field-F-02/browser` (`cmp` clean; SHA-256 `96544f866811c4421462718a0f340f70b6808f71e4dd67b9190ce2cfda10bcff`, also equal to the committed copy in this branch).
- Setup: own dev server `vite dev` on 127.0.0.1:8122 from this clone (processes started by me: `node scripts/with-app-env.mjs ...` pid 77144, `cmd.exe` pid 80728, `vite.js` pid 67396, created 2026-11-06 16:16:33 to 16:16:34; stopped by me at the end after an identity check). Headless installed Chrome 157.0.8103.38 (the version recorded by the F-04 run on this machine), a fresh on-disk profile per run (removed by the harness), desktop 1280x800 then tablet 834x1112, Playwright locator clicks (trusted mouse events), keyboard typing and native select choice. Fixture: two synthetic SVG drawings written by the script. `TEMP` and `TMP` inside the clone. Nothing installed.
- Command (exit 0), from the repo root: `node proof/growth/2026-11-06-reprove-F-02/browser/f02-rfi-register.mjs http://127.0.0.1:8122/` -> `browser/f02-rfi-register.json`, log `browser/f02-rfi-register.log`, captures `runs/` (9 per size).

The 9 checks (same ids, same order as the last pin): `synthetic-fixture-imported`, `register-p1-p2-confirmed-no-current-selected`, `worksheet-sees-project-register`, `rfis-linked-by-choosing-project-issue`, `no-current-issue-is-not-guessed`, `register-p2-current-p1-superseded`, `register-decides-current-without-retyping`, `linked-issue-opens-in-measure`, `link-survives-reload`.

| | Last pinned run (1b721b25) | This run (e908bf3f5) |
|---|---|---|
| `f02-rfi-register.mjs` | PASS, 9 checks at each size, 9 captures per size, 0 browser errors | PASS, 9 checks at each size, 9 captures per size, 0 browser errors |

## What I read

I opened these captures with the image reader:

- `runs/desktop-1280x800/01-register-before-current.png` and `runs/tablet-834x1112/01-register-before-current.png` (first captures): the Project dialog, drawing family "Ground floor plan" A-101 with 2 issues; P1 "Needs review", "This issue is explicitly selected as current; its metadata or lineage still needs review."; tablet also shows P2 "Explicitly supersedes: Synthetic-A101-P1.svg".
- `runs/desktop-1280x800/05-result-superseded.png` and `runs/tablet-834x1112/05-result-superseded.png`: "As of 2026-10-20: 1 open, 1 answered, 0 closed.", "RFI RFI-1: drawing A-101 revision P1 (Synthetic-A101-P1.svg), superseded in the project's drawing register.", "RFI RFI-2: drawing A-101 revision P2 (Synthetic-A101-P2.svg), the current issue.", "RFI RFI-1 was asked on drawing A-101 revision P1, but the current revision is P2." and "RFI RFI-1 was due on 2026-10-10 and is still open, 10 days overdue." (desktop and tablet read the same.)
- `runs/desktop-1280x800/07-after-reload.png` and `runs/tablet-834x1112/07-after-reload.png` (last captures): after the reload RFI 1 (RFI-1, Slab edge detail, raised 2026-10-01, due 2026-10-10, status Open) is still linked: "A-101 revision P1 (superseded) - Synthetic-A101-P1.svg" with the "Open RFI 1 drawing issue in Measure" button and "Drawing A-101 revision P1, linked to the project's drawing register." At desktop width the native select cuts the long issue name, as the 2026-10-29 package noted; the full text is in the tablet capture.

The other 12 of the 18 captures were not each opened; the harness reads page text and stored state for every check.

## Compared with the last pinned run

Compared with `proof/growth/2026-10-29-field-F-02/browser/f02-rfi-register-at-1b721b25.json` (pinned at `1b721b25`, 2026-10-30):

- Structure: check ids, flags and order identical at both sizes; capture names identical; `browserErrors` empty in both.
- Bytes: none of the 18 captures is byte-identical to the last pin's. I decoded them and compared pixel by pixel: 464 to 751 pixels differ in each, and they sit in ONE strip, the text of the bottom bar (y 774 to 782 at desktop, y 1086 to 1094 at tablet, x 24 to 402 at tablet), plus 3 to 8 pixels at y 61 to 62 in the header. I put the old and new strip side by side enlarged: the older capture has no "Report a problem" label there and "Diagnostics" sits further left; the new one reads "Report a problem" at the left and "Diagnostics" at the right. That bar is not F-11's: it came in with `d37eed065` ("Diagnostics > Report a problem downloads a support report", 2026-10-30), which is 112 commits after the last pinned run's commit `1b721b25`; it is not F-02's code. Nothing in the RFI form, the result or the Project dialog differs in the captures I opened.
- The F-11 sentences: this journey enters no permit and no observation (the worksheet's site safety section stays empty), so it shows neither "Permit ... has expired" nor "Observation ... is still open, with ...". A text search of the evidence file for those phrases finds 0. The RFI sentences above read exactly as the last pin documented them. Every F-02 check still holds.

## Limits

As in the register row: nothing sends or receives an RFI (no mail or account service); an RFI can still be typed and is then matched exactly as typed; response and closure are the typed dates; the as-of date is typed, the clock is never read; synthetic fixtures only; headless Chrome on a development server at two sizes; mouse and keyboard events, no real finger; no qualified review. No production, native, hardware or customer-data claim. Jev review is pending; this is not an approval.

Pin: Code commit `e908bf3f52f2793f6c591382068b6e00d5c37315`. Code: `src/studio/industries/projectRecords.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/industries/construction/rfiRegister.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionForm.test.ts`. Re-proof: proof/growth/2026-11-06-reprove-F-02/README.md.
