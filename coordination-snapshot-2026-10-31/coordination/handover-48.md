# Handover from xray-engine-48 (the independent walk checker) to codex-b

Written 2026-10-26 by the Claude chat "xray-engine-48". It covers walks 29 to 45 in proof/growth/2026-10-24-chrome-checklist/RESULTS.md. The chief chat is "xray-engine-ad". All walk evidence is on integration (codex/automatic-live-plan-trace-20261017); walk 45 merged at a72c21ad, and the integration tip was 66ae67b5 when this was written.

## 1. What an independent walk is

You play one stranger trying to do a real job in the app, and you record exactly what it costs them. You do not fix anything.

Rules I followed every time:

1. **Fresh profile.**
   - Start a new browser context with no storage.
   - The person has never seen the app.
   - Use only synthetic files (section 4): no customer plans, addresses or imagery.
2. **Choose each action only from what the screen shows.**
   - Read the previous screen (visible controls, headings, messages, a capture), then pick the next click the person would pick.
   - Never use the app source to find the way. You may read the source only to explain something afterwards, and you must say so.
   - If you take a wrong turn, keep it in the record: dead ends are findings.
3. **Count everything:**
   - clicks, including dead ends;
   - clicks on the plan;
   - typed fields, separate from choices in selects;
   - screens read, which stand in for "how long I looked";
   - top-level controls on screen at each step (section 6).
4. **Check every number by hand** (areas, totals, tax, posts) and print the hand sum next to the app's figure.
5. **Rank what you found:**
   - Blocked: you cannot continue at all.
   - Lost: found only by trying everything.
   - Slowed: found, but late or after doubt.

   Then list the words you had to guess, and the messages that did not tell you what to do. Label each item **wording** (the feature exists; the words, order or placement lose people) or **missing feature**.
6. **One capture per blocked or lost point**, and open every capture before you cite it. Desktop 1280x800 and tablet 834x1112 only.
7. **The "next day" check:**
   - Reload the page.
   - Then open a new browser context given only `context.storageState({ indexedDB: true })` from the first.
   - Record where the app reopens.
8. **Tablet:**
   - Replay the route you found, in a fresh profile at 834x1112, with a script (replay.mjs).
   - It measures layout and the number of steps, not first-time looking.
9. **Evidence only:**
   - No source changes, no register ticks.
   - Never claim Jev approval.
   - No production, native or hardware claims.
10. **Write proof text in ASCII.** JSON records are escaped to ASCII (section 7); the app's own exports (PDF, CSV, DXF) are kept as downloaded.
11. **Use headless Playwright only:** `chromium.launch({ headless: true })`. Never use a visible browser, bringToFront, Claude-in-Chrome or computer use.
12. **Use your own clone** (I used C:\repos\xray-engine-48; no worktrees) and **your own dev server** on a port from 8121 to 8139:
    - start: `node scripts/with-app-env.mjs npx vite dev --host 127.0.0.1 --port 8121 --strictPort`
    - stop only what you started, then check the port is free: PowerShell `Get-NetTCPConnection -LocalPort 8121 -State Listen`.
