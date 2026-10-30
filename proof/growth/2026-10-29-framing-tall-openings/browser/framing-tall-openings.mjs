// Frame the walls when an opening is taller than the wall leaves room for (chief's decision 2026-10-29). On the synthetic tall-door shed (90 mm walls; two roller
// doors tagged "30-30roller door" and "30-34roller door", 3000 mm high, drawn with their heads at 2600 mm under the 2700 mm walls the model assumes; a 290 mm lintel
// above either would stand over the 2565 mm studs; a window tagged "12-30asw" that fits), the framing must not send either door: no HTTP 422 and no console
// error; each door's wall is framed either side of it; the Framing notes name
// each door (its tag and id, its head, its lintel, the stud and wall heights, that it was not framed through, the parts either side); a part beside a door says
// the same in the model's part inspector; the wall height is unchanged.
// Desktop 1280x800 and tablet 834x1112, fresh browser context per run, real pointer and keyboard input (Playwright locator clicks, keyboard typing), every
// /api/wall-framing request and answer recorded, every HTTP error and console error recorded.
// --expect-red records what happens without asserting (run it against the integration tip's traceFraming.ts to see the 422s and a door framed through).
// Fixture: fixture/Synthetic-Tall-Door-Shed.pdf (synthetic; made by fixture/make-tall-door-shed.mjs).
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
const FIXTURE = "proof/growth/2026-10-29-framing-tall-openings/fixture/Synthetic-Tall-Door-Shed.pdf";
const pdf = readFileSync(join(repoRoot, FIXTURE));
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const flat = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// The engine's lintel table, read from its own source (engine/python/xray/assemblies.py), to judge every request the browser sent.
const assemblies = readFileSync(join(repoRoot, "engine", "python", "xray", "assemblies.py"), "utf8");
const lintelRows = [...(/"lintel_span_table":\s*\(([\s\S]*?)\),\s*\n\s*"engineered_lintel_depth_m"/.exec(assemblies)?.[1] ?? "").matchAll(/\(([\d.]+),\s*([\d.]+),/g)].map((m) => [Number(m[1]), Number(m[2])]);
const engineered = Number(/"engineered_lintel_depth_m":\s*([\d.]+)/.exec(assemblies)?.[1]);
const lintel = (w) => lintelRows.find(([span]) => w <= span + 1e-9)?.[1] ?? engineered;
assert.ok(lintelRows.length >= 5 && engineered > 0, "the engine's lintel table was read");

const evidence = {
  schema: "xray.framing-tall-openings/v1", mode: red ? "red" : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src", "engine"]) },
  fixture: { path: FIXTURE, bytes: pdf.length, sha256: sha(pdf) },
  input: "Playwright locator clicks (CDP mouse) and keyboard typing; /api/wall-framing requests and answers, HTTP errors and console errors recorded", runs: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const spec of RUNS) {
    const runDir = join(packageDir, red ? "runs-red" : "runs", spec.name); mkdirSync(runDir, { recursive: true });
    const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], framing: [], httpErrors: [], consoleErrors: [] };
    evidence.runs.push(run);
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
          status: r.status(), heightM: request.heightM, studSize: request.studSize,
          walls: (request.walls ?? []).map((w) => ({ id: w.id, label: w.label, lengthM: w.lengthM, openings: (w.openings ?? []).map((o) => ({ widthM: o.widthM, headM: o.headM, sillM: o.sillM, lintelM: lintel(o.widthM) })) })),
          error: answer.error ?? null,
          answered: (answer.walls ?? []).map((w) => ({ id: w.id, parts: (w.components ?? []).filter((c) => c.kind !== "fixing").length, firstStud: (w.components ?? []).find((c) => c.kind === "stud")?.id ?? null })),
        });
      }
      if (r.status() >= 400) { let body = ""; try { body = (await r.text()).slice(0, 300); } catch {} run.httpErrors.push({ path, status: r.status(), body }); }
    });
    const check = (id, data) => run.checks.push({ id, pass: !red, ...data });
    const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${spec.name}/${file}`, label, bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }); };
    const viewer = page.locator("section.live-wireframe");
    const framingButton = page.getByTestId("live-trace-framing");

    await page.goto(baseUrl); await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 120_000 });
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: "Synthetic-Tall-Door-Shed.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.locator('.document-preview[data-source-ready="true"]').first().waitFor({ state: "visible", timeout: 120_000 });
    await page.getByRole("button", { name: "See it in 3D", exact: true }).click();
    await page.waitForFunction(() => /^Plan sheet 1 . 8 wall runs . 3 openings/.test(document.querySelector(".live-wireframe-status")?.textContent ?? ""), undefined, { timeout: 120_000 });
    // Framing runs by itself once the trace is in; the button reads "Framing - N parts" (a middle dot in the app) when it is drawn.
    await page.waitForFunction(() => { const b = document.querySelector('[data-testid="live-trace-framing"]'); return b && !/Framing walls/.test(b.textContent ?? ""); }, undefined, { timeout: 120_000 });
    await page.waitForTimeout(600);
    const status = flat(await page.locator(".live-wireframe-status").first().innerText());
    const buttonAfterTrace = flat(await framingButton.innerText());
    await viewer.evaluate((e) => { e.scrollTop = 0; });
    await shot("01-framed-model.png", "Plan sheet 1 traced and framed: the generated wall framing in 3D, the framing button with its part count");

    // Frame the walls: the person hides the framing and shows it again with the button (real clicks).
    let toggled = null;
    if (/^Framing . \d+ parts$/.test(buttonAfterTrace)) {
      await framingButton.click(); const hidden = flat(await framingButton.innerText());
      await framingButton.click(); const shown = flat(await framingButton.innerText());
      toggled = { hidden, shown, pressed: await framingButton.getAttribute("aria-pressed") };
    }
    // The framing itself in 3D: the roof hidden with its Object kind button and the model's Plan view from above (real clicks), so each door shows as a break in the
    // framed wall. (Hiding the roof is a view filter; the roof itself is not changed.)
    const model3d = page.locator('section[aria-label="Generated wall framing 3D model"]');
    if (await model3d.count()) {
      await page.getByRole("button", { name: "Hide Roof", exact: true }).first().click();
      await model3d.getByRole("button", { name: "Plan", exact: true }).click();
      await page.waitForTimeout(700);
      await model3d.locator("canvas").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
      await shot("01b-framing-plan-view.png", "The generated wall framing from above (Plan view): the walls framed, with a break at each roller door and the window framed in its wall");
    }

    // The Framing notes, opened with a click on their summary.
    const notesBox = page.getByTestId("live-trace-framing-notes");
    const notesShown = await notesBox.count() > 0;
    let notes = [], summary = "";
    if (notesShown) {
      summary = flat(await notesBox.locator("summary").innerText());
      await notesBox.locator("summary").click();
      await page.waitForTimeout(250);
      notes = (await notesBox.locator("li").allInnerTexts()).map(flat);
      await notesBox.evaluate((e) => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    }
    const errorLine = await page.getByTestId("live-trace-framing-error").count() ? flat(await page.getByTestId("live-trace-framing-error").innerText()) : null;
    await shot("02-framing-notes.png", "Framing notes opened: each roller door named, its head, its lintel, the stud and wall heights, not framed through, the parts either side");

    // A part beside a door, found by its tag with the keyboard in the model's own search and picked: the part inspector names the door too.
    let inspector = null;
    const firstAnswer = run.framing.find((f) => f.status === 200);
    const besideWall = firstAnswer?.answered.find((w) => /-part-1$/.test(w.id) && w.firstStud);
    if (besideWall && run.framing.filter((f) => f.status === 200).length === 1) {
      const search = page.getByPlaceholder("Type a type, id, or layer");
      await search.scrollIntoViewIfNeeded(); await search.click();
      await page.keyboard.type(besideWall.firstStud, { delay: 40 });
      const pill = page.locator('[aria-label="Matching source components"] button').filter({ hasText: new RegExp(` ${besideWall.firstStud}$`) }).first();
      await pill.click();
      await page.waitForTimeout(400);
      const footer = page.locator('section[aria-label="Generated wall framing 3D model"] footer');
      inspector = { stud: besideWall.firstStud, wall: besideWall.id, text: flat(await footer.innerText()).slice(0, 1600) };
      await footer.evaluate((e) => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
      await shot("03-part-beside-the-door.png", `Stud ${besideWall.firstStud} picked by its tag: the part inspector says it is framing for the wall part beside the roller door, not framed through`);
    }

    const sent = run.framing.flatMap((f) => f.walls.flatMap((w) => w.openings.map((o) => ({ wall: w.label, ...o, heightM: f.heightM, tooTall: o.headM + o.lintelM > f.heightM + 1e-9 }))));
    const named = notes.filter((n) => /^Opening "30-3\droller door"/.test(n) && /not framed through/.test(n));
    const state = { status, buttonAfterTrace, toggled, summary, notes, errorLine, requests: run.framing.map((f) => ({ status: f.status, heightM: f.heightM, walls: f.walls.length, error: f.error })),
      tooTallSent: sent.filter((o) => o.tooTall), inspector };
    if (red) { check("observed", state); await context.close(); continue; }

    // No HTTP 422, no console error, and nothing too tall ever sent.
    assert.deepEqual(run.httpErrors, [], "no HTTP error: " + JSON.stringify(run.httpErrors));
    assert.deepEqual(run.consoleErrors, [], "no console error");
    assert.ok(run.framing.length >= 1 && run.framing.every((f) => f.status === 200), "every framing request answered 200: " + JSON.stringify(state.requests));
    assert.deepEqual(state.tooTallSent, [], "no opening whose head plus lintel stands over the studs was sent");
    assert.ok(run.framing.every((f) => f.heightM === 2.565), "the studs stay 2565 mm: the wall is not raised");
    check("no-422-no-console-error", { requests: state.requests, httpErrors: run.httpErrors.length, consoleErrors: run.consoleErrors.length, openingsSent: sent.length, tallestReach: Math.max(...sent.map((o) => o.headM + o.lintelM)) });

    // Framed, and the two door walls framed either side of their doors.
    assert.match(buttonAfterTrace, /^Framing . \d+ parts$/);
    const plain = (label) => label.replace(/\d+/, "N").replace(/[^ -~]/g, ".");       // the app's middle dot as "."
    assert.deepEqual(toggled && [plain(toggled.hidden), plain(toggled.shown), toggled.pressed], ["Show framing . N parts", "Framing . N parts", "true"]);
    const parts = run.framing.flatMap((f) => f.walls.filter((w) => / beside "30-3\droller door"( and "30-3\droller door")?, not framed through$/.test(w.label)));
    assert.ok(parts.length >= 3, "the walls of the two doors were sent in parts beside them: " + JSON.stringify(parts.map((p) => p.label)));
    check("framed-either-side", { button: buttonAfterTrace, toggled, partsSent: parts.map((p) => ({ id: p.id, label: p.label, lengthM: p.lengthM })) });

    // The panel names each door.
    assert.match(summary, /^Framing notes \(\d+\)/);
    assert.equal(named.length, 2, "both roller doors are named: " + JSON.stringify(notes));
    for (const note of named) {
      assert.match(note, /^Opening "30-3\droller door" \([\w-]+, [\d.]+ m wide\) in Wall run \d+ was not framed through: its head is 2600 mm and the 290 mm lintel a [\d.]+ m opening takes would reach 2890 mm, above the 2565 mm studs of the 2700 mm wall\./);
      const sides = /The wall is framed either side of it \((\d+) parts on one side and (\d+) on the other\); the wall height and the roof stay as traced\./.exec(note);
      assert.ok(sides && Number(sides[1]) > 0 && Number(sides[2]) > 0, note);
    }
    assert.equal(errorLine, null, "no framing error line");
    check("panel-names-the-doors", { summary, named });

    // The part inspector names the door beside the picked stud.
    assert.ok(inspector, "a stud beside a door was picked");
    assert.match(inspector.text, /Generated framing for Wall run \d+, part 1 of \d+ . [\d.]+ m . beside "30-3\droller door", not framed through/);
    check("part-inspector-names-the-door", inspector);
    await context.close();
  }
} finally {
  await browser.close();
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, red ? "framing-tall-openings-red.json" : "framing-tall-openings.json"), JSON.stringify(evidence, null, 2).replace(/[^ -~\n]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
}
console.log(`Framing tall openings ${red ? "observed (red mode)" : "passed"} at ${RUNS.map((r) => r.name).join(" and ")}.`);
