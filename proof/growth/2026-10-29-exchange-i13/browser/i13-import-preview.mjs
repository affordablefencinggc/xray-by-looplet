// I-13: an invalid or cancelled import leaves the current design unchanged, and an import is previewed before it is committed.
// At 1280x800 and 834x1112, with real pointer and keyboard events, in Design > Architectural workspace with the demonstration design:
//   1. Export DXF (a real click) to have an unchanged X-Ray DXF to import back.
//   2. Import the synthetic external DXF: the confirmation shows the drawn preview, what it holds, its extent, what was skipped and what it
//      replaces; Cancel change: the saved design is byte-identical.
//   3. Import a DXF with no units: refused in words, no confirmation, the saved design byte-identical.
//   4. Import the synthetic DXF again and press Escape: the dialog closes, the saved design byte-identical.
//   5. Import the exported X-Ray DXF: previewed as the design it restores; Cancel change: byte-identical.
//   6. Import the synthetic DXF and Confirm design change: the design now holds exactly what the preview said.
// Expectations come from the fixture text and from the design record the app saved, not from the app's preview code.
//   node i13-import-preview.mjs [--base=...] [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, conclude, eachViewport, finish, makeEvidence, openDesignWithDemonstration, repoRootOf, shotWriter, startApp, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `i13-import-preview-red${tag ? "-" + tag : ""}.json` : "i13-import-preview.json");
const FIXTURE = "proof/growth/2026-10-29-exchange-i13/fixtures/synthetic-shed-outline.dxf", NO_UNITS = "proof/growth/2026-10-29-exchange-i13/fixtures/synthetic-no-units.dxf";
const evidence = makeEvidence({ schema: "xray.i13.import-preview/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/architect/importPreview.ts", "src/studio/architect/ImportPreviewFigure.tsx", "src/studio/architect/importPreview.css", "src/studio/architect/useDesignConfirmation.tsx", "src/studio/architect/ArchitectCadExchange.tsx", "src/studio/architect/exchange.ts"],
  fixtures: { external: FIXTURE, noUnits: NO_UNITS } });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

