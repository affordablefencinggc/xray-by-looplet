// C-02 spline import, browser journey. Two scenarios, each in its own browser context from the loaded demonstration design, real clicks, typing, file downloads and file choices:
//   own      a spline drawn with the Spline tool (six control points typed exactly, tolerance 0.25) is exported as DXF and read by ezdxf (a reader that is not X-Ray's); the file is changed (a LINE added, so it is no longer
//            X-Ray's own drawing) and imported: the design holds one spline with the same control points and tolerance and none of the curve as pieces, the plan draws it, selecting it from the Design objects list
//            heads the inspector Spline; writing the drawing again gives a SPLINE that ezdxf reads with the same control points, knots and tolerance
//   foreign  a SPLINE that is not X-Ray's form (a cubic with uneven knots, written by the harness) is imported as straight pieces, no spline object, the import says so, and every piece end is within 1 mm of the curve
//            as ezdxf itself flattens it
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node spline-import.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node spline-import.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against its deliberate breaks (restored afterwards): each must fail a check
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, downloadOf, importDxf, marksOf, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["own", "foreign"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "spline-import.red.json" : "spline-import.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "dxfCurves.ts", A + "exchange.ts", A + "draftingCurves.ts", A + "DraftingEditor.tsx", A + "drawing.ts"];

/** One break per rule a scenario proves (each text must match exactly once; the file is put back afterwards): the scenario must then fail a check. */
const BREAKS = {
  own: [
    { file: A + "exchange.ts", from: "const own = readSplineObject(e, factor, splineTolerances[splineNumber++]);", to: "splineNumber++; const own = null as ReturnType<typeof readSplineObject>;", what: "a spline of X-Ray's own form is read as pieces (the old rule)" },
    { file: A + "dxfCurves.ts", from: "tolerance: importedTolerance(fileTolerance, factor) }", to: "tolerance: importedTolerance(undefined, factor) }", what: "the tolerance is not read from the file" },
  ],
  foreign: [
    { file: A + "dxfCurves.ts", from: "knots.some((k, i) => Math.abs((k - first) / span - own[i]! / ownSpan) > 1e-9)", to: "false", what: "uneven knots are accepted as X-Ray's form" },
  ],
};

const evidence = makeEvidence({ schema: "xray.c02-spline-import.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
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
const drafting = (page) => page.getByTestId("drafting-inspector");
const CLICKED = [[500, -700], [1500, -1300], [2800, -300], [4200, -1250], [5600, -350], [7000, -1100]];
const CPS = [[12000, 2500], [13000, 1700], [14300, 2900], [15700, 1800], [17100, 2800], [18500, 2000]]; // the design's y runs south; the file's north
const ezdxf = (path) => JSON.parse(spawnSync("python", ["-I", join(packageDir, "readers", "ezdxf-spline.py"), path], { encoding: "utf8" }).stdout || "null");
const toSegment = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy, t = len2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / len2)) : 0; return Math.hypot(q[0] - (a[0] + t * dx), q[1] - (a[1] + t * dy)); };
const nearestOn = (poly, q) => { let best = Infinity; for (let i = 1; i < poly.length; i++) best = Math.min(best, toSegment(q, poly[i - 1], poly[i])); return best; };
const asDxf = (entities) => ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES", ...entities, "0", "ENDSEC", "0", "EOF", ""].join("\n");
/** A SPLINE the way a CAD application might write one: a cubic, six control points, uneven knots (so it is not X-Ray's own form). */
const FOREIGN_POINTS = [[12000, -2500], [13000, -1700], [14300, -2900], [15700, -1800], [17100, -2800], [18500, -2000]], FOREIGN_KNOTS = [0, 0, 0, 0, 1, 4, 9, 9, 9, 9];
const foreignSpline = () => ["0", "SPLINE", "100", "AcDbEntity", "8", "0", "100", "AcDbSpline", "70", "8", "71", "3", "72", String(FOREIGN_KNOTS.length), "73", String(FOREIGN_POINTS.length), "74", "0", ...FOREIGN_KNOTS.flatMap((k) => ["40", String(k)]), ...FOREIGN_POINTS.flatMap(([x, y]) => ["10", String(x), "20", String(y), "30", "0"])].join("\n");

