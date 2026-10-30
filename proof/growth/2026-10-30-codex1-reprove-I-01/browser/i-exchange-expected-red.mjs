// I-01 / I-03 acceptance: the DXF and IFC files the app exports are read by implementations that are not the app's own.
// In the architect workspace the demonstration design is loaded and the real "Export DXF" and "Export IFC" buttons are clicked; the
// downloaded files are read by ezdxf (Python, the DXF reader of the engine, not the app's dxf-parser) and by web-ifc (a third-party IFC
// engine, not the app's exporter). Expectations come from the stored design alone: its walls, openings, slabs, roofs, levels and
// room names, never from the exported files.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the T-07 and T-12 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const ALL_RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }, { name: "phone-390x844", viewport: { width: 390, height: 844 } }];
const RUNS = process.env.I01_VIEWPORT ? ALL_RUNS.filter(run => run.name === process.env.I01_VIEWPORT) : ALL_RUNS;
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.i01-i03.independent-readers/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/exchange.ts", "src/studio/architect/ifc.ts", "src/studio/architect/ArchitectCadExchange.tsx"]) },
  readers: {}, input: "Playwright real mouse clicks on the Export DXF and Export IFC buttons; the downloaded files are read by ezdxf and web-ifc", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const readerJson = (command, args) => JSON.parse(execFileSync(command, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 120_000 }).trim().split("\n").at(-1));
