# F-01 Offline field packages: what "open without connectivity" can mean with the app's worker, without it, and for a screen never opened online (wk-ph01, 2026-11-10)

Requirement: **F-01 Offline field packages** - "Required drawings and checklists open without connectivity."

The 2026-10-29 package (`proof/growth/2026-10-29-field-F-01/`) proved one journey: the worksheet's offline package taken from the project, the device check run online and again after an offline restart, the drawing opened in Measure offline, a removed file said not to open. It needed B-05's
app-shell service worker. This package asks what the sentence can and cannot mean **with** that worker and **without** it, which the 2026-10-29 journey could not separate. It changes no application source: `git diff -- src` is empty (the harness records `srcChanges` empty in each evidence JSON).

## Analysis first: which words of the row are demonstrated, and why (decided before anything was run)

1. **Three things must hold for "open without connectivity".** (a) The required files are on the device and are the right ones: "Check what this device holds" reads every file back from this device's own storage and compares its SHA-256 with the project's record. (b) The app itself is available when the connection is
   gone. (c) The open path reads the device's storage, not the network: Measure opens a drawing from its stored original. (a) and (c) are the F-01 package (2026-10-29). (b) is B-05.
2. **B-05 is not "no service worker" any more.** `CLAUDE.md` (the known-blockers line) and the handover still say B-05 has no service worker. On the integration tip `public/xray-sw.js` and `src/lib/offline-shell.ts` exist (commits `0ea27924f`, `0b4a7602e`, 2026-10-29): a hand-written, network-first app-shell worker that keeps the app's own files. The app registers it
   when allowed: not in the desktop app, not outside a secure context (a page on 127.0.0.1 or https counts), and **not in an automated browser unless `localStorage["xray.offline-shell.automation"]` is `"allow"`** (so that a worker does not silently change what other browser checks test). So in a person's browser it registers by default (by code reading;
   Chrome's default profile was not driven), and in these runs that one key is a clean switch: allowed or refused. The register's own B-05 limits stand (development server only; no OS airplane mode; no production build or installed app).
3. **Without a worker the sentence can mean one thing: an app session that was already loaded when the connection went.** The page keeps working: the device check and the drawing need only this device's storage. A restart with no connection cannot open the app, because nothing serves its files.
4. **With a worker it can also mean a restart with no connection**, for what the page loaded while it was online. Whether a screen never opened online is available is a question this package records, not assumes.
5. **"Checklists" is not demonstrated either way.** A checklist is a supporting document confirmed current. The package proves it is **held and fingerprint-checked** on the device. The supporting document register has no control that opens a document (it adds, edits and removes; by code reading of `SupportingDocumentRegister.tsx`); the journey opened the drawing, not the checklist. I did not search the whole app for another way.
6. **Decision: proof only.** Nothing is false of what the app implements. The package measures where the sentence splits and records what it cannot say.

## What I ran

