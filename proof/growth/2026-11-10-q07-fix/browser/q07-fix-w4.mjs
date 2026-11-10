// Q-07 fix A (2026-11-10): does the app now SAY, in the Exports list and in the "Drawing, model and quantity check", that a priced worksheet is behind the takeoff? The same file runs on the tip (red: the new checks fail, the old ones hold) and on the fix (green).
// Project: the SC-10 seeded walls (proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs, UNMODIFIED, with the harness supplier UUID). Real mouse events throughout: the takeoff edit at desktop and tablet is a real drag of a run's end point on the plan canvas
// (click the run, press Move vertex, mouse down at the end point, move, up); at the phone look (390x844, a plain viewport, not touch) the edit is the store action the drag calls (--edit=store), said in the output.
// Checks (A = behaviour that exists on the tip and must keep holding; N = NEW, the fix):
//   A1 a line priced from "Measured wall A" (5 m) says it still matches; A2 the worksheet CSV exported then is listed Current and the list carries NO drift note (nothing is behind);
//   A3 the plan drag shortens the run (the takeoff reads another length); A4 the worksheet line says "The takeoff now says <x> m for Measured wall A; this line is priced at 5 m." (existing); A5 Review quote for issue refuses (existing);
//   N1 the earlier worksheet CSV is STILL listed Current (its own state is untouched) AND carries a note naming the line, what it was priced at and what the takeoff says, and "This file holds the old quantity";
//   N2 the consistency panel has a Priced worksheet section marked differ with one finding, and its headline counts one disagreement (not "Nothing found out of step");
//   A6 a second export has the same bytes as the first (the line still holds 5 m); N3 after Update to the takeoff quantity the new export is Current with NO note, the earlier one is Out of date with NO note (the note is for a file that holds the worksheet as it is now), and the section reads agree with the old headline;
//   N4 with the plan file not available to the app (the store's activePlanBinary set to null, a seeded state) the note says "Cannot check ..." and never "match/current"; N5 with the line linked to the 3D model while the model is closed (the saved line's takeoff link edited in storage, a seeded state) the note says "Cannot check ... 3D model".
// Look only otherwise: nothing is sent; downloads stay in memory.
// Usage: node q07-fix-w4.mjs <baseUrl> --tag=<name> [--vp=desktop|tablet|phone] [--edit=drag|store]     writes q07-fix-w4-<tag>.json (ASCII) and captures under q07-fix-w4-<tag>/    exit 0 only if every check passed
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";
import { clickPlan, openMeasure, planMap } from "../../2026-11-10-u02-fix-ripple/browser/t14-lib.mjs";

