// Frame the walls when another wall meets a wall on the jack and king studs of one of its openings (chief's decision 2026-10-30). The engine refuses the whole framing request
// then ("A junction at 0.565 m falls on the studs of Opening 1", HTTP 422); the old fallback re-sent each wall without all its junctions. The framing must now drop only that
// junction before sending: no HTTP 422 and no console error; the opening stays framed; the wall's other junctions stay; the junction is named, always visible under the model
// (the new FramingOpeningsSummary, no click needed) and in the Framing notes.
// Four synthetic sheets (fixture/make-junction-sheds.mjs): the junction INSIDE an opening's gap and BESIDE its jamb, each at 90 mm walls (90x45 studs) and 70 mm walls (70x35).
// Desktop 1280x800 and tablet 834x1112, a fresh browser context per run, real pointer clicks and keyboard input (Playwright locator clicks and typing), every /api/wall-framing
// request and answer recorded; each request is judged by the engine's own rule, read from its Python source here, not from the studio's code.
// --expect-red records what happens without asserting (run it with the previous src/studio/traceFraming.ts to see the 422s and the walls framed without their junctions).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8132/";
const red = process.argv.includes("--expect-red");
const SHEETS = [
  { file: "Synthetic-Junction-Inside-90.pdf", label: "inside-90", stud: "90x45", where: "inside the opening's gap" },
  { file: "Synthetic-Junction-Inside-70.pdf", label: "inside-70", stud: "70x35", where: "inside the opening's gap" },
  { file: "Synthetic-Junction-Beside-90.pdf", label: "beside-90", stud: "90x45", where: "beside the opening's jamb, on its studs" },
  { file: "Synthetic-Junction-Beside-70.pdf", label: "beside-70", stud: "70x35", where: "beside the opening's jamb, on its studs" },
];
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const flat = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// The engine's rule for a junction on an opening's studs, from its source (engine/python/xray/wall_frame.py and assemblies.py), to judge every request the browser sent.
const wallFrame = readFileSync(join(repoRoot, "engine", "python", "xray", "wall_frame.py"), "utf8");
const assemblies = readFileSync(join(repoRoot, "engine", "python", "xray", "assemblies.py"), "utf8");
const protocol = readFileSync(join(repoRoot, "engine", "python", "xray", "wall_framing_protocol.py"), "utf8");
assert.match(wallFrame, /if a - zone - t \/ 2 <= at <= b \+ zone \+ t \/ 2:/, "the engine's junction test is the one this harness applies");
const king = Number(/"king_studs_per_side":\s*(\d+)/.exec(assemblies)?.[1]);
const depthOf = (stud) => Number(new RegExp(`"${stud}": \\{[^}]*"depthM": ([\\d.]+)`).exec(protocol)?.[1]);
assert.ok(king >= 1 && depthOf("90x45") === 0.09 && depthOf("70x35") === 0.07, "the engine's king studs and stud depths were read");
const engineRefusesJunction = (wall, stud) => (wall.openings ?? []).some((o) => {
  const zone = (o.jacksPerSide + king) * depthOf(stud), t = depthOf(stud);
  return (wall.junctions ?? []).some((at) => o.atM - zone - t / 2 <= at && at <= o.atM + o.widthM + zone + t / 2);
});

