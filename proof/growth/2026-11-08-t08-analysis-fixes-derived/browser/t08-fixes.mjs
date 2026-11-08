// ---- DERIVED 2026-11-08 (w-editor, the T-08 analysis): this file is proof/growth/2026-10-28-t08-fixes/browser/t08-fixes.mjs with ONLY the lines that read the exported summary CSV changed, three checks (the Quantity column is now named Quantity (m or m2 or ea per Unit)). The app is right: since 2026-10-29 (commit e00609835, U-11) the CSV quantity headers name their unit. `diff -u` against the original is in browser/diffs/; the ORIGINAL run, which fails at the first of these lines, is in the sibling analysis folder. ----
// T-08 review fixes, browser journey. Three scenarios, each in its own browser context on the synthetic printed-scale sheet, with a locked scale and one area item:
//   carried    a saved "Exclude" on a pair the exact measure no longer holds (two areas that share 48.9 percent) keeps applying and is listed with the share now measured; Reopen review removes it
//   budget     a group whose exact measure would exceed the calculation budget (four 498-corner outlines) is held without being clipped, and the screen says why
//   clipfail   two pairs of thin triangles whose clip makes polygon-clipping throw are each held as a pair and the Takeoff screen still renders (two issues on one item and sheet must not share a React key)
// (The older journey, proof/growth/2026-10-27-t08-exact-area-overlap/browser/t08-exact-overlap.mjs, is re-run on the fixed code separately.)
// Taps are real pointer events. What no screen can make is made another way, and each scenario says so: the saved review in `carried` (the app only saves a review for a pair it holds, and the exact measure
// does not hold this one) is written into the loaded job with the store's own setState, and the outlines of `budget` and `clipfail` (500 corner presses an outline, or corners 1e-9 to 1e-5 of a source unit apart) are added
// to the loaded job and assigned with the store's own actions.
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node t08-fixes.mjs [http://127.0.0.1:8127/]                         green run: every check of every scenario must hold
//   node t08-fixes.mjs [http://127.0.0.1:8127/] --expect-red=scan       against the previous takeoffItems.ts and takeoffAreaOverlap.ts: carried, budget and clipfail must each fail a check
//   node t08-fixes.mjs [http://127.0.0.1:8127/] --expect-red=view       against the previous TakeoffItemsView.tsx only: carried and clipfail must each fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { sha256 } from "@noble/hashes/sha2.js";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { BAR_M, BAR_PT, BAR_Y, M_PER_PT, PAGE } from "../../2026-10-22-t08-area-duplicates/fixture/geometry.mjs";

const redArg = process.argv.find((a) => a.startsWith("--expect-red"));
const red = Boolean(redArg), variant = redArg?.split("=")[1] ?? "";
const GROUPS = { scan: ["carried", "budget", "clipfail"], view: ["carried", "clipfail"] };
if (red) assert.ok(variant in GROUPS, "--expect-red needs =scan or =view");
const ALL = ["carried", "budget", "clipfail"];
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid; the committed evidence is always a full run
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid, as above
const scenarios = (red ? GROUPS[variant] : ALL).filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? `t08-fixes.red-${variant}.json` : "t08-fixes.json");
const runsDir = red ? `runs-red-${variant}` : "runs";
const FIXTURE = "proof/growth/2026-10-22-t08-area-duplicates/fixture/Synthetic-T08-Room.pdf";
const pdf = readFileSync(join(repoRoot, FIXTURE)), pdfSha = sha(pdf);
const SOURCE_PATHS = ["src/studio/takeoffItems.ts", "src/studio/takeoffAreaOverlap.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/takeoffOverlapReview.ts"];

