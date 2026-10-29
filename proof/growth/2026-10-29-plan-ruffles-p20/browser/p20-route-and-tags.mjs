// Ruffles page 20 fixes (chrome-findings line 103), proved on a synthetic sheet in the same forms; Ruffles itself is a real plan and was run locally for numbers only.
//  A. The direct page route: a person who goes to page 2 of a drawing and asks to see it in 3D gets page 2 traced and stays on it. Before the fix the first trace of
//     a drawing checked every calibrated sheet and moved the view to the one with the most walls (Ruffles: page 20 chosen, about 20 seconds of "Tracing your
//     drawing", then page 9).
//  B. The tags against their openings: on page 1, chosen afterwards in Source page (so traced as page 1, not replaced), the readout lists each shorthand tag
//     ("12-30asw", "30-30roller door") with what it states, how its code was read and how its opening is drawn; Show on plan marks the opening on the 2D
//     outline, which writes each tag beside its opening, clear of it (checked from the drawn boxes on screen, not assumed).
// Desktop 1280x800 and tablet 834x1112, real pointer input (Playwright locator clicks and selects), every /api/plan-trace request recorded.
// Fixture: fixture/Synthetic-Tagged-Shed.pdf (fixture/make-tagged-shed.mjs). --expect-red runs part A only and records what happens without asserting (run it
// against a tree with the old rule to see the jump).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8139/";
const red = process.argv.includes("--expect-red");
const FILE = "Synthetic-Tagged-Shed.pdf";
const pdf = readFileSync(join(packageDir, "fixture", FILE));
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.plan-ruffles-p20/v1", mode: red ? "red" : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src", "engine"]) },
  fixture: { path: `proof/growth/2026-10-29-plan-ruffles-p20/fixture/${FILE}`, bytes: pdf.length, sha256: sha(pdf) },
  input: "Playwright locator clicks and selects (CDP mouse); /api/plan-trace requests and every HTTP error response recorded", runs: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// The only console errors allowed: optional wall framing refusing a wall whose roller door is taller than the 2.7 m presentation walls (unchanged by this work; said in the README).
