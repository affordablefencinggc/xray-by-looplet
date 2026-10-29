# Z-09: oversized files through every size-limited file chooser, and a full drawing and photo store

No register row is ticked by this work. Invented files only, made by the harness in a temporary folder and deleted afterwards. Development server and headless Chromium only; no production, native or customer-data claim. Jev review is pending and no approval is claimed. Proof only: no application code changed for this row.

## What was wrong (measured)

Z-09's named boundary (2026-10-22): only one oversized input (a 101 MiB PDF), one malformed input and one filled store (the design in localStorage) were run. "Oversized price sheets, backups, attachments, SVG or DXF files and photos were not run through the browser here. Only localStorage was exhausted. The plan binary and attachment stores (IndexedDB) were not filled, and no disk-full or out-of-memory condition was simulated."

## Evidence

`browser/z09-oversized-inputs.mjs <base url> [--expect-red] [--viewport=desktop|tablet]`, headless Chromium, fresh context, 1280x800 and 834x1112, real clicks and the real file chooser (big files passed by path).

Each oversized file is one step over its limit:

| Input (where) | File | Limit | What the person read (both sizes) |
|---|---|---|---|
| Drawing (Open drawing) | `Oversized-plan.svg`, 101 MiB | 100 MB | "No plans were imported. 1 selected file needs attention: Oversized-plan.svg is larger than the 100 MB plan limit. Export a smaller plan set and try again." |
| Drawing (Open drawing) | `Oversized-plan.dxf`, 101 MiB | 100 MB | the same sentence for the DXF |
| Evidence photo (Checks > Evidence & exports) | `Oversized-photo.png`, 25 MiB + 1 byte | 25 MiB | "Oversized-photo.png exceeds the 25 MiB photo limit." |
| Supplier price sheet (Estimate > Import price sheet) | `Oversized-rates.csv`, 2 MiB + 1 byte | 2 MB | "Choose a non-empty CSV or XLSX file up to 2 MB." |
| Backup (Backups > Import backup) | `Oversized-backup.json`, 201 MiB | 200 MB | "Backup exceeds the 200 MB package limit." |

- Each refusal appeared within 13 to 144 ms of choosing the file. A tab click straight afterwards took 186 to 743 ms; the slowest was right after the photo refusal. The run requires under 2 s.
- After the five refusals the project record, the price books and the drawing and photo counts were exactly as before.
- A full drawing and photo store (IndexedDB):
  - First I tried to make the store full for real by lowering the quota with Chromium's DevTools `Storage.overrideQuotaForOrigin`. In this headless build it did not limit IndexedDB writes: the override reported active, the page still saw a 10 GB quota, and a 2 MB write succeeded. Filling a 10 GB quota for real is not possible on this machine.
  - So the full store is injected, the way a full disk reaches the app: every read-write IndexedDB transaction aborts before its writes land, and its error is the browser's own `QuotaExceededError` (a DOMException with an empty message, as Chromium gives for an IndexedDB quota failure).
  - Opening a valid 2.4 MB synthetic SVG gave "The drawing was not saved. This browser's storage is full, so nothing was saved. Free some space (for example delete old projects or backups) and try again. Your previous saved copy is unchanged." No drawing was added and the project record is byte-identical.
  - Adding a small valid PNG gave "The photo was not saved. This browser's storage is full, ..."; no photo was added.
  - With storage free again, the same SVG opens (1 drawing).
- Green at `9865d5a1` (source tree as at `2cd5f5a2`): `browser/z09-oversized-inputs.json` (PASS, 2 viewports, 12 captures, 0 browser errors; dev server started directly with Vite, sign-in on, its 404 session call filtered).
- Red: the drawing store's storage-full wording was switched off in `src/studio/documents.ts`; the JSON's `source.changes` names it. Results: `browser/z09-oversized-inputs-red-desktop.json` and `...-red-tablet.json`, each FAIL at "the drawing refusal is the plain storage-full sentence". The screen then says "Could not save drawing batch plan content: the browser storage transaction failed".
- Captures read (12 green, 10 red), each at both sizes:
  - 01: the SVG refusal under "Plan source needs attention";
  - 02: the photo refusal under Inspection photos;
  - 03: the price sheet refusal;
  - 04: the backup refusal, with Active (0);
  - 05: the full-store drawing refusal (red: the transaction sentence);
  - 06 (green only): the full-store photo refusal.

## Limits

- The full store is injected at the IndexedDB API, not a real full disk. Chromium's quota override did not take effect here (measured above).
- Assistant attachments (500 MB limit) were not run: the assistant needs a provider.
- An out-of-memory condition was not simulated.
- One malformed or oversized file per chooser was run, not every format: XLSX price workbooks and the design backup (8 MB) were not run.
- The "under 2 s" responsiveness check is a single tab click, not a frame-time measurement.

## Proposed register wording

Z-09: the boundaries "oversized price sheets, backups, SVG or DXF files and photos were not run through the browser" and "the plan binary and attachment stores (IndexedDB) were not filled" are closed as follows:
- In a real browser at desktop and tablet, a 101 MiB SVG and a 101 MiB DXF, a photo one byte over 25 MiB, a price sheet one byte over 2 MB and a 201 MiB backup were each refused in plain words within 150 ms.
- The project and its stores were unchanged, and a tab click straight afterwards answered within 0.8 s.
- With the drawing and photo stores full (an injected QuotaExceededError on every IndexedDB write, because Chromium's quota override did not limit IndexedDB here), a valid drawing and a valid photo were each refused with "... was not saved. This browser's storage is full, so nothing was saved ...". Nothing was written, and the drawing opened once storage was free.

Proof only (no code change); proof `proof/growth/2026-10-29-z09-oversized-inputs/README.md`. Still open: a real full disk; assistant attachments; out-of-memory; XLSX and design-backup sizes. Remains partial.

## Gates

No application code changed for this row; the gates are those of `2cd5f5a2` (`proof/growth/2026-10-29-b09-complete-restore/README.md`, Gates).
