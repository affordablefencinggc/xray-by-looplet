// H-09 fire coverage and demand keep their edition and jurisdiction (wk-h09, 2026-11-05). PROOF ONLY: no source change is kept.
//
// Row sentence: "Reviewed coverage and demand calculations retain edition/jurisdiction."
//
// Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer clicks
// (Playwright locator clicks), real keyboard input (key presses) and real mouse-wheel scrolling to bring each cell into view.
// Captures are viewport captures taken with the cells they are about inside the visible area.
//
// The journey on the fire worksheet (zone Z1 100 m2, heads H1 60 m2 and H2 40 m2, 5 mm/min over 72 m2, 2 L/s hose allowance, supply):
//   nothing stated -> says so; a standard and jurisdiction with no edition -> still says so and a review is refused; the edition
//   stated -> kept with the result; a typed review recorded -> the stored record read back and its fingerprint recomputed by an
//   independent implementation; then each stated part (edition, jurisdiction, standard), a head's coverage, the zone area, the
//   design density, the area of operation and the supply changed after the review -> out of date, and put back -> reviewed again;
//   an edition cleared -> says so, review cannot be recorded; a reload keeps all; the stored record tampered -> never reads reviewed.
//   The demand arithmetic and the coverage comparison are recomputed in this file (BigInt hundredths) and compared with the screen.
//
// The fire worksheet has no CSV, PDF or sealed-package export (checked in src: no download code, no fire entry in deliveryRecord.ts),
// so the independent read of the retained record is the stored draft (browser storage) and its recomputed fingerprint.
//
// --expect-red=<name>: applies ONE temporary break to src (restored byte for byte in a finally), runs the same journey at both
// sizes and passes only if exactly the predicted checks fail.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8125/";
const redArg = args.find((a) => a.startsWith("--expect-red="));
const redName = redArg ? redArg.slice("--expect-red=".length) : null;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (a) => { try { return execFileSync("git", a, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const FORM = "src/studio/industries/fire/fireForm.ts", DEMAND = "src/studio/industries/fire/fireDemand.ts", RESULT = "src/studio/industries/fire/FireDraftResult.tsx";

// ---- the temporary breaks (one per run), and the checks each must turn red ----------------------
const BREAKS = {
  "edition-not-shown": { layer: "result display (the Worked to sentence, FireDraftResult.tsx)", file: RESULT,
    edits: [["`Worked to ${result.demand.basis.standard}, ${result.demand.basis.edition}, ${result.demand.basis.jurisdiction} (as you state it).`", "`Worked to ${result.demand.basis.standard}, ${result.demand.basis.jurisdiction} (as you state it).` /* H09-RED-edition-not-shown */"]],
    predicted: ["basis-line-with-edition", "basis-line-with-review", "edition-change-shown", "reload-basis-line", "tamper-edition-shown"] },
  "edition-not-in-fingerprint": { layer: "review binding (the fingerprint leaves the edition out, fireForm.ts checkedInputs)", file: FORM,
    edits: [["fingerprint: fireFingerprint({ schedule, basis, demand }) };", "fingerprint: fireFingerprint({ schedule, basis: basis === null ? null : { standard: basis.standard, jurisdiction: basis.jurisdiction }, demand }) }; /* H09-RED-edition-not-in-fingerprint */"]],
    predicted: ["fingerprint-recomputed", "edition-change-stales", "tamper-edition-not-reviewed"] },
  "demand-omits-hose": { layer: "demand arithmetic (the total leaves the hose allowance out, fireDemand.ts)", file: DEMAND,
    edits: [["const totalLpm4 = sprinklerLpm4 === null ? null : sprinklerLpm4 + hoseLpm4;", "const totalLpm4 = sprinklerLpm4 === null ? null : sprinklerLpm4 /* H09-RED-demand-omits-hose */;"]],
    predicted: ["arith-short", "arith-equal-covers", "arith-covers", "arith-density", "arith-area-of-operation", "arith-supply-short", "arith-supply-covers"] },
  "coverage-not-in-fingerprint": { layer: "review binding (the fingerprint leaves the coverage schedule out, fireForm.ts checkedInputs)", file: FORM,
    edits: [["fingerprint: fireFingerprint({ schedule, basis, demand }) };", "fingerprint: fireFingerprint({ schedule: null, basis, demand }) }; /* H09-RED-coverage-not-in-fingerprint */"]],
    predicted: ["fingerprint-recomputed", "coverage-change-stales", "zone-area-change-stales"] },
  "review-without-basis": { layer: "review gate (recordFireReview no longer needs a stated basis, fireForm.ts)", file: FORM,
    edits: [['if (checked.basis === null) throw Error("State the standard, edition and jurisdiction before recording a review.");', 'if (false /* H09-RED-review-without-basis */) throw Error("State the standard, edition and jurisdiction before recording a review.");']],
    predicted: ["review-refused-without-edition", "refused-leaves-no-record", "view-refused", "not-reviewed-before-record", "cleared-edition-record-refused", "view-cleared-refused", "cleared-edition-restored-reviewed"] },
  "unstated-silent": { layer: "issue list (the basis-not-stated issue is never raised, fireDemand.ts)", file: DEMAND,
    edits: [['if (basis === null) issues.push({ kind: "basis-not-stated" });', 'if (false /* H09-RED-unstated-silent */) issues.push({ kind: "basis-not-stated" });']],
    predicted: ["unstated-issue", "partial-basis-issue", "cleared-edition-issue"] },
};
if (redName && !BREAKS[redName]) throw new Error(`unknown break ${redName}; known: ${Object.keys(BREAKS).join(", ")}`);
const runsName = redName ? join("runs-red", redName) : "runs";

const evidence = {
  schema: "xray.fire.record-edition-jurisdiction/v1", baseUrl, expectRed: redName, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "Playwright locator clicks (trusted mouse events at the control), real key presses, mouse-wheel scrolling to bring cells into view; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
if (redName) evidence.break = { name: redName, layer: BREAKS[redName].layer, file: BREAKS[redName].file, predicted: BREAKS[redName].predicted };
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
const msg = (e) => String(e?.message ?? e).split("\n").slice(0, 4).join(" ").slice(0, 700);
const squash = (t) => t.replace(/\s+/g, " ").trim();

// ---- independent arithmetic (BigInt hundredths; not the app's code) ------------------------------
const hund = (s) => { const [i, f = ""] = String(s).split("."); return BigInt(i + (f + "00").slice(0, 2)); };
const trim0 = (s) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);
const fmtScaled = (n, decimals) => { const neg = n < 0n; const abs = (neg ? -n : n).toString().padStart(decimals + 1, "0"); return (neg ? "-" : "") + trim0(`${abs.slice(0, abs.length - decimals)}.${abs.slice(abs.length - decimals)}`); };
const divRound = (num, den) => (num * 2n + den) / (den * 2n); // round half up, non-negative
function expectedDemand(m) {
  const lpm4 = hund(m.density) * hund(m.area);                       // L/min x 1e4
  const hose100 = m.hose === "" ? 0n : hund(m.hose);                // L/s x 100
  const totalNum = lpm4 + hose100 * 6000n;                          // L/s x 600000
  const sprinklerLs3 = divRound(lpm4, 600n), totalLs3 = divRound(totalNum, 600n);
  const out = { sprinkler: `${fmtScaled(lpm4, 4)} L/min (${fmtScaled(sprinklerLs3, 3)} L/s)`, hose: m.hose === "" ? "Not stated" : `${trim0(String(Number(m.hose)))} L/s`, total: `${fmtScaled(totalLs3, 3)} L/s`, supplyIssue: null };
  if (m.supply === "") { out.available = "Not stated"; out.supply = "Not stated"; return out; }
  out.available = `${trim0(String(Number(m.supply)))} L/s`;
  const covers = hund(m.supply) * 6000n >= totalNum;
  out.supply = covers ? "Covers the demand" : "Short of the demand";
  if (!covers) out.supplyIssue = `The available flow of ${trim0(String(Number(m.supply)))} L/s is less than the demand of ${fmtScaled(totalLs3, 3)} L/s.`;
  return out;
}
function expectedCoverage(m) {
  const area = hund(m.zoneArea); let sum = 0n; for (const h of m.heads) sum += hund(h.cov);
  const covered = sum >= area;
  return { row: [m.zoneId, trim0(String(Number(m.zoneArea))), String(m.heads.length), fmtScaled(sum, 2), covered ? "Yes" : "No", "0", "Unknown", "Unknown"],
    issue: covered ? null : `Zone ${m.zoneId}: the heads cover ${fmtScaled(sum, 2)} m2 but the zone is ${trim0(String(Number(m.zoneArea)))} m2.` };
}
// The fingerprint a review of the typed inputs would carry, worked out here: FNV-1a 64 over a canonical (sorted-key) text of
// { schedule, basis, demand }, a basis counting only when all three parts are stated. (Re-implemented from the stated rule, not imported.)
const canon = (v) => Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v !== null && typeof v === "object" ? `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}` : JSON.stringify(v);
function fnv64(text) { let h = 0xcbf29ce484222325n; for (const b of Buffer.from(text, "utf8")) { h ^= BigInt(b); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; } return h.toString(16).padStart(16, "0"); }
function modelFingerprint(m) {
  const op = (value, ref) => ({ value: Number(value), sourceReference: ref.trim() });
  const schedule = { zones: [{ zoneId: m.zoneId, areaM2: op(m.zoneArea, m.zoneRef) }], heads: m.heads.map((h) => ({ headId: h.id, zoneId: h.zone, coverageM2: op(h.cov, m.headRef) })), hydrants: [] };
  const b = m.basis; const stated = [b.standard, b.edition, b.jurisdiction].every((p) => p.trim() !== "");
  const basis = stated ? { standard: b.standard.trim(), edition: b.edition.trim(), jurisdiction: b.jurisdiction.trim() } : null;
  const demand = { designDensityMmPerMin: op(m.density, m.refs.density), areaOfOperationM2: op(m.area, m.refs.area), hoseAllowanceLs: op(m.hose, m.refs.hose), availableFlowLs: op(m.supply, m.refs.supply) };
  return fnv64(canon({ schedule, basis, demand }));
}

// ---- the temporary break: apply, serve-check, restore byte for byte -----------------------------
const breakState = redName ? { file: join(repoRoot, BREAKS[redName].file), original: null, hashBefore: null } : null;
const blob = (rel) => git(["hash-object", rel]);
const servedUrl = () => new URL(`/${BREAKS[redName].file}`, baseUrl).href;
const served = () => fetch(servedUrl(), { headers: { "cache-control": "no-cache" } }).then((r) => r.text()).catch(() => "");
async function servedChanged(reference, wantEqual) {
  for (let i = 0; i < 40; i++) { const t = await served(); if ((t === reference) === wantEqual && t !== "") return sha(t); await new Promise((r) => setTimeout(r, 500)); }
  return null;
}
async function applyBreak() {
  const b = BREAKS[redName];
  breakState.original = readFileSync(breakState.file);
  breakState.hashBefore = blob(b.file);
  breakState.servedBase = await served();
  let text = breakState.original.toString("utf8");
  for (const [from, to] of b.edits) {
    const count = text.split(from).length - 1;
    if (count !== 1) throw new Error(`break "${redName}": expected exactly one match, found ${count}: ${from.slice(0, 80)}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(breakState.file, text, "utf8");
  evidence.break.applied = { hashBefore: breakState.hashBefore, hashBroken: blob(b.file) };
  evidence.break.servedBaseSha256 = sha(breakState.servedBase);
  evidence.break.servedBrokenSha256 = await servedChanged(breakState.servedBase, false);
  if (!evidence.break.servedBrokenSha256) throw new Error("the dev server did not serve the broken module");
}
async function restoreBreak() {
  if (!breakState?.original) return;
  writeFileSync(breakState.file, breakState.original);
  const b = BREAKS[redName];
  evidence.break.restored = { hashAfter: blob(b.file), identical: blob(b.file) === breakState.hashBefore, srcDiff: git(["diff", "--stat", "--", "src"]), srcStatus: git(["status", "--porcelain", "--", "src"]),
    bytesIdentical: readFileSync(breakState.file).equals(breakState.original) };
  evidence.break.servedRestoredSha256 = await servedChanged(breakState.servedBase, true);
  evidence.break.servedRestoredEqualsBase = evidence.break.servedRestoredSha256 === evidence.break.servedBaseSha256;
}
process.on("SIGINT", () => { try { if (breakState?.original) writeFileSync(breakState.file, breakState.original); } catch { /* best effort */ } process.exit(130); });

let currentContext = null;
const REVIEWER = "QA Reviewer (typed, not verified)", REVIEW_DATE = "2026-11-05";
const BASIS_OK = { standard: "QA synthetic sprinkler standard", edition: "Edition 3 (2025)", jurisdiction: "QA synthetic state" };
const NOT_STATED = "Design basis: not stated.";
const NOT_STATED_ISSUE = "No standard, edition and jurisdiction is stated, so these figures are not tied to a design basis.";
const REFUSAL = "State the standard, edition and jurisdiction before recording a review.";
const workedTo = (b) => `Worked to ${b.standard}, ${b.edition}, ${b.jurisdiction} (as you state it).`;
const REVIEWED = `Reviewed by ${REVIEWER} on ${REVIEW_DATE}, against the figures and basis above.`;
const STALE = `Review out of date: ${REVIEWER} on ${REVIEW_DATE} reviewed different figures or a different basis.`;
const STALE_ISSUE = `The review by ${REVIEWER} on ${REVIEW_DATE} was of different figures or a different basis. Review again.`;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], observations: [], stored: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-h09-fire-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  // A check never aborts the journey: it records pass or fail so a red run can be compared with its prediction.
  const check = async (id, fn) => { try { const detail = await fn(); run.checks.push({ id, pass: true, ...(detail ?? {}) }); } catch (e) { run.checks.push({ id, pass: false, error: msg(e) }); } };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  // Real key presses: select what is there, then type the new text (or delete it).
  const type = async (locator, value) => {
    await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A");
    if (value === "") await locator.press("Backspace"); else await locator.pressSequentially(value, { delay: 3 });
    await page.waitForTimeout(60);
  };
  const shot = async (file, label, extra = {}) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName.replaceAll("\\", "/")}/${spec.name}/${file}`, label, viewport: page.viewportSize(), kind: "viewport", bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes), ...extra });
  };
  let form;
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  const openWorksheet = async () => {
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((e) => e.open))) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("fire");
    form = workbench.locator("form[data-fire-worksheet]");
    await form.waitFor();
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate fire draft", exact: true })); await form.locator('[data-fire-section="demand"]').waitFor(); };
  const demandSection = () => form.locator('[data-fire-section="demand"]');
  const coverageSection = () => form.locator('[data-fire-section="sprinkler-hydrant"]');
  const textOf = async (locator) => ((await locator.count()) ? squash(await locator.first().innerText()) : "");
  const basisLine = () => textOf(form.locator("[data-fire-basis]"));
  const reviewLine = () => textOf(form.locator("[data-fire-review]"));
  const recordLine = () => textOf(form.locator("[data-fire-review-record]"));
  const demandRows = async () => {
    const out = {}; const trs = demandSection().locator("table tbody tr"); const n = await trs.count();
    for (let i = 0; i < n; i++) { const cells = (await trs.nth(i).locator("th, td").allInnerTexts()).map(squash); out[cells[0]] = cells.slice(1); }
    return out;
  };
  const demandIssues = async () => (await demandSection().locator("ul li").allInnerTexts()).map(squash);
  const coverageRow = async () => (await coverageSection().locator("table tbody tr").first().locator("th, td").allInnerTexts()).map(squash);
  const coverageIssues = async () => (await coverageSection().locator("ul li").allInnerTexts()).map(squash);
  const reviewAlert = () => section("Review").getByRole("alert");

  // ---- the typed inputs, mirrored in a model so the arithmetic and the fingerprint can be worked independently ----
  const M = { zoneId: "Z1", zoneArea: "100", zoneRef: "QA synthetic floor plan", headRef: "QA synthetic head data sheet", heads: [{ id: "H1", zone: "Z1", cov: "60" }, { id: "H2", zone: "Z1", cov: "40" }],
    basis: { standard: "", edition: "", jurisdiction: "" },
    density: "5", area: "72", hose: "2", supply: "7.99",
    refs: { density: "QA synthetic design brief, hazard table", area: "QA synthetic design brief", hose: "QA synthetic hydrant brief", supply: "QA synthetic flow test, 2026-10-01" } };
  const fillRef = async (scope, label, ref) => { const f = scope.getByLabel(`${label} source reference`, { exact: true }); await f.scrollIntoViewIfNeeded(); await f.click(); await f.fill(ref); };
  const setBasis = async (part, value) => { M.basis[part] = value; await type(section("Design basis").getByLabel({ standard: "Standard", edition: "Edition", jurisdiction: "Jurisdiction" }[part], { exact: true }), value); };
  const DEM = { density: "Design density (mm/min)", area: "Area of operation (m2)", hose: "Hose allowance (L/s, optional)", supply: "Available flow (L/s, optional)" };
  const setDemand = async (key, value) => { M[key] = value; await type(section("Sprinkler and hose demand").getByLabel(DEM[key], { exact: true }), value); };
  const setHead = async (index, value) => { M.heads[index - 1].cov = value; await type(section(`Head ${index}`).getByLabel("Head coverage (m2)", { exact: true }), value); };
  const setZoneArea = async (value) => { M.zoneArea = value; await type(section("Zone 1").getByLabel("Zone area (m2)", { exact: true }), value); };
  const record = async (name = REVIEWER, date = REVIEW_DATE) => {
    const review = section("Review");
    await type(review.getByLabel("Reviewer (typed, not verified)", { exact: true }), name);
    await type(review.getByLabel("Review date", { exact: true }), date);
    await press(review.getByRole("button", { name: "Record review of these figures", exact: true }));
  };
  const saved = async () => { for (let i = 0; i < 40; i++) { if ((await page.locator('.industry-draft-host').first().getAttribute("data-draft-save")) === "saved") break; await page.waitForTimeout(100); } await page.waitForTimeout(150); };
  const readStored = async () => {
    await saved();
    return page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) return null; const lib = JSON.parse(localStorage.getItem(key)); const slot = lib.drafts?.fire;
      return slot ? { key, revision: slot.revision, basis: slot.form.basis ?? null, review: slot.form.review ?? null, form: slot.form } : null;
    });
  };

  // ---- viewport captures with the cells in view, scrolled with the real wheel ----------------------------------
  const SAFE_TOP = 190;
  async function inViewState(targets) {
    const vp = page.viewportSize(); const bottom = vp.height - 80; const out = [];
    for (const t of targets) {
      const b = await t.boundingBox(); if (!b) { out.push({ box: null, topmost: false, inside: false, text: "" }); continue; }
      const topmost = await t.evaluate((el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + Math.min(r.width / 2, 200), r.top + r.height / 2); return hit === el || el.contains(hit); });
      out.push({ box: b, topmost, inside: b.y >= SAFE_TOP && b.y + b.height <= bottom && b.x >= 0 && b.x + b.width <= vp.width, text: squash(await t.innerText()).slice(0, 160) });
    }
    return out;
  }
  async function bring(targets) {
    const vp = page.viewportSize(); const bottom = vp.height - 80; let wheels = 0;
    const fb = await form.boundingBox(); const mx = Math.round(Math.min(Math.max((fb?.x ?? 0) + (fb?.width ?? vp.width) / 2, 10), vp.width - 10)), my = Math.round(vp.height / 2);
    await targets[0].evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(150);
    await page.mouse.move(mx, my); await page.mouse.wheel(0, -260); wheels++; await page.waitForTimeout(350); // the real wheel moves the view away first
    for (let attempt = 0; attempt < 10; attempt++) {
      const boxes = await Promise.all(targets.map((t) => t.boundingBox())); if (boxes.some((b) => !b)) break;
      const top = Math.min(...boxes.map((b) => b.y)), end = Math.max(...boxes.map((b) => b.y + b.height));
      if (top >= SAFE_TOP && end <= bottom) break;
      if (end - top > bottom - SAFE_TOP) { const dy = top - SAFE_TOP - 20; await page.mouse.wheel(0, dy); wheels++; await page.waitForTimeout(400); continue; }
      await page.mouse.wheel(0, Math.round((top + end) / 2 - (SAFE_TOP + bottom) / 2)); wheels++; await page.waitForTimeout(400);
    }
    return wheels;
  }
  // Take one capture of all targets if they fit in the visible area, else one capture per target.
  async function view(file, label, targets) {
    const groups = [targets];
    const states = [];
    for (let g = 0; g < groups.length; g++) {
      const wheels = await bring(groups[g]); let st = await inViewState(groups[g]);
      if (g === 0 && groups.length === 1 && targets.length > 1 && !st.every((s) => s.inside && s.topmost)) { groups.length = 0; for (const t of targets) groups.push([t]); g = -1; continue; }
      const suffix = groups.length > 1 ? `-${String.fromCharCode(97 + g)}` : "";
      await shot(file.replace(".png", `${suffix}.png`), `${label}${suffix ? ` (part ${String.fromCharCode(97 + g)})` : ""}`, { wheels, cellsInView: st.map((s) => ({ text: s.text, y: Math.round(s.box?.y ?? -1), h: Math.round(s.box?.height ?? 0), inside: s.inside, topmost: s.topmost })) });
      states.push(...st);
    }
    return states;
  }
  const viewCheck = (id, file, label, targetsFn) => check(id, async () => { const states = await view(file, label, await targetsFn()); assert.ok(states.length > 0 && states.every((s) => s.inside && s.topmost), `a target was not in view: ${JSON.stringify(states.map((s) => [s.text, s.inside, s.topmost]))}`); return { targets: states.length }; });

  await page.goto(baseUrl);
  await openWorksheet();

  // ---- 1. the worksheet is filled in with no design basis stated ------------------------------------------------
  const z1 = section("Zone 1");
  await type(z1.getByLabel("Zone", { exact: true }), M.zoneId);
  await type(z1.getByLabel("Zone area (m2)", { exact: true }), M.zoneArea); await fillRef(z1, "Zone area (m2)", M.zoneRef);
  for (const [index, h] of M.heads.map((x, i) => [i + 1, x])) {
    await press(form.getByRole("button", { name: "Add head", exact: true }));
    const row = section(`Head ${index}`);
    await type(row.getByLabel("Head", { exact: true }), h.id); await type(row.getByLabel("Head zone", { exact: true }), h.zone);
    await type(row.getByLabel("Head coverage (m2)", { exact: true }), h.cov); await fillRef(row, "Head coverage (m2)", M.headRef);
  }
  const demand = section("Sprinkler and hose demand");
  for (const key of ["density", "area", "hose", "supply"]) { await type(demand.getByLabel(DEM[key], { exact: true }), M[key]); await fillRef(demand, DEM[key], M.refs[key]); }
  await calculate();

  await check("unstated-line", async () => { const t = await basisLine(); assert.equal(t, NOT_STATED); return { text: t }; });
  await check("unstated-issue", async () => { const li = await demandIssues(); assert.ok(li.includes(NOT_STATED_ISSUE), `issue list: ${JSON.stringify(li)}`); return { issues: li }; });
  await check("unstated-not-reviewed", async () => { const t = await reviewLine(); assert.equal(t, "Not reviewed."); return { text: t }; });
  await check("arith-short", async () => {
    const e = expectedDemand(M), r = await demandRows(), li = await demandIssues();
    assert.deepEqual([r["Sprinkler demand"]?.[0], r["Hose allowance"]?.[0], r["Total demand"]?.[0], r["Available flow"]?.[0], r["Supply against demand"]?.[0]], [e.sprinkler, e.hose, e.total, e.available, e.supply]);
    assert.equal(e.supply, "Short of the demand"); assert.ok(li.includes(e.supplyIssue), `the short-supply issue is missing: ${JSON.stringify(li)}`);
    return { expected: e, screen: r };
  });
  await check("coverage-covered", async () => { const e = expectedCoverage(M), row = await coverageRow(); assert.deepEqual(row, e.row); assert.deepEqual(await coverageIssues(), []); return { expected: e.row, screen: row }; });
  await viewCheck("view-unstated", "h09-01-unstated.png", "Nothing stated: Design basis: not stated, short of the demand, not reviewed", async () => [form.locator("[data-fire-basis]"), form.locator("[data-fire-review]")]);
  await viewCheck("view-coverage", "h09-02-coverage.png", "Coverage row Z1: 100 m2, 2 heads, 100 m2 covered, Yes", async () => [coverageSection().locator("table tbody tr").first()]);

  // ---- 2. a standard and a jurisdiction but no edition: still says so, and a review is refused ----------------------
  await setBasis("standard", BASIS_OK.standard); await setBasis("jurisdiction", BASIS_OK.jurisdiction);
  await calculate();
  await check("partial-basis-line", async () => { const t = await basisLine(); assert.equal(t, NOT_STATED); return { text: t }; });
  await check("partial-basis-issue", async () => { const li = await demandIssues(); assert.ok(li.includes(NOT_STATED_ISSUE), `issue list: ${JSON.stringify(li)}`); return { issues: li }; });
  await record();
  await reviewAlert().waitFor({ timeout: 4000 }).catch(() => {});
  await viewCheck("view-partial-basis-fields", "h09-02b-partial-basis-fields.png", "Design basis fields: standard and jurisdiction typed, edition left blank", async () => [section("Design basis")]);
  await check("review-refused-without-edition", async () => { const t = await textOf(reviewAlert()); assert.equal(t, REFUSAL); return { text: t }; });
  await check("refused-leaves-no-record", async () => {
    const rec = await form.locator("[data-fire-review-record]").count(); const st = await readStored();
    assert.equal(rec, 0, "a review record is shown"); assert.equal(st?.review ?? null, null, `a review is stored: ${JSON.stringify(st?.review)}`); return { stored: st?.review ?? null };
  });
  await viewCheck("view-refused", "h09-03-review-refused.png", "Standard and jurisdiction typed, edition blank: the review is refused in words", async () => [reviewAlert()]);

  // ---- 3. the edition stated: kept with the result; exactness at the supply boundary -----------------------------------
  await setBasis("edition", BASIS_OK.edition);
  await setDemand("supply", "8"); await calculate();
  await check("basis-line-with-edition", async () => { const t = await basisLine(); assert.equal(t, workedTo(BASIS_OK)); return { text: t }; });
  await check("not-reviewed-before-record", async () => { const t = await reviewLine(); assert.equal(t, "Not reviewed."); return { text: t }; });
  await check("arith-equal-covers", async () => {
    const e = expectedDemand(M), r = await demandRows(), li = await demandIssues();
    assert.deepEqual([r["Total demand"]?.[0], r["Available flow"]?.[0], r["Supply against demand"]?.[0]], [e.total, e.available, e.supply]);
    assert.equal(e.supply, "Covers the demand", "8 L/s against a total of exactly 8 L/s is covered (equal covers)"); assert.ok(!li.some((x) => x.startsWith("The available flow")), `a supply issue is listed: ${JSON.stringify(li)}`);
    return { expected: e, screen: r };
  });
  await viewCheck("view-edition-kept", "h09-04-edition-stated.png", "Edition stated: Worked to ... Edition 3 (2025) ..., supply 8 L/s covers the 8 L/s total, not reviewed", async () => [form.locator("[data-fire-basis]"), demandSection().locator("table tbody tr").nth(2), demandSection().locator("table tbody tr").nth(4), form.locator("[data-fire-review]")]);

  // ---- 4. supply 10 L/s (the base state) and a typed review of exactly these figures ----------------------------------
  await setDemand("supply", "10"); await calculate();
  await check("arith-covers", async () => {
    const e = expectedDemand(M), r = await demandRows();
    assert.deepEqual([r["Sprinkler demand"]?.[0], r["Hose allowance"]?.[0], r["Total demand"]?.[0], r["Available flow"]?.[0], r["Supply against demand"]?.[0]], [e.sprinkler, e.hose, e.total, e.available, e.supply]);
    assert.equal(e.sprinkler, "360 L/min (6 L/s)"); assert.equal(e.total, "8 L/s"); assert.equal(e.supply, "Covers the demand"); return { expected: e, screen: r };
  });
  await record();
  await calculate().catch(() => {});
  await check("reviewed-line", async () => { const t = await reviewLine(); assert.equal(t, REVIEWED); return { text: t }; });
  await check("basis-line-with-review", async () => { const t = await basisLine(); assert.equal(t, workedTo(BASIS_OK)); assert.equal(await reviewLine(), REVIEWED); const sec = await textOf(demandSection()); assert.ok(sec.includes(workedTo(BASIS_OK)) && sec.includes(REVIEWED)); return { text: t }; });
  const stored1 = await readStored(); run.stored.push({ step: "after-review", revision: stored1?.revision, basis: stored1?.basis, review: stored1?.review });
  await check("stored-basis-and-review", async () => {
    assert.deepEqual(stored1.basis, BASIS_OK); assert.deepEqual([stored1.review.reviewer, stored1.review.reviewedAt], [REVIEWER, REVIEW_DATE]); assert.match(stored1.review.fingerprint, /^[0-9a-f]{16}$/);
    assert.equal(await recordLine(), `Last review recorded: ${REVIEWER} on ${REVIEW_DATE}.`); return { basis: stored1.basis, review: stored1.review };
  });
  await check("fingerprint-recomputed", async () => {
    const own = modelFingerprint(M); assert.equal(own, stored1.review.fingerprint, "the independently computed fingerprint of the typed inputs and basis must equal the stored review fingerprint");
    const other = (change) => { const c = structuredClone(M); change(c); return modelFingerprint(c); };
    const variants = { edition: other((c) => { c.basis.edition = "Edition 4 (2027)"; }), jurisdiction: other((c) => { c.basis.jurisdiction = "QA other state"; }), standard: other((c) => { c.basis.standard = "QA other standard"; }),
      coverage: other((c) => { c.heads[1].cov = "39.99"; }), density: other((c) => { c.density = "6"; }), noBasis: other((c) => { c.basis.edition = ""; }) };
    for (const [k, v] of Object.entries(variants)) assert.notEqual(v, own, `changing ${k} must change the fingerprint`);
    return { own, stored: stored1.review.fingerprint, variants };
  });
  await viewCheck("view-reviewed", "h09-05-reviewed.png", "Reviewed: Worked to ... Edition 3 (2025) ... above Reviewed by QA Reviewer on 2026-11-05", async () => [form.locator("[data-fire-basis]"), form.locator("[data-fire-review]")]);

  // ---- 5. each stated part and each input changed after the review: out of date; put back: reviewed again ------------
  const staleThenBack = async (idPrefix, change, back, extra) => {
    await change(); await calculate();
    const line = await reviewLine(), li = await demandIssues();
    await check(`${idPrefix}-stales`, async () => { assert.equal(line, STALE); assert.ok(li.includes(STALE_ISSUE), `issue list: ${JSON.stringify(li)}`); return { text: line }; });
    if (extra) await extra();
    await back(); await calculate();
    await check(`${idPrefix}-restored-reviewed`, async () => { const t = await reviewLine(); assert.equal(t, REVIEWED); return { text: t }; });
  };
  // 5a. the edition
  await setBasis("edition", "Edition 4 (2027)"); await calculate();
  await check("edition-change-stales", async () => { const t = await reviewLine(), li = await demandIssues(); assert.equal(t, STALE); assert.ok(li.includes(STALE_ISSUE)); return { text: t }; });
  await check("edition-change-shown", async () => { const t = await basisLine(); assert.equal(t, workedTo({ ...BASIS_OK, edition: "Edition 4 (2027)" })); return { text: t }; });
  const stored2 = await readStored(); run.stored.push({ step: "edition-4", revision: stored2?.revision, basis: stored2?.basis, review: stored2?.review });
  await check("stored-review-kept-when-stale", async () => {
    assert.equal(stored2.basis.edition, "Edition 4 (2027)"); assert.equal(stored2.review.fingerprint, stored1.review.fingerprint, "the stored review is unchanged by the edit");
    assert.notEqual(modelFingerprint(M), stored2.review.fingerprint, "the fingerprint of the current inputs differs from the one the review was recorded against"); return { review: stored2.review, current: modelFingerprint(M) };
  });
  await viewCheck("view-edition-changed", "h09-06-edition-changed.png", "Edition changed to 4: Worked to ... Edition 4 (2027) ... and Review out of date", async () => [form.locator("[data-fire-basis]"), form.locator("[data-fire-review]")]);
  await setBasis("edition", BASIS_OK.edition); await calculate();
  await check("edition-restored-reviewed", async () => { const t = await reviewLine(); assert.equal(t, REVIEWED); return { text: t }; });
  // 5b. the jurisdiction and the standard
  await staleThenBack("jurisdiction-change", () => setBasis("jurisdiction", "QA other state"), () => setBasis("jurisdiction", BASIS_OK.jurisdiction));
  await staleThenBack("standard-change", () => setBasis("standard", "QA other standard"), () => setBasis("standard", BASIS_OK.standard));

  // 5c. an edition cleared: says so, the old review reads out of date, and a new review cannot be recorded
  await setBasis("edition", ""); await calculate();
  await check("cleared-edition-line", async () => { const t = await basisLine(); assert.equal(t, NOT_STATED); return { text: t }; });
  await check("cleared-edition-issue", async () => { const li = await demandIssues(); assert.ok(li.includes(NOT_STATED_ISSUE), `issue list: ${JSON.stringify(li)}`); return { issues: li }; });
  await check("cleared-edition-review-out-of-date", async () => { const t = await reviewLine(); assert.equal(t, STALE); return { text: t }; });
  await viewCheck("view-cleared", "h09-07-edition-cleared.png", "Edition cleared: Design basis: not stated and the earlier review reads out of date", async () => [form.locator("[data-fire-basis]"), form.locator("[data-fire-review]")]);
  await record("QA Second Reviewer", "2026-11-06");
  await reviewAlert().waitFor({ timeout: 4000 }).catch(() => {});
  await check("cleared-edition-record-refused", async () => {
    const t = await textOf(reviewAlert()); assert.equal(t, REFUSAL);
    const st = await readStored(); assert.equal(st.review.fingerprint, stored1.review.fingerprint, "the stored review is the first one, not replaced"); assert.equal(st.review.reviewer, REVIEWER);
    assert.equal(await recordLine(), `Last review recorded: ${REVIEWER} on ${REVIEW_DATE}.`); await calculate(); assert.equal(await reviewLine(), STALE); return { text: t };
  });
  await viewCheck("view-cleared-refused", "h09-08-cleared-review-refused.png", "Edition cleared: a second review is refused in words and the first stays out of date", async () => [reviewAlert()]);
  await setBasis("edition", BASIS_OK.edition); await calculate();
  await check("cleared-edition-restored-reviewed", async () => { const t = await reviewLine(); assert.equal(t, REVIEWED); return { text: t }; });
  await record(); await calculate().catch(() => {}); // idempotent when green; re-records the review if the last step left it out of date (so a red run does not cascade)

  // 5d. the coverage: a head's coverage, then the zone area
  await setHead(2, "39.99"); await calculate();
  await check("coverage-change-table", async () => {
    const e = expectedCoverage(M); assert.equal(e.row[3], "99.99"); assert.equal(e.row[4], "No");
    assert.deepEqual(await coverageRow(), e.row); assert.ok((await coverageIssues()).includes(e.issue), `coverage issues: ${JSON.stringify(await coverageIssues())}`); return { expected: e.row, issue: e.issue };
  });
  await check("coverage-change-stales", async () => { const t = await reviewLine(), li = await demandIssues(); assert.equal(t, STALE); assert.ok(li.includes(STALE_ISSUE)); return { text: t }; });
  await viewCheck("view-coverage-changed", "h09-09-coverage-changed.png", "Head H2 changed to 39.99 m2: the zone reads 99.99 m2 covered, No, with the shortfall sentence", async () => [coverageSection().locator("table tbody tr").first(), coverageSection().locator("ul li").first()]);
  await viewCheck("view-coverage-changed-review", "h09-10-coverage-changed-review.png", "The same change: Review out of date", async () => [form.locator("[data-fire-basis]"), form.locator("[data-fire-review]")]);
  await setHead(2, "40"); await calculate();
  await check("coverage-restored-reviewed", async () => { const t = await reviewLine(); assert.equal(t, REVIEWED); assert.deepEqual(await coverageRow(), expectedCoverage(M).row); return { text: t }; });
  await setZoneArea("101"); await calculate();
  await check("zone-area-change-stales", async () => { const e = expectedCoverage(M); assert.equal(e.row[4], "No"); assert.deepEqual(await coverageRow(), e.row); assert.equal(await reviewLine(), STALE); return { expected: e.row }; });
  await setZoneArea("100"); await calculate();
  await check("zone-area-restored-reviewed", async () => { const t = await reviewLine(); assert.equal(t, REVIEWED); return { text: t }; });

  // 5e. the demand: design density, area of operation and the supply, each against the independent arithmetic
  await setDemand("density", "6"); await calculate();
  await check("arith-density", async () => {
    const e = expectedDemand(M), r = await demandRows();
    assert.deepEqual([r["Sprinkler demand"]?.[0], r["Total demand"]?.[0], r["Supply against demand"]?.[0]], [e.sprinkler, e.total, e.supply]); assert.equal(e.sprinkler, "432 L/min (7.2 L/s)"); assert.equal(e.total, "9.2 L/s"); return { expected: e, screen: r };
  });
  await check("density-change-stales", async () => { const t = await reviewLine(); assert.equal(t, STALE); return { text: t }; });
  await viewCheck("view-density-changed", "h09-11-density-changed.png", "Density 6 mm/min over 72 m2: 432 L/min (7.2 L/s), total 9.2 L/s, and Review out of date", async () => [demandSection().locator("table tbody tr").first(), demandSection().locator("table tbody tr").nth(2), form.locator("[data-fire-review]")]);
  await setDemand("density", "5");
  await setDemand("area", "72.5"); await calculate();
  await check("arith-area-of-operation", async () => {
    const e = expectedDemand(M), r = await demandRows();
    assert.deepEqual([r["Sprinkler demand"]?.[0], r["Total demand"]?.[0], r["Supply against demand"]?.[0]], [e.sprinkler, e.total, e.supply]); assert.equal(e.sprinkler, "362.5 L/min (6.042 L/s)"); assert.equal(e.total, "8.042 L/s"); return { expected: e, screen: r };
  });
  await check("area-of-operation-change-stales", async () => { const t = await reviewLine(); assert.equal(t, STALE); return { text: t }; });
  await setDemand("supply", "8.04"); await calculate();
  await check("arith-supply-short", async () => {
    const e = expectedDemand(M), r = await demandRows(), li = await demandIssues();
    assert.deepEqual([r["Total demand"]?.[0], r["Available flow"]?.[0], r["Supply against demand"]?.[0]], [e.total, e.available, e.supply]); assert.equal(e.supply, "Short of the demand"); assert.equal(e.supplyIssue, "The available flow of 8.04 L/s is less than the demand of 8.042 L/s.");
    assert.ok(li.includes(e.supplyIssue), `issues: ${JSON.stringify(li)}`); return { expected: e, screen: r };
  });
  await setDemand("supply", "8.05"); await calculate();
  await check("arith-supply-covers", async () => {
    const e = expectedDemand(M), r = await demandRows(); assert.deepEqual([r["Total demand"]?.[0], r["Available flow"]?.[0], r["Supply against demand"]?.[0]], [e.total, e.available, e.supply]); assert.equal(e.supply, "Covers the demand"); return { expected: e, screen: r };
  });
  await setDemand("supply", "10"); await setDemand("area", "72"); await calculate();
  await check("demand-restored-reviewed", async () => { const t = await reviewLine(); assert.equal(t, REVIEWED); return { text: t }; });

  // ---- 6. reload: the inputs, the basis and the review record come back; the stored record is unchanged ---------------
  const before = await readStored();
  await page.reload();
  await openWorksheet();
  await check("reload-keeps-inputs", async () => {
    const f = (s, l) => section(s).getByLabel(l, { exact: true }).inputValue();
    assert.deepEqual([await f("Design basis", "Standard"), await f("Design basis", "Edition"), await f("Design basis", "Jurisdiction")], [BASIS_OK.standard, BASIS_OK.edition, BASIS_OK.jurisdiction]);
    assert.deepEqual([await f("Sprinkler and hose demand", DEM.density), await f("Sprinkler and hose demand", DEM.area), await f("Sprinkler and hose demand", DEM.hose), await f("Sprinkler and hose demand", DEM.supply)], ["5", "72", "2", "10"]);
    assert.deepEqual([await f("Head 1", "Head coverage (m2)"), await f("Head 2", "Head coverage (m2)"), await f("Zone 1", "Zone area (m2)")], ["60", "40", "100"]);
  });
  await check("reload-review-record", async () => { const t = await recordLine(); assert.equal(t, `Last review recorded: ${REVIEWER} on ${REVIEW_DATE}.`); return { text: t }; });
  await calculate();
  await check("reload-reviewed", async () => { const t = await reviewLine(); assert.equal(t, REVIEWED); return { text: t }; });
  await check("reload-basis-line", async () => { const t = await basisLine(); assert.equal(t, workedTo(BASIS_OK)); return { text: t }; });
  const after = await readStored();
  await check("reload-stored-unchanged", async () => { assert.deepEqual(after.basis, before.basis); assert.deepEqual(after.review, before.review); assert.deepEqual(after.review, stored1.review, "the review stored after the whole journey is still the first one"); return { review: after.review }; });
  await viewCheck("view-after-reload", "h09-12-after-reload.png", "After a reload: Worked to ... Edition 3 (2025) ... and Reviewed by QA Reviewer on 2026-11-05", async () => [form.locator("[data-fire-basis]"), form.locator("[data-fire-review]")]);

  // ---- 7. tamper with the stored record: it never reads reviewed ---------------------------------------------------------
  const tamper = (patch) => page.evaluate((p) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:")); const lib = JSON.parse(localStorage.getItem(key)); const form = lib.drafts.fire.form;
    if (p.edition !== undefined) form.basis.edition = p.edition; if (p.fingerprint !== undefined) form.review.fingerprint = p.fingerprint;
    localStorage.setItem(key, JSON.stringify(lib)); return { review: form.review, basis: form.basis };
  }, patch);
  await tamper({ edition: "Edition 9 (tampered)" });
  await page.reload(); await openWorksheet(); await calculate();
  await check("tamper-edition-shown", async () => { const t = await basisLine(); assert.equal(t, workedTo({ ...BASIS_OK, edition: "Edition 9 (tampered)" })); return { text: t }; });
  await check("tamper-edition-not-reviewed", async () => { const t = await reviewLine(); assert.equal(t, STALE, "an edition edited in storage must not leave the review standing"); return { text: t }; });
  await viewCheck("view-tamper-edition", "h09-13-stored-edition-tampered.png", "Stored edition edited to Edition 9 (tampered): shown, and the review reads out of date", async () => [form.locator("[data-fire-basis]"), form.locator("[data-fire-review]")]);
  await tamper({ edition: BASIS_OK.edition, fingerprint: "0123456789abcdef" });
  await page.reload(); await openWorksheet(); await calculate();
  await check("tamper-fingerprint-not-reviewed", async () => { const t = await reviewLine(); assert.equal(t, STALE, "a review whose stored fingerprint does not match must not read reviewed"); return { text: t }; });
  await tamper({ fingerprint: "not-a-fingerprint" });
  await page.reload(); await openWorksheet(); await calculate().catch(() => {});
  const malformedAlert = await textOf(form.locator("[data-fire-error]"));
  run.observations.push({ id: "malformed-stored-fingerprint", input: "stored review fingerprint replaced with the text not-a-fingerprint", alert: malformedAlert, reviewLine: await reviewLine(), resultShown: (await form.locator("[data-fire-result]").count()) > 0 });
  await check("tamper-malformed-not-reviewed", async () => { const t = await reviewLine(); assert.ok(!t.startsWith("Reviewed by"), `the page reads: ${t}`); assert.ok(malformedAlert !== "" || t !== "", "the page neither refused nor judged the record"); return { alert: malformedAlert, text: t }; });
  await viewCheck("view-tamper-malformed", "h09-14-stored-fingerprint-malformed.png", "Stored review fingerprint replaced with text that is not a fingerprint: refused in words, nothing reads reviewed", async () => [form.locator("[data-fire-error]").or(form.locator("[data-fire-review]")).first()]);
  await context.close();
}

