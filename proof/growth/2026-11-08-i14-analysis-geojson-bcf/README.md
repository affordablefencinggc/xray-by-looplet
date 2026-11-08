# I-14 analysis: i14-reports (GeoJSON and BCF) and i14-phone-look, run unchanged

**PASS**: `i14-reports.mjs` 20 of 20 checks (10 at desktop 1280x800, 10 at tablet 834x1112), `i14-phone-look.mjs` 10 of 10 at 390x844 (look only); 12 captures, every one inspected.

It checks that the GeoJSON reference-line export and the BCF 2.1 export list their supported scope and the losses detected for the design on screen, counted from the saved design and held against the downloaded file by a reader that is not the app's (JSON.parse for GeoJSON; a ZIP reader written in the harness from the format description for BCF).

`browser/` holds **byte-identical copies** (`cmp`) of `proof/growth/2026-11-06-i13-i14/browser/`: i14-reports.mjs 73b60814f1f6, engine.mjs 29c3bab068cc, lib.mjs a53c8aaedddd, i14-phone-look.mjs d2d49c7b3892, fixtures/i07-one-line.geojson (SHA-256 prefixes), and `fixtures/i07-one-line.geojson` of `2026-11-06-i13-i14/fixtures/`. NOTHING was edited.

Why: No failure and no edit. The journeys take the base URL as their first argument, not `--base=`.

Run on 2026-11-08 on the integration tip bdcfbb130 (wave 111), one browser job at a time on my dev server (port 8127), from `browser/`: `node i14-reports.mjs http://127.0.0.1:8127/ and node i14-phone-look.mjs http://127.0.0.1:8127/`. Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
# i14-reports.mjs.out.txt
[19s] desktop-1280x800 done
[35s] tablet-834x1112 done
20/20 checks passed; result PASS; C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-i14-analysis-geojson-bcf\browser\i14-reports.json
# i14-phone-look.mjs.out.txt
[19s] phone-390x844 done
10/10 checks passed; result PASS; C:\repos\xray-engine-w-editor\proof\growth\2026-11-08-i14-analysis-geojson-bcf\browser\i14-reports-phone-look.json
```

Captures: 12 PNG

What the whole analysis found, the verdict and the questions: `../2026-11-08-i14-analysis/README.md`.