function tools(page) {
  const t = {
    async start() { await openDesignWorkspace(page); },
    async stored() { return storedProject(page); },
    async draw(points) { await chooseTool(page, "Spline"); for (const pt of points) await clickPlan(page, pt); await page.keyboard.press("Enter"); await page.waitForTimeout(600); },
    async setPoint(label, x, y) {
      for (const [axis, value] of [["X", x], ["Y", y]]) { const f = drafting(page).getByLabel(`${label} ${axis} mm`, { exact: true }); await typeInto(page, f, String(value)); await page.keyboard.press("Tab"); await page.waitForTimeout(450); }
    },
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
    await t.draw(CLICKED);
    for (const [i, [x, y]] of CPS.entries()) await t.setPoint(`Control point ${i + 1}`, x, y);
    await typeInto(page, drafting(page).getByLabel(/^Tolerance mm/), "0.25"); await press(page, drafting(page).getByRole("button", { name: "Set tolerance", exact: true }));
    const design = await t.stored(), made = design.splines?.[0];
    check("set up with real clicks and typing: one spline of six control points, exactly the typed ones, tolerance 0.25", design.splines?.length === 1 && made.controlPoints.length === 6 && made.controlPoints.every((c, i) => near(c, CPS[i])) && made.tolerance === 0.25, made && { points: made.controlPoints.length, tolerance: made.tolerance });
    const file = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-spline.dxf", readFileSync(file.path), "the DXF of the demonstration design with one spline");
    const first = ezdxf(file.path), s1 = first?.splines?.[0];
    check("ezdxf reads the export without an audit error: one SPLINE, degree 3, the six control points (y north) and tolerance 0.25", first?.auditErrors === 0 && first.splines.length === 1 && s1.degree === 3 && s1.controlPoints.every((c, i) => near(c, [CPS[i][0], -CPS[i][1]])) && s1.fitTolerance === 0.25, first && { audit: first.auditErrors, n: first.splines.length, tolerance: s1?.fitTolerance });
    // The drawing is changed elsewhere: a line is added, so it is no longer X-Ray's own drawing.
    const edited = file.text.replace("2\nENTITIES\n", "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n");
    check("a line is added to the file's ENTITIES section", edited !== file.text);
    await importDxf(page, { name: "architect-design-spline-edited.dxf", mimeType: "application/dxf", buffer: Buffer.from(edited) });
    const q = await t.stored();
    check("the changed drawing is read as geometry, not as X-Ray's own: nothing of the design's walls or rooms is restored", (q.walls ?? []).length === 0 && /Imported DXF/.test(q.name ?? ""), { walls: q.walls?.length, name: q.name });
    check("it holds one spline with the same six control points and tolerance 0.25", q.splines?.length === 1 && q.splines[0].controlPoints.every((c, i) => near(c, CPS[i], 1e-6)) && q.splines[0].tolerance === 0.25, q.splines && { n: q.splines.length, points: q.splines[0]?.controlPoints, tolerance: q.splines[0]?.tolerance });
    const pieces = q.lines.filter((l) => l.a[0] >= 11000 && l.b[0] >= 11000);
    check("none of the curve is left as pieces: no line lies in the spline's place, and the line added in CAD is there (the design's own outlines come in as reference lines as before)", pieces.length === 0 && q.lines.some((l) => near(l.a, [100, -100]) && near(l.b, [200, -100])), { pieces: pieces.length, lines: q.lines.length });
    const id = q.splines?.[0]?.id;
    check("the import says X-Ray's own splines were read with their control points", /Splines in X-Ray's own form.*read as splines with their control points/.test(await t.notice()), (await t.notice()).slice(0, 200));
    await t.fit();
    check("the plan draws the spline", id && (await marksOf(page, id)) > 8, id && (await marksOf(page, id)));
    await t.pick(id);
    const heading = flat(await inspector(page).locator("header h2").innerText());
    check("selecting it from the Design objects list heads the inspector Spline, as a spline drawn by hand is", heading === "Spline" && (await selectionText(page)) === "Selected: 1 spline", { heading, selection: await selectionText(page) });
    await inspector(page).locator("header").evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "01-spline-survives-change.png", "the changed drawing imported: the spline is one spline object (inspector headed Spline, its control points under it), not pieces");
    // Written again: ezdxf reads the same spline.
    const again = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-spline-rewritten.dxf", readFileSync(again.path), "the DXF written again from the imported drawing");
    const second = ezdxf(again.path), s2 = second?.splines?.[0];
    check("written again, ezdxf reads one SPLINE with the same control points, knots and tolerance as the first export", second?.auditErrors === 0 && second.splines.length === 1 && s2.controlPoints.every((c, i) => near(c, s1.controlPoints[i], 1e-6)) && JSON.stringify(s2.knots) === JSON.stringify(s1.knots) && s2.fitTolerance === 0.25, second && { audit: second.auditErrors, n: second.splines.length });
  },

  async foreign({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    const text = asDxf([foreignSpline(), ["0", "LINE", "8", "0", "10", "0", "20", "0", "11", "1000", "21", "0"].join("\n")]);
    keepFile("foreign-uneven-knots.dxf", Buffer.from(text), "a SPLINE with uneven knots (not X-Ray's form) and one LINE, as the harness writes them");
    const reader = ezdxf(join(packageDir, "runs" + (red ? "-red" : ""), vp.name, "foreign-uneven-knots.dxf")), curve = reader?.splines?.[0]?.flattened?.map(([x, y]) => [x, -y]);
    check("ezdxf reads the foreign file: one cubic SPLINE with the uneven knots, and flattens it", reader?.auditErrors === 0 && reader.splines.length === 1 && JSON.stringify(reader.splines[0].knots) === JSON.stringify(FOREIGN_KNOTS.map(Number)) && curve.length > 20, reader && { audit: reader.auditErrors, knots: reader.splines[0]?.knots, flattened: curve?.length });
    await importDxf(page, { name: "foreign-uneven-knots.dxf", mimeType: "application/dxf", buffer: Buffer.from(text) });
    const q = await t.stored();
    check("a spline of another form is not made a spline object", (q.splines ?? []).length === 0, q.splines?.length);
    const mine = q.lines.filter((l) => l.a[0] >= 11000 && l.b[0] >= 11000);
    check("it is read as straight pieces, end to end", mine.length > 8 && mine.every((l, i) => i === 0 || near(l.a, mine[i - 1].b, 1e-6)), mine.length);
    const worst = Math.max(...mine.flatMap((l) => [nearestOn(curve, l.a), nearestOn(curve, l.b)]));
    check("every end of every piece is within 1 mm of the curve as ezdxf flattens it (the flattening is itself within 0.05 mm)", worst <= 1.06, { worstMm: Math.round(worst * 1e4) / 1e4, pieces: mine.length });
    check("and the import says so", /Splines were read as straight segments within 1 mm of the curve/.test(await t.notice()), (await t.notice()).slice(0, 200));
    await t.fit();
    await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-foreign-spline-pieces.png", "a spline with uneven knots imported as straight pieces on the plan (the notice that says so is checked as text), no spline object");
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
