// Browser check for the X-Ray studio. Needs the dev server running (BASE, default http://127.0.0.1:8091/),
// Playwright (a devDependency) and the fixtures from `python scripts/browser-checks/prepare.py`.
// Screenshots go to $XRAY_SHOTS (default test-results/browser-checks/<name>). See README.md.
const path = require("node:path");
const FIXTURES = process.env.XRAY_FIXTURES || path.resolve(__dirname, "../../test-results/browser-checks/fixtures");
const SHOTS = process.env.XRAY_SHOTS || path.resolve(__dirname, "../../test-results/browser-checks");
const DEMO_DXF = path.resolve(__dirname, "../../engine/fixtures/cad/demo-house.dxf");
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = SHOTS + "/snap";
fs.mkdirSync(OUT, { recursive: true });
const TMP = FIXTURES.split(path.sep).join("/");
const DXF = DEMO_DXF;
const PDF = `${TMP}/dh-lw.pdf`;
const MAP = JSON.parse(fs.readFileSync(`${TMP}/dh/demo-house.view.json`, "utf8"));
const BASE = process.argv[3] || process.env.BASE || "http://127.0.0.1:8091/";
const WHICH = process.argv[2] || "all";
const pg = MAP.pages[0];
const boxes = Object.values(MAP.handles).sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
const wall = boxes[1]; // the 14 x 9 m outer wall: [x0, y0, x1, y1] in page points, y down
const TL = [wall[0], wall[1]], TR = [wall[2], wall[1]], BL = [wall[0], wall[3]], BR = [wall[2], wall[3]];
const LW = JSON.parse(fs.readFileSync(`${TMP}/dh/lw.json`, "utf8"));
const ENDS = []; for (let i = 0; i < LW.lines.length; i += 2) ENDS.push([LW.lines[i], LW.lines[i + 1]]);
const isRealEnd = (pt) => ENDS.some(e => Math.hypot(e[0] - pt.x, e[1] - pt.y) < 0.02);
let failures = 0;
const check = (name, ok, detail = "") => { if (!ok) failures += 1; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`); };
const near = (a, b, eps) => Math.abs(a - b) <= eps;

async function setup(file) {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on("console", m => m.type() === "error" && errs.push(m.text().slice(0, 160)));
  p.on("pageerror", e => errs.push(String(e.message).slice(0, 160)));
  p.on("dialog", d => d.accept());
  await p.goto(BASE, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3000);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /Open drawing/ }).first().click()]);
  await fc.setFiles(file);
  await p.waitForTimeout(9000);
  const rect = () => p.evaluate(() => { const e = document.querySelector("canvas"); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: e.clientWidth, h: e.clientHeight }; });
  const frame = async () => {
    const r = await rect(); const inset = Math.min(16, r.w / 8, r.h / 8);
    const f = Math.min((r.w - 2 * inset) / pg.widthPt, (r.h - 2 * inset) / pg.heightPt);
    return { r, f, ox: r.w / 2 - (pg.widthPt / 2) * f, oy: r.h / 2 - (pg.heightPt / 2) * f };
  };
  // page point (+ screen pixel offset) -> screen position, measured fresh each time
  const at = async (pt, dx = 0, dy = 0) => { const { r, f, ox, oy } = await frame(); return [r.x + pt[0] * f + ox + dx, r.y + pt[1] * f + oy + dy]; };
  const toPt = async (sx, sy) => { const { r, f, ox, oy } = await frame(); return [(sx - r.x - ox) / f, (sy - r.y - oy) / f]; };
  const click = async (pt, dx = 0, dy = 0) => { const [x, y] = await at(pt, dx, dy); await p.mouse.move(x, y); await p.waitForTimeout(150); await p.mouse.click(x, y); await p.waitForTimeout(350); };
  const job = () => p.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const v = localStorage.getItem(localStorage.key(i)); if (v && v.includes('"runs"') && v.includes('"calibrations"')) { try { const j = JSON.parse(v); return j.job || j; } catch (e) {} } } return null; });
  const status = () => p.locator(".linework-status").innerText().catch(() => "(none)");
  return { browser, p, errs, at, toPt, click, job, status };
}

async function finishRun(p) {
  await p.getByRole("button", { name: /Finish trace/ }).first().click();
  await p.waitForTimeout(700);
}

async function cadCase() {
  console.log("\n=== CAD sheet (DXF) ===");
  const t = await setup(DXF);
  const { p } = t;
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await p.waitForTimeout(2000);
  const s0 = await t.status();
  check("status line names the CAD drawing", /Snapping to [\d,]+ lines from the CAD drawing/.test(s0), s0);
  await p.getByRole("button", { name: /Use drawing scale 1:/ }).first().click();
  await p.waitForTimeout(1500);

  // 1. A sloppy click near a corner records the exact corner (endpoint snap).
  await p.getByRole("button", { name: /^Run/ }).first().click();
  const [hx, hy] = await t.at(TL, -5, -4);
  await p.mouse.move(hx, hy); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/cad-1-endpoint-hover.png` });
  await t.click(TL, -5, -4);
  await t.click(TR, -0.4, 0);
  await finishRun(p);
  let job = await t.job();
  let run = job?.runs?.[0];
  check("a run exists", Boolean(run), JSON.stringify(run?.points));
  if (run) {
    check("start is exactly the top-left corner", near(run.points[0].x, TL[0], 0.02) && near(run.points[0].y, TL[1], 0.02), JSON.stringify(run.points[0]) + " vs " + TL);
    check("a sloppy click lands on a real endpoint of the drawing", isRealEnd(run.points[0]), JSON.stringify(run.points[0]));
    check("end is exactly the top-right corner", near(run.points[1].x, TR[0], 0.02) && near(run.points[1].y, TR[1], 0.02), JSON.stringify(run.points[1]) + " vs " + TR);
    check("so the wall measures 14.00 m", near(run.lengthM, 14, 0.005), `lengthM=${run.lengthM}`);
  }

  // 2. Snap off: the same sloppy click is recorded as clicked.
  await p.keyboard.press("s");
  await p.waitForTimeout(200);
  await p.getByRole("button", { name: /^Run/ }).first().click();
  await t.click(BL, -6, 5);
  await t.click(BR, 5, 6);
  await finishRun(p);
  job = await t.job();
  const raw = job?.runs?.[1];
  check("with snap off the point is where you clicked (not the corner)", Boolean(raw) && !near(raw.points[0].x, BL[0], 0.5), JSON.stringify(raw?.points?.[0]));
  await p.keyboard.press("s");
  await p.waitForTimeout(200);

  // 3. Ortho holds a drag exactly horizontal (snap off to isolate the lock).
  await p.keyboard.press("s");
  await p.getByRole("button", { name: /^Run/ }).first().click();
  await t.click(TL, 20, 40);
  await p.keyboard.press("o");
  await p.waitForTimeout(200);
  const orthoLabel = await p.getByRole("button", { name: /Ortho/ }).first().innerText();
  check("O switches the toolbar to Ortho", /Ortho/.test(orthoLabel), orthoLabel.replace(/\s+/g, " "));
  const [ox2, oy2] = await t.at(TL, 150, 52);
  await p.mouse.move(ox2, oy2); await p.waitForTimeout(250);
  await p.screenshot({ path: `${OUT}/cad-2-ortho-guide.png` });
  await p.mouse.click(ox2, oy2); await p.waitForTimeout(350);
  await finishRun(p);
  job = await t.job();
  const ortho = job?.runs?.[2];
  if (ortho) {
    check("ortho: second point has exactly the first point's y", ortho.points[1].y === ortho.points[0].y, JSON.stringify(ortho.points));
    const rawClick = await t.toPt(ox2, oy2);
    check("ortho: it kept the distance travelled along the axis", near(ortho.points[1].x, rawClick[0], 5), `x=${ortho.points[1].x.toFixed(2)} clicked≈${rawClick[0].toFixed(2)}`);
  } else check("ortho run exists", false);

  // 4. Polar 45 deg: a near-diagonal drag lands on exactly 45 degrees.
  await p.keyboard.press("o");
  await p.waitForTimeout(200);
  const pol = await p.getByRole("button", { name: /Polar/ }).first().innerText();
  check("O again switches to Polar", /Polar/.test(pol), pol.replace(/\s+/g, " "));
  await p.getByLabel("Polar angle step").selectOption("45");
  await p.getByRole("button", { name: /^Run/ }).first().click();
  await t.click(TL, 20, 60);
  await t.click(TL, 20 + 120, 60 + 115);
  await finishRun(p);
  job = await t.job();
  const polar = job?.runs?.[3];
  if (polar) {
    const dx = polar.points[1].x - polar.points[0].x, dy = polar.points[1].y - polar.points[0].y;
    check("polar: exactly 45 degrees", near(Math.abs(dx), Math.abs(dy), 1e-6) && dx > 0 && dy > 0, `dx=${dx.toFixed(4)} dy=${dy.toFixed(4)}`);
  } else check("polar run exists", false);
  // a drag far from any step stays free
  await p.getByRole("button", { name: /^Run/ }).first().click();
  await t.click(TL, 20, 60);
  await t.click(TL, 20 + 120, 60 + 48);
  await finishRun(p);
  job = await t.job();
  const free = job?.runs?.[4];
  if (free) {
    const dx = free.points[1].x - free.points[0].x, dy = free.points[1].y - free.points[0].y;
    check("polar: an angle between steps is left alone", !near(Math.abs(dx), Math.abs(dy), 1) && Math.abs(Math.atan2(dy, dx) * 180 / Math.PI - 21.8) < 3, `${(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(2)} deg`);
  }
  await p.keyboard.press("o"); // back to free
  await p.keyboard.press("s"); // snap back on
  await p.waitForTimeout(200);

  // 5. Ortho + snap: an endpoint under the cursor still wins, so the corner is exact.
  await p.keyboard.press("o");
  await p.getByRole("button", { name: /^Run/ }).first().click();
  await t.click(BL, 0.4, -0.4);
  await t.click(BR, -0.4, -0.4);
  await finishRun(p);
  job = await t.job();
  const both = job?.runs?.[5];
  if (both) {
    check("ortho + snap: first point is the exact corner", near(both.points[0].x, BL[0], 0.02) && near(both.points[0].y, BL[1], 0.02), JSON.stringify(both.points[0]));
    check("ortho + snap: an endpoint under the cursor wins", near(both.points[1].x, BR[0], 0.02) && near(both.points[1].y, BR[1], 0.02), JSON.stringify(both.points[1]));
  } else check("ortho+snap run exists", false);
  await p.keyboard.press("o"); await p.keyboard.press("o");

  // 6. A marker is placed exactly where it is clicked (it marks an object, not a line end).
  await p.keyboard.press("k");
  const [mx, my] = await t.at(TR, -9, 7);
  await p.mouse.click(mx, my); await p.waitForTimeout(350);
  const want = await t.toPt(mx, my);
  job = await t.job();
  const m = (job?.annotations ?? []).find(a => a.kind === "marker");
  check("a marker lands exactly where it was clicked, not on the nearby corner", Boolean(m) && near(m.points[0].x, want[0], 0.05) && near(m.points[0].y, want[1], 0.05) && !near(m.points[0].x, TR[0], 1), JSON.stringify(m?.points?.[0]) + " vs click " + want.map(v => v.toFixed(2)));
  // two close markers on the same line end both count (they used to collapse onto one point)
  await t.click(TR, -9, 17);
  job = await t.job();
  check("two close markers are two markers", (job?.annotations ?? []).filter(a => a.kind === "marker").length === 2);

  await p.screenshot({ path: `${OUT}/cad-3-final.png` });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  check("no horizontal overflow", !overflow);
  check("no console/page errors", t.errs.length === 0, JSON.stringify(t.errs.slice(0, 3)));
  await t.browser.close();
}

