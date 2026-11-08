# I-14 analysis: issued-reports, the 2026-10-30 journey, run unchanged

**FAIL**: `page.waitForFunction: Timeout 30000ms exceeded.` right after its first capture.

It checks that the issue-set PDF report (scope, page counts, the one text that prints as a question mark) before the export, the notice after it, and the recreated issued sheet PDF's report and notice; the PDFs are read by pdfjs-dist.

`browser/issued-reports.mjs` is a **byte-identical copy** of `proof/growth/2026-10-30-exchange-i14-issued-reports/browser/issued-reports.mjs` (SHA-256 starts f07aa8b25c65, checked with `cmp`). NOTHING was edited.

Why: The step after the first capture is a look-only multi-view-audit device frame (desktop run): it injects `C:/Users/danie/.agents/skills/multi-view-audit/inject.js`, which was rewritten on 2026-11-01, after this journey, and the app does not start inside that frame when run headless. Nothing in the app failed; the journey waits for a frame that never comes up. A copy with that one step switched off passes at three sizes: `../2026-11-08-i14-analysis-issued-reports-derived/`.

Run on 2026-11-08 on the integration tip bdcfbb130 (wave 111), one browser job at a time on my dev server (port 8127), from `browser/`: `node issued-reports.mjs --base=http://127.0.0.1:8127/`. Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
# issued-reports.mjs.out.txt
page.waitForFunction: Timeout 30000ms exceeded.
```

Captures: 1 PNG. One capture (`runs/desktop-1280x800/01-issue-set-report.png`) was taken before the run stopped.

What the whole analysis found, the verdict and the questions: `../2026-11-08-i14-analysis/README.md`.
