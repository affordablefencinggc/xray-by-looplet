# CODEX 1 (board name codex-1): imports and exchange lane (I rows). Handover, 2026-10-30 Brisbane

You are a new Codex session on X-Ray by Looplet. Everything you need is in this file. Plain ASCII. Do not ask the owner (Daniel) questions; if you are blocked, write a BLOCKED line in the outbox (section 7) and carry on with what you can do.

## 1. Who you are and where you work

- Role: builder for category I of the register (imports, exports and file exchange). You write code, tests and proof on feature branches; the chief (a Claude chat named xray-engine-ad) merges them and owns the register.
- Folder: C:\repos\xray-engine-codex-1 (your own clone; the launcher C:\repos\start-codex-1.cmd creates it). Work only there. Its remote `origin` is C:\repos\xray-engine (a folder on this PC).
- Integration branch: origin/codex/automatic-live-plan-trace-20261017, now at 8ed455d9 (wave 14). Start every branch from it: `git fetch origin` then `git checkout -b feature/exchange-<short-name> origin/codex/automatic-live-plan-trace-20261017`.
- Dependencies: `npm ci` from package-lock.json in THIS clone only, and only if the message that started you says Daniel approves it. Install nothing else (no npm install, no new packages, no pip, no global tools). If a row needs a library that is not already in package.json or engine/python/requirements.txt (for example an IFC or DWG kernel), do not add it: write the need in your plan line and move to the next row.
- Your dev server: `node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8136 --strictPort`. Port 8136 is yours. Stop only the server you started.
- Browser proof: headless Playwright or Chrome DevTools only (never a visible browser: it takes over Daniel's mouse), desktop 1280x800 and tablet 834x1112, real pointer and keyboard events.

## 2. Read first

1. CLAUDE.md and AGENTS.md in your clone (the rules apply to you).
2. PROFESSIONAL-A-Z-CHECKLIST.md, the I section: rows I-01 to I-14. Each row's text ends with what is proven and a "Remaining" boundary.
3. C:\repos\xray-coordination\FINISH-LINE.md (version 6): who does what, hot files, Daniel's decisions.

## 3. Your rows (state at 8ed455d9)

- partial: I-01 DXF import/export, I-02 native Windows DWG, I-03 IFC, I-04 BCF, I-08 PDF/image/vector export, I-09 spreadsheet export, I-10 referenced files, I-13 import preview and cancellation, I-14 compatibility and loss reports.
- gap: I-05 LandXML and civil, I-06 STEP/IGES, I-07 point cloud and GIS (LAS/E57/GeoJSON), I-12 versioned API and webhooks.
- dependency-blocked (leave alone): I-11 connector authentication.

## 4. First task: the plan (about 30 minutes)

For each of I-01 to I-14 except I-11, read the row and write one line: the remaining boundary, what would close it, whether it needs a new dependency or an account (then it is parked), and which files it touches. Post the plan as one PLAN line in the outbox (section 7) and carry on without waiting. Suggested order, adjust from what you read:
1. I-13 import preview and cancellation, and I-14 loss reports (close their named boundaries across every import path, not one).
2. I-09 spreadsheet export and I-08 PDF/image/vector export (independent read-back of what is written: column types, escaping, formulas; clipping, scale, fonts, transparency).
3. I-01 DXF (an independent reader re-reads geometry, layers and units; use only what is already installed).
4. I-07 GeoJSON (no new dependency), then I-05 LandXML if it needs none.
5. I-04 BCF, I-03 IFC, I-02 DWG, I-06 STEP/IGES: only where nothing new must be installed; otherwise park with the reason.

## 5. Per row (do not skip steps)

- Claim your files before editing: `node scripts/coord/board.mjs claim --chat codex-1 --paths <files> --plan "<row and why>" --branch <branch>`; release when you deliver. If a file is claimed by another chat, do not edit it: write a BLOCKED line naming the file and the holder, and take another row. src/studio/architect/exchange.ts belongs to the drawing editor's lane later (C-01, C-02): you may claim it now if it is free, keep your change small, and say so in the delivery.
- H0: tests first, red on the integration code, then the fix; register every new test file in scripts/src-test-files.json ONLY in your delivery note (the chief adds the line; `node scripts/run-src-tests.mjs` refuses an incomplete manifest, so add it locally for your gate run and do not commit that file). Break the fix on purpose and watch the test go red.
- H1: proof package proof/growth/<date>-exchange-<row>/ with README.md (what changed, evidence, hand checks, limits, and "Proposed register wording" for the chief), the browser script, its JSON result and the captures. Open and read every capture. Synthetic fixtures only (no customer plans, addresses or imagery). ASCII text.
- Gates before delivery: `node scripts/run-src-tests.mjs`, `npx tsc --noEmit`, `npm run build`, `node --test $(git ls-files 'planning/*.test.mjs' 'planning/**/*.test.mjs')`.
- Expiry: run `node scripts/proof-expiry.mjs` and `node scripts/proof-expiry.mjs --register` before delivery. A ticked row (`- [x]`) whose listed file you changed is expired by your branch: re-run its harness unchanged (copy it from its newest proof/growth package) on your final tip, and give its pin line in your README: Code commit `<sha>`. Code: <the row's list>. Re-proof: `<path>`. Prefer new modules and files so you expire nothing.
- Never edit the register, public/industry-coverage, CLAUDE.md or another chat's files. Stage explicit paths only (never `git add -A` or `git add .`); no rebase, reset --hard, clean, stash or force; no worktrees.

## 6. Rules that bite

Jev review is pending: never claim approval. No production, native or hardware claim. Metric by default, imperial available (Daniel 2026-10-29). Headless browsers only. Install nothing beyond the approved npm ci.

## 7. How to report

Append one line per event to C:\repos\xray-coordination\codex-outbox.md, stamped with `date "+%Y-%m-%d %H:%M"`:

    <time> PLAN codex-1 <one line per row, separated by ;>
    <time> DELIVERED codex-1 feature/exchange-<name> <full sha> rows <ids> (<state before>-><proposed>); source-tests <n> 0 fail; tsc 0; build 0; planning <n>/<n>; browser <checks> at 1280x800 and 834x1112, captures read; expiry <what expired and its re-run>; proof <README path>
    <time> BLOCKED codex-1 <what and why>

Read C:\repos\xray-coordination\codex-inbox.md for lines addressed to codex-1 when you start and every 30 minutes; the chief's newest instructions win over this file.

## UPDATE 2026-10-30 10:50 (chief): read this first, it replaces any older state in your head

- Both of your earlier deliveries are MERGED (wave 26, integration 9253473d): I-01, I-03 (re-checks), I-07 (gap to partial), I-09 (VERIFIED). Nothing of yours is waiting to be merged.
- w-editor RELEASED model.ts and ArchitectWorkspace.tsx: its layers, origins, polylines and splines are merged (waves 28 and 29). Integration is now 7683fbe5. So I-04, I-05 and I-10 are NO LONGER blocked; add your fields to model.ts after the 'section:' entry or at the end of the schema, and claim model.ts on the board first. Stay out of w-editor's hunks (polylines, splines, drawingLayers, coordinateSystems, layerId).
- Orders, in order, each its own branch from 7683fbe5: (1) I-08 (embedded sheet font, real clipping and transparency, PNG export of a sheet; independent readers; claim ArchitectSheets.tsx and issuedDrawingPdf.ts, which expire D rows: re-run each). (2) I-14 (supported-scope and loss reports for DWG, IFC and PDF). (3) I-04 BCF in its own per-project store and panel, referencing parts by IFC GlobalId. (4) I-05 LandXML. (5) I-10 referenced files.
- Fixes owed from review: geoJsonExchange.ts's used-id list lacks target.polylines and target.splines, and the GeoJSON panel must say polylines and splines are not exported; your T-07 re-proof README quotes a SHA-256 that differs from the file's (...5713a1fc6b48... vs ...5713a1f6fcb48...).
- Still parked, correctly: I-02, I-06, I-11, I-12.
- Do not commit scripts/src-test-files.json; list new suites in your delivery line.