async function pdfCase() {
  console.log("\n=== The same drawing as a plain PDF ===");
  const t = await setup(PDF);
  const { p } = t;
  await p.waitForTimeout(2500);
  await p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(1500);
  const s0 = await t.status();
  check("status line names the PDF", /Snapping to [\d,]+ lines from this PDF/.test(s0), s0);
  const n = Number(/Snapping to ([\d,]+) lines/.exec(s0)?.[1].replace(/,/g, "") ?? 0);
  check("dashed lines were joined (not 47,000 pieces); arcs stay as their drawn vertices", n >= 79 && n <= 400, `n=${n}`);

  // calibrate by picking the two ends of the 14 m wall with sloppy clicks: snapping makes them exact
  await p.getByLabel("Known distance").fill("14");
  await p.getByRole("button", { name: "Pick two points" }).click();
  await p.waitForTimeout(500);
  const [hx, hy] = await t.at(TL, -5, -5);
  await p.mouse.move(hx, hy); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/pdf-1-calibration-hover.png` });
  await t.click(TL, -5, -5);
  await t.click(TR, -0.4, 0);
  await p.waitForTimeout(500);
  const candidate = p.locator(".calibration-candidate-list input[type=radio]").first();
  if (await candidate.count()) await candidate.check().catch(() => {});
  await p.getByRole("button", { name: "Lock scale" }).click();
  await p.waitForTimeout(800);
  let job = await t.job();
  const cal = job?.calibrations?.[0];
  const exact = (14 / (TR[0] - TL[0]));
  check("calibration locked", Boolean(cal?.locked));
  if (cal) check("calibration from snapped clicks equals the exact scale", Math.abs(cal.metresPerUnit - exact) / exact < 1e-4, `${cal.metresPerUnit} vs ${exact}`);

  await p.getByRole("button", { name: /^Run/ }).first().click();
  await t.click(TL, -5, -4);
  await t.click(TR, -0.4, 0);
  await finishRun(p);
  job = await t.job();
  const run = job?.runs?.[0];
  if (run) {
    check("PDF: start is the exact corner", near(run.points[0].x, TL[0], 0.05) && near(run.points[0].y, TL[1], 0.05), JSON.stringify(run.points[0]) + " vs " + TL);
    check("PDF: end is the exact corner", near(run.points[1].x, TR[0], 0.05) && near(run.points[1].y, TR[1], 0.05), JSON.stringify(run.points[1]) + " vs " + TR);
    check("PDF: the wall measures 14.00 m", near(run.lengthM, 14, 0.01), `lengthM=${run.lengthM}`);
  } else check("PDF run exists", false);
  await p.screenshot({ path: `${OUT}/pdf-2-final.png` });
  check("no console/page errors", t.errs.length === 0, JSON.stringify(t.errs.slice(0, 3)));
  await t.browser.close();
}

async function scanCase() {
  console.log("\n=== A PDF with no vector lines ===");
  const file = `${TMP}/no-vectors.pdf`;
  const content = "BT /F1 24 Tf 40 100 Td (Scanned sheet - no vectors) Tj ET";
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let out = "%PDF-1.4\n"; const offs = [];
  objs.forEach((b, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const xr = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offs) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF\n`;
  fs.writeFileSync(file, out);
  const t = await setup(file);
  await t.p.waitForTimeout(2500);
  await t.p.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
  await t.p.waitForTimeout(1500);
  const s = await t.status();
  check("says there are no vector lines, without erroring", /no vector lines to snap to/.test(s), s);
  await t.p.screenshot({ path: `${OUT}/scan-1.png` });
  check("no console/page errors", t.errs.length === 0, JSON.stringify(t.errs.slice(0, 3)));
  await t.browser.close();
}

(async () => {
  if (WHICH === "all" || WHICH === "cad") await cadCase();
  if (WHICH === "all" || WHICH === "pdf") await pdfCase();
  if (WHICH === "all" || WHICH === "scan") await scanCase();
  console.log(failures ? `\n${failures} CHECK(S) FAILED` : "\nALL CHECKS PASSED");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("SCRIPT ERROR:", e.message.split("\n")[0]); process.exit(2); });