// ---- fixtures: the same arithmetic the unit tests use ---------------------------------------------------------------------------------------------
/** A simple outline with `corners` corners: a sawtooth line between y = 0 and y = height, closed along y = -10. Turned: x and y swapped. Every edge of one crosses every edge of the other. */
function sawtooth(corners, turned, size = 500, offset = [0, 0]) {
  const teeth = corners - 2, dx = size / (teeth - 1), ring = [];
  for (let i = 0; i < teeth; i += 1) ring.push([i * dx, (i % 2) * size]);
  ring.push([(teeth - 1) * dx, -10], [0, -10]);
  return (turned ? ring.map(([x, y]) => [y, x]) : ring).map(([x, y]) => [x + offset[0] + 10, y + offset[1] + 20]);
}
// Pairs of thin triangles that make polygon-clipping 0.15.7 throw "Unable to complete output ring ..." (tests/clip-failures.mjs lists them with the shifts they were checked at).
const SLIVER_ONE = [[[30.000000000442377, 39.999990300417586], [39.99999692418075, 40], [9.999999999645256, 40]], [[30, 50], [29.999999999184393, 9.99999999962761], [30.00000504430741, 10]]];
const SLIVER_THREE = [[[110, 39.999999999027494], [149.99999999909435, 40.0000000002514], [130, 10]], [[110.000000000408107, -4.3483194150030617e-10], [110, 50.000006192925504], [150, 40.000000887783656]]];

