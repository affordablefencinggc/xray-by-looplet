# T-05 analysis: roof-sentence (run unchanged)

PASS: 10 checks at desktop 1280x800 and 10 at tablet 834x1112. It checks that the area editor says 'Unknown slope permits a projected footprint only. The true roof surface remains unverified.' only while a roof plane has no pitch evidence, and shows 'True roof surface' as a figure once it has some.

`browser/roof-sentence.mjs` is a **byte-identical copy** of `proof/growth/2026-11-06-t05-t08-basis/browser/roof-sentence.mjs` (SHA-256 starts 1aed92bcf892, checked with `cmp`), which is itself byte-identical to the harness in `proof/growth/2026-10-29-roof-sentence/browser/`, so this one run covers that older package's journey too. NOTHING was edited. Its fixtures and helpers are read from their own packages by relative or repo path.

Before blaming or trusting it I looked for the two things that made older journeys stale on 2026-10-29: this journey reads no takeoff CSV `Quantity` column (U-11 renamed them) and no item-table first input (T-14 put a Choose check box there); the one check box it uses is the area editor's "I checked the pitch and rise direction" box. So it was never exposed to either, and it passes as written.

Run on 2026-11-08 on the integration tip ac3cf07b2 (wave 109), one browser job at a time on my dev server (port 8127): `node browser/roof-sentence.mjs http://127.0.0.1:8127/` (the chain script is `run-chain.sh` in `../2026-11-08-t05-analysis/`). Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
[desktop-1280x800] 10 checks passed
[tablet-834x1112] 10 checks passed
ROOF SENTENCE GREEN RUN PASS
```

Captures in `runs/`: 4 PNG (also the CSV and XLSX files the journey downloaded, where it downloads any). What the journeys prove, what they leave short and the verdict: `../2026-11-08-t05-analysis/README.md`.