// What the fixture holds, read from its own group codes (not by the app).
const fixtureText = readFileSync(join(repoRoot, FIXTURE), "utf8");
const pairs = fixtureText.split("\n").reduce((acc, line, i, all) => (i % 2 === 0 ? [...acc, [line.trim(), (all[i + 1] ?? "").trim()]] : acc), []);
const types = pairs.filter(([c]) => c === "0").map(([, v]) => v).filter((v) => !["SECTION", "ENDSEC", "EOF"].includes(v));
const count = (t) => types.filter((x) => x === t).length;
const lineXs = [], lineYs = [];
pairs.forEach(([c, v], i) => { if (["10", "11"].includes(c)) lineXs.push(Number(v)); if (["20", "21"].includes(c)) lineYs.push(Number(v)); void i; });
const EXPECT = { lines: count("LINE"), circles: count("CIRCLE"), arcs: count("ARC"), skipped: [...new Set(types.filter((t) => !["LINE", "CIRCLE", "ARC", "LWPOLYLINE", "POLYLINE"].includes(t)))].sort(),
  width: Math.max(...lineXs) - Math.min(...lineXs), height: Math.max(...lineYs) - Math.min(...lineYs) };

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.expectedFromFixture = EXPECT;
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const stored = () => page.evaluate(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return k ? localStorage.getItem(k) : null; });
    const footer = page.locator("footer.arch-exchange");
    const dialog = page.locator("dialog[open]").filter({ has: page.locator(".arch-confirmation") });
    const chooseFile = async (name, buffer) => {
      await footer.scrollIntoViewIfNeeded();
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), footer.locator("label.arch-file-button").click()]);
      await chooser.setFiles({ name, mimeType: "application/dxf", buffer });
    };
    const previewShown = () => dialog.locator("figure.import-preview").evaluate((f) => ({
      kind: f.getAttribute("data-import-preview"),
      holds: Object.fromEntries([...f.querySelectorAll("li[data-holds]")].map((li) => [li.dataset.holds, Number(li.dataset.count)])),
      holdsText: [...f.querySelectorAll("li[data-holds]")].map((li) => li.textContent),
      skipped: [...f.querySelectorAll("ul[data-import-skipped] li")].map((li) => li.textContent),
      kindText: f.querySelector("[data-import-kind]")?.textContent ?? "",
      replaces: f.querySelector(".import-preview-replaces")?.textContent ?? "",
      drawn: f.querySelectorAll("svg line, svg circle, svg path").length,
    }));

    // 0. The demonstration design, and an unchanged X-Ray DXF of it from the real Export DXF button.
    await openDesignWithDemonstration(page);
    const s0 = await stored(), p0 = JSON.parse(s0);
    step("the-demonstration-design-is-saved", `${p0.walls.length} walls, ${p0.openings.length} openings`, p0.walls.length === 5);
    await footer.scrollIntoViewIfNeeded();
    const [download] = await Promise.all([page.waitForEvent("download"), footer.getByRole("button", { name: "Export DXF", exact: true }).click()]);
    const own = readFileSync(await download.path());
    step("an-x-ray-dxf-was-exported", `${own.length} bytes`, own.length > 1000);
    const replaces = `It replaces the current design (${p0.walls.length} walls, ${p0.openings.length} openings, ${p0.slabs.length} slab, ${p0.roofs.length} roof). Undo remains available.`;

    // 1. External DXF: previewed, then Cancel change.
    await chooseFile("synthetic-shed-outline.dxf", Buffer.from(fixtureText));
    await dialog.waitFor({ timeout: 20000 });
    const pv = await previewShown();
    const skippedTypes = pv.skipped.map((s) => s.split(" ")[0]).filter((t) => /^[A-Z]+$/.test(t)).sort();
    step("the-external-dxf-is-previewed-before-anything-changes", JSON.stringify(pv) + " expected " + JSON.stringify(EXPECT),
      pv.kind === "reference" && pv.holds.lines === EXPECT.lines && pv.holds.circles === EXPECT.circles && pv.holds.arcs === EXPECT.arcs
      && pv.kindText.includes(`Extent ${EXPECT.width.toLocaleString("en-AU")} x ${EXPECT.height.toLocaleString("en-AU")} mm.`) && JSON.stringify(skippedTypes) === JSON.stringify(EXPECT.skipped)
      && pv.replaces === replaces && pv.drawn === EXPECT.lines + EXPECT.circles + EXPECT.arcs);
    // The person sees the two choices without scrolling the dialog: both buttons lie inside the viewport as it opens.
    const buttonsInView = await dialog.evaluate((d) => [...d.querySelectorAll(".arch-confirmation .arch-button-row button")].map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent, top: Math.round(r.top), bottom: Math.round(r.bottom) }; }));
    step("both-choices-are-in-view-with-the-preview", JSON.stringify(buttonsInView) + " viewport height " + vp.height, buttonsInView.length === 2 && buttonsInView.every((b) => b.top >= 0 && b.bottom <= vp.height));
    step("the-counts-read-as-words", JSON.stringify(pv.holdsText), JSON.stringify(pv.holdsText) === JSON.stringify([`${EXPECT.lines} lines`, `${EXPECT.circles} circle`, `${EXPECT.arcs} arc`]));
    step("nothing-is-saved-while-the-preview-is-open", "stored record unchanged: " + ((await stored()) === s0), (await stored()) === s0);
    await shot(page, vp.name, "01-external-dxf-preview.png", "the confirmation with the drawn preview of the external DXF");
    await dialog.getByRole("button", { name: "Cancel change", exact: true }).click();
    await page.waitForTimeout(800);
    step("cancel-leaves-the-design-byte-identical", `dialog open: ${await dialog.count()}; stored unchanged: ${(await stored()) === s0}`, (await dialog.count()) === 0 && (await stored()) === s0);
    await shot(page, vp.name, "02-after-cancel.png", "after Cancel change: the demonstration design as it was");

    // 2. A DXF without units: refused in words, no confirmation, nothing saved.
    await chooseFile("synthetic-no-units.dxf", readFileSync(join(repoRoot, NO_UNITS)));
    const alert = page.locator(".arch-error[role=alert]");
    await alert.waitFor({ timeout: 20000 });
    const refusal = clean(await alert.innerText());
    step("an-invalid-dxf-is-refused-in-words-and-nothing-changes", `${refusal}; dialog open: ${await dialog.count()}; stored unchanged: ${(await stored()) === s0}`,
      /DXF must declare millimetres, centimetres, metres, inches or feet/.test(refusal) && (await dialog.count()) === 0 && (await stored()) === s0);
    await alert.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "03-invalid-dxf-refused.png", "a DXF without units is refused in words");
    await alert.getByRole("button", { name: "Dismiss drafting error" }).click();

    // 3. Escape closes the preview and changes nothing.
    await chooseFile("synthetic-shed-outline.dxf", Buffer.from(fixtureText));
    await dialog.waitFor({ timeout: 20000 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    step("escape-leaves-the-design-byte-identical", `dialog open: ${await dialog.count()}; stored unchanged: ${(await stored()) === s0}`, (await dialog.count()) === 0 && (await stored()) === s0);

    // 4. The exported X-Ray DXF: previewed as the design it restores.
    await chooseFile("architect-design.dxf", own);
    await dialog.waitFor({ timeout: 20000 });
    const pd = await previewShown();
    step("an-x-ray-dxf-is-previewed-as-the-design-it-restores", JSON.stringify(pd),
      pd.kind === "design" && pd.holds.walls === p0.walls.length && pd.holds["doors and windows"] === p0.openings.length && pd.holds.slabs === p0.slabs.length && pd.holds.roofs === p0.roofs.length
      && pd.holds["room tags"] === p0.roomTags.length && pd.skipped.length === 0 && pd.drawn > 0);
    await shot(page, vp.name, "04-x-ray-dxf-preview.png", "the confirmation for an unchanged X-Ray DXF: the design it restores");
    await dialog.getByRole("button", { name: "Cancel change", exact: true }).click();
    await page.waitForTimeout(800);
    step("cancel-again-leaves-the-design-byte-identical", `stored unchanged: ${(await stored()) === s0}`, (await stored()) === s0);

    // 5. Confirm: the design holds exactly what the preview said.
    await chooseFile("synthetic-shed-outline.dxf", Buffer.from(fixtureText));
    await dialog.waitFor({ timeout: 20000 });
    await dialog.getByRole("button", { name: "Confirm design change", exact: true }).click();
    await page.waitForTimeout(1500);
    const p1 = JSON.parse(await stored());
    step("confirm-imports-exactly-what-the-preview-said", JSON.stringify({ name: p1.name, walls: p1.walls.length, lines: p1.lines.length, circles: p1.circles.length, arcs: p1.arcs.length }),
      p1.name === "Imported DXF reference geometry" && p1.walls.length === 0 && p1.lines.length === EXPECT.lines && p1.circles.length === EXPECT.circles && p1.arcs.length === EXPECT.arcs);
    // The CAD footer is usable again after the import: not stuck on "Converting CAD..." with the exports disabled.
    await footer.scrollIntoViewIfNeeded();
    const busy = await footer.getByText("Converting CAD", { exact: false }).count(), exportEnabled = await footer.getByRole("button", { name: "Export DXF", exact: true }).isEnabled();
    step("the-cad-footer-is-usable-after-the-import", `busy notices: ${busy}; Export DXF enabled: ${exportEnabled}`, busy === 0 && exportEnabled);
    await shot(page, vp.name, "05-after-confirm.png", "after Confirm design change: the imported reference geometry, the CAD footer ready again");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "I-13", red, failure, evidence });