// ---- page helpers ---------------------------------------------------------------------------------------------------------------------------------
const IMG = '.measure-document-preview[data-source-ready="true"] img.document-source-page';
const clearance = (locator) => locator.evaluate((el) => {
  let top = 0, bottom = innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p === document.body || p === document.documentElement) continue;
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  }
  const r = el.getBoundingClientRect();
  const bars = [...document.querySelectorAll("body *")].filter((e) => { const p = getComputedStyle(e).position; return p === "sticky" || p === "fixed"; })
    .map((e) => e.getBoundingClientRect()).filter((x) => x.width > 100 && x.height > 8 && x.right > r.left && x.left < r.right && x.bottom > top && x.top < bottom);
  const middle = (top + bottom) / 2;
  for (const x of bars) { if ((x.top + x.bottom) / 2 < middle) top = Math.max(top, x.bottom); else bottom = Math.min(bottom, x.top); }
  return { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height, visibleTop: top, visibleBottom: bottom };
});
const scrollerScript = (el, dy) => {
  let s = el.parentElement;
  while (s && !(s.scrollHeight > s.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
  (s ?? document.scrollingElement).scrollBy(0, dy);
};
const csvOf = (text) => {
  const table = []; let cells = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { cells.push(cell); cell = ""; }
    else if (ch === "\n") { cells.push(cell.replace(/\r$/, "")); table.push(cells); cells = []; cell = ""; }
    else cell += ch;
  }
  const head = table[0];
  return table.slice(1).filter((r) => r.length === head.length).map((r) => Object.fromEntries(r.map((c, k) => [head[k], c])));
};
const hashOf = (value) => Array.from(sha256(new TextEncoder().encode(JSON.stringify(value))), (b) => b.toString(16).padStart(2, "0")).join("");

const evidence = makeEvidence({ schema: "xray.t08.fixes/v1", baseUrl, mode: red ? `expect-red-${variant}` : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures: { sheet: FIXTURE } });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });
const shot = (page, run, file, kind, locator) => shotFn(page, run, file, kind, locator);
function keep(vp, name, bytes, kind) {
  const relative = `${runsDir}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, runsDir, vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}

/** Everything one scenario needs from the page. */
function tools(page, vp) {
  const img = page.locator(IMG), review = page.locator("section.takeoff-overlap-review");
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
  const t = {
    img, review,
    centerPlan: async () => { await img.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" })); await page.waitForTimeout(350); },
    async showBand(y0, y1) {
      for (let i = 0; i < 6; i++) {
        const c = await clearance(img), lo = c.visibleTop + 10, hi = c.visibleBottom - 10;
        const dy = c.top + y0 < lo ? c.top + y0 - lo : c.top + y1 > hi ? c.top + y1 - hi : 0;
        if (Math.abs(dy) < 1) return;
        await img.evaluate(scrollerScript, dy); await page.waitForTimeout(250);
      }
    },
    onPlan: (x, y) => img.evaluate((el, [px, py]) => { const hit = document.elementFromPoint(px, py); const viewport = el.closest(".document-preview-viewport"); return Boolean(hit && viewport && viewport.contains(hit) && hit.tagName === "CANVAS"); }, [x, y]),
    async tap(offX, offY) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const c = await clearance(img), x = c.left + offX, y = c.top + offY;
        if (await t.onPlan(x, y)) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); return; }
        if (attempt % 2 === 0) await t.centerPlan(); else await t.showBand(offY - 25, offY + 25);
      }
      throw new Error(`the point ${offX},${offY} pixels into the plan is covered by something that is not the plan`);
    },
    tapPage: async ([x, y]) => { const c = await clearance(img); await t.tap((x / PAGE.w) * c.width, (y / PAGE.h) * c.height); },
    /** Open the synthetic sheet, take a scale from its bar, add one area item called Slabs. */
    async start() {
      await page.goto(baseUrl); await settle();
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles({ name: "Synthetic-T08-Room.pdf", mimeType: "application/pdf", buffer: pdf });
      await page.waitForFunction(async (expected) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30000 });
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
      await img.waitFor();
      await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
      await page.getByRole("button", { name: "Pick two points", exact: true }).click();
      await t.centerPlan(); await t.tapPage([100, BAR_Y]); await t.tapPage([100 + BAR_PT, BAR_Y]);
      await page.getByRole("button", { name: "Lock scale", exact: true }).click();
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
      await page.getByPlaceholder("e.g. Boundary fence").fill("Slabs");
      await page.locator('select:has(option[value="area"])').first().selectOption("area");
      await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
      const snap = page.getByRole("button", { name: /^Snap ON/ });
      if (await snap.count()) await snap.first().click();
    },
    /** Draw one rectangle as an area with real taps, classify it as a room area and give it to the item. */
    async drawArea(label, pts, index) {
      await page.getByRole("button", { name: /^Area/ }).first().click();
      await t.centerPlan();
      for (const [x, y] of pts) await t.tap(x, y);
      await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(500);
      await page.getByLabel("Source area", { exact: true }).selectOption({ index: index + 1 }); await page.waitForTimeout(300);
      await page.getByLabel("Area name", { exact: true }).fill(label);
      await page.getByLabel("Measurement family").selectOption("room-area");
      await page.getByRole("button", { name: "Apply area basis", exact: true }).click(); await page.waitForTimeout(500);
    },
    async assignAllToSlabs() {
      const selects = page.locator('select[aria-label^="Item for"]');
      for (let i = 0; i < await selects.count(); i++) {
        const option = await selects.nth(i).locator("option").evaluateAll((list) => list.map((o) => ({ value: o.value, text: o.textContent })).find((o) => o.text === "Slabs"));
        if (option) { await selects.nth(i).selectOption(option.value); await page.waitForTimeout(250); }
      }
    },
    stored: () => page.evaluate(async () => {
      const s = (await import("/src/studio/store.ts")).useStudio.getState();
      return { jobId: s.job.id, documentId: s.job.activeDocumentId, sha256: s.job.documents.find((d) => d.id === s.job.activeDocumentId)?.sha256, itemId: s.job.takeoffItems?.[0]?.id, reviews: s.job.takeoffOverlapReviews ?? [],
        areas: (s.job.annotations ?? []).filter((a) => a.kind === "area").map((a) => ({ id: a.id, label: a.label, points: a.points.map((p) => [p.x, p.y]), holes: (a.measurement?.holes ?? []).map((h) => h.map((p) => [p.x, p.y])) })) };
    }),
    slabsRow: () => page.locator("table").filter({ hasText: "Slabs" }).first().locator("tbody tr").first(),
    async csv(button, name) {
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button, exact: true }).click()]);
      const path = join(packageDir, runsDir, vp.name, name);
      mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      // The app writes a byte order mark and a superscript two; the saved evidence copy is plain ASCII.
      const ascii = clean(readFileSync(path, "utf8").split(String.fromCharCode(0xfeff)).join("").split(String.fromCharCode(0xb2)).join("2"));
      writeFileSync(path, ascii);
      evidence.exports.push({ kind: "CSV " + button, file: `${runsDir}/${vp.name}/${name}`, viewport: vp.name, bytes: ascii.length, sha256: sha(Buffer.from(ascii)) });
      return csvOf(ascii);
    },
    /** Add outlines to the loaded job and give them to the item, with the store's own actions. `rings` are arrays of [x, y] corners in source-page units. */
    addAreas: (rings, firstIndex) => page.evaluate(async ({ rings, firstIndex }) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { sourceAnnotationSchema } = await import("/src/studio/domain.ts");
      const job = structuredClone(useStudio.getState().job);
      const documentId = job.activeDocumentId, sha256Value = job.documents.find((d) => d.id === documentId).sha256;
      const ids = [];
      rings.forEach((ring, k) => {
        const id = `injected-${firstIndex + k}`;
        ids.push(id);
        job.annotations = [...(job.annotations ?? []), sourceAnnotationSchema.parse({
          id, kind: "area", label: `Slab ${firstIndex + k}`, value: 0, unit: "cached", sheet: 0, points: ring.map(([x, y]) => ({ x, y })), documentId, sourceSha256: sha256Value,
          coordinateSpace: "source-page-v1", measurement: { entityType: "room-area", revision: 1, holes: [], roofSlope: null },
        })];
      });
      useStudio.setState({ job });
      const itemId = useStudio.getState().job.takeoffItems[0].id;
      return ids.map((id) => useStudio.getState().assignTakeoffItem("area", id, itemId));
    }, { rings, firstIndex }),
  };
  return t;
}

// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------------
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const boxOf = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) });
const boxArea = (b) => (b.x1 - b.x0) * (b.y1 - b.y0);
const commonArea = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

const SCENARIOS = {
  async carried({ page, t, ok, vp }) {
    await t.start();
    // Two rectangles that overlap by 48.9 percent of the smaller one: a pair the 64 by 64 grid held and the exact measure does not. Every corner is an integer number of pixels from the plan's corner.
    await t.drawArea("Slab 1", rect(10, 20, 150, 60), 0);
    await t.drawArea("Slab 2", rect(50, 40, 150, 60), 1);
    await t.assignAllToSlabs();
    const before = await t.stored();
    const [one, two] = before.areas.map((a) => boxOf(a.points));
    const share = commonArea(one, two) / Math.min(boxArea(one), boxArea(two));
    ok("the two areas are stored and share between 40 and 49.9 percent of the smaller one (plain arithmetic on the stored corners)", before.areas.length === 2 && share > 0.4 && share < 0.499, String(share));
    const m2 = (b) => boxArea(b) * M_PER_PT * M_PER_PT;
    ok("the exact measure holds nothing: no Overlaps to review section", (await t.review.count()) === 0);
    const csvBefore = await t.csv("Download summary CSV", "summary-before.csv");
    const rowBefore = csvBefore.find((r) => r.Item === "Slabs" && r.Sheet === "all");
    ok("both areas are in the item total (the screen's summary CSV), none held, none excluded", Math.abs(Number(rowBefore["Quantity (m or m2 or ea per Unit)"]) - (m2(one) + m2(two))) < (m2(one) + m2(two)) * 0.02 && rowBefore.OverlapHeldMeasurements === "0" && rowBefore.OverlapExcludedMeasurements === "0", JSON.stringify(rowBefore));
    // The decision as the app saved it when it did hold this pair: exclude the second slab.
    const [left, right] = [...before.areas].sort((a, b) => (`area:${a.id}` < `area:${b.id}` ? -1 : 1)); // the scan's canonical order of a pair
    const ref = (a) => ({ entityType: "area", entityId: a.id, geometryFingerprint: hashOf([a.points, a.holes]) });
    const scope = { projectId: before.jobId, documentId: before.documentId, sourceSha256: before.sha256, sheet: 0, itemId: before.itemId, left: ref(left), right: ref(right) };
    const review = { ...scope, pairId: hashOf(scope), decision: "exclude-right", reviewedAt: "2026-10-01T00:00:00.000Z", reviewedBy: "Operator" };
    await page.evaluate(async (r) => { const { useStudio } = await import("/src/studio/store.ts"); const job = structuredClone(useStudio.getState().job); job.takeoffOverlapReviews = [r]; useStudio.setState({ job }); }, review);
    await t.review.waitFor();
    const text = (await t.review.innerText()).replace(/\s+/g, " ");
    ok("the earlier decision is listed, with the share now measured and the reason it is not held", /cover each other by 48\.\d%/.test(text) && /less than half|under half/.test(text) && /still applies/.test(text), text.slice(0, 400));
    ok("the card says the duplicate was excluded, with a way back", /Reviewed . duplicate excluded/.test(text) && (await t.review.getByRole("button", { name: "Reopen review", exact: true }).count()) === 1, text.slice(0, 300));
    const row = (await t.slabsRow().innerText()).replace(/\s+/g, " ").trim();
    ok("the item row says one duplicate measurement was excluded by operator review", /1 duplicate measurement excluded by operator review/.test(row), row);
    const csvAfter = await t.csv("Download summary CSV", "summary-carried.csv");
    const rowAfter = csvAfter.find((r) => r.Item === "Slabs" && r.Sheet === "all");
    ok("the item total is one slab again, as it was under the estimate that held the pair", Math.abs(Number(rowAfter["Quantity (m or m2 or ea per Unit)"]) - m2(one)) < m2(one) * 0.02 && rowAfter.OverlapExcludedMeasurements === "1" && rowAfter.OverlapHeldMeasurements === "0", JSON.stringify(rowAfter) + " one slab " + m2(one).toFixed(3));
    await t.review.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "01-carried-decision-listed.png", "the Overlaps to review card for a decision that is carried over: both slabs' areas, the share now measured, the reason it is not held, Reopen review");
    const evidenceCsv = await t.csv("Download evidence CSV", "evidence-carried.csv");
    // The pair's order is by entity id, so "exclude-right" excludes whichever slab sorts later; the slab that is excluded is the one the saved decision names.
    ok(`the evidence CSV still says ${right.label} was excluded by the operator as a duplicate and ${left.label} was not`, evidenceCsv.some((r) => r.Measurement === right.label && /Excluded by operator as duplicate/.test(r["Overlap review"] ?? "") && /^no/.test(r["Included in total"] ?? "")) && evidenceCsv.some((r) => r.Measurement === left.label && r["Included in total"] === "yes"), JSON.stringify(evidenceCsv.filter((r) => r["Entity type"] === "area").map((r) => [r.Measurement, r["Overlap review"], r["Included in total"]])));
    await t.review.getByRole("button", { name: "Reopen review", exact: true }).click(); await page.waitForTimeout(500);
    ok("Reopen review removes the decision: no card, the saved reviews are empty, both areas count again", (await t.review.count()) === 0 && (await t.stored()).reviews.length === 0);
    const csvReopened = await t.csv("Download summary CSV", "summary-reopened.csv");
    const rowReopened = csvReopened.find((r) => r.Item === "Slabs" && r.Sheet === "all");
    ok("the item total is both slabs", Math.abs(Number(rowReopened["Quantity (m or m2 or ea per Unit)"]) - (m2(one) + m2(two))) < (m2(one) + m2(two)) * 0.02 && rowReopened.OverlapExcludedMeasurements === "0", JSON.stringify(rowReopened));
  },

  async budget({ page, t, ok, vp }) {
    await t.start();
    const rings = [sawtooth(498, false), sawtooth(498, true), sawtooth(498, false, 500, [20, 20]), sawtooth(498, true, 500, [20, 20])];
    const started = Date.now();
    const assigned = await t.addAreas(rings, 1);
    ok("four 498-corner outlines were added and given to the item", assigned.length === 4 && assigned.every(Boolean), JSON.stringify(assigned));
    await t.review.waitFor();
    const elapsed = Date.now() - started;
    const text = (await t.review.innerText()).replace(/\s+/g, " ");
    ok("the screen says the totals are held and why: the calculation budget", /Totals held . complete scan needed/.test(text) && /calculation budget/.test(text) && /4 areas/.test(text), text.slice(0, 400));
    ok("it was held without clipping: the screen answered in well under the seconds one such clip takes", elapsed < 8000, `${elapsed} ms from the add to the banner (one such pair takes about 2 s to clip, six pairs about 12 s)`);
    const row = (await t.slabsRow().innerText()).replace(/\s+/g, " ").trim();
    ok("the item row says four measurements are held and withholds the total", /4 held pending overlap review/.test(row) && /Withheld/.test(row), row);
    await t.review.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-budget-held.png", "the Overlaps to review section for four 498-corner outlines: Totals held, complete scan needed, the calculation budget sentence");
    const evidenceCsv = await t.csv("Download evidence CSV", "evidence-budget.csv");
    const issueRow = evidenceCsv.find((r) => r["Record type"] === "overlap-scan-issue");
    ok("the evidence CSV names it as an area scan, not a line scan", issueRow && /Duplicate area scan incomplete/.test(issueRow.Measurement) && issueRow["Entity type"] === "area", JSON.stringify(issueRow));
  },

  async clipfail({ page, t, ok, vp }) {
    await t.start();
    const assigned = await t.addAreas([...SLIVER_ONE, ...SLIVER_THREE], 1);
    ok("four thin triangles were added and given to the item", assigned.length === 4 && assigned.every(Boolean), JSON.stringify(assigned));
    await t.review.waitFor();
    const banners = t.review.locator(".takeoff-overlap-issue");
    ok("the Takeoff screen still renders, and each pair whose clip fails is held as a pair: two banners", (await banners.count()) === 2, String(await banners.count()));
    const text = (await t.review.innerText()).replace(/\s+/g, " ");
    ok("each says the overlap of these two areas could not be measured", (text.match(/could not be measured/g) ?? []).length === 2 && /2 areas/.test(text), text.slice(0, 500));
    const row = (await t.slabsRow().innerText()).replace(/\s+/g, " ").trim();
    ok("the item row says all four are held", /4 held pending overlap review/.test(row), row);
    await t.review.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "03-clip-failures-held.png", "two banners, one for each pair of thin triangles whose clip failed: the overlap of these two areas could not be measured");
  },
};

// ---- running -----------------------------------------------------------------------------------------------------------------------------------------
async function runScenario(browser, vp, name) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (what, condition, detail = "") => { checks.push({ name: what, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, what + (detail ? ": " + clean(detail) : "")); };
  const t = tools(page, vp);
  try {
    await SCENARIOS[name]({ page, t, ok, vp });
    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${name}: ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await shot(page, vp.name, red ? `red-state-${name}.png` : `failure-${name}.png`, "the page at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, scenario: name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) });
    if (red) { console.log(`[${vp.name}] ${name}: RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

let browser, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  const reds = [];
  for (const vp of runViewports) for (const name of scenarios) reds.push({ vp: vp.name, name, failedAt: await runScenario(browser, vp, name) });
  if (red) {
    const green = reds.filter((r) => !r.failedAt);
    assert.ok(!green.length, "the red run must fail a check in every scenario at every viewport; it did not in: " + green.map((r) => `${r.vp} ${r.name}`).join(", "));
    evidence.redFailures = reds;
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((red ? `T-08 FIXES RED RUN (${variant}) ` : "T-08 FIXES GREEN RUN ") + evidence.result);
}