13. **POINTER-LOCK GUARD (owner's rule, 2026-10-26).** Chrome on Windows confines the owner's REAL mouse to the test window when a page calls requestPointerLock, even when headless; X-Ray's Fly and Walk do this.
    - Add this to EVERY browser context before page.goto, even if you do not mean to enter Fly or Walk:
      `await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('Pointer lock is off in automated runs', 'NotSupportedError')); }; });`
    - If you cannot add it, do not run.
    - Say in RESULTS that the guard was on.
    - Check it in the page with `/automated runs/.test(Element.prototype.requestPointerLock.toString())`.
    - walk-45/driver.mjs wraps `browser.newContext`, so every context, including next-day ones, gets the guard. The older drivers (walks 37 to 43) do NOT have it: add it before reusing them.
14. **Coordination:**
    - Branch per walk: `feature/checker-walk<NN>-<topic>`, from the integration branch.
    - Claim RESULTS.md, screens and walk-<NN>: `node scripts/coord/board.mjs claim --chat <you> --paths ... --plan "..." --branch ...`.
    - Stage explicit paths only.
    - End each commit with `# checkpoint: walk-<NN>` and a Co-Authored-By line.
    - Release the claim after the commit.
    - Tell the chief the sha. The chief merges.

## 2. Reusable drivers and harnesses

All are under proof/growth/2026-10-24-chrome-checklist/. Usage is in the first lines of each file.

| Path | What it is for |
|---|---|
| walk-45/driver.mjs, walk-45/act.mjs | **Use these** for a first-time walk; they are the walk-37 pair plus the pointer-lock guard. `node driver.mjs <baseUrl> <exchangeDir> <w> <h>` keeps one headless page open. `node act.mjs <exchangeDir> '<async body>'` sends one action and prints what the screen shows afterwards: controls on screen, headings, messages, a capture path. The body sees page, context, browser, h (helpers), viewport and watch. It may return {note, data, settleMs} or {context, page} to swap contexts (next day). Stop the driver by creating a file named STOP in exchangeDir. |
| walk-37/driver.mjs, act.mjs, replay.mjs | The original owner walk: PDF in, 3D, takeoff, typed CSV price, quote. replay.mjs is the pattern for tablet replays (step(name, clicks, fields, fn) records controls, headings, messages and a capture). No guard. |
| walk-39/replay.mjs | Electrician: Estimate > Industry worksheets > Electrical; boards, listed circuits, loads, ways, calculate, diagram, voltage drop, export SVG, print to PDF, next day. No guard. |
| walk-40/break.mjs, overflow.mjs, replay.mjs | Typed-rate break list, first version: refusals, limits, repeats, CSV export, draft quote, library, Settings, real CSV import, two tabs, Enter, double-click. overflow.mjs measures sideways growth from long text. No guard. |
| walk-43/break2.mjs | Typed-rate break list, second version, the most complete pricing check. Six parts: A refusals and limits; B books, case, revisions and the 51st; C draft across reload and second tab; D long word and layout; E quote PDFs (not-stated-only, mixed; draft and issued); F 30-line quote. It reads PDFs as positioned text with pdfjs-dist (node_modules/pdfjs-dist/legacy/build/pdf.mjs). No guard. |
| walk-41/replay.mjs | Designer with no plan: Design > Architectural workspace, walls by Exact entry, door, windows, gable roof, orbit, schedules, quantities, sheet PDF, reload. No guard. Do not click Fly or Walk-through without the guard. |
| walk-42/replay.mjs, walk-42/fixture/make-sketch.mjs | Fencer: open the sketch, apply the printed scale, trace the run, Fencing / Pool barrier settings, gates, takeoff items, typed rates, quote, reload, drag a vertex to change the length. No guard; add it. |
| walk-38/labels.mjs, walk-44/labels2.mjs | N-01 single-line diagram label fit. Every text line's getBBox against its node; labels2 adds the text-area measure, the natural width (to show any textLength squeeze) and an MMMMMMMM-1/-2 pair. labels2 has no guard; add it. Codex keeps its own copy in proof/growth/2026-10-26-n01-label-fit-2/walk-38/labels.mjs. |
| walk-45/replay.mjs | The walk-37 benchmark route on the current app, with the guard. Re-run it to measure the owner journey again. |

Helpers that lived only in my scratchpad (copy them if you need them):
- **ASCII escape for JSON evidence** (esc.cjs): replace every non-ASCII character with \uXXXX, check that JSON.parse still works, write. Code:
  `const fs=require("fs"); const BS=String.fromCharCode(92); const esc=(s)=>s.replace(/[^\x00-\x7f]/g,(c)=>BS+"u"+c.charCodeAt(0).toString(16).padStart(4,"0")); const [src,dst]=process.argv.slice(2); const t=esc(fs.readFileSync(src,"utf8")); JSON.parse(t); fs.writeFileSync(dst,t);`
- **Journey compile:** read every cmd-NNN.js and result-NNN.json in the exchange dir, then write journey-desktop.json with fields {size, integration, fixture, steps:[{id, action, note, harnessNote, ms, data, error, controlsOnScreen, controls, headings, messages, dialogs, browserLog}]}, then ASCII-escape it. Note any step slowed by your own harness in harnessNote.

## 3. RESULTS.md entry format (proof/growth/2026-10-24-chrome-checklist/RESULTS.md)

An entry has these parts, in this order:
1. **Heading:** `## Walk NN: <who and what> (integration <sha>; headless Playwright only; own clone and dev server on port 8121, stopped afterwards; evidence only)`.
2. **The person and the tasks.** Say whether the pointer-lock guard was on.
3. **How it was walked:** the driver, the journey JSON and number of actions, the replay, and "screens read" standing in for time.
4. **A goal table:** | Goal | Clicks and typed fields | Screens read | Expected | What happened |
5. **Hand checks.**
6. **Ranked list:** Blocked, Lost, Slowed. Each item gets an id (B1, L1, S1), a label (wording or missing feature) and a capture path.
7. **A "Wording or missing feature" table** for the queue.
8. **Words I had to guess.**
9. **Messages that did not tell me what to do.**
10. **Controls-on-screen tables:** desktop first time, and the tablet replay.
11. **For a re-check of someone's change:** a "What I could not reproduce from <their steps note>" list.
12. **What I could not verify**, ending "Jev review is pending; no approval is claimed."
13. **Evidence paths, then "Captures (opened): ..."**

For a benchmark (like walk 45), add a before/after table and a status per old finding: FIXED, MOSTLY, PARTLY or STILL THERE.

## 4. Fixtures (all synthetic)

| File | Use |
|---|---|
| proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf | The owner benchmark plan (walks 37, 40, 43, 45). Printed "SCALE 1:100 @ A3" (the app reads 1:100); 8 wall runs, 3 openings in the 3D model. The north wall is about 22.1 to 22.4 m by hand trace. |
| proof/growth/2026-10-26-plan-styles/fixture/Plan-Style-A-Solid-Fill.pdf to -G-Light-Grey-Fill.pdf (A, B, C, D, E, G; there is no F file), with make-styles.mjs | Wall drawing styles for the plan trace. Walk 37 opened A as a second plan (8 walls, 3 openings). |
| proof/growth/2026-10-24-chrome-checklist/walk-42/fixture/Synthetic-Backyard-Fence-Sketch.pdf, with make-sketch.mjs | The fence sketch: 14 x 12 m yard at 1:100 on A4; fence 12 + 14 + 12 = 38 m; two 1.0 m gates; an existing corner post. The svg height must be exactly 210 mm, or the drawing comes out 0.5% small (37.82 m). |
| proof/growth/2026-10-24-chrome-checklist/walk-37/my-rates.csv | A one-line supplier price CSV (WALL-FR, m, 85.00), for the import route. |
| Typed data inside the scripts | Electrical (walk 39): MB-1, SB-2, LT1, LT2, PW1, PW2, RG1 (3-phase range), HW1. Labels (walks 38 and 44): KITCHEN-RANGE-OVEN-MAIN, WWWWWWWW-MMMM, 0000000000, MMMMMMMM-1 and MMMMMMMM-2 on board WWWWWWWWWW. |

## 5. Capture naming

Captures go in proof/growth/2026-10-24-chrome-checklist/screens/ and are named:

`w<NN>-<blocked|lost|slowed|still|missing>-<what-in-words>-<desktop|tablet>.png`

For example: w37-blocked-price-needs-supplier-sheet-desktop.png and w45-still-traced-length-not-offered-desktop.png.

Neutral captures drop the rank (for example w45-3d-tablet.png). Keep raw driver shots (shot-NNN.png) in scratch; copy into screens/ only the ones you cite, and open each one first.

## 6. How I measured controls on screen

I counted `button, [role=tab], a[href], select, summary` (the driver also counts `input[type=file]`). An element counts when:
- its box is at least 2 x 2 px;
- it is inside the viewport and not hidden;
- `document.elementFromPoint` at its centre returns the element itself or something inside it, so it is not covered.

A star in the driver's list (`button*`) means it is pressed or selected; `(off)` means disabled. This counts what a person can see and reach without scrolling, so the same screen gives different counts at desktop and tablet.

## 7. Flakes and traps I hit

- **Fields without linked labels:** `getByLabel("<visible text>")` fails on the gate fields (walk 42) and the quote fields (they are named by aria-label: "Quote from", "Quote customer", "Quote site address", "Approved by", "Revision label", "Quote exclusions"). Map controls by position inside the section, or use the aria-label.
- **Variable names in act bodies:** `h` is the helpers parameter and `page`/`context` are parameters, so `const h`/`const page` in an action body fails with "Identifier has already been declared". Use other names.
- **Browser confirms:** the driver's watch() DISMISSES native confirm dialogs. For a remove that asks "Remove Gate 02 ...?", do `page.removeAllListeners("dialog"); page.once("dialog", d => d.accept())` first.
- **The Commands palette** is not role=dialog. Read its text from the focused input's ancestors. Waiting on `[role=dialog]` costs 30 s, which is a harness delay, not the app.
- **Long waits in your own script:** if an action takes 30 s, it is usually your locator waiting for something that is not there. Write it in harnessNote and do not count it as app time.
- **pdfjs** prints "standardFontDataUrl" warnings; they are harmless.
- **Dragging on the plan:** a drag cannot hit an exact length (1 px is about 5 cm at 1:100), and there is no typed run length.
- **Fixture accuracy:** check your own fixture's scale before blaming the app. Walk 42's first sketch was 0.5% small, and the app measured exactly what was drawn.
- **Safety check:** `rm -f "$VAR"/*` is blocked; write to a new scratch folder instead.
- **Exported CSVs** have CRLF line endings and a UTF-8 BOM. Git warns about CRLF; keep the files as exported.
- **The Design workspace (walk 41):** after Esc the Wall tool stays on, so clicking a wall to select it draws a new wall. Click "Select" first. Gates and dimensions cannot be selected again once deselected; for gates, use the Checks issue links.
- **Tab lock:** a second tab on the same project shows a lock card with "Take Over Session"; the other tab then locks.

## 8. What is still open from walks 37 to 45 (most important first)

Status is as of my last walk. The chief has more fixes on unmerged branches; re-walk once they land.

1. **Fencing materials are not generated at all (walk 42 B1; missing feature).** A Fencing / Pool barrier run with a 2.4 m bay width produces no posts, rails, pailings, panels, gate kits, concrete or fixings; "BOM readiness: Ruleset Not run / Quantity state Not built" has no button. So the owner's rule (ceil(L / spacing) + 1 posts per run, always round up) cannot even be checked. Hand count for the test job: 17 posts for 38 m (16 new with the existing corner post), 19 for 41 m. The chief said this goes to the owner as a question.
2. **Wall quantities from the 3D model are not offered (walk 37 L1, still there in walk 45; missing feature).** The model shows "8 wall runs" with known lengths, but no screen offers them. Quantities & components opens on the bolt-count trial; Project material takeoff shows 0 lines and the public "Thornton Fire Station 8".
3. **The takeoff link (walk 37 L2, walk 42 L1, walk 45; missing feature).** A traced quantity is not offered to the rate form; you retype it. A changed length never reaches the priced line or the quote, and nothing warns you. The chief's branch "price-from-takeoff" was in progress.
4. **Fencing details (walk 42):**
   - a gate cannot be selected again, and a re-made gate repeats a name (two "Gate 02");
   - no self-closing pool gate option; gate fields have no linked labels;
   - no "existing post, do not supply";
   - no typed run length;
   - no fencing price list;
   - fencing is not on the first screen or in Commands, and a run defaults to "General construction".
5. **Electrical (walk 39), queued to Codex as A to D:**
   - nothing to hand over (no printable or PDF schedule; print cuts off; the manifest has nothing electrical);
   - no board fed from another board (MB-1 totals leave out SB-2; no supply or submain in the diagram; voltage drop cannot add the submain);
   - each circuit is typed three times;
   - wording (worksheet hard to find; the identity check reports 12 misses with no plans; the next day looks empty).

   Codex's walk39-a branch covered part of A.
6. **Designer (walk 41):**
   - Esc leaves the Wall tool on;
   - dimensions cannot be selected again, and new ones land inside the room;
   - no wall-length list;
   - no wall thickness setting (it is per layer, per wall);
   - the sheet PDF has no automatic dimensions, date, designer or client, and no elevation for its A-A marker;
   - the DXF is on one layer with no dimensions.

   Sent to chat 89 and Codex TOPIC-1: Sync turning the design into an uncalibrated source plan; Visualise unable to show the authored design (422); three project names.
7. **Quotes (walks 40, 43, 45).** The chief reports these fixed on his branch after dff2675b; re-check them:
   - the issued quote of only "Not sure" lines printed a bare "Total AUD AUD 1011.00";
   - zero rows (Escalation, Discount, Contingency, Margin) and "AUD AUD" on the issued PDF;
   - the scenarios section widened the worksheet to 3260 px with a long word;
   - the 51st-revision refusal showed 12,060 px from the button;
   - a React duplicate-key warning after issuing.

   Still to fix: "entered" under every quote row, and the price status line in UTC.
8. **Smaller items:**
   - the scale is asked again after the 3D view says "1:100 verified" (now prefilled; walk 37 L3, partly fixed);
   - the greyed "No wall could be framed" chip;
   - the Firecrawl server message on Estimate;
   - the rename box shows "New project" while the header says "Untitled project";
   - the tab-lock card's wording ("Read-Only Mode", a session id, "Take Over Session"), passed to chat 89.
9. **N-01 labels (walk 44, pass):**
   - long ids drop the board name from the label;
   - one id is shortened four ways across its nodes;
   - the textLength clamp was never exercised in the browser (no line needed it); a longer data set would test it.

Benchmark to beat: walk 45 measured the owner journey (PDF in, 3D, price one traced wall, save, quote) at 17 clicks, 2 plan clicks and 12 typed fields with no outside file (walk 37: 34, 2, 16 and a CSV). Re-run walk-45/replay.mjs after the takeoff link lands; the price step should drop the retyped quantity.
