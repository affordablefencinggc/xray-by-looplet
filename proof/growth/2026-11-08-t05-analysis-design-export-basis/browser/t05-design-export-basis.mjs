// T-05 browser journey (2026-11-06): the Design quantities export (CSV and XLSX) says what each area rests on.
//
// Before: Design > Architectural workspace > Materials & cost > Export quantities CSV wrote a roof covering's SLOPED surface under the heading
// "Net area" beside the walls' net face areas, with nothing in the file saying the plan area is smaller and is not the quantity. After: two
// columns, "Area basis" and "Plan (projected) area (m2)", say it for every row.
//
// Every figure the checks expect is computed HERE from the STORED design (the corners and eaves of the roof, the slab outline, the pitches typed into
// the inspector) with plain arithmetic: plan area = (width + 2 x eaves) x (depth + 2 x eaves) for a rectangular hip roof, sloped = plan over the cosine of
// the pitch, never read from the app's own area code. The pitches are typed into the inspector's own fields, the second roof is drawn with the Roof
// tool and real pointer presses, and the files are the ones the Export buttons really download.
//
//   node t05-design-export-basis.mjs [http://127.0.0.1:8121/]               green run: every check must hold at both sizes
//   node t05-design-export-basis.mjs [url] --expect-red                      five deliberate breaks of the new code, one layer at a time; each must fail EXACTLY the checks of its kind
//   node t05-design-export-basis.mjs [url] --break=<id> [--only=desktop]     one break (development aid)
//   node t05-design-export-basis.mjs [url] --audit                           after the desktop journey, a look-only multi-view audit at phone and tablet width
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import * as XLSX from "xlsx";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const argv = process.argv;
const redAll = argv.includes("--expect-red");
const breakArg = (argv.find((a) => a.startsWith("--break=")) ?? "").slice(8);
const audit = argv.includes("--audit");
const AUDIT_INJECT = "C:/Users/danie/.claude/skills/multi-view-audit/inject.js";
const only = (argv.find((a) => a.startsWith("--only=")) ?? "").slice(7);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8121/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const BASIS = "src/studio/architect/designQuantityBasis.ts", TABLES = "src/studio/architect/designTables.ts";
const SOURCE_PATHS = [BASIS, TABLES, "src/studio/architect/designQuantityBasis.test.ts"];
const resultPath = join(import.meta.dirname, redAll ? "design-export-basis.red.json" : breakArg ? `design-export-basis.break-${breakArg}.json` : audit ? "design-export-basis.audit.json" : "design-export-basis.json");

// ---- the expected words (literal; the app's own wording is checked against these) --------------------------------------------------------------
const HEAD_OLD = ["Design material", "Net area (m2)", "Material volume (m3)", "Weight (kg)", "Order area (m2)", "Waste (%)", "Cost", "Rate reference", "Rate revision"];
const HEAD_NEW = ["Area basis", "Plan (projected) area (m2)"];
const SLOPED = (pitch) => `sloped roof surface at ${pitch} deg pitch (this is the quantity; the plan area is smaller and is not the quantity)`;
const FLAT = "roof surface at 0 deg pitch, flat, so equal to the plan area (this is the quantity)";
const WALL = "wall face, net of openings (a vertical surface)";
const SLAB = "plan area of a flat slab (the slab has no slope, so this is also its surface)";
const TRIM = "trim face area from the authored profile (not the roof surface)";
const COVERING = "covering build-up unspecified";

// ---- the deliberate breaks of the NEW code (plain string replacement; restored byte for byte) -------------------------------------------------------
const ALL_NEW = ["columns", "roof-text", "roof-plan", "roof-plan-flat", "wall-text", "slab-text", "slab-plan", "trim-text"];
const BREAKS = [
  { id: "module-roof-text", file: BASIS, what: "designQuantityBasis.ts describes a roof covering as a flat slab's plan area", expectKinds: ["roof-text"],
    from: "? `roof surface at ${pitch}, flat, so equal to the plan area (this is the quantity)`\n        : `sloped roof surface at ${pitch} (this is the quantity; the plan area is smaller and is not the quantity)`,",
    to: "? `plan area of a flat slab (the slab has no slope, so this is also its surface)`\n        : `plan area of a flat slab (the slab has no slope, so this is also its surface)`," },
  { id: "module-roof-plan", file: BASIS, what: "designQuantityBasis.ts gives the roof's sloped surface as its plan area", expectKinds: ["roof-plan"],
    from: "planAreaM2: surface.projectedAreaM2,", to: "planAreaM2: surface.slopedAreaM2," },
  { id: "module-wall-text", file: BASIS, what: "designQuantityBasis.ts describes a wall's area as a sloped roof surface", expectKinds: ["wall-text"],
    from: "? { text: \"wall face, net of openings (a vertical surface)\", planAreaM2: null }", to: "? { text: \"sloped roof surface (this is the quantity)\", planAreaM2: null }" },
  { id: "hook-no-columns", file: TABLES, what: "designTables.ts drops the two new columns (the previous export)", expectKinds: ALL_NEW,
    from: "      { header: \"Area basis\", type: \"text\" }, { header: \"Plan (projected) area\", type: \"number\", unit: \"m2\" },\n", to: "",
    also: [{ from: "r.supplierReference, r.rateRevision, basis.text, basis.planAreaM2];", to: "r.supplierReference, r.rateRevision];" }] },
  { id: "hook-plan-blank", file: TABLES, what: "designTables.ts writes the basis text but leaves every plan area empty", expectKinds: ["roof-plan", "roof-plan-flat", "slab-plan"],
    from: "r.rateRevision, basis.text, basis.planAreaM2];", to: "r.rateRevision, basis.text, null];" },
];

