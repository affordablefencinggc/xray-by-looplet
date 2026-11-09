// I-03 "IFC geometry and property exchange": "Declared schema validates with correct object identity." Analysis journey, real clicks, ONE project (the demonstration design), every IFC read by web-ifc (third-party) with ../verify/read-ifc-deep.mjs,
// every expectation computed here from the design the app stored (localStorage), never from the exported file.
//   S1 Export IFC (real click) and read it deeply: counts, units, identity, wall properties and geometry (box of the meshed solid), material layers, openings (voids, fills, door and window attributes and boxes), slab, roof, storeys, containment
//   S2 export again with nothing changed: the same file except the time in its header, the same global ids
//   S3 edit through the inspector (select Wall 1 by clicking it in the plan; rename it with an apostrophe, double quotes and non-ASCII letters; make it 3000 mm high)
//   S4 export and read again against the edited design: the new name comes back character for character, the new height is in the geometry, EVERY global id is the one it had before the edit
//   S5 reload the page and export a third time: the same global ids and the edited design
//   node i03-ifc-deep-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone] [--mutate=<name>]     phone 390x844 is a look only (checks recorded as observations)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, clean, makeEvidence, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag=")).slice(6);
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const mutateName = args.find((a) => a.startsWith("--mutate="))?.slice(9) ?? null; // an expected-red run: ONE served module is changed in flight by a browser route; no source file is edited
const MUTATION = mutateName ? JSON.parse(readFileSync(join(import.meta.dirname, "predictions-breaks.json"), "utf8")).breaks[mutateName] : null;
if (mutateName && !MUTATION) throw new Error(`no such mutation ${mutateName}`);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });
const HOSTILE = "Brick's \"north\" wall - Café Ünit"; // an apostrophe, double quotes, e acute, U umlaut: the STEP string rules (doubled apostrophe, \X2\ for non-ASCII)
const NEW_HEIGHT = 3000;
const flat = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const TOL = 1; // mm
const TRIM = 200; // mm: the roof's fascia and gutter shells reach a little past the eaves line (the demonstration's box is 85 mm past it)

const designOf = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
const deepRead = (file) => JSON.parse(execFileSync(process.execPath, [join(packageDir, "verify", "read-ifc-deep.mjs"), file], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 27, timeout: 180000 }).trim().split("\n").at(-1));

function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const r = { viewport: walk.name, stage, id, pass: !!pass, detail: clean(detail) };
    if (lookOnly) { evidence.observations.push(r); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${r.detail}`); }
    else { evidence.checks.push(r); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${r.detail}`); }
    return !!pass;
  };
}
const observe = (evidence, walk, stage, id, data, says) => { evidence.observations.push({ viewport: walk.name, stage, id, data, says: clean(says) }); console.log(`  obs  ${walk.name} ${stage} ${id}: ${clean(says)}`); };
async function shot(page, evidence, walk, name, locator) {
  if (MUTATION && !name.startsWith("S4")) return; // expected-red runs keep one capture per size
  if (locator) { await locator.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); }
  const file = `${walk.name}-${name}.png`, path = join(shotDir, file), bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}

// ---------------------------------------------------------------- what the design says (plain arithmetic on the stored design)
const thicknessOf = (w) => w.layers.reduce((s, l) => s + l.thickness, 0);
const levelOf = (design, id) => design.levels.find((l) => l.id === id);
const near = (a, b, tol = TOL) => typeof a === "number" && Math.abs(a - b) <= tol;
const boxNear = (box, min, max, tol = TOL) => !!box && box.min.every((v, i) => min[i] === null || near(v, min[i], tol)) && box.max.every((v, i) => max[i] === null || near(v, max[i], tol));
const boundsOf = (points) => ({ minX: Math.min(...points.map((p) => p[0])), maxX: Math.max(...points.map((p) => p[0])), minY: Math.min(...points.map((p) => p[1])), maxY: Math.max(...points.map((p) => p[1])) });