My own clone `C:/repos/xray-engine-w-quality`, branch `feature/proof-f01-analysis-1110` from integration `9f592bb34`. Dev server `vite dev` on 127.0.0.1:8122 started and stopped by me (chain 68752 > 6536 > 64004, created 2026-11-10 04:45:04 to 04:45:05; stopped after an identity check of process id, creation time and command line).
The page is served through the script's own proxy on 127.0.0.1:8139 to the dev server (so the script can shut the app's address). Playwright's own Chromium (the harness does not select the installed Chrome channel), headless, a persistent throwaway profile per size, desktop 1280x800 and tablet 834x1112, real locator clicks, typing and native select choice. Offline is B-05's method: the browser closed, the app's address shut (connection refused, asserted), every connection sent to a dead proxy
(127.0.0.1:9, loopback included), the network emulated offline and the profile's HTTP cache folder deleted (62,999,183 bytes); **not an OS airplane-mode switch**. Fixture: the same two synthetic SVG files as 2026-10-29 (A-101 revision P2 "SYNTHETIC A-101 GROUND FLOOR", 226 bytes; a pre-pour checklist, 235 bytes). Nothing installed.
This journey reads no keyboard focus, so the dev server is sufficient (wave 135's rule on focus after a dialog closes does not apply).

`browser/f01-offline-variants.mjs` is the 2026-10-29 journey (`proof/growth/2026-10-29-field-F-01/browser/f01-offline-package.mjs`) with a `--mode` switch; the first commit of this folder holds the file as first run (**H1**, SHA-256 `843165c5ef1295e170fca7eed98ff03595f532e3c344b42e11271ff125f71a2e`), the file in the folder is **H2** (SHA-256 `ec40299832a0f2d25c23dcbaa759a86e71a209b0138d7f91458d8dd17e90d84a`), and `browser/harness-H1-to-H2.diff` is the whole difference (four lines in one mode).
- **`sw` (control, H1):** unchanged behaviour: the worker is allowed. Online: the drawing registered and confirmed, the checklist confirmed current, Measure opened once, the package device check. Then the network is taken away, the browser restarted offline: the app opens, the device check is run again, the drawing opens, the removed checklist is said.
- **`no-sw` (H1):** the worker is NOT allowed (the opt-in key is not set), asserted (`data-offline-shell` is "off", no registration). The same online part. Then (2a) the network is taken away **while the page stays open**: the device check and the drawing again. Then (2b) the browser is closed and restarted offline: does the app open?
- **`sw-unvisited` (H2):** the worker is allowed, but Measure is never opened online. After an offline restart: does Measure open? And the 3D view (also never opened online)? These two are **recorded, not asserted**.

The predictions, written before any run from the code and the register: `no-sw`: the open page keeps working; the restart does not open the app. `sw`: as 2026-10-29. `sw-unvisited`: not predicted (the app has no lazily loaded screens, so I expected Measure to open, but I wanted the run to say).

## Results

| Mode | desktop 1280x800 | tablet 834x1112 | Browser errors | What it showed |
|---|---|---|---|---|
| `sw` (worker allowed) `browser/sw-control.json` | **5/5** | **5/5** | 0 | the app opened offline from the worker's copy: 1,121 files kept, 1,121 answers from the device, 0 from the network; device check, drawing and the missing-copy sentence as 2026-10-29 |
| `no-sw` (worker refused) `browser/no-sw.json` | **5/5** | **5/5** | 0 | the **open page** kept working with the network gone (device check: both files held, fingerprints checked; drawing opened, its SHA-256 equal to the registered original); the **restart** did not open the app: `page.goto: net::ERR_INTERNET_DISCONNECTED`, `chrome-error://chromewebdata/`, app not loaded |
| `sw-unvisited` (worker allowed, Measure never opened online) `browser/sw-unvisited.json` | **4/4** (recorded) | **4/4** (recorded) | 0 | Measure **opened** offline (pane "measure", the registered original, SHA-256 equal); the 3D view: see observation 5 |

Same outcomes at both sizes. There are no one-line breaks in this package: no source was changed and no new rule is under test. The contrast between `sw` and `no-sw` (one allowed switch, the same journey) is the control; the 2026-10-29 package's own expected-red (a device check that claims files held without reading storage) was not re-run here.

## Observations (not fixed)

1. **The sentence splits at the worker.** With the network gone and the page open: device check and drawing work, worker or not. After a restart: they work only if a worker kept the app. The files being on the device (a) and the open path (c) never depend on the worker; the app being there (b) does.
2. **The worker is the only thing between "opens" and "does not".** Without it a restart with no connection shows the browser's own error page: nothing from X-Ray. In an automated browser the worker is off unless opted in, so a restart-offline proof needs the opt-in; a person's browser registers it by default (code reading).
3. **The device check is about files, not about the app's own offline copy.** The lines the journey asserts say which files are held and fingerprint-checked; none says whether the app itself will open with no connection (worker registered, files kept). I did not open the package captures, so I did not look for another line that does. A device that has not yet been online with the worker running has no such copy, and the check as asserted does not tell the person.
4. **`CLAUDE.md` and the handover are stale on B-05** ("no service worker"): the worker exists, has been merged since 2026-10-29, and is described in the B-05 register row.
5. **A screen never opened online.** Measure opened after an offline restart although it was never opened online: the worker keeps what the page loaded at start, and the app's screens are not loaded on demand (no lazily loaded screen in `Studio.tsx`; by code reading). The 3D view probe waited for a `canvas` and found none within 25 seconds; the screen's own page text did render (it names "Visualise 3D viewer Renders ... Source-linked components"), but I did not measure the same probe online, so
   **it does not say whether a missing canvas is the network or an empty project: inconclusive**, and I draw no conclusion from it. Features that load on first use (the spreadsheet export, the PDF font library, the pdf.js test reader: `await import(...)` in `ArchitectWorkspace.tsx`, `pdfFonts.ts`, `pdfTestReader.ts`) would not be in a copy of what the page loaded and would fail offline until used online once (code reading, not driven). A production build splits code into chunks: not run.
6. **The checklist is held and verified, not opened** (analysis 5): "Required drawings and checklists open without connectivity" is demonstrated for the drawing only.
7. **Offline is emulated** (dead proxy, emulated offline, deleted HTTP cache, address shut), in a headless browser, on a development server: not airplane mode, not a production build, not an installed app, not a phone.

## What went wrong on the way (kept, not hidden)

- The first `sw-unvisited` run failed at setup: skipping the online Measure visit left the Project dialog open, which covered the page, so the script's click on Estimate waited out its 60 seconds. The JSON of that attempt is kept as `browser/sw-unvisited-on-H1-failed-setup.json`; the dialog is now closed by hand in that mode (H2) and the mode re-run. The `sw` and `no-sw` runs ran on H1 and were not re-run on H2 (the four changed lines are inside the `sw-unvisited` mode only).
- The 3D view probe was weaker than it looked (observation 5); I report it as inconclusive instead of tuning it after the fact.
- The `no-sw` restart capture (`06-restart-offline-no-worker.png`) is a blank white page: headless Chrome's own error page does not render in a screenshot. The evidence for that step is the JSON (`net::ERR_INTERNET_DISCONNECTED`, `chrome-error://chromewebdata/`, `appLoaded` false), not the image.

## Which captures I opened, and which I only relied on

**Opened:** `runs-no-sw/tablet-834x1112/05-open-page-offline-drawing.png` (the drawing A-101 P2 open in Measure with the network gone and no worker; its SHA-256 and the 226-byte size on the screen), `runs-no-sw/desktop-1280x800/06-restart-offline-no-worker.png` (blank, see above), `runs-sw-unvisited/desktop-1280x800/03u-offline-measure-never-opened-online.png` (the drawing open in Measure, "Drawing lineage - current, Ground floor, Drawing A-101 - Revision P2").
**Not opened:** every other capture (the online and offline package captures of all three modes at both sizes, the 3D view captures); for them the checks in the JSON are the evidence. Package size about 2.8 MB.

## Limits (not verified)

- Headless Chromium on a development server; emulated offline; desktop 1280x800 and tablet 834x1112 only; **no phone-size look** (the multi-view device frame cannot host this app headless); not an OS airplane-mode run, not a production build, not an installed app, not a real device.
- The worker registering **by default in a person's browser** is by code reading (`decideOfflineShell`); a default-profile Chrome was not driven.
- The checklist was not opened (analysis 5). No other route to open it was looked for beyond the supporting document register.
- Lazily loaded features and a production build's chunks were not tried (observation 5).
- Storage eviction (a browser clearing its site data) and quotas were not tried; the files live in this browser's storage only (the 2026-10-29 limit).
- Jev review is pending; no standard is encoded; no production, native or hardware claim.

## Tests to register

None. No application source or test suite was added or changed.

## Rows that would expire

None: no source file was edited. `proof-expiry --register` on the committed tip is in the delivery message.

## OWNER-QUESTIONS (for Daniel; the chief numbers them)

1. Is "open without connectivity" to be read as "an app session already loaded when the connection goes" (works with no worker) or also "a restart with no connection" (needs the worker, which a person's browser registers by default)? And must F-01 be proved against the production build and a real device in airplane mode before it can be verified, or is the emulated offline run on the development server enough for a partial row?
2. Should a stored checklist (a supporting document) be openable in the app, so that "checklists open" is true and not only "held and checked"? Today the register lists, edits and removes it; nothing opens it. (A build: the drawing viewer already opens a stored plan.)
3. Should the device check also say whether the app itself will open with no connection (the worker registered and its copy kept), and warn a device that has not been online with it? Today the lines the journey asserts speak only of files.
4. Features that load on first use (spreadsheet export, PDF fonts) are not in the worker's copy and fail offline until used online once. Acceptable for a field package, or should the worker be told to keep them?

## Proposed register wording (not applied; the chief edits the register)

State stays **partial**. Add after the 2026-10-29 sentences: "Second journey, 2026-11-10 (wk-ph01, `proof/growth/2026-11-10-f01-offline-analysis/README.md`): the same journey with the app's worker allowed and refused (the one `xray.offline-shell.automation` key), at 1280x800 and 834x1112 in headless Chromium, 0 browser errors: with the worker, an offline restart opens the app (1,121 files kept and answered from the device, none from the network) and the drawing opens; without it, a page left open keeps working with the network gone (device check, drawing opened from storage, SHA-256 equal) and an offline restart does not open the app (`net::ERR_INTERNET_DISCONNECTED`); with the worker and Measure never opened online, Measure still opens after an offline restart. So the sentence holds for the drawing in an already loaded session without a worker and across a restart with it; a checklist is held and fingerprint-checked but not opened (the supporting document register has no control that opens it); the device check does not say whether the app itself will open offline. Remaining: emulated offline on a development server (not airplane mode, not a production build or installed app, not a device); features loaded on first use are not kept; Jev review pending."

Pin: Code commit `6b80ac236c232d8812c2a6de5ec893ed3b7c27d0`. Code: `src/studio/industries/construction/offlinePackage.ts`; `src/studio/industries/construction/constructionForm.ts`; `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`; `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`; `src/studio/SupportingDocumentRegister.tsx`; `public/xray-sw.js`; `src/lib/offline-shell.ts`. Re-proof: proof/growth/2026-11-10-f01-offline-analysis/README.md.
