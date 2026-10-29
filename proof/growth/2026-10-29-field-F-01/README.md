# F-01 The offline package is the project's own drawings and documents, and they open with no connection (w-field, 2026-10-29)

Requirement: **F-01 Offline field packages** - Required drawings and checklists open without connectivity.

Before: partial (assessed 2026-10-24); remaining "Nothing opens a file or works without connectivity: it compares lists and SHA-256
fingerprints the user types, so 'open without connectivity' is not shown. There is no service worker and no real package is built
or read." This package takes the package from the project's own records, checks it against what this device actually holds, and
shows it opening after a restart with no connection. **It depends on B-05** (w-lifecycle's app-shell service worker, branch
`feature/lifecycle-release` tip `5bf54535`, merged into this branch): without B-05 the app itself does not start offline. The
register status is the chief's call; nothing here claims verified, and Jev review is pending.

## Branch

`feature/field-f01-f14-offline`, from integration `c3f7cbc1`, with this lane's wave-9 stack (F-06 F-11 F-07, tip `4e1a96bf`) merged
in (`879a9c96`) and B-05 `5bf54535` merged in (`eb6cfd4a`). Code commit `f49b04b9`.

## What changed (code commit `f49b04b9`)

- `src/studio/industries/construction/constructionForm.ts`: a new switch `offlineFromProject` with `offlineDeviceCheckedAt` and
  `offlineDeviceCopies` (all with defaults, so an older saved draft opens typed as before). `offlineProjectItems(records)` lists
  what the crew needs: each drawing's current issue in the project's drawing register (status current, confirmed) and each
  supporting document confirmed current. In project mode the package check runs on those items against the copies this device
  was found to hold, matched by the register's own fingerprints; a required file the device does not hold is said as such, a
  device not yet checked is said, and a drawing with no confirmed current issue is said (which issue the crew needs is not known).
  The typed package (rows and fingerprints typed by hand) works exactly as before when the switch is off.
- `src/studio/industries/IndustryDraftWorkbench.tsx` (host): `checkDeviceCopies(documentIds)` reads each file back from this
  device's own plan storage with `readVerifiedProjectPlan` (which hash-checks the stored bytes against the project's record);
  a file that is missing, unreadable or no longer matching is left out. The panel reads no store; the host passes the function
  through `draftPanel.ts` and `IndustryDraftHost.tsx`.
- `ConstructionDraftPanel.tsx`: the Offline field package section starts with "Take this project's current drawings and confirmed
  documents offline"; when ticked it names the files the crew needs, when the device was last checked, and a "Check what this
  device holds" button; the typed rows are hidden in that mode.