/** Every check of one reading of one export against the design stored when it was made. Returns [id, pass, detail] rows (ids are stable across stages: the stage prefix is added by the caller). */
function compare(design, ifc, text) {
  const rows = [], row = (id, pass, detail) => rows.push([id, !!pass, detail]);
  const walls = design.walls, openings = design.openings, byTag = (list) => new Map(list.map((x) => [x.tag, x]));
  row("file-declares-IFC4-and-millimetre-lengths", ifc.schema === "IFC4" && ifc.units.some((u) => u.unitType === "LENGTHUNIT" && u.prefix === "MILLI" && u.name === "METRE"), `schema ${ifc.schema}; units ${ifc.units.map((u) => `${u.prefix ?? ""}${u.name}`).join(", ")}`);
  const expected = { project: 1, site: 1, building: 1, storeys: design.levels.length, walls: walls.length, doors: openings.filter((o) => o.kind === "door").length, windows: openings.filter((o) => o.kind === "window").length, slabs: design.slabs.length, roofs: design.roofs.length, openings: openings.length };
  row("element-counts-equal-the-design", JSON.stringify(ifc.counts) === JSON.stringify(expected), `read ${JSON.stringify(ifc.counts)}; design ${JSON.stringify(expected)}`);
  const ids = ifc.globalIds;
  row("global-ids-are-unique-22-character-IFC-ids-that-start-0-to-3", new Set(ids).size === ids.length && ids.every((g) => typeof g === "string" && g.length === 22 && /^[0-3]/.test(g) && /^[0-9A-Za-z_$]+$/.test(g)), `${ids.length} ids, ${new Set(ids).size} unique, first characters ${[...new Set(ids.map((g) => g[0]))].sort().join("")}`);
  // walls: identity, name, geometry, layers
  const wallByTag = byTag(ifc.walls);
  const wallBad = [], geomBad = [], layerBad = [];
  for (const w of walls) {
    const r = wallByTag.get(w.id), lvl = levelOf(design, w.levelId), t = thicknessOf(w);
    if (!r || r.name !== w.name || r.predefinedType !== "NOTDEFINED") { wallBad.push(`${w.name}: ${r ? JSON.stringify(r.name) : "missing"}`); continue; }
    const xs = [w.a[0], w.b[0]], ys = [w.a[1], w.b[1]], b = r.box;
    const within = b && b.min[0] <= Math.min(...xs) + TOL && b.max[0] >= Math.max(...xs) - TOL && b.min[1] <= Math.min(...ys) + TOL && b.max[1] >= Math.max(...ys) - TOL
      && b.min[0] >= Math.min(...xs) - t / 2 - TOL && b.max[0] <= Math.max(...xs) + t / 2 + TOL && b.min[1] >= Math.min(...ys) - t / 2 - TOL && b.max[1] <= Math.max(...ys) + t / 2 + TOL;
    const vertical = near(b?.min[2], lvl.elevation) && near(b?.max[2], lvl.elevation + w.height);
    const axisX = w.a[1] === w.b[1], axisY = w.a[0] === w.b[0];
    const thick = axisX ? near(b?.max[1] - b?.min[1], t) : axisY ? near(b?.max[0] - b?.min[0], t) : true;
    if (!(within && vertical && thick)) geomBad.push(`${w.name}: box ${JSON.stringify(b)}; wants z ${lvl.elevation}..${lvl.elevation + w.height}, thickness ${t}, centre line ${JSON.stringify([w.a, w.b])}`);
    const m = ifc.materials.find((x) => x.wallTag === w.id);
    const layersOk = m && m.layers.length === w.layers.length && w.layers.every((l, i) => m.layers[i].name === l.name && m.layers[i].material === l.name && near(m.layers[i].thickness, l.thickness, 1e-6) && m.layers[i].isVentilated === (l.kind === "void")) && near(m.offsetFromReferenceLine, -t / 2, 1e-6) && m.layerSetName === `${w.name} layers`;
    if (!layersOk) layerBad.push(`${w.name}: ${JSON.stringify(m)}`);
  }
  row("every-wall-is-there-by-its-design-id-with-its-design-name", wallBad.length === 0, wallBad.length ? wallBad.join(" | ") : `${walls.length} walls matched by tag; names ${walls.map((w) => JSON.stringify(w.name)).join(", ").slice(0, 160)}`);
  row("every-wall-solid-has-its-height-elevation-thickness-and-sits-on-its-centre-line", geomBad.length === 0, geomBad.length ? geomBad.join(" | ").slice(0, 400) : `${walls.length} wall boxes: z from the level elevation to elevation + height, thickness = the sum of the layers, x and y around the centre line`);
  row("every-wall-carries-its-material-layers-in-order-with-thickness-and-the-void-flag", layerBad.length === 0, layerBad.length ? layerBad.join(" | ").slice(0, 400) : `${walls.length} layer sets equal the design layers (name, thickness, void layer ventilated)`);
  // openings: voids, fills, attributes, geometry
  const voidBad = [], fillBad = [], doorBad = [];
  for (const o of openings) {
    const v = ifc.voids.find((x) => x.openingName === `${o.tag} opening`);
    if (!v || v.wallTag !== o.wallId) { voidBad.push(`${o.tag}: ${JSON.stringify(v)}`); continue; }
    const f = ifc.fills.find((x) => x.openingExpress === v.openingExpress);
    if (o.kind === "void") { if (f) fillBad.push(`${o.tag}: a void was given a ${f.fillType}`); continue; }
    if (!f || f.fillTag !== o.id || f.fillType !== o.kind) { fillBad.push(`${o.tag}: ${JSON.stringify(f)}`); continue; }
    const el = (o.kind === "door" ? ifc.doors : ifc.windows).find((x) => x.tag === o.id), w = walls.find((x) => x.id === o.wallId), lvl = levelOf(design, w.levelId);
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), dx = (w.b[0] - w.a[0]) / len, dy = (w.b[1] - w.a[1]) / len;
    const p1 = [w.a[0] + dx * (o.offset - o.width / 2), w.a[1] + dy * (o.offset - o.width / 2)], p2 = [w.a[0] + dx * (o.offset + o.width / 2), w.a[1] + dy * (o.offset + o.width / 2)];
    const attrs = el && el.name === o.tag && near(el.overallHeight, o.height, 1e-6) && near(el.overallWidth, o.width, 1e-6);
    const box = el?.box, alongOk = box && near(box.min[0], Math.min(p1[0], p2[0]) - (dy !== 0 ? 20 : 0)) && near(box.max[0], Math.max(p1[0], p2[0]) + (dy !== 0 ? 20 : 0)) && near(box.min[1], Math.min(p1[1], p2[1]) - (dx !== 0 ? 20 : 0)) && near(box.max[1], Math.max(p1[1], p2[1]) + (dx !== 0 ? 20 : 0));
    const vertOk = box && near(box.min[2], lvl.elevation + o.sill) && near(box.max[2], lvl.elevation + o.sill + o.height);
    if (!(attrs && alongOk && vertOk)) doorBad.push(`${o.tag}: ${JSON.stringify({ name: el?.name, h: el?.overallHeight, w: el?.overallWidth, box })}; wants ${o.width} x ${o.height}, sill ${o.sill}, from ${JSON.stringify(p1.map(Math.round))} to ${JSON.stringify(p2.map(Math.round))}`);
  }
  row("every-opening-voids-the-wall-it-belongs-to", voidBad.length === 0, voidBad.length ? voidBad.join(" | ") : `${openings.length} opening elements, each related to its wall by the wall's design id`);
  row("every-door-and-window-fills-its-opening-and-a-void-gets-no-fill", fillBad.length === 0, fillBad.length ? fillBad.join(" | ") : `${ifc.fills.length} fill relations, tags equal the design opening ids`);
  row("every-door-and-window-has-its-name-height-width-and-box-from-the-design", doorBad.length === 0, doorBad.length ? doorBad.join(" | ").slice(0, 400) : `${openings.filter((o) => o.kind !== "void").length} door and window elements: overall height and width equal the design, the box spans offset +- width/2 and sill to sill + height`);
  // slabs and roofs
  const slabBad = [];
  for (const s of design.slabs) {
    const r = ifc.slabs.find((x) => x.tag === s.id), lvl = levelOf(design, s.levelId), b = boundsOf(s.points);
    if (!(r && r.name === s.name && boxNear(r.box, [b.minX, b.minY, lvl.elevation + s.offset - s.thickness], [b.maxX, b.maxY, lvl.elevation + s.offset]))) slabBad.push(`${s.name}: ${JSON.stringify(r)}; wants x ${b.minX}..${b.maxX}, y ${b.minY}..${b.maxY}, z ${lvl.elevation + s.offset - s.thickness}..${lvl.elevation + s.offset}`);
  }
  row("every-slab-has-its-name-outline-bounds-and-thickness", slabBad.length === 0, slabBad.length ? slabBad.join(" | ").slice(0, 400) : `${design.slabs.length} slab: the box equals the outline bounds, the top is the level plus the offset, the thickness is the design thickness`);
  const roofBad = [];
  for (const rf of design.roofs) {
    const r = ifc.roofs.find((x) => x.tag === rf.id), lvl = levelOf(design, rf.levelId), b = boundsOf(rf.points);
    const ok = r && r.name === rf.name && r.box && r.box.min[0] <= b.minX + TOL && r.box.max[0] >= b.maxX - TOL && r.box.min[1] <= b.minY + TOL && r.box.max[1] >= b.maxY - TOL && r.box.min[0] <= b.minX - rf.eaves + TOL && r.box.min[0] >= b.minX - rf.eaves - TRIM && r.box.max[0] >= b.maxX + rf.eaves - TOL && r.box.max[0] <= b.maxX + rf.eaves + TRIM && r.box.min[1] <= b.minY - rf.eaves + TOL && r.box.min[1] >= b.minY - rf.eaves - TRIM && r.box.max[1] >= b.maxY + rf.eaves - TOL && r.box.max[1] <= b.maxY + rf.eaves + TRIM && r.box.max[2] > lvl.elevation + rf.offset && r.box.max[2] > r.box.min[2];
    if (!ok) roofBad.push(`${rf.name}: ${JSON.stringify(r)}; outline x ${b.minX}..${b.maxX}, y ${b.minY}..${b.maxY}`);
  }
  row("every-roof-has-its-name-reaches-its-eaves-and-rises-above-its-level-offset", roofBad.length === 0, roofBad.length ? roofBad.join(" | ").slice(0, 400) : `${design.roofs.length} roof: a surface whose box reaches the eaves overhang on all four sides (at most 200 mm further, for the fascia and gutter shells) with a ridge above level + offset (a loose check: the roof is a surface, not a closed solid)`);
  // storeys, containment, aggregation
  const storeysOk = design.levels.every((l) => ifc.storeys.some((s) => s.name === l.name && near(s.elevation, l.elevation, 1e-6)));
  row("every-level-is-a-storey-with-its-name-and-elevation", storeysOk, `storeys ${ifc.storeys.map((s) => `${s.name}@${s.elevation}`).join(", ")}`);
  const expectContained = [...walls.map((w) => [levelOf(design, w.levelId).name, w.id]), ...openings.filter((o) => o.kind !== "void").map((o) => [levelOf(design, walls.find((w) => w.id === o.wallId).levelId).name, o.id]), ...design.slabs.map((s) => [levelOf(design, s.levelId).name, s.id]), ...design.roofs.map((r) => [levelOf(design, r.levelId).name, r.id])];
  const have = new Set(ifc.contained.flatMap((c) => c.members.map((m) => `${c.storey}|${m.tag}`)));
  const missing = expectContained.filter(([lvl, id]) => !have.has(`${lvl}|${id}`));
  row("every-element-is-contained-in-the-storey-of-its-level", missing.length === 0 && have.size === expectContained.length, missing.length ? `missing ${JSON.stringify(missing)}` : `${expectContained.length} containments, each element in its own level's storey`);
  const agg = ifc.aggregates.map((a) => a.relating).join(">");
  row("project-site-building-storey-aggregation-is-complete", ifc.aggregates.length === 3 && ifc.aggregates[0].related.length === 1 && ifc.aggregates[1].related.length === 1 && ifc.aggregates[2].related.length === design.levels.length, `${ifc.aggregates.length} aggregate relations (project > site > building > ${design.levels.length} storey)`);
  void text; void agg;
  return rows;
}