const evidence = {
  schema: "xray.framing-junction-studs/v1", mode: red ? "red" : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src", "engine"]) },
  fixtures: SHEETS.map((s) => ({ file: `proof/growth/2026-10-30-framing-junction-studs/fixture/${s.file}`, sha256: sha(readFileSync(join(packageDir, "fixture", s.file))) })),
  input: "Playwright locator clicks (CDP mouse) and keyboard typing; /api/wall-framing requests and answers, HTTP errors and console errors recorded", runs: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const spec of RUNS) for (const sheet of SHEETS) {
    const runDir = join(packageDir, red ? "runs-red" : "runs", spec.name); mkdirSync(runDir, { recursive: true });
    const run = { name: `${spec.name} ${sheet.label}`, viewport: spec.viewport, sheet: sheet.file, checks: [], screenshots: [], framing: [], httpErrors: [], consoleErrors: [] };
    evidence.runs.push(run);
    const bytesOfSheet = readFileSync(join(packageDir, "fixture", sheet.file));
    const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(30_000);
    page.on("console", (m) => { if (m.type() === "error") run.consoleErrors.push(m.text()); });
    page.on("pageerror", (e) => run.consoleErrors.push("pageerror: " + e.message));
    page.on("response", async (r) => {
      const path = new URL(r.url()).pathname;
      if (path === "/api/wall-framing") {
        let request = {}, answer = {};
        try { request = JSON.parse(r.request().postData() ?? "{}"); } catch {}
        try { answer = await r.json(); } catch {}
        run.framing.push({
          status: r.status(), heightM: request.heightM, studSize: request.studSize, error: answer.error ?? null,
          walls: (request.walls ?? []).map((w) => ({ id: w.id, lengthM: w.lengthM, junctions: w.junctions ?? [], openings: (w.openings ?? []).map((o) => ({ atM: o.atM, widthM: o.widthM, jacksPerSide: o.jacksPerSide })), refusedByEngineRule: engineRefusesJunction(w, request.studSize) })),
        });
      }
      if (r.status() >= 400) { let body = ""; try { body = (await r.text()).slice(0, 300); } catch {} run.httpErrors.push({ path, status: r.status(), body }); }
    });
    const check = (id, data) => run.checks.push({ id, pass: !red, ...data });
    const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, `${sheet.label}-${file}`) }); run.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${spec.name}/${sheet.label}-${file}`, label, bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }); };
    const viewer = page.locator("section.live-wireframe");
    const framingButton = page.getByTestId("live-trace-framing");

    await page.goto(baseUrl); await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 120_000 });
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: sheet.file, mimeType: "application/pdf", buffer: bytesOfSheet });
    await page.locator('.document-preview[data-source-ready="true"]').first().waitFor({ state: "visible", timeout: 120_000 });
    await page.getByRole("button", { name: "See it in 3D", exact: true }).click();
    await page.waitForFunction(() => /^Plan sheet 1 /.test(document.querySelector(".live-wireframe-status")?.textContent ?? ""), undefined, { timeout: 120_000 });
    await page.waitForFunction(() => { const b = document.querySelector('[data-testid="live-trace-framing"]'); return b && !/Framing walls/.test(b.textContent ?? ""); }, undefined, { timeout: 120_000 });
    await page.waitForTimeout(600);
    const status = flat(await page.locator(".live-wireframe-status").first().innerText());
    const buttonAfterTrace = flat(await framingButton.innerText());
    await viewer.evaluate((e) => { e.scrollTop = 0; });
    await shot("01-framed-model.png", `${sheet.label}: plan sheet traced and framed, the framing button with its part count`);

    // The summary under the model, with nothing opened: found by scrolling it into view only.
    const summary = page.getByTestId("live-trace-framing-openings");
    const summaryShown = (await summary.count()) > 0;
    let summaryText = "", summaryVisible = false, detailsOpenBefore = null;
    if (summaryShown) {
      detailsOpenBefore = await page.getByTestId("live-trace-framing-notes").evaluate((e) => e.open).catch(() => null);
      await summary.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
      summaryVisible = await summary.isVisible();
      summaryText = flat(await summary.innerText());
      await shot("02-summary-always-visible.png", `${sheet.label}: the junction named under the model with the Framing notes still closed`);
    }
    // The Framing notes, opened with a click on their summary.
    const notesBox = page.getByTestId("live-trace-framing-notes");
    let notes = [];
    if ((await notesBox.count()) > 0) {
      await notesBox.locator("summary").click(); await page.waitForTimeout(250);
      notes = (await notesBox.locator("li").allInnerTexts()).map(flat);
      await notesBox.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
      await shot("03-framing-notes-open.png", `${sheet.label}: the Framing notes opened: the same sentence`);
    }
    const errorLine = await page.getByTestId("live-trace-framing-error").count() ? flat(await page.getByTestId("live-trace-framing-error").innerText()) : null;

    const walls = run.framing.flatMap((f) => f.walls.map((w) => ({ ...w, stud: f.studSize })));
    const state = {
      where: sheet.where, status, buttonAfterTrace, summaryShown, summaryVisible, detailsOpenBefore, summaryText, notes, errorLine,
      requests: run.framing.map((f) => ({ status: f.status, stud: f.studSize, walls: f.walls.length, error: f.error })),
      refusedByEngineRule: walls.filter((w) => w.refusedByEngineRule).length,
      junctionsSent: run.framing.at(-1)?.walls.reduce((n, w) => n + w.junctions.length, 0) ?? null,
    };
    if (red) { check("observed", state); await context.close(); continue; }

    // No HTTP 422, no console error, nothing the engine's rule would refuse is ever sent.
    assert.deepEqual(run.httpErrors, [], `${run.name}: no HTTP error: ` + JSON.stringify(run.httpErrors));
    assert.deepEqual(run.consoleErrors, [], `${run.name}: no console error`);
    assert.equal(run.framing.length, 1, `${run.name}: one framing request, no retries: ` + JSON.stringify(state.requests));
    assert.equal(run.framing[0].status, 200);
    assert.equal(run.framing[0].studSize, sheet.stud);
    assert.equal(state.refusedByEngineRule, 0, `${run.name}: no wall sent has a junction on an opening's studs`);
    check("no-422-no-console-error", { requests: state.requests, httpErrors: 0, consoleErrors: 0, refusedByEngineRule: 0 });

    // The opening is still framed and the wall's other junction is kept.
    const withOpening = run.framing[0].walls.filter((w) => w.openings.length > 0);
    assert.ok(withOpening.length >= 1, `${run.name}: the opening is still sent: ` + JSON.stringify(run.framing[0].walls));
    assert.equal(state.junctionsSent, 1, `${run.name}: the other junction is still sent (one of the sheet's two was dropped)`);
    assert.match(buttonAfterTrace, /^Framing .+ \d+ parts$/);
    check("opening-framed-other-junction-kept", { openingsSent: withOpening.reduce((n, w) => n + w.openings.length, 0), junctionsSent: state.junctionsSent, button: buttonAfterTrace });

    // The junction is named, visible with nothing opened, and the old fallback's notes are gone.
    assert.ok(summaryShown && summaryVisible, `${run.name}: the summary is on screen`);
    assert.equal(detailsOpenBefore, false, "the Framing notes were still closed when the summary was read");
    assert.match(summaryText, /^Openings and junctions framed differently from the drawing \(1\): 1 junction without junction studs/);
    assert.match(summaryText, /Another wall meets Wall run \d+ at [\d.]+ m, on the jack and king studs of 2822 mm opening \(opening-\d+, from [\d.]+ m to [\d.]+ m\): the framing rules refuse a junction there, so no junction studs were added there\. The opening is framed and the wall's other junctions are kept\./);
    assert.equal(notes.filter((n) => /^Another wall meets/.test(n)).length, 1, `${run.name}: the Framing notes carry the same sentence once: ` + JSON.stringify(notes));
    assert.ok(!notes.some((n) => /framed without|refused it as drawn/.test(n)), `${run.name}: no wall fell back to being framed without its junctions or openings`);
    assert.equal(errorLine, null, "no framing error line");
    check("junction-named-always-visible", { summaryText, notes });
    await context.close();
  }
} finally {
  await browser.close();
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, red ? "framing-junction-studs-red.json" : "framing-junction-studs.json"), JSON.stringify(evidence, null, 2).replace(/[^ -~\n]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
}
console.log(`Framing junction studs ${red ? "observed (red mode)" : "passed"} at ${RUNS.map((r) => r.name).join(" and ")} on ${SHEETS.length} sheets.`);