const framingRefusal = (r) => r.path === "/api/wall-framing" && r.status === 422 && /lintel is taller than the [\d.]+ m wall/.test(r.body);

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const spec of RUNS) {
    const runDir = join(packageDir, red ? "runs-red" : "runs", spec.name); mkdirSync(runDir, { recursive: true });
    const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], traces: [], httpErrors: [], consoleErrors: [] };
    evidence.runs.push(run);
    const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(30_000);
    page.on("console", (m) => { if (m.type() === "error") run.consoleErrors.push(m.text()); });
    page.on("pageerror", (e) => run.consoleErrors.push("pageerror: " + e.message));
    page.on("request", (r) => { if (r.url().includes("/api/plan-trace")) { let body = {}; try { body = JSON.parse(r.postData() ?? "{}"); } catch {} run.traces.push({ page: body.page ?? null, at: Date.now() }); } });
    page.on("response", async (r) => {
      if (r.url().includes("/api/plan-trace")) { const t = [...run.traces].reverse().find((x) => x.status === undefined); if (t) { t.status = r.status(); try { const j = await r.json(); t.selection = j.selection ?? null; t.error = j.error ?? null; } catch {} t.seconds = Math.round((Date.now() - t.at) / 100) / 10; delete t.at; } }
      if (r.status() >= 400) { let body = ""; try { body = (await r.text()).slice(0, 300); } catch {} run.httpErrors.push({ path: new URL(r.url()).pathname, status: r.status(), body }); }
    });
    const check = (id, data) => run.checks.push({ id, pass: true, ...data });
    const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${spec.name}/${file}`, label, bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }); };
    const viewer = page.locator("section.live-wireframe");
    const statusText = async () => flat(await page.locator(".live-wireframe-status").first().innerText().catch(() => ""));

    await page.goto(baseUrl); await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 120_000 });
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: FILE, mimeType: "application/pdf", buffer: pdf });
    await page.locator('.document-preview[data-source-ready="true"]').first().waitFor({ state: "visible", timeout: 120_000 });
    // A. Go to page 2 in Drawings, then See it in 3D.
    const pageButton = page.getByRole("button", { name: "Open source page 2", exact: true });
    if (await pageButton.isVisible().catch(() => false)) await pageButton.click();
    else { await page.getByRole("button", { name: "Sheet controls", exact: true }).click(); await page.getByPlaceholder("Name or original page").fill("2"); await page.getByRole("button", { name: "View page 2", exact: true }).click(); }
    await page.waitForFunction(() => document.body.innerText.includes("Page 2"), undefined, { timeout: 30_000 });
    const manager = page.locator("details.drawing-sheet-manager");
    if ((await manager.count()) && (await manager.first().getAttribute("open")) !== null) await manager.first().locator("summary").click();
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.getByRole("button", { name: "See it in 3D", exact: true }).click();
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
      const s = await statusText(); if (s) seen.add(s.slice(0, 120));
      if ((await viewer.getAttribute("data-live-status").catch(() => "running")) !== "running" && run.traces.some((t) => t.status !== undefined)) break;
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(2500);           // a late jump to another page would happen here
    const routeState = {
      // null in a request means "check every calibrated sheet and choose the plan".
      firstRequestPage: run.traces.length ? (run.traces[0].page ?? "every sheet checked") : "no request", requests: run.traces.map((t) => ({ ...t })), statusesSeen: [...seen],
      heading: flat(await viewer.locator(".live-wireframe-heading").innerText().catch(() => "")).slice(0, 200),
      viewerPage: await viewer.getAttribute("data-page"), sourcePageSelect: await page.getByLabel("Plan source page").inputValue(), status: await statusText(),
    };
    await viewer.evaluate((e) => { e.scrollTop = 0; });
    await shot("01-direct-page-2.png", "Page 2 chosen in Drawings, then See it in 3D: Plan sheet 2 of 2 is traced and shown");
    if (red) { check("direct-page-route-observed", routeState); await context.close(); continue; }
    assert.equal(routeState.firstRequestPage, 2, "the first trace request asks for page 2, not for every sheet to be checked: " + JSON.stringify(routeState.requests));
    assert.ok(run.traces.every((t) => t.page === 2), "no other page was asked for: " + JSON.stringify(routeState.requests));
    assert.equal(routeState.requests[0].selection?.mode, "selected");
    assert.ok(routeState.statusesSeen.some((s) => s.startsWith("Tracing sheet 2 with the local Python engine")), "while it worked the view said which sheet it traced: " + JSON.stringify(routeState.statusesSeen));
    assert.match(routeState.heading, /Plan sheet 2 of 2/);
    assert.equal(routeState.viewerPage, "2"); assert.equal(routeState.sourcePageSelect, "2");
    assert.match(routeState.status, /^Plan sheet 2 · 4 wall runs · 0 openings/);
    check("direct-page-route", routeState);

    // B. Page 1, chosen in Source page: traced as page 1 (this drawing has been traced here), with its tags listed against their openings.
    await page.getByLabel("Plan source page").selectOption("1");
    await page.waitForFunction(() => /Plan sheet 1 · 8 wall runs · 3 openings \(2 doors, 1 window, 0 not classified\)/.test(document.querySelector(".live-wireframe-status")?.textContent ?? ""), undefined, { timeout: 60_000 });
    assert.deepEqual(run.traces.map((t) => t.page), [2, 1], "page 1 was asked for as page 1, not by checking every sheet");
    assert.equal(run.traces[1].selection?.mode, "selected");
    const readout = page.locator('[data-testid="live-trace-opening-tags"]');
    await readout.waitFor();
    const rows = await readout.locator("li").evaluateAll((list) => list.map((li) => ({ id: li.dataset.openingId, kind: li.dataset.openingKind, tag: li.querySelector("code")?.textContent, text: li.innerText.replace(/\s+/g, " ").trim() })));
    assert.deepEqual(rows.map((r) => [r.tag, r.kind]), [["12-30asw", "window"], ["30-30roller door", "door"], ["30-30roller door", "door"]]);
    assert.ok(rows[0].text.includes("a window, 3000 mm wide and 1200 mm high as stated (the sheet's shorthand: height and width in decimetres, then a code); its code ASW usually means a sliding window, and the sheet prints no legend."), rows[0].text);
    assert.ok(rows[0].text.includes("The opening measures 2822 mm. Drawn with its head at 2100 mm and its sill at 900 mm."), rows[0].text);
    for (const [row, gap] of [[rows[1], 2822], [rows[2], 3316]]) {
      assert.ok(row.text.includes("a door, 3000 mm wide and 3000 mm high as stated") && row.text.includes("its code ROLLER DOOR usually means a roller door"), row.text);
      assert.ok(row.text.includes(`The opening measures ${gap} mm. Drawn 2600 mm high: the stated 3000 mm is taller than the walls, which are drawn 2700 mm high (an assumption, not read from the sheet).`), row.text);
    }
    await readout.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
    await shot("02-tag-readout.png", "Tags on this sheet and their openings: 12-30asw (window) and two 30-30roller door (roller doors), each with what it states and how its opening is drawn");
    check("tag-readout", { rows, openingsNote: flat(await page.locator('[data-testid="live-trace-openings"]').innerText()).slice(0, 400) });

    await readout.getByRole("button", { name: "Show the opening tagged 12-30asw on the plan", exact: true }).click();
    await page.locator('[data-testid="plan-highlight"]').waitFor({ timeout: 60_000 });
    const note = flat(await page.locator('[data-testid="plan-highlight-note"]').innerText());
    assert.match(note, /^Showing the opening tagged "12-30asw" on the plan \(sheet 1\)\./);
    const labels = page.locator('[data-testid="plan-opening-tags"] > g');
    assert.equal(await labels.count(), 3);
    const placed = await labels.evaluateAll((groups) => groups.map((g) => {
      const box = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
      const text = g.querySelector("text"), rect = g.querySelector("rect");
      const [t, o] = [box(text), box(rect)];
      const overlap = Math.max(0, Math.min(t[2], o[2]) - Math.max(t[0], o[0])) * Math.max(0, Math.min(t[3], o[3]) - Math.max(t[1], o[1]));
      return { id: g.dataset.openingId, text: text.textContent, overlapPx: Math.round(overlap * 10) / 10 };
    }));
    assert.deepEqual(placed.map((p) => p.text), ["12-30asw", "30-30roller door", "30-30roller door"]);
    assert.ok(placed.every((p) => p.overlapPx === 0), "each tag is written clear of its opening: " + JSON.stringify(placed));
    // At fit the whole sheet sits in a short pane and no text on it is readable, so the outline is zoomed three steps (2.74x) with the person's Zoom + button and
    // captured scrolled to the upper tags and then to the lower one.
    for (let i = 0; i < 3; i++) { await page.getByRole("button", { name: "Zoom +", exact: true }).click(); await page.waitForTimeout(150); }
    await page.locator('[data-testid="plan-opening-tags"]').evaluate((e) => e.scrollIntoView({ block: "start", inline: "center" })); await page.waitForTimeout(300);
    await shot("03-tags-on-plan.png", "2D source lines: the 12-30asw opening marked, its tag written beside it with a line to it, and the inner wall's 30-30roller door beside its opening");
    await page.locator('[data-testid="plan-opening-tags"]').evaluate((e) => e.scrollIntoView({ block: "end", inline: "center" })); await page.waitForTimeout(300);
    await shot("04-tags-on-plan-lower.png", "2D source lines, lower part: the bottom wall's 30-30roller door written beside its opening with a line to it");
    check("tags-on-plan", { highlightNote: note, labels: placed });

    // Console errors: only optional wall framing refusing a wall whose 3000 mm roller door is taller than the 2.7 m presentation walls.
    const unexpected = run.consoleErrors.filter((m) => !/status of 422/.test(m));
    const framingErrors = run.httpErrors.filter(framingRefusal);
    assert.deepEqual(unexpected, [], "no other console error");
    assert.equal(run.httpErrors.length, framingErrors.length, "every HTTP error is the wall-framing refusal: " + JSON.stringify(run.httpErrors));
    assert.equal(run.consoleErrors.length, framingErrors.length);
    check("console", { errors: run.consoleErrors.length, allWallFramingRefusals: framingErrors.length, sample: framingErrors[0]?.body ?? null });
    await context.close();
  }
} finally {
  await browser.close();
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, red ? "p20-route-and-tags-red.json" : "p20-route-and-tags.json"), JSON.stringify(evidence, null, 2).replace(/[\u0080-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
}
console.log(`Ruffles page 20 fixes ${red ? "observed (red mode)" : "passed"} at ${RUNS.map((r) => r.name).join(" and ")}.`);