async function selectWallOnPlan(page, design, wall) {
  const svg = page.locator("svg.architect-plan"); await svg.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const t = thicknessOf(wall), len = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
  const nx = -(wall.b[1] - wall.a[1]) / len, ny = (wall.b[0] - wall.a[0]) / len;
  for (const along of [0.5, 0.3, 0.7]) for (const side of [0.25, -0.25]) {
    const px = wall.a[0] + (wall.b[0] - wall.a[0]) * along + nx * t * side, py = wall.a[1] + (wall.b[1] - wall.a[1]) * along + ny * t * side;
    const hit = await page.evaluate(([x, y, id]) => { const s = document.querySelector("svg.architect-plan"), q = s.createSVGPoint(); q.x = x; q.y = y; const p = q.matrixTransform(s.getScreenCTM()); const el = document.elementFromPoint(p.x, p.y); return { x: p.x, y: p.y, entity: el?.getAttribute?.("data-entity-id") ?? null, ok: el?.getAttribute?.("data-entity-id") === id && el.tagName === "path" }; }, [px, py, wall.id]);
    if (hit.ok) { await page.mouse.move(hit.x, hit.y); await page.mouse.click(hit.x, hit.y); await page.waitForTimeout(500); return { x: Math.round(hit.x), y: Math.round(hit.y), along, side }; }
  }
  return null;
}

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  let served = 0;
  if (MUTATION) {
    await context.route((url) => url.pathname.endsWith(MUTATION.module), async (route) => {
      const resp = await route.fetch(); const body = await resp.text(); const n = body.split(MUTATION.from).length - 1;
      if (n !== 1) { console.error(`mutation ${mutateName}: the served ${MUTATION.module} contains the old text ${n} times`); await route.fulfill({ response: resp, body }); return; }
      served += 1; await route.fulfill({ response: resp, body: body.replace(MUTATION.from, () => MUTATION.to) });
    });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
  }
  const reads = {};
  const exportIfc = async (label) => {
    const footer = page.locator("footer.arch-exchange"); await footer.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const button = footer.getByRole("button", { name: "Export IFC", exact: true });
    const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
    const file = join(shotDir, `${walk.name}-${label}.ifc`); await download.saveAs(file);
    const text = readFileSync(file, "utf8");
    await page.waitForTimeout(600);
    const status = flat((await footer.locator('[role="status"]').allTextContents()).join(" "));
    return { file, text, status, read: deepRead(file) };
  };
  const stageChecks = (stage, design, ex) => { for (const [id, pass, detail] of compare(design, ex.read, ex.text)) record(stage, id, pass, detail); };
  const gids = (ex) => JSON.stringify([...ex.read.globalIds].sort());
  const keyed = (ex) => JSON.stringify(Object.fromEntries([...ex.read.walls, ...ex.read.doors, ...ex.read.windows, ...ex.read.slabs, ...ex.read.roofs].map((x) => [x.tag, x.globalId])));
  try {
    console.log(`--- ${vp.name}`);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(800);
    const confirm = page.getByRole("button", { name: "Confirm design change", exact: true }); if (await confirm.count()) await confirm.click();
    await page.waitForTimeout(1500);
    const design0 = await designOf(page);
    record("S0", "the-demonstration-is-loaded", !!design0 && design0.walls.length === 5 && design0.openings.length === 3, `walls ${design0?.walls.length}, openings ${design0?.openings.length}, slabs ${design0?.slabs.length}, roofs ${design0?.roofs.length}, levels ${design0?.levels.length}; project "${design0?.name}"`);

    // ---------------------------------------------------------------- S1
    reads.a = await exportIfc("export-1");
    stageChecks("S1", design0, reads.a);
    observe(evidence, walk, "S1", "what-the-app-says-after-the-export", { status: reads.a.status, bytes: reads.a.text.length }, `status after the export: "${reads.a.status.slice(0, 260)}"; the file is ${reads.a.text.length} characters`);
    await shot(page, evidence, walk, "S1-after-export", page.locator("footer.arch-exchange"));

    // ---------------------------------------------------------------- S2
    reads.b = await exportIfc("export-2");
    const dropHeader = (t) => t.split("\n").filter((l) => !l.startsWith("FILE_NAME(")).join("\n");
    record("S2", "a-second-export-of-the-same-design-is-the-same-file-except-the-time-in-its-header", dropHeader(reads.a.text) === dropHeader(reads.b.text), `${reads.a.text.length} and ${reads.b.text.length} characters; lines differing ${reads.a.text.split("\n").filter((l, i) => l !== reads.b.text.split("\n")[i]).length} (the FILE_NAME line carries the export time)`);
    record("S2", "the-same-global-ids-came-back", gids(reads.a) === gids(reads.b), `${reads.a.read.globalIds.length} ids in both readings`);

    // ---------------------------------------------------------------- S3 edit through the inspector
    const wall1 = design0.walls[0];
    const clicked = await selectWallOnPlan(page, design0, wall1);
    record("S3", "wall-1-is-selected-by-a-real-click-on-the-plan", !!clicked && (await page.locator('label.arch-field:visible', { hasText: "Wall name" }).count()) > 0, clicked ? `clicked the plan at ${clicked.x},${clicked.y}; the inspector offers Wall name` : "no point of the wall could be clicked");
    const nameField = page.locator("label.arch-field:visible", { hasText: "Wall name" }).locator("input").first();
    await nameField.click(); await page.keyboard.press("Control+A"); await page.keyboard.insertText(HOSTILE); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    const heightField = page.locator("label.arch-field:visible", { hasText: "Wall height mm" }).locator("input").first();
    await heightField.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(NEW_HEIGHT)); await page.keyboard.press("Enter"); await page.waitForTimeout(700);
    const design1 = await designOf(page);
    const w1 = design1.walls.find((w) => w.id === wall1.id);
    record("S3", "the-edit-took-hold-in-the-stored-design-and-nothing-else-changed", w1?.name === HOSTILE && w1.height === NEW_HEIGHT && design1.walls.filter((w) => w.id !== wall1.id).every((w, i) => JSON.stringify(w) === JSON.stringify(design0.walls.find((x) => x.id === w.id))) && design1.openings.length === 3, `Wall 1 is now ${JSON.stringify(w1?.name)} at ${w1?.height} mm; the four other walls are as they were; revision ${design0.revision} -> ${design1.revision}`);
    await shot(page, evidence, walk, "S3-edit-in-the-inspector", nameField);

    // ---------------------------------------------------------------- S4
    reads.c = await exportIfc("export-3-after-edit");
    stageChecks("S4", design1, reads.c);
    record("S4", "every-element-keeps-the-global-id-it-had-before-the-edit", keyed(reads.a) === keyed(reads.c) && gids(reads.a) === gids(reads.c), `${reads.c.read.globalIds.length} ids; walls ${reads.a.read.walls.map((x) => x.globalId.slice(0, 6)).join(",")} before, ${reads.c.read.walls.map((x) => x.globalId.slice(0, 6)).join(",")} after`);
    const wRead = reads.c.read.walls.find((w) => w.tag === wall1.id);
    record("S4", "the-name-with-an-apostrophe-quotes-and-non-ASCII-letters-comes-back-character-for-character", wRead?.name === HOSTILE, `read back ${JSON.stringify(wRead?.name)}; sent ${JSON.stringify(HOSTILE)}`);
    record("S4", "the-file-spells-the-name-in-STEP-escapes", reads.c.text.includes("'Brick''s \"north\" wall - Caf\\X2\\00E9\\X0\\ \\X2\\00DC\\X0\\nit'"), `the wall line holds ${JSON.stringify((reads.c.text.match(/IFCWALL\([^;]*?Brick[^;]{0,80}/) ?? [""])[0].slice(0, 120))}`);
    await shot(page, evidence, walk, "S4-after-the-edited-export", page.locator("footer.arch-exchange"));

    // ---------------------------------------------------------------- S5 reload, export again
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
    const wasReadOnly = !!(await page.getByRole("button", { name: "Take Over Session" }).count());
    if (wasReadOnly) { await page.getByRole("button", { name: "Take Over Session" }).click(); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 }); await page.waitForTimeout(1500); }
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.locator("svg.architect-plan").waitFor(); await page.waitForTimeout(800);
    const design2 = await designOf(page);
    reads.d = await exportIfc("export-4-after-reload");
    record("S5", "after-a-reload-the-design-is-the-edited-design", JSON.stringify(design2.walls) === JSON.stringify(design1.walls), `Wall 1 ${JSON.stringify(design2.walls[0].name)} at ${design2.walls[0].height} mm${wasReadOnly ? " (the reload opened read-only; Take Over Session was needed)" : ""}`);
    record("S5", "after-a-reload-every-global-id-is-still-the-same", keyed(reads.a) === keyed(reads.d), `${reads.d.read.globalIds.length} ids`);
    record("S5", "after-a-reload-the-read-back-still-equals-the-edited-design", compare(design2, reads.d.read, reads.d.text).every((r) => r[1]), `${compare(design2, reads.d.read, reads.d.text).filter((r) => !r[1]).map((r) => r[0]).join(", ") || "all rows"}`);
    if (MUTATION) record("end", "the-changed-module-was-served", served >= 1, `${mutateName}: ${MUTATION.module} was served changed ${served} time(s)`);
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.i03-ifc-deep/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/architect/ifc.ts", "src/studio/architect/ArchitectCadExchange.tsx", "src/studio/architect/exchange.ts", "src/studio/architect/exchangeReports.ts"] });
evidence.observations = []; evidence.hostileName = HOSTILE;
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) await walkOne(browser, vp, evidence); } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, observations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `i03-ifc-deep-${tag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`i03-ifc-deep ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