// ---- plain arithmetic on the stored design ------------------------------------------------------------------------------------------------------
const deg = (d) => (d * Math.PI) / 180;
const rectangle = (points) => {
  const xs = [...new Set(points.map((p) => p[0]))], ys = [...new Set(points.map((p) => p[1]))];
  if (points.length !== 4 || xs.length !== 2 || ys.length !== 2) throw new Error("the stored outline is not an axis-aligned rectangle: " + JSON.stringify(points));
  return { w: Math.abs(xs[1] - xs[0]), d: Math.abs(ys[1] - ys[0]) };
};
/** A hip roof on a rectangle with eaves e all round covers (w + 2e) x (d + 2e) in plan, in m2. */
const roofPlanM2 = (roof) => { const { w, d } = rectangle(roof.points); return ((w + 2 * roof.eaves) * (d + 2 * roof.eaves)) / 1e6; };
const shoelaceM2 = (points) => Math.abs(points.reduce((s, [x1, y1], i) => { const [x2, y2] = points[(i + 1) % points.length]; return s + x1 * y2 - x2 * y1; }, 0)) / 2 / 1e6;
const near = (a, b, tol) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
const nearRel = (a, b, rel) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= rel * Math.abs(b);
const asciiOf = (text) => clean(text.split(String.fromCharCode(0xfeff)).join(""));
const csvOf = (text) => {
  const table = []; let cells = [], cell = "", quoted = false, wasQuoted = false;
  const endCell = () => { cells.push(cell); cell = ""; wasQuoted = false; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') { quoted = true; wasQuoted = true; }
    else if (ch === ",") endCell();
    else if (ch === "\n") { endCell(); table.push(cells); cells = []; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || cells.length) { endCell(); table.push(cells); }
  const head = table[0] ?? [];
  return { head, rows: table.slice(1).map((r) => Object.fromEntries(head.map((h, k) => [h, r[k]]))), width: table.slice(1).map((r) => r.length) };
};

async function journey(browser, vp, evidence, shot, active) {
  const errors = [], checks = [];
  const outDir = join(packageDir, active ? `runs-red/${active.id}` : "runs", vp.name);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  /** A soft check: it is recorded, never thrown, so a deliberate break shows ALL the checks it turns red. `kind` says which layer of the new code the check exercises. */
  const ok = (name, condition, detail = "", kind = "regression") => { checks.push({ name, kind, ok: Boolean(condition), detail: clean(String(detail)).slice(0, 600) }); };
  const flow = async (name, fn) => { try { await fn(); } catch (error) { ok(`${name}: the journey could not continue`, false, error instanceof Error ? error.message.split("\n")[0] : String(error), "flow"); } };

  const stored = () => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
  const settle = () => page.locator('[data-hydration-status="ready"]').first().waitFor({ timeout: 60000 });
  async function toMaterials() {
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Materials & cost" }).waitFor();
    await page.getByRole("button", { name: "Materials & cost" }).click();
    await page.locator(".arch-table-panel table").first().waitFor();
    await page.waitForTimeout(400);
  }
  const screenRows = () => page.locator(".arch-table-panel table").first().locator("tbody tr").evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim())));
  async function download(buttonName, file) {
    const button = page.getByRole("button", { name: buttonName, exact: true });
    await button.scrollIntoViewIfNeeded();
    const [saved] = await Promise.all([page.waitForEvent("download"), button.click()]);
    const path = join(outDir, file);
    mkdirSync(dirname(path), { recursive: true });
    await saved.saveAs(path);
    const bytes = readFileSync(path);
    return { path, bytes, filename: saved.suggestedFilename() };
  }
  const exportCsv = async (file) => {
    const f = await download("Export quantities CSV", file);
    const text = asciiOf(f.bytes.toString("utf8"));
    writeFileSync(f.path, text);
    evidence.exports.push({ viewport: vp.name, file: (active ? `runs-red/${active.id}/` : "runs/") + vp.name + "/" + file, bytes: Buffer.byteLength(text), sha256: sha(Buffer.from(text)), raw: { bytes: f.bytes.length, sha256: sha(f.bytes) } });
    return { ...csvOf(text), text, rawSha: sha(f.bytes) };
  };
  /** The exported file, shown as the text it is, on a plain page of the same window size (so the capture is of the downloaded bytes, not of the app). */
  async function showFile(csv, file, title) {
    const view = await context.newPage();
    await view.setViewportSize({ width: vp.width, height: vp.height });
    const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const lines = csv.text.trim().split("\n").map((l, i) => `<div class="l${i === 0 ? " h" : ""}">${esc(l.replace(/\r$/, ""))}</div>`).join("");
    await view.setContent(`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>body{margin:12px;font:12px/1.35 Consolas,monospace;background:#fff;color:#111}h1{font:600 14px system-ui;margin:0 0 8px}.l{border-bottom:1px solid #ccc;padding:3px 0;overflow-wrap:anywhere}.h{font-weight:700;background:#eef}</style><h1>${esc(title)}</h1>${lines}`);
    await shot(view, vp.name, file, title);
    await view.close();
  }
  const clickIf = async (locator) => { if (await locator.count()) await locator.first().click(); };
  const cell = (row, header) => (row ? row[header] : undefined);
  const byName = (csv, startsWith, n = 0) => csv.rows.filter((r) => String(r["Design material"]).startsWith(startsWith))[n];
  const num = (text) => (text === undefined || text === "" ? NaN : Number(text));
  const setPitches = async (values) => {
    for (const [i, v] of values.entries()) { const field = page.getByLabel(`Edge ${i + 1} pitch degrees`, { exact: true }); await field.scrollIntoViewIfNeeded(); await field.fill(String(v)); await field.press("Enter"); await page.waitForTimeout(350); }
  };
  const selectRoof = async (n = 0) => {
    const rows = page.locator(".arch-table-panel table").first().locator("tbody tr").filter({ hasText: COVERING });
    await rows.nth(n).scrollIntoViewIfNeeded(); await rows.nth(n).click(); await page.waitForTimeout(700);
    await page.getByLabel("Edge 1 pitch degrees", { exact: true }).waitFor();
  };
  const waitStoredPitches = (roofIndex, values) => page.waitForFunction(({ roofIndex, values }) => {
    const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); if (!k) return false;
    const r = JSON.parse(localStorage.getItem(k)).roofs[roofIndex]; return r && r.edges.length === values.length && r.edges.every((e, i) => e.pitch === values[i]);
  }, { roofIndex, values }, { timeout: 15000 });

  const st = {};
  try {
    // ---- 1. A fresh design with nothing in it: the file is the header alone, with the two new columns.
    await flow("empty design", async () => {
      await toMaterials();
      const csv = await exportCsv("design-materials-empty.csv");
      ok("empty design: the CSV is the header alone, with Area basis and Plan (projected) area (m2) as its last two columns", csv.rows.length === 0 && csv.head.length === 11 && JSON.stringify(csv.head) === JSON.stringify([...HEAD_OLD, ...HEAD_NEW]), JSON.stringify(csv.head), "columns");
    });

    // ---- 2. The demonstration design: the on-screen table, the CSV and the XLSX.
    await flow("demonstration", async () => {
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().waitFor();
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);
      await page.getByRole("button", { name: "Materials & cost" }).click(); await page.waitForTimeout(600);
      const design = await stored();
      const roof = design.roofs[0], slab = design.slabs[0];
      const plan = roofPlanM2(roof), sloped = plan / Math.cos(deg(22.5)), slabM2 = shoelaceM2(slab.points);
      st.main = { plan, roofName: roof.name };
      const rows = await screenRows();
      const roofRow = rows.find((r) => r[0].includes(COVERING));
      ok("the on-screen roof row reads the sloped arithmetic (plan over cos 22.5 deg) to 3 decimals", roofRow && roofRow[1] === sloped.toFixed(3), `${roofRow?.[1]} vs ${sloped.toFixed(3)}`);
      await page.getByRole("button", { name: "Export quantities CSV", exact: true }).scrollIntoViewIfNeeded();
      await shot(page, vp.name, "01-materials-and-cost-export-buttons.png", "Materials & cost: the Export quantities CSV and XLSX buttons above the quantities table");
      await page.locator(".arch-table-panel table").first().locator("tbody tr").filter({ hasText: COVERING }).scrollIntoViewIfNeeded();
      await shot(page, vp.name, "01b-materials-and-cost-roof-row.png", "Materials & cost: the quantities table at the roof covering row");

      const csv = await exportCsv("design-materials-demonstration.csv");
      st.firstCsv = csv;
      ok("the file's first nine columns are the previous ones, in order", JSON.stringify(csv.head.slice(0, 9)) === JSON.stringify(HEAD_OLD), JSON.stringify(csv.head.slice(0, 9)));
      ok("the file has eleven columns, the last two Area basis and Plan (projected) area (m2)", csv.head.length === 11 && JSON.stringify(csv.head.slice(9)) === JSON.stringify(HEAD_NEW) && csv.width.every((w) => w === 11), JSON.stringify(csv.head.slice(9)), "columns");
      ok("the file's rows are the on-screen table's rows in order, each net area equal to the screen's to 3 decimals", csv.rows.length === rows.length && csv.rows.every((r, i) => r["Design material"] === rows[i][0] && num(r["Net area (m2)"]).toFixed(3) === rows[i][1]), `${csv.rows.length} vs ${rows.length}`);
      const rr = byName(csv, "Main roof / covering");
      ok("roof covering: Net area is the sloped arithmetic (plan over cos 22.5 deg)", near(num(cell(rr, "Net area (m2)")), sloped, 1e-6), `${cell(rr, "Net area (m2)")} vs ${sloped}`);
      ok("roof covering: Plan (projected) area is the plan arithmetic from the stored corners and eaves", near(num(cell(rr, "Plan (projected) area (m2)")), plan, 1e-6), `${cell(rr, "Plan (projected) area (m2)")} vs ${plan}`, "roof-plan");
      ok("roof covering: Net area over Plan area is 1 / cos 22.5 deg", nearRel(num(cell(rr, "Net area (m2)")) / num(cell(rr, "Plan (projected) area (m2)")), 1 / Math.cos(deg(22.5)), 1e-9), String(num(cell(rr, "Net area (m2)")) / num(cell(rr, "Plan (projected) area (m2)"))), "roof-plan");
      ok("roof covering: Area basis says sloped surface at 22.5 deg, this is the quantity, the plan area is smaller and is not the quantity", cell(rr, "Area basis") === SLOPED(22.5), String(cell(rr, "Area basis")), "roof-text");
      const walls = csv.rows.filter((r) => /^Wall \d/.test(r["Design material"]));
      ok("each of the five wall rows says wall face, net of openings, and has no plan area", walls.length === 5 && walls.every((r) => r["Area basis"] === WALL && r["Plan (projected) area (m2)"] === ""), walls.map((r) => r["Area basis"]).join(" | "), "wall-text");
      const sr = byName(csv, "Ground slab");
      ok("the slab row says plan area of a flat slab", cell(sr, "Area basis") === SLAB, String(cell(sr, "Area basis")), "slab-text");
      ok("the slab row's Plan area equals its Net area and the shoelace of its stored corners", near(num(cell(sr, "Plan (projected) area (m2)")), slabM2, 1e-9) && near(num(cell(sr, "Net area (m2)")), slabM2, 1e-9), `${cell(sr, "Plan (projected) area (m2)")} / ${cell(sr, "Net area (m2)")} vs ${slabM2}`, "slab-plan");
      const trims = csv.rows.filter((r) => / \/ (fascia|gutter) authored profile$/.test(r["Design material"]));
      ok("the fascia and gutter rows say trim face area from the authored profile, and have no plan area", trims.length === 2 && trims.every((r) => r["Area basis"] === TRIM && r["Plan (projected) area (m2)"] === ""), trims.map((r) => r["Area basis"]).join(" | "), "trim-text");
      ok("no numeric cell in the file is written with an exponent", csv.rows.every((r) => ["Net area (m2)", "Material volume (m3)", "Order area (m2)", "Plan (projected) area (m2)"].every((h) => !/e/i.test(r[h] ?? ""))), "");
      await showFile(csv, "02-exported-csv-demonstration.png", "design-materials.csv as downloaded (demonstration design)");

      const xl = await download("Export quantities XLSX", "design-materials-demonstration.xlsx");
      evidence.exports.push({ viewport: vp.name, file: (active ? `runs-red/${active.id}/` : "runs/") + vp.name + "/design-materials-demonstration.xlsx", bytes: xl.bytes.length, sha256: sha(xl.bytes) });
      const book = XLSX.read(xl.bytes, { type: "array" }), sheet = book.Sheets[book.SheetNames[0]];
      const rowOf = (needle) => { const range = XLSX.utils.decode_range(sheet["!ref"]); for (let r = 1; r <= range.e.r; r++) if (String(sheet[XLSX.utils.encode_cell({ r, c: 0 })]?.v ?? "").startsWith(needle)) return r; return -1; };
      const roofX = rowOf("Main roof / covering"), wallX = rowOf("Wall 1");
      const J = (r) => sheet[XLSX.utils.encode_cell({ r, c: 9 })], K = (r) => sheet[XLSX.utils.encode_cell({ r, c: 10 })];
      ok("the XLSX sheet is Design quantities, with Area basis and Plan (projected) area (m2) as its tenth and eleventh headings", book.SheetNames[0] === "Design quantities" && sheet["J1"]?.v === "Area basis" && sheet["K1"]?.v === "Plan (projected) area (m2)", `${book.SheetNames[0]} | ${sheet["J1"]?.v} | ${sheet["K1"]?.v}`, "columns");
      ok("the XLSX roof row's basis cell is the sloped-surface sentence, as a string cell", roofX > 0 && J(roofX)?.t === "s" && J(roofX)?.v === SLOPED(22.5), `${J(roofX)?.t}:${J(roofX)?.v}`, "roof-text");
      ok("the XLSX roof row's plan area is a number cell equal to the plan arithmetic from the stored corners", roofX > 0 && K(roofX)?.t === "n" && near(K(roofX)?.v, plan, 1e-9), `${K(roofX)?.t}:${K(roofX)?.v} vs ${plan}`, "roof-plan");
      ok("the XLSX wall row's basis cell says wall face and its plan area cell is empty", wallX > 0 && J(wallX)?.v === WALL && K(wallX) === undefined, `${J(wallX)?.v} | ${K(wallX)?.v}`, "wall-text");
    });

    // ---- 3. A reload keeps it: the file is byte for byte the same.
    await flow("reload", async () => {
      await page.reload(); await settle();
      await toMaterials();
      const csv = await exportCsv("design-materials-after-reload.csv");
      ok("after a reload the CSV is byte for byte the same file", Boolean(st.firstCsv) && csv.rawSha === st.firstCsv.rawSha, `${csv.rawSha.slice(0, 12)} vs ${st.firstCsv?.rawSha.slice(0, 12)}`);
    });

    // ---- 4. The pitch typed into the inspector's own fields: flat first.
    await flow("flat roof", async () => {
      await selectRoof(0);
      await setPitches([0, 0, 0, 0]); await waitStoredPitches(0, [0, 0, 0, 0]);
      const design = await stored(), plan = roofPlanM2(design.roofs[0]);
      ok("flat roof: the four edge pitches are 0 in the stored design", design.roofs[0].edges.every((e) => e.pitch === 0), JSON.stringify(design.roofs[0].edges.map((e) => e.pitch)));
      await page.getByRole("button", { name: "Materials & cost" }).click(); await page.locator(".arch-table-panel table").first().waitFor(); await page.waitForTimeout(400);
      const screen = (await screenRows()).find((r) => r[0].includes(COVERING));
      ok("flat roof: the on-screen roof row reads the plan arithmetic (68.310 for this roof)", screen && screen[1] === plan.toFixed(3), `${screen?.[1]} vs ${plan.toFixed(3)}`);
      const csv = await exportCsv("design-materials-flat.csv");
      const rr = byName(csv, "Main roof / covering");
      ok("flat roof: Area basis says roof surface at 0 deg, flat, equal to the plan area, this is the quantity", cell(rr, "Area basis") === FLAT, String(cell(rr, "Area basis")), "roof-text");
      ok("flat roof: Plan area equals Net area equals the plan arithmetic", near(num(cell(rr, "Plan (projected) area (m2)")), plan, 1e-9) && near(num(cell(rr, "Net area (m2)")), plan, 1e-9), `${cell(rr, "Plan (projected) area (m2)")} / ${cell(rr, "Net area (m2)")} vs ${plan}`, "roof-plan-flat");
      await showFile(csv, "03-exported-csv-flat-roof.png", "design-materials.csv as downloaded (the roof set flat in the inspector)");
    });

    // ---- 5. Edges at different pitches state the range.
    await flow("mixed pitches", async () => {
      await clickIf(page.getByRole("button", { name: "Clear selection", exact: true }));
      await toMaterials();
      await selectRoof(0);
      await setPitches([20, 35, 35, 35]); await waitStoredPitches(0, [20, 35, 35, 35]);
      const design = await stored(), plan = roofPlanM2(design.roofs[0]);
      ok("mixed pitches: the stored edges are 20, 35, 35, 35", JSON.stringify(design.roofs[0].edges.map((e) => e.pitch)) === "[20,35,35,35]", JSON.stringify(design.roofs[0].edges.map((e) => e.pitch)));
      await page.getByRole("button", { name: "Materials & cost" }).click(); await page.locator(".arch-table-panel table").first().waitFor(); await page.waitForTimeout(400);
      const csv = await exportCsv("design-materials-mixed.csv");
      const rr = byName(csv, "Main roof / covering");
      ok("mixed pitches: Area basis states the range 20 to 35 deg", cell(rr, "Area basis") === SLOPED("20 to 35"), String(cell(rr, "Area basis")), "roof-text");
      ok("mixed pitches: Plan area is still the plan arithmetic", near(num(cell(rr, "Plan (projected) area (m2)")), plan, 1e-6), `${cell(rr, "Plan (projected) area (m2)")} vs ${plan}`, "roof-plan");
      const net = num(cell(rr, "Net area (m2)"));
      ok("mixed pitches: Net area lies between plan over cos 35 deg and plan over cos 20 deg", net >= plan / Math.cos(deg(20)) - 1e-6 && net <= plan / Math.cos(deg(35)) + 1e-6, `${net} within ${plan / Math.cos(deg(20))} .. ${plan / Math.cos(deg(35))}`);
    });

    // ---- 6. A second roof, drawn with the Roof tool: each covering row states its own basis.
    await flow("second roof", async () => {
      await clickIf(page.getByRole("button", { name: "Clear selection", exact: true }));
      await clickIf(page.getByRole("button", { name: "Drawing studio", exact: true }));
      await page.waitForTimeout(600);
      const svg = page.locator("svg.architect-plan");
      if (!(await svg.count())) { await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); }
      await svg.waitFor();
      await page.getByRole("button", { name: "Roof", exact: true }).click(); await page.waitForTimeout(300);
      const corners = [[1000, 1000], [3000, 1000], [3000, 2500], [1000, 2500]];
      for (const [x, y] of corners) {
        await svg.scrollIntoViewIfNeeded();
        const at = await svg.evaluate((el, [px, py]) => { const p = el.createSVGPoint(); p.x = px; p.y = py; const q = p.matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y, hit: (document.elementFromPoint(q.x, q.y)?.closest("svg") === el) }; }, [x, y]);
        if (!at.hit) throw new Error(`the point ${x},${y} is covered by something that is not the plan`);
        await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250);
      }
      await page.getByRole("button", { name: /^Finish boundary \(4\)/ }).click(); await page.waitForTimeout(800);
      const design = await stored();
      ok("second roof: it is stored as a second roof with an axis-aligned rectangle of four corners", design.roofs.length === 2, JSON.stringify(design.roofs.map((r) => r.points)));
      const second = design.roofs[1], plan2 = roofPlanM2(second), plan1 = roofPlanM2(design.roofs[0]);
      st.second = { name: second.name, plan: plan2 };
      await toMaterials();
      const csv = await exportCsv("design-materials-two-roofs.csv");
      ok("second roof: twelve rows, a covering, a fascia and a gutter for each roof", csv.rows.length === 12 && csv.rows.filter((r) => String(r["Design material"]).includes(COVERING)).length === 2, String(csv.rows.length));
      const first = byName(csv, `${design.roofs[0].name} / covering`), other = byName(csv, `${second.name} / covering`);
      ok("second roof: its covering row says 22.5 deg, this is the quantity", cell(other, "Area basis") === SLOPED(22.5), String(cell(other, "Area basis")), "roof-text");
      ok("second roof: its Plan area is its own arithmetic and its Net area is that over cos 22.5 deg", near(num(cell(other, "Plan (projected) area (m2)")), plan2, 1e-6) && near(num(cell(other, "Net area (m2)")), plan2 / Math.cos(deg(22.5)), 1e-6), `${cell(other, "Plan (projected) area (m2)")} vs ${plan2}`, "roof-plan");
      ok("second roof: the first roof's covering row still says 20 to 35 deg", cell(first, "Area basis") === SLOPED("20 to 35"), String(cell(first, "Area basis")), "roof-text");
      ok("second roof: the first roof's Plan area is unchanged by the second roof", near(num(cell(first, "Plan (projected) area (m2)")), plan1, 1e-6), `${cell(first, "Plan (projected) area (m2)")} vs ${plan1}`, "roof-plan");
      await showFile(csv, "04-exported-csv-two-roofs.png", "design-materials.csv as downloaded (two roofs: the first at 20 to 35 deg, the second at 22.5 deg)");
    });

    // ---- 7. A very steep roof: the largest pitch the design allows. The numbers stay plain decimals.
    await flow("steep roof", async () => {
      await selectRoof(0);
      await setPitches([89.9, 89.9, 89.9, 89.9]); await waitStoredPitches(0, [89.9, 89.9, 89.9, 89.9]);
      const design = await stored(), plan = roofPlanM2(design.roofs[0]);
      await toMaterials();
      const csv = await exportCsv("design-materials-steep.csv");
      const rr = byName(csv, `${design.roofs[0].name} / covering`), other = byName(csv, `${design.roofs[1].name} / covering`);
      ok("steep roof: Area basis states 89.9 deg", cell(rr, "Area basis") === SLOPED(89.9), String(cell(rr, "Area basis")), "roof-text");
      ok("steep roof: Plan area is unchanged and Net area is plan over cos 89.9 deg (about 573 times)", near(num(cell(rr, "Plan (projected) area (m2)")), plan, 1e-6) && nearRel(num(cell(rr, "Net area (m2)")), plan / Math.cos(deg(89.9)), 1e-6), `${cell(rr, "Net area (m2)")} vs ${plan / Math.cos(deg(89.9))}`, "roof-plan");
      ok("steep roof: no numeric cell is written with an exponent", csv.rows.every((r) => ["Net area (m2)", "Order area (m2)", "Plan (projected) area (m2)"].every((h) => !/e/i.test(r[h] ?? ""))), cell(rr, "Net area (m2)") ?? "");
      ok("steep roof: the second roof's row is unchanged", cell(other, "Area basis") === SLOPED(22.5), String(cell(other, "Area basis")), "roof-text");
      await showFile(csv, "05-exported-csv-steep-roof.png", "design-materials.csv as downloaded (the first roof at 89.9 deg, the second at 22.5 deg)");
    });

    ok("no browser errors", errors.length === 0, errors.join(" | "));

    // ---- Look-only multi-view audit (Daniel's global rule): the same Materials & cost screen at phone and tablet width. Nothing is pressed except the tab buttons.
    if (audit && vp.width === 1280 && !active) {
      const auditShot = async (target, file, label) => { const path = join(packageDir, "runs-audit", file); mkdirSync(dirname(path), { recursive: true }); const bytes = await target.screenshot({ path }); evidence.screenshots.push({ kind: "multi-view audit (look-only): " + label, file: "runs-audit/" + file, viewport: target.viewportSize(), bytes: bytes.length, sha256: sha(bytes) }); };
      evidence.audit = { injected: await page.evaluate(readFileSync(AUDIT_INJECT, "utf8")) };
      const device = page.frameLocator('iframe[title="Multi-view audit device frame"]');
      await device.getByText("Project is currently open in another window").waitFor({ timeout: 30000 }).catch(() => {});
      evidence.audit.frame = clean(await device.locator("body").innerText().catch(() => "")).slice(0, 300);
      await auditShot(page, "00-frame-over-the-desktop-page.png", "the device frame over the desktop page");
      await page.evaluate(() => window.__mva.close());
      await page.goto("about:blank");
      for (const [deviceName, size] of [["phone", { width: 390, height: 844 }], ["tablet", { width: 820, height: 1180 }]]) {
        const view = await context.newPage();
        await view.setViewportSize(size); await view.goto(baseUrl);
        await view.locator('[data-hydration-status="ready"]').first().waitFor({ timeout: 60000 });
        await view.getByRole("button", { name: "Design", exact: true }).first().click(); await view.waitForTimeout(900);
        await view.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await view.waitForTimeout(900);
        await view.getByRole("button", { name: "Materials & cost" }).click(); await view.waitForTimeout(700);
        const exportButtons = view.getByRole("button", { name: /^Export quantities (CSV|XLSX)$/ });
        await exportButtons.first().scrollIntoViewIfNeeded(); await view.waitForTimeout(400);
        const geometry = await exportButtons.evaluateAll((list) => list.map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), insideWidth: r.left >= 0 && r.right <= innerWidth }; }));
        await auditShot(view, `${deviceName}-export-buttons.png`, `${deviceName} ${size.width}x${size.height}: Materials & cost with the two export buttons`);
        const rowShown = view.locator(".arch-table-panel table").first().locator("tbody tr").filter({ hasText: COVERING }).first();
        await rowShown.scrollIntoViewIfNeeded(); await view.waitForTimeout(400);
        await auditShot(view, `${deviceName}-roof-row.png`, `${deviceName} ${size.width}x${size.height}: the quantities table at the roof covering row`);
        evidence.audit[deviceName] = { size, exportButtons: geometry, pageOverflow: await view.evaluate(() => document.scrollingElement.scrollWidth > innerWidth + 1) };
        await view.close();
      }
      console.log("[audit] " + JSON.stringify(evidence.audit));
    }

    const failed = checks.filter((c) => !c.ok);
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, break: active?.id ?? null, checks, browserErrors: errors, failed: failed.map((c) => c.name) });
    console.log(`[${vp.name}${active ? " / " + active.id : ""}] ${checks.length - failed.length} of ${checks.length} checks passed`);
    return { checks, failed };
  } catch (error) {
    await shot(page, vp.name, "failure.png", "the page where the journey stopped").catch(() => {});
    const failed = checks.filter((c) => !c.ok);
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, break: active?.id ?? null, checks, browserErrors: errors, failed: failed.map((c) => c.name), failure: clean(error instanceof Error ? error.message : error) });
    throw error;
  } finally {
    await context.close();
  }
}

