// C-01 polyline mark, browser journey. Two scenarios, each in its own browser context from the loaded demonstration design, real clicks, typing, file downloads and file choices:
//   own      two polylines drawn with the Polyline tool (one open, one closed) are exported as DXF and read by ezdxf (a reader that is not X-Ray's): each is an LWPOLYLINE with its exact vertices carrying the mark
//            (extended data of the application XRAY, the string "polyline"), the application is registered, 0 audit errors, and the design's own wall outlines are LWPOLYLINEs without the mark; the file is changed (a LINE
//            added, so it is no longer X-Ray's own drawing) and imported: the design holds the two polylines with the same points and closed flags and none of their segments as lines, the plan draws them, selecting one from the
//            Design objects list heads the inspector Polyline; the drawing written again is read by ezdxf with the same two marked polylines
//   foreign  a file the harness writes with LWPOLYLINEs that carry no mark (a closed rectangle like a wall's outline and an open polyline) is imported: no polyline object, every segment a line, exact; ezdxf reads the same
//            file and sees no extended data on them
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node polyline-mark.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node polyline-mark.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against its deliberate breaks (restored afterwards): each must fail a check
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, downloadOf, importDxf, marksOf, plan, press, selectionText, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["own", "foreign"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "polyline-mark.red.json" : "polyline-mark.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "dxfCurves.ts", A + "exchange.ts", A + "draftingCurves.ts", A + "DraftingEditor.tsx", A + "drawing.ts"];

/** One break per rule a scenario proves (each text must match exactly once; the file is put back afterwards): the scenario must then fail a check. */
const BREAKS = {
  own: [
    { file: A + "exchange.ts", from: 'const ownPolyline = e.type === "LWPOLYLINE" ? readPolylineObject(e, factor) : null;', to: "const ownPolyline = null as ReturnType<typeof readPolylineObject>;", what: "a marked polyline is read as lines (the old rule)" },
    { file: A + "dxfCurves.ts", from: "    put(1001, POLYLINE_APPLICATION, 1000, POLYLINE_MARK);\n", to: "", what: "the mark is not written" },
  ],
  foreign: [
    { file: A + "dxfCurves.ts", from: "if (x?.applicationName !== POLYLINE_APPLICATION || !x.customStrings?.includes(POLYLINE_MARK)) return null;", to: "", what: "an unmarked LWPOLYLINE is read as a polyline" },
  ],
};

const evidence = makeEvidence({ schema: "xray.c01-polyline-mark.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};

// ---- the page and the independent reader -------------------------------------------------------------------------------------------------------
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const near = (a, b, tol = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= tol);
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
// Points the plan can be clicked at (its default view is x -1500 to 10500): above the building, as the earlier curves journey draws them.
const OPEN_CLICKS = [[500, -700], [1500, -1300], [2800, -300]], CLOSED_CLICKS = [[5000, -1100], [8000, -1100], [8000, -400], [5000, -400]];
const ezdxf = (path) => JSON.parse(spawnSync("python", ["-I", join(packageDir, "readers", "ezdxf-polyline.py"), path], { encoding: "utf8" }).stdout || "null");
const asDxf = (entities) => ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1027", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...entities, "0", "ENDSEC", "0", "EOF", ""].join("\n");
/** An LWPOLYLINE the way a CAD application writes one, with no extended data. */
const lwpolyline = (points, closed) => ["0", "LWPOLYLINE", "100", "AcDbEntity", "8", "0", "100", "AcDbPolyline", "90", String(points.length), "70", closed ? "1" : "0", ...points.flatMap(([x, y]) => ["10", String(x), "20", String(y)])].join("\n");
const FOREIGN_CLOSED = [[12000, -1000], [15000, -1000], [15000, -3000], [12000, -3000]], FOREIGN_OPEN = [[12000, -4500], [14000, -5500], [16000, -4500]]; // the file's y north; the design's south

function tools(page) {
  const t = {
    async start() { await openDesignWorkspace(page); },
    async stored() { return storedProject(page); },
    async drawOpen(points) { await chooseTool(page, "Polyline"); for (const pt of points) await clickPlan(page, pt); await page.keyboard.press("Enter"); await page.waitForTimeout(600); },
    async drawClosed(points) { await chooseTool(page, "Polyline"); for (const pt of points) await clickPlan(page, pt); await press(page, page.getByRole("button", { name: /^Close polyline/ })); await page.waitForTimeout(600); },
    async pick(id) {
      const tree = inspector(page).locator("details.arch-design-tree");
      if (!(await tree.evaluate((el) => el.open))) { await tree.locator("summary").scrollIntoViewIfNeeded(); await tree.locator("summary").click(); await page.waitForTimeout(300); }
      await press(page, tree.locator(`button[data-id="${id}"]`)); await page.waitForTimeout(400);
    },
    async fit() { await chooseTool(page, "Fit"); await page.waitForTimeout(500); },
    async notice() { return flat(await page.locator(".arch-saved").first().innerText().catch(() => "")); },
  };
  return t;
}

// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async own({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    await t.drawOpen(OPEN_CLICKS);
    await t.drawClosed(CLOSED_CLICKS);
    const design = await t.stored(), open = design.polylines?.find((e) => !e.closed), closed = design.polylines?.find((e) => e.closed);
    check("set up with real clicks: one open polyline of three points and one closed polyline of four", design.polylines?.length === 2 && open?.points.length === 3 && closed?.points.length === 4, design.polylines?.map((e) => [e.closed, e.points.length]));
    const file = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-polylines.dxf", readFileSync(file.path), "the DXF of the demonstration design with one open and one closed polyline");
    const first = ezdxf(file.path), mine = first?.polylines?.filter((p) => p.xray.length) ?? [], others = first?.polylines?.filter((p) => !p.xray.length) ?? [];
    const asFile = (pts) => pts.map(([x, y]) => [x, -y]);
    check("ezdxf reads the export without an audit error and finds the application XRAY registered", first?.auditErrors === 0 && first.appidRegistered === true, first && { audit: first.auditErrors, appid: first.appidRegistered });
    check("exactly two LWPOLYLINEs carry the mark (extended data XRAY: polyline), with the exact vertices (y north) and closed flags of the two polylines", mine.length === 2 && mine.every((p) => p.xray.length === 1 && p.xray[0] === "polyline") && mine.some((p) => !p.closed && p.vertices.every((v, i) => near(v, asFile(open.points)[i]))) && mine.some((p) => p.closed && p.vertices.every((v, i) => near(v, asFile(closed.points)[i]))), mine.map((p) => [p.closed, p.vertices.length, p.xray]));
    check("the design's own outlines (walls and the like) are LWPOLYLINEs too and carry no mark", others.length >= 5 && others.every((p) => p.xray.length === 0), { unmarked: others.length });
    // The drawing is changed elsewhere: a line is added, so it is no longer X-Ray's own drawing.
    const edited = file.text.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
    check("a line is added to the file's ENTITIES section", edited !== file.text);
    await importDxf(page, { name: "architect-design-polylines-edited.dxf", mimeType: "application/dxf", buffer: Buffer.from(edited) });
    const q = await t.stored();
    check("the changed drawing is read as geometry, not as X-Ray's own: no walls are restored", (q.walls ?? []).length === 0 && /Imported DXF/.test(q.name ?? ""), { walls: q.walls?.length, name: q.name });
    const qo = q.polylines?.find((e) => !e.closed), qc = q.polylines?.find((e) => e.closed);
    check("it holds two polylines, with the same points and closed flags", q.polylines?.length === 2 && qo?.points.length === 3 && qc?.points.length === 4 && qo.points.every((p, i) => near(p, open.points[i])) && qc.points.every((p, i) => near(p, closed.points[i])), q.polylines?.map((e) => [e.closed, e.points]));
    const key = (a, b) => `${a[0] + 0},${a[1] + 0}`, have = new Set(q.lines.flatMap((l) => [key(l.a), key(l.b)]));
    check("none of their segments is a line (no line has an end at any of their vertices); the line added in CAD and the design's outlines are lines as before", [...open.points, ...closed.points].every((p) => !have.has(key(p))) && q.lines.some((l) => near(l.a, [100, -100]) && near(l.b, [200, -100])), { lines: q.lines.length });
    check("the import says X-Ray's marked polylines were read as polylines", /Polylines X-Ray marked as its own were read as polylines/.test(await t.notice()), (await t.notice()).slice(0, 200));
    await t.fit();
    check("the plan draws both polylines", (await marksOf(page, qo.id)) > 0 && (await marksOf(page, qc.id)) > 0, [await marksOf(page, qo.id), await marksOf(page, qc.id)]);
    await t.pick(qc.id);
    const heading = flat(await inspector(page).locator("header h2").innerText());
    check("selecting the closed one from the Design objects list heads the inspector Polyline", heading === "Polyline" && (await selectionText(page)) === "Selected: 1 polyline", { heading, selection: await selectionText(page) });
    await inspector(page).locator("header").evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "01-polylines-survive-change.png", "the changed drawing imported: the closed polyline is one polyline object (inspector headed Polyline, its points under it), not four lines");
    // Written again: ezdxf reads the same two marked polylines.
    const again = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-polylines-rewritten.dxf", readFileSync(again.path), "the DXF written again from the imported drawing");
    const second = ezdxf(again.path), mine2 = second?.polylines?.filter((p) => p.xray.length) ?? [];
    check("written again, ezdxf reads two marked polylines with the same vertices and closed flags as the first export", second?.auditErrors === 0 && mine2.length === 2 && mine2.every((p) => mine.some((m) => m.closed === p.closed && p.vertices.length === m.vertices.length && p.vertices.every((v, i) => near(v, m.vertices[i], 1e-6)))), second && { audit: second.auditErrors, marked: mine2.length });
  },

  async foreign({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    const text = asDxf([lwpolyline(FOREIGN_CLOSED, true), lwpolyline(FOREIGN_OPEN, false)]);
    keepFile("foreign-unmarked-polylines.dxf", Buffer.from(text), "two LWPOLYLINEs with no mark, as the harness writes them: a closed rectangle like a wall's outline and an open polyline");
    const reader = ezdxf(join(packageDir, "runs" + (red ? "-red" : ""), vp.name, "foreign-unmarked-polylines.dxf"));
    check("ezdxf reads the foreign file: two LWPOLYLINEs, one closed, with no extended data", reader?.auditErrors === 0 && reader.polylines.length === 2 && reader.polylines.filter((p) => p.closed).length === 1 && reader.polylines.every((p) => p.xray.length === 0), reader && { audit: reader.auditErrors, n: reader.polylines.length });
    await importDxf(page, { name: "foreign-unmarked-polylines.dxf", mimeType: "application/dxf", buffer: Buffer.from(text) });
    const q = await t.stored();
    check("no polyline object is made from an LWPOLYLINE without the mark", (q.polylines ?? []).length === 0, q.polylines?.length);
    const key = (a, b) => `${a[0] + 0},${a[1] + 0}>${b[0] + 0},${b[1] + 0}`, have = new Set(q.lines.flatMap((l) => [key(l.a, l.b), key(l.b, l.a)]));
    const design = (pts) => pts.map(([x, y]) => [x, -y]);
    const segs = (pts, closed) => (closed ? pts : pts.slice(1)).map((_, i) => [pts[closed ? i : i], pts[closed ? (i + 1) % pts.length : i + 1]]);
    const expected = [...segs(design(FOREIGN_CLOSED), true), ...segs(design(FOREIGN_OPEN), false)];
    check("each segment is a line, exact: the rectangle's four and the open polyline's two", q.lines.length === 6 && expected.every(([a, b]) => have.has(key(a, b))), { lines: q.lines.length });
    check("and the import does not say anything was read as a polyline", !/Polylines X-Ray marked/.test(await t.notice()), (await t.notice()).slice(0, 200));
    await t.fit();
    await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-foreign-polylines-as-lines.png", "two unmarked LWPOLYLINEs imported as separate lines on the plan: a rectangle and an open polyline");
  },
};

// ---- the run -----------------------------------------------------------------------------------------------------------------------------------
async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, text.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));

const cases = scenarios.flatMap((name) => (red ? BREAKS[name].map((b) => ({ name, b })) : [{ name, b: null }]));
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { name, b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/${name}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: name, ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await SCENARIOS[name]({ page, vp, check, keepFile: (file, bytes, what) => keep(vp, file, bytes, what) }); }
        catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
        await context.close();
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ name, b }) => evidence.checks.some((c) => c.run.includes(`/${name} (${b.what})`) && !c.ok))) throw new Error("a break was not caught by its scenario"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