const SUPPLIER_ID = "10000000-0000-4000-8000-000000000010";
const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const vpOnly = argv.find((a) => a.startsWith("--vp="))?.slice(5) ?? "";
const editArg = argv.find((a) => a.startsWith("--edit="))?.slice(7) ?? "";
const breakId = argv.find((a) => a.startsWith("--break="))?.slice(8) ?? "";
// Deliberate breaks, by route override of the served module (no file of src/ is touched). Each rewrites ONE text of src/studio/worksheetTakeoffDrift.ts as Vite serves it, is counted per page, and the run refuses to call itself that break if nothing was rewritten.
// The checks that must go red (and no others) are listed with it; the run exits 0 only when exactly those failed.
const BREAKS = {
  b1: { what: "no note for a worksheet that is behind (the behind branch of worksheetDriftNote switched off)", find: 'if (drift.state === "behind") {', replace: "if (false) {", all: false, red: ["N1", "N6"] }, // my first expectation was N1 alone; N6 also asserts the note on the newest export, so it goes red too (the first run, break-b1, is kept as it ran)
  b2: { what: "the note also given to Out of date exports (the Current-only rule removed)", find: 'status !== "current"', replace: "false", all: false, red: ["N6"] },
  b3: { what: "the headline ignores the worksheet's lines", find: '(drift.state === "behind" ? drift.behind.length : 0)', replace: "0", all: false, red: ["N2"] },
  b4: { what: "a worksheet that matches is not reported as agree", find: 'status: "agree",', replace: 'status: "none",', all: false, red: ["N3"] },
  b5: { what: "the takeoff is read even when the drawing is not open and verified", find: "return verified ? takeoffQuantityOffers", replace: "return true ? takeoffQuantityOffers", all: false, red: ["N4"] },
  b6: { what: "a line that cannot be checked is counted as current", find: 'if (state.state === "unchecked") unchecked++;', replace: 'if (state.state === "unchecked") current++;', all: false, red: ["N5"] },
};
if (breakId && !BREAKS[breakId]) throw Error("unknown break " + breakId);
const served = { count: 0 };
const capDir = join(here, `q07-fix-w4-${tag}`); mkdirSync(capDir, { recursive: true });
const NL = String.fromCharCode(10);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/\s+/g, " ").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "|").trim();
const ALL = [{ name: "desktop-1280x800", width: 1280, height: 800, edit: "drag" }, { name: "tablet-834x1112", width: 834, height: 1112, edit: "drag" }, { name: "phone-390x844", width: 390, height: 844, edit: "store" }];
const VIEWPORTS = (vpOnly ? ALL.filter((v) => v.name.startsWith(vpOnly)) : ALL.slice(0, 2)).map((v) => ({ ...v, edit: editArg || v.edit }));
const out = { schema: "xray.q07.fix-w4/v1", tag, baseUrl, startedAt: new Date().toISOString(), runs: [], browserErrors: [] };
let failures = 0;
const browser = await chromium.launch({ headless: true });
for (const vp of VIEWPORTS) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  if (breakId) {
    const b = BREAKS[breakId];
    await context.route("**/src/studio/worksheetTakeoffDrift.ts*", async (route) => {
      const response = await route.fetch(); const text = await response.text();
      const at = text.indexOf(b.find);
      const body = at < 0 ? text : text.slice(0, at) + b.replace + text.slice(at + b.find.length);
      if (at >= 0) served.count++;
      const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
      await route.fulfill({ response, body, headers });
    });
  }
  const page = await context.newPage(); page.setDefaultTimeout(30_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  const projectId = "q07-fix-" + Date.now();
  await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(SUPPLIER_ID) + ",\"q07-fix\")");
  await page.waitForTimeout(800);
  const run = { viewport: vp.name, edit: vp.edit, projectId, checks: [], facts: {} }; out.runs.push(run);
  const check = (id, ok, detail) => { run.checks.push({ id, ok: Boolean(ok), detail: clean(detail).slice(0, 420) }); if (!ok) failures++; console.log(`[${vp.name}] ${ok ? "ok  " : "FAIL"} ${id}: ${clean(detail).slice(0, 300)}`); };
  const goto = async (name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1000); };
  const store = (fn, ...args) => page.evaluate(async ([src, a]) => { const { useStudio } = await import("/src/studio/store.ts"); return (new Function("useStudio", "args", "return (" + src + ")(useStudio, args)"))(useStudio, a); }, [fn.toString(), args]);
  const runA = () => store((u) => { const r = u.getState().job.runs[0]; return { label: r.label, lengthM: r.lengthM, revision: u.getState().job.revision }; });
  const shot = (name) => page.screenshot({ path: join(capDir, `${vp.name}-${name}.png`) });
  const toWorksheet = async () => { await goto("Estimate"); await page.getByRole("button", { name: /^Priced worksheet/ }).first().click(); await page.waitForTimeout(800); };
  const exportWorksheet = async () => { const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: "Export priced worksheet CSV" }).first().click()]); const bytes = readFileSync(await dl.path()); await page.waitForTimeout(800); return { file: dl.suggestedFilename(), sha: sha(bytes) }; };
  const toList = async () => { await goto("Checks"); await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await page.waitForTimeout(1500); };
  const entries = () => page.locator('section[aria-label="Exports from this project"] ul > li').evaluateAll((els) => els.map((e) => ({ state: e.getAttribute("data-export-state"), kind: (e.querySelector("strong")?.textContent || "").trim(), note: e.querySelector("[data-export-takeoff-drift]") ? { kind: e.querySelector("[data-export-takeoff-drift]").getAttribute("data-export-takeoff-drift"), text: e.querySelector("[data-export-takeoff-drift]").innerText.replace(/\s+/g, " ").trim() } : null })));
  const worksheetSection = async () => { const sec = page.locator('[data-consistency-section="worksheet"]'); try { await sec.waitFor({ timeout: 6000 }); } catch { return null; } return { status: await sec.getAttribute("data-consistency-status"), text: clean(await sec.innerText()), findings: await sec.locator("[data-consistency-finding]").count() }; };
  const headline = async () => { try { await page.locator("[data-consistency-headline]").waitFor({ timeout: 8000 }); return clean(await page.locator("[data-consistency-headline]").innerText()); } catch { return null; } };
  // A1 price a line from the takeoff
  await toWorksheet();
  const from = page.getByLabel("Start from the takeoff");
  const wanted = (await from.locator("option").allInnerTexts()).find((o) => /Measured wall A/.test(o));
  await from.selectOption({ label: wanted });
  await page.getByLabel(/Your rate for one unit/).fill("20");
  await page.getByRole("button", { name: "Add priced line" }).click(); await page.waitForTimeout(1500);
  const linkText = clean(await page.locator("[data-takeoff-link]").first().innerText().catch(() => ""));
  check("A1 line priced from the takeoff says it matches", /it still matches/.test(linkText), linkText);
  // A2 export, list shows Current and no note
  const csv1 = await exportWorksheet();
  await toList();
  let list = await entries();
  const ws1 = list.filter((e) => /Priced worksheet \(CSV\)/.test(e.kind));
  check("A2 the worksheet CSV is listed Current with no drift note (nothing is behind)", ws1.length === 1 && ws1[0].state === "current" && ws1[0].note === null, JSON.stringify(ws1));
  // A3 the takeoff edit
  let before = await runA();
  if (vp.edit === "drag") {
    await openMeasure(page);
    const map = await planMap(page);
    await clickPlan(page, map, 300, 120);
    await page.getByRole("button", { name: "Move vertex", exact: true }).click(); await page.waitForTimeout(500);
    // the canvas is scrolled to the middle and its rectangle read again, so the drag lands where the end point is drawn now
    await page.locator('canvas[aria-label="Plan drawing canvas"]').evaluate((el) => { el.scrollIntoView({ block: "center" }); });
    await page.waitForTimeout(500);
    const rect = await page.locator('canvas[aria-label="Plan drawing canvas"]').evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y }; });
    const a = map.rel(500, 120), b = map.rel(420, 120);
    await page.mouse.move(rect.x + a.x, rect.y + a.y, { steps: 3 }); await page.mouse.down(); await page.mouse.move(rect.x + b.x, rect.y + b.y, { steps: 15 }); await page.mouse.up(); await page.waitForTimeout(1000);
    run.facts.dragFrom = [Math.round(rect.x + a.x), Math.round(rect.y + a.y)]; run.facts.dragTo = [Math.round(rect.x + b.x), Math.round(rect.y + b.y)];
  } else {
    await store((u) => { const s = u.getState(); const r = s.job.runs[0]; s.moveRunVertex(r.id, 1, { x: r.points[1].x - 80, y: r.points[1].y }); });
    await page.waitForTimeout(900);
  }
  const after = await runA();
  run.facts.runBefore = before; run.facts.runAfter = after;
  check("A3 the edit shortened the run (" + vp.edit + ")", after.lengthM < before.lengthM - 0.05, `run A ${before.lengthM} m -> ${after.lengthM} m, job revision ${before.revision} -> ${after.revision}`);
  const now = String(Number(after.lengthM.toFixed(2)));
  // A4 the worksheet says it
  await toWorksheet();
  const staleNote = clean(await page.locator("[data-takeoff-stale]").first().innerText().catch(() => ""));
  check("A4 the worksheet line says the takeoff moved (existing behaviour)", new RegExp(`The takeoff now says ${now.replace(".", "\\.")} m for Measured wall A; this line is priced at 5 m\\.`).test(staleNote), staleNote);
  await shot("a4-worksheet-stale");
  // N1 the list
  await toList();
  list = await entries();
  const ws2 = list.filter((e) => /Priced worksheet \(CSV\)/.test(e.kind));
  const n1 = ws2.length === 1 && ws2[0].state === "current" && ws2[0].note?.kind === "behind" && new RegExp(`Measured wall A is priced at 5 m; the takeoff now says ${now.replace(".", "\\.")} m\\.`).test(ws2[0].note.text) && /This file holds the old quantity\./.test(ws2[0].note.text) && /Open Estimate > Priced worksheet to update it\./.test(ws2[0].note.text);
  check("N1 the Current worksheet export carries the note, and is still listed Current", n1, JSON.stringify(ws2));
  await page.locator('section[aria-label="Exports from this project"] li[data-export-state="current"]').first().scrollIntoViewIfNeeded().catch(() => {});
  await shot("n1-list-note");
  // N2 the consistency panel
  const sec = await worksheetSection();
  const head = await headline();
  run.facts.section = sec; run.facts.headline = head;
  check("N2 the consistency panel has a worksheet section marked differ with one finding, and the headline counts one disagreement", sec?.status === "differ" && sec.findings === 1 && /^1 disagreement found between the saved records\./.test(head ?? ""), `section ${JSON.stringify(sec)}; headline ${head}`);
  await page.locator('[data-consistency-section="worksheet"]').scrollIntoViewIfNeeded().catch(() => {});
  await shot("n2-consistency-section");
  // A5 the quote still refuses
  await toWorksheet();
  const quote = page.locator('details[aria-label="Draft quote"]').first();
  await quote.evaluate((e) => { e.open = true; });
  await quote.locator('input[aria-label="Quote from"]').fill("Q07 fix test business"); await quote.locator('input[aria-label="Quote customer"]').fill("Q07 fix test customer");
  await quote.getByRole("button", { name: "Review quote for issue" }).click(); await page.waitForTimeout(1200);
  const refusal = clean(await page.locator('[role="alert"],[role="status"],.price-warning').evaluateAll((els) => els.map((e) => e.textContent).filter((t) => /takeoff changed after this line was priced/.test(t || "")).join(" || ")));
  check("A5 Review quote for issue refuses while the line is behind (existing behaviour)", /The takeoff changed after this line was priced \(Measured wall A\)/.test(refusal), refusal);
  // A6 a second export: same bytes
  const csv2 = await exportWorksheet();
  check("A6 a second export has the same bytes as the first (the line still holds 5 m)", csv1.sha === csv2.sha, `${csv1.sha.slice(0, 12)} vs ${csv2.sha.slice(0, 12)}`);
  // N6 an Out of date export gets no note even while the worksheet is behind: add an UNLINKED typed line (the price-book revision moves, so the two exports so far are Out of date), then export again (Current, with the note)
  await toWorksheet();
  const typed = page.locator("details.price-typed-details").first();
  if (!(await typed.evaluate((e) => e.open))) await typed.locator("summary").click();
  await page.getByLabel("What is it").fill("Lining (typed, not from the takeoff)"); await page.getByLabel("Quantity", { exact: true }).fill("4"); await page.getByLabel("Unit", { exact: true }).fill("m2"); await page.getByLabel(/Your rate for one unit/).fill("30");
  await page.getByRole("button", { name: "Add priced line" }).click(); await page.waitForTimeout(1500);
  const csv2b = await exportWorksheet();
  await toList();
  list = await entries();
  const ws6 = list.filter((e) => /Priced worksheet \(CSV\)/.test(e.kind));
  check("N6 an Out of date export gets no note while the worksheet is behind: the newest is Current with the note, the two before it are Out of date with none", ws6.length === 3 && ws6[0].state === "current" && ws6[0].note?.kind === "behind" && ws6[1].state === "out-of-date" && ws6[1].note === null && ws6[2].state === "out-of-date" && ws6[2].note === null && csv2b.sha !== csv2.sha, JSON.stringify(ws6.map((e) => [e.state, e.note && e.note.kind])));
  await shot("n6-out-of-date-without-note");
  // N3 update the line
  await toWorksheet();
  await page.getByRole("button", { name: /^Update to/ }).first().click(); await page.waitForTimeout(1500);
  const csv3 = await exportWorksheet();
  await toList();
  list = await entries();
  const ws3 = list.filter((e) => /Priced worksheet \(CSV\)/.test(e.kind));
  const n3list = ws3.length === 4 && ws3[0].state === "current" && ws3[0].note === null && ws3.slice(1).every((e) => e.state === "out-of-date" && e.note === null);
  const sec3 = await worksheetSection(), head3 = await headline();
  check("N3 after Update the new export is Current with no note, the three earlier are Out of date with no note, the section reads agree and the headline is the old sentence", n3list && csv3.sha !== csv1.sha && sec3?.status === "agree" && /^Nothing found out of step between the saved records\./.test(head3 ?? ""), `list ${JSON.stringify(ws3.map((e) => [e.state, e.note && e.note.kind]))}; section ${sec3?.status}; headline ${head3}`);
  await shot("n3-after-update");
  // N4 the plan file not available to the app: the takeoff cannot be read, so nothing can be checked
  const binary = await store((u) => { const s = u.getState(); const b = s.activePlanBinary; globalThis.__q07PlanBinary = b; u.setState({ activePlanBinary: null }); return Boolean(b); });
  await toList(); await page.waitForTimeout(800);
  list = await entries();
  const ws4 = list.filter((e) => /Priced worksheet \(CSV\)/.test(e.kind))[0];
  const n4words = ws4?.note?.text ?? "";
  const head4 = await headline();
  check("N4 when the takeoff cannot be read the note says Cannot check and never match or current", binary && ws4?.note?.kind === "cannot-check" && /Cannot check this worksheet against the takeoff/.test(n4words) && !/match|current|up to date/i.test(n4words) && /^Nothing found out of step between the saved records, but the priced worksheet could not be checked against the takeoff\./.test(head4 ?? ""), `note ${n4words}; headline ${head4}`);
  await page.locator("[data-export-takeoff-drift]").first().scrollIntoViewIfNeeded().catch(() => {});
  await shot("n4-cannot-check-takeoff-unavailable");
  // N5 a line linked to the 3D model while the model is closed (the saved link edited in storage: a seeded state); the plan file is available again first
  const restored = await store((u) => { u.setState({ activePlanBinary: globalThis.__q07PlanBinary }); return Boolean(u.getState().activePlanBinary); });
  const edited = await page.evaluate((id) => { const key = Object.keys(localStorage).find((k) => k.startsWith("xray:price-books:v1:") && k.includes(id)); if (!key) return false; const lib = JSON.parse(localStorage.getItem(key)); if (!lib.worksheet?.length) return false; lib.worksheet[0].takeoff = { itemId: "model:walls", label: "Walls (3D model)", unit: "m", quantity: "9.8" }; localStorage.setItem(key, JSON.stringify(lib)); return true; }, projectId);
  await toList(); await page.waitForTimeout(800);
  list = await entries();
  const ws5 = list.filter((e) => /Priced worksheet \(CSV\)/.test(e.kind));
  const n5 = ws5[0]?.note?.text ?? "", sec5 = await worksheetSection();
  check("N5 a line priced from the 3D model while the model is closed says Cannot check, naming the 3D model (a seeded link, the plan file restored first)", restored && edited && ws5[0]?.state === "current" && ws5[0]?.note?.kind === "cannot-check" && /Cannot check 1 line priced from the 3D model while the model is not open: open Visualise to check it\./.test(n5) && !/match|current|up to date/i.test(n5.replace(/ The other .*$/, "")) && sec5?.status === "unknown", `edited ${edited}; note ${n5}; section ${sec5?.status} ${sec5?.text?.slice(0, 160)}`);
  await page.locator("[data-export-takeoff-drift]").first().scrollIntoViewIfNeeded().catch(() => {});
  await shot("n5-cannot-check-model-closed");
  run.browserErrors = errors; out.browserErrors.push(...errors.map((x) => vp.name + ": " + x));
  check("no browser errors", errors.length === 0, errors.join(" || "));
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString(); out.failures = failures;
writeFileSync(join(here, `q07-fix-w4-${tag}.json`), JSON.stringify(out, null, 2) + NL, "ascii");
if (breakId) {
  const failed = out.runs.flatMap((r) => r.checks.filter((c) => !c.ok).map((c) => c.id.split(" ")[0])).filter((id, i, all) => all.indexOf(id) === i).sort();
  const want = [...BREAKS[breakId].red].sort();
  out.break = { id: breakId, what: BREAKS[breakId].what, rewrittenServed: served.count, failedChecks: failed, expectedRed: want };
  writeFileSync(join(here, `q07-fix-w4-${tag}.json`), JSON.stringify(out, null, 2) + NL, "ascii");
  if (served.count === 0) { console.log("REFUSED: the break was not served (nothing was rewritten); this run is not that break"); process.exit(2); }
  const ok = JSON.stringify(failed) === JSON.stringify(want);
  console.log(ok ? `BREAK ${breakId} CAUGHT: exactly ${want.join(", ")} went red (${BREAKS[breakId].what}; served rewritten ${served.count} time(s))` : `BREAK ${breakId} NOT AS EXPECTED: red was [${failed.join(", ")}], expected [${want.join(", ")}]`);
  process.exit(ok ? 0 : 1);
}
console.log(failures ? `${failures} check(s) failed` : "ALL CHECKS PASSED");
process.exit(failures ? 1 : 0);