const apply = (b) => {
  const path = join(repoRoot, b.file), original = readFileSync(path, "utf8");
  if (!original.includes(b.from)) throw new Error(`break ${b.id}: the text to replace is not in ${b.file}`);
  let broken = original.replace(b.from, b.to);
  for (const extra of b.also ?? []) { if (!broken.includes(extra.from)) throw new Error(`break ${b.id}: extra text not found`); broken = broken.replace(extra.from, extra.to); }
  if (broken === original) throw new Error(`break ${b.id} changed nothing`);
  writeFileSync(path, broken);
  return { path, original, originalSha: sha(Buffer.from(original)) };
};

const evidence = makeEvidence({ schema: "xray.t05.design-export-basis/v1", baseUrl, mode: redAll ? "expect-red" : breakArg ? "break:" + breakArg : "green", repoRoot, sourcePaths: SOURCE_PATHS });
let browser, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  const plans = redAll ? BREAKS : breakArg ? BREAKS.filter((b) => b.id === breakArg) : [null];
  if (breakArg && !plans.length) throw new Error("unknown break " + breakArg);
  evidence.breaks = [];
  for (const b of plans) {
    const shotFn = b ? shotWriter({ packageDir, evidence, red: true, redDir: `runs-red/${b.id}` }) : shotWriter({ packageDir, evidence, red: false });
    const applied = b ? apply(b) : null;
    if (applied) await new Promise((r) => setTimeout(r, 2500));
    const perViewport = [];
    try {
      for (const vp of runViewports) {
        try { perViewport.push({ vp: vp.name, ...(await journey(browser, vp, evidence, shotFn, b)) }); }
        catch (error) { perViewport.push({ vp: vp.name, checks: [], failed: [], aborted: clean(error instanceof Error ? error.message : error) }); }
      }
    } finally {
      if (applied) { writeFileSync(applied.path, applied.original); await new Promise((r) => setTimeout(r, 1500)); }
    }
    if (b) {
      const restored = sha(readFileSync(applied.path)) === applied.originalSha;
      const entry = { id: b.id, what: b.what, file: b.file, expectKinds: b.expectKinds, restoredByteForByte: restored, viewports: [] };
      for (const pv of perViewport) {
        const expectedNames = pv.checks.filter((c) => b.expectKinds.includes(c.kind)).map((c) => c.name);
        const failedNames = pv.failed ? pv.checks.filter((c) => !c.ok).map((c) => c.name) : [];
        const matches = !pv.aborted && JSON.stringify([...expectedNames].sort()) === JSON.stringify([...failedNames].sort()) && expectedNames.length > 0;
        entry.viewports.push({ viewport: pv.vp, checks: pv.checks.length, failed: failedNames, expectedToFail: expectedNames, exactlyTheMatchingChecksFailed: matches, aborted: pv.aborted ?? null });
        console.log(`  ${b.id} @ ${pv.vp}: ${failedNames.length} failed, ${expectedNames.length} expected: ${matches ? "EXACT MATCH" : "MISMATCH"}${pv.aborted ? " (aborted: " + pv.aborted + ")" : ""}`);
        if (!matches) { process.exitCode = 1; failure = failure ?? new Error(`break ${b.id} at ${pv.vp} did not fail exactly the checks of its kind`); for (const n of failedNames.filter((n) => !expectedNames.includes(n))) console.log("      unexpected failure: " + n); for (const n of expectedNames.filter((n) => !failedNames.includes(n))) console.log("      expected to fail but passed: " + n); }
      }
      if (!restored) { process.exitCode = 1; failure = failure ?? new Error(`break ${b.id}: the source was not restored byte for byte`); }
      evidence.breaks.push(entry);
    } else {
      for (const pv of perViewport) {
        if (pv.aborted) { process.exitCode = 1; failure = failure ?? new Error(pv.aborted); }
        for (const c of pv.checks.filter((c) => !c.ok)) { console.log(`  FAILED @ ${pv.vp}: ${c.name} -- ${c.detail}`); process.exitCode = 1; failure = failure ?? new Error("a check failed: " + c.name); }
      }
    }
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((redAll || breakArg ? "T-05 DESIGN EXPORT RED RUN " : "T-05 DESIGN EXPORT GREEN RUN ") + evidence.result + (process.exitCode ? " (exit 1)" : ""));
}