let exitFailure = null;
try {
  if (redName) await applyBreak();
  for (const spec of RUNS) {
    try { await runOne(spec); }
    catch (error) { evidence.failures.push({ run: spec.name, error: msg(error) }); await currentContext?.close().catch(() => {}); }
  }
} catch (e) { exitFailure = e; evidence.failures.push({ run: "setup", error: msg(e) }); }
finally { await restoreBreak(); }

for (const r of evidence.runs) { r.failed = r.checks.filter((c) => !c.pass).map((c) => c.id); r.passed = r.checks.filter((c) => c.pass).length; }
if (redName) {
  const want = [...BREAKS[redName].predicted].sort();
  evidence.prediction = evidence.runs.map((r) => ({ run: r.name, predicted: want, failed: [...r.failed].sort(), exact: JSON.stringify([...r.failed].sort()) === JSON.stringify(want) }));
  const restoredOk = evidence.break?.restored?.identical && evidence.break?.restored?.bytesIdentical && evidence.break?.restored?.srcDiff === "" && evidence.break?.restored?.srcStatus === "";
  evidence.result = !exitFailure && evidence.runs.length === RUNS.length && evidence.failures.length === 0 && evidence.prediction.every((p) => p.exact) && restoredOk ? "RED-AS-EXPECTED" : "NOT-AS-EXPECTED";
} else {
  evidence.result = evidence.failures.length === 0 && evidence.runs.length === RUNS.length && evidence.runs.every((r) => r.failed.length === 0) && evidence.browserErrors.length === 0 && evidence.source.srcChanges === "" ? "PASS" : "FAIL";
}
evidence.finishedAt = new Date().toISOString();
const outName = redName ? `h09-fire-record-red-${redName}.json` : "h09-fire-record.json";
writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, passed: r.passed, failed: r.failed, screenshots: r.screenshots.length })), prediction: evidence.prediction, restored: evidence.break?.restored, browserErrors: evidence.browserErrors }, null, 2));
process.exit(evidence.result === "PASS" || evidence.result === "RED-AS-EXPECTED" ? 0 : 1);