- `ConstructionDraftResult.tsx`: one line per file, "held on this device, its fingerprint checked" or "not held on this device",
  and a note saying what the check did (each file read back and its fingerprint compared with the project's record).
- `constructionIssueText.ts`: one plain sentence for each new issue.
- Tests: 4 new in the existing `src/studio/industries/construction/constructionOfflineForm.test.ts` (11 in the file). No new test
  file.

## Tests first and red

- Written before the code: `unit/constructionOfflineForm-red-before-fix.txt` (the file fails: `offlineProjectItems` did not exist).
- Breaking the fix on purpose (every required file counted as held, whatever the device check found):
  `unit/constructionOfflineForm-red-fix-broken.txt` (1 fail: "a file this device does not hold, a stale copy and an unchecked device
  are each said"). Restored: 11 of 11 (`unit/constructionOfflineForm-green.txt`).

## Browser journey (`browser/f01-offline-package.mjs`)

Headless Chromium (Playwright) on a fresh on-disk profile per size, desktop 1280x800 and tablet 834x1112, Playwright locator clicks
(trusted mouse events), typing and native select choices. The page is served through the script's own proxy on 127.0.0.1:8139 to
the dev server on 127.0.0.1:8137 from this clone at `f49b04b9` (`srcChanges` empty), so the script can shut the app's address.
Fixture: two synthetic SVG files written by the script ("SYNTHETIC A-101 GROUND FLOOR / Revision P2 - for proof only", 226 bytes,
and "SYNTHETIC PRE-POUR CHECKLIST", 235 bytes), imported through the app's own import function. Offline method: B-05's (see
`proof/growth/2026-10-29-b05-offline-restart/`): the browser closed, the app's address shut (connection refused, asserted), every
connection sent to a dead proxy (127.0.0.1:9, loopback included), the network emulated offline, and the profile's HTTP cache folder
deleted (56,454,422 bytes); the app's opt-in for automation (`xray.offline-shell.automation`) set before load. Not an OS
airplane-mode switch.

1. Online, Project dialog: A-101 "Ground floor" revision P2 registered from the drawing file and its metadata confirmed (status
   Current); the checklist added to the supporting documents as "Pre-pour checklist" and set to Confirmed current; A-101 opened once
   in Measure from the register.
2. Online, Estimate > construction worksheet: the box ticked; it says "The crew needs 2 files: A-101 revision P2; Pre-pour
   checklist." "Check what this device holds", then Calculate: "2 required, 2 bundled, 461 bytes in total. The package holds
   everything required at the right revision." Both files "held on this device, its fingerprint checked"; no issues. The app's
   offline copy was ready (`data-offline-shell="ready"`, 991 files kept) before the browser was closed.
3. Offline restart: the app opens from its own copy (991 answers from the service worker, 0 from the network; a server call and a
   direct request to the dev server both fail, asserted). The worksheet's device check is run again offline: both files held, the
   package complete, no issues.
4. Offline: Project > A-101 > "Review this issue in Measure": the drawing shows in Measure, and the plan opened is the registered
   original byte for byte (its SHA-256 equals the fixture's).
5. Offline, a simulated loss: the checklist's stored copy is removed from this device's plan storage (done in the page, standing in
   for storage the browser cleared), then the check again: "Document Pre-pour checklist (Synthetic-Pre-pour-checklist.svg): not held
   on this device." and "Document Pre-pour checklist is not held on this device, so it will not open without a connection."; "2
   required, 1 bundled, 226 bytes in total. The package is not complete."

Result `browser/f01-offline-package.json`: **PASS**, 5 checks at each size, 10 captures, 0 browser errors.

### Expected red

The same journey with the host's device check claiming each file from the project's record instead of reading it back from storage
(`browser/f01-offline-package-expected-red.json`, captures under `runs-f01-offline-package-expected-red/`; run on proxy port 8138
because another process held 8139 at the time): **FAIL** at step 5 on desktop, as it should: with the checklist's copy removed the
broken check still said "held on this device". Source restored afterwards (`git status` clean under `src/`).

### Captures (all read)

- `runs/*/00-online-package-controls.png`: the ticked box, "The crew needs 2 files: A-101 revision P2; Pre-pour checklist. This
  device was last checked at ..." and the "Check what this device holds" button.
- `runs/*/01-online-package.png`: the result online, both files held.
- `runs/*/02-offline-package.png`: the result after the offline restart, both files held, checked again with no connection.
- `runs/*/03-offline-drawing.png`: A-101 P2 in Measure offline ("Drawing lineage - current, Ground floor, Drawing A-101 - Revision
  P2" on desktop).
- `runs/*/04-offline-missing-copy.png`: the checklist not held on this device and the sentence that it will not open without a
  connection.

## Numbers checked by hand

- The two SVG files are 226 and 235 bytes (UTF-8, ASCII text): 226 + 235 = 461, the online total. With the checklist gone, 226.
- The SHA-256 of the drawing opened offline equals the SHA-256 of the 226 bytes the script wrote (asserted, `53ce186b52d8...`).

## Gates on `f49b04b9`

- `node scripts/run-src-tests.mjs`: 5240 tests, 5239 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 15 of 15 verified rows current; of 45 ticked rows outside the pricing package, 44
  current and 1 expired: F-02, by this branch's construction files. Its journey was re-run on `f49b04b9`: PASS at both sizes, re-pin
  text in `proof/growth/2026-10-29-field-F-02/README.md`.

## Limits (stated, not hidden)

- It depends on B-05's service worker for the app to start offline; without B-05 merged, steps 3 to 5 cannot run.
- "Offline" is B-05's emulation in headless Chromium (dead proxy, emulated offline, HTTP cache deleted, app address shut), not an
  OS airplane-mode switch and not a real phone or tablet. The simulated loss removes the stored copy from the page.
- The package is what this device's browser storage holds of the project's files; nothing downloads the files to another device
  or keeps them across a browser clearing its site data. A supporting document opens offline only where the app can show it; the
  journey opened the drawing, and the checklist was proved held and fingerprint-checked, not opened.
- Supporting documents carry no revision of their own: they are taken "as registered" when confirmed current.
- No standard is encoded, no qualified review has been done and Jev review is pending; no production, native or hardware claim.

## Proposed register wording (for the chief)

> - [ ] **F-01 Offline field packages** - Required drawings and checklists open without connectivity. State: partial (re-assessed
> 2026-10-29, w-field; Jev review pending). The construction worksheet's offline package can be taken from the project itself: each
> drawing's current confirmed issue in the drawing register and each supporting document confirmed current. "Check what this device
> holds" reads every file back from this device's own storage and compares its SHA-256 with the project's record; each file is said
> to be held or not held, a device not yet checked is said, and a drawing with no confirmed current issue is said. With B-05's
> app-shell service worker, the app was restarted with no connection (app address shut, dead proxy, emulated offline, HTTP cache
> deleted): the device check ran again offline, the current drawing opened in Measure from its stored original, and a file removed
> from storage was said not to open without a connection. The typed package works as before. Proved at desktop 1280x800 and tablet
> 834x1112 in headless Chromium with real events, 0 browser errors, 10 captures read, with a green run and an expected-red run.
> Remaining: offline is emulated in a headless browser, not a device in airplane mode; files live in this browser's storage only;
> supporting documents carry no revision of their own; depends on B-05. No standard is encoded, no qualified review has been done
> and Jev review is pending; no production, native or hardware claim. Code commit `f49b04b9`. Code:
> `src/studio/industries/construction/offlinePackage.ts`; `src/studio/industries/construction/constructionForm.ts`;
> `src/studio/industries/construction/ConstructionDraftPanel.tsx`; `src/studio/industries/construction/ConstructionDraftResult.tsx`;
> `src/studio/industries/construction/constructionIssueText.ts`; `src/studio/industries/IndustryDraftWorkbench.tsx`;
> `src/studio/industries/construction/constructionOfflineForm.test.ts`. Proof: `proof/growth/2026-10-29-field-F-01/README.md`.

## Re-run on the branch tip (`334d1641`, with F-14 on top)

F-14's code changes `constructionForm.ts` and `ConstructionDraftPanel.tsx` again, so the same journey was re-run on `334d1641`.
The tree was the proof commit `350fb7a2`, with `srcChanges` empty. Result: **PASS**, 5 checks at each size, 0 browser errors, 993
answers from the service worker and 0 from the network on each restart (`browser/f01-offline-package-at-334d1641.json`, captures
under `runs-f01-offline-package-at-334d1641/`; desktop `02-offline-package.png` and tablet `04-offline-missing-copy.png` read).

The first attempt of this re-run passed all 5 desktop checks and then failed in its own cleanup: Chrome still held the throwaway
profile for a moment after closing (EPERM). The harness now removes its profile without letting that decide the run. If this
branch is merged whole, cite Code commit `334d1641` for F-01 with this re-run.