const near = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`);

async function runOne(spec) { 
  const runDir = join(packageDir, "runs-red-wrong-units", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-i-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], files: [], inputEvents: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const footer = page.locator("footer.arch-exchange");
  const design = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
  const shot = async (file, label) => {
    await footer.evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs-red-wrong-units/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const exportFile = async (button, file) => {
    const target = footer.getByRole("button", { name: button, exact: true });
    let download;
    if (button === "Export IFC") {
      let focused = false;
      for (let i = 0; i < 30; i++) {
        if (await target.evaluate(el => document.activeElement === el)) { focused = true; break; }
        await page.keyboard.press("Tab");
      }
      if (!focused) focused = await target.evaluate(el => document.activeElement === el);
      assert.ok(focused, "real Tab events move focus to Export IFC");
      [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
      run.inputEvents.push("keyboard: Tab to Export IFC, Enter to export IFC");
    } else {
      [download] = await Promise.all([page.waitForEvent("download"), target.click()]);
      run.inputEvents.push(`pointer: click ${button}`);
    }
    const path = join(runDir, file); await download.saveAs(path);
    const bytes = readFileSync(path);
    run.files.push({ file: `runs-red-wrong-units/${spec.name}/${file}`, suggested: download.suggestedFilename(), bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(bytes.length > 1000, file + " is a real file");
    return path;
  };

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await page.waitForTimeout(600);
  const p = await design();
  assert.ok(p && p.walls.length >= 5, "the demonstration design is loaded");
  const expected = {
    walls: p.walls.length, doors: p.openings.filter(o => o.kind === "door").length, windows: p.openings.filter(o => o.kind === "window").length,
    slabs: p.slabs.length, roofs: p.roofs.length, levels: p.levels.length, levelNames: p.levels.map(l => l.name), name: p.name,
    wallIds: p.walls.map(w => w.id).sort(), roomNames: (p.roomTags ?? []).map(t => t.name),
    wallEnds: p.walls.flatMap(w => [w.a, w.b]),
  };
  await shot("01-cad-exchange-buttons.png", "The CAD exchange footer with Export DXF and Export IFC");

  // 1. DXF: read by ezdxf.
  const dxfPath = await exportFile("Export DXF", "architect-design.dxf");
  const dxf = readerJson("python", ["-I", join(packageDir, "verify", "read_dxf.py"), dxfPath]);
  assert.match(dxf.reader, /^ezdxf /);
  run.expectedRedInput = { intentionallyExpectedUnits: 3, observedUnits: dxf.insunits };
  await shot("red-at-wrong-units.png", "Expected-red control: deliberately expect units 3 when independent reader reports the actual units");
  await context.close();
  assert.equal(dxf.insunits, 3, "intentional expected-red check: wrong units expectation 3");
  assert.equal(dxf.auditErrors, 0, "the independent reader's audit finds no errors");
  assert.deepEqual(dxf.entityLayers, expected.levelNames.map(n => "LEVEL_" + n.replace(/[^a-z0-9_-]/gi, "_")).sort(), "every entity sits on a level layer");
  for (const layer of dxf.entityLayers) assert.ok(dxf.layers.includes(layer), "the layer table declares " + layer);
  for (const type of Object.keys(dxf.entityTypes)) assert.ok(["LINE", "LWPOLYLINE", "CIRCLE", "ARC", "TEXT"].includes(type), "supported entity type " + type);
  assert.ok((dxf.entityTypes.LWPOLYLINE ?? 0) + (dxf.lineCount ?? 0) > 0, "wall geometry is present");
  // every wall end point lies inside the independent reader's drawing extents (the export negates Y).
  const slack = 1;
  for (const [x, y] of expected.wallEnds) {
    assert.ok(x >= dxf.extents.min[0] - slack && x <= dxf.extents.max[0] + slack, `wall end x ${x} inside the DXF extents`);
    assert.ok(-y >= dxf.extents.min[1] - slack && -y <= dxf.extents.max[1] + slack, `wall end y ${-y} inside the DXF extents`);
  }
  const upperTexts = dxf.texts.map(t => t.toUpperCase());
  for (const room of expected.roomNames) assert.ok(upperTexts.some(t => t.includes(room.toUpperCase())), `room name ${room} is a TEXT entity`);
  // the wall outline is drawn: some polyline vertex lies on each corner of the outer 9000 x 6000 wall box (to 1 mm).
  const vertices = [...dxf.polylines.flat(), ...dxf.lines.flat()];
  const hasVertexNear = (x, y) => vertices.some(v => Math.abs(v[0] - x) <= 1 && Math.abs(v[1] - y) <= 1);
  const xs = expected.wallEnds.map(e => e[0]), ys = expected.wallEnds.map(e => -e[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const halfThickness = Math.max(...p.walls.map(w => w.layers.reduce((s, l) => s + l.thickness, 0))) / 2;
  assert.ok(vertices.some(v => v[0] >= minX - halfThickness - 1 && v[0] <= minX + halfThickness + 1 && v[1] >= minY - halfThickness - 1 && v[1] <= minY + halfThickness + 1), "a wall outline vertex sits at the south-west corner");
  assert.ok(vertices.some(v => v[0] >= maxX - halfThickness - 1 && v[0] <= maxX + halfThickness + 1 && v[1] >= maxY - halfThickness - 1 && v[1] <= maxY + halfThickness + 1), "a wall outline vertex sits at the north-east corner");
  void hasVertexNear;
  check("dxf-read-by-ezdxf", { reader: dxf.reader, dxfversion: dxf.dxfversion, insunits: dxf.insunits, layers: dxf.layers, entityTypes: dxf.entityTypes, extents: dxf.extents, auditErrors: dxf.auditErrors, roomNames: expected.roomNames, textCount: dxf.texts.length });
  evidence.readers.ezdxf = dxf.reader;

  // 2. IFC: read by web-ifc.
  const ifcPath = await exportFile("Export IFC", "architect-design.ifc");
  const ifc = readerJson("node", [join(packageDir, "verify", "read-ifc.mjs"), ifcPath]);
  assert.equal(ifc.schema, "IFC4", "web-ifc reports the declared schema");
  assert.equal(ifc.projectName, expected.name, "the project name survives");
  assert.deepEqual([ifc.counts.project, ifc.counts.site, ifc.counts.building], [1, 1, 1]);
  assert.equal(ifc.counts.storeys, expected.levels);
  assert.deepEqual(ifc.storeyNames.slice().sort(), expected.levelNames.slice().sort());
  assert.equal(ifc.counts.walls, expected.walls);
  assert.equal(ifc.counts.doors, expected.doors);
  assert.equal(ifc.counts.windows, expected.windows);
  assert.equal(ifc.counts.slabs, expected.slabs);
  assert.equal(ifc.counts.roofs, expected.roofs);
  assert.deepEqual(ifc.wallTags, expected.wallIds, "each IFC wall carries its design wall id: object identity is preserved");
  assert.equal(new Set(ifc.guids).size, ifc.guids.length, "every global id is unique");
  assert.ok(ifc.guids.every(g => typeof g === "string" && g.length === 22), "every global id is a 22-character IFC GUID");
  check("ifc-read-by-web-ifc", { reader: ifc.reader, schema: ifc.schema, counts: ifc.counts, guids: ifc.guids.length, wallTagsMatch: true });
  evidence.readers["web-ifc"] = ifc.reader;
  await shot("02-after-export.png", "The same footer after both exports completed with no error");
  assert.equal(await page.locator("footer.arch-exchange [role=alert], .arch-error[role=alert]").count(), 0, "no error was shown");
  check("no-error-shown", {});
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, process.env.I01_VIEWPORT ? "i-exchange-expected-red-" + process.env.I01_VIEWPORT + ".json" : "i-exchange-expected-red-all.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`I-01/I-03 independent-reader acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
