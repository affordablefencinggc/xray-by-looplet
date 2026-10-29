// F-07 a photo keeps the capture time its camera recorded, and phones and tablets can take it with the camera.
// Journey: a real JPEG is drawn by the browser's own canvas, and a synthetic EXIF block (DateTimeOriginal 2026:10:20 09:30:15,
// OffsetTimeOriginal +10:00) is inserted after its start marker here. At desktop 1280x800 and tablet 834x1112 (mouse) it is added
// through Checks > Evidence & exports > the photo file picker: the stored photo carries 2026-10-20T09:30:15+10:00, the card shows
// "Taken ..." and its full SHA-256 wraps inside the card; no "Take photo" camera button is offered to a mouse. In the construction
// worksheet a closed task's evidence is that photo with no capture time typed: the photo's own time is used. A third run at
// 834x1112 with a touch screen shows the "Take photo" button and a camera picker (capture="environment"); the camera itself cannot
// run in headless Chrome, so the same JPEG is handed to that picker and is stored with its capture time.
// Installed Chrome, headless, fresh on-disk profile per run.
// Usage: node f07-photo-capture.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f07-photo-capture";
const runsRoot = outName === "f07-photo-capture" ? "runs" : `runs-${outName}`;
const RUNS = [
  { name: "desktop-1280x800", viewport: { width: 1280, height: 800 }, touch: false },
  { name: "tablet-834x1112", viewport: { width: 834, height: 1112 }, touch: false },
  { name: "tablet-834x1112-touch", viewport: { width: 834, height: 1112 }, touch: true },
];
const NAME = "Synthetic-door-exif.jpg", CAPTURED = "2026-10-20T09:30:15+10:00";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.f07-photo-capture/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: "A JPEG drawn by the browser canvas (a plain synthetic image), with a synthetic EXIF block inserted by this script; no customer photo.",
  input: "Playwright locator clicks (trusted mouse events), typing, native select choice and the photo file choosers; the third run uses a touch-screen context so the camera button shows; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

/** EXIF APP1 segment (little endian) with DateTimeOriginal and OffsetTimeOriginal, built byte by byte. */
function exifSegment(dateTime, offset) {
  const tags = [[0x9003, `${dateTime}\0`], [0x9011, `${offset}\0`]];
  const u16 = (v) => [v & 0xff, v >> 8], u32 = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, v >>> 24];
  const exifIfd = 8 + 2 + 12 + 4;
  let dataAt = exifIfd + 2 + 12 * tags.length + 4;
  const tiff = [0x49, 0x49, ...u16(42), ...u32(8), ...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(exifIfd), ...u32(0), ...u16(tags.length)];
  const data = [];
  for (const [tag, text] of tags) {
    const bytes = [...text].map((c) => c.charCodeAt(0));
    tiff.push(...u16(tag), ...u16(2), ...u32(bytes.length), ...u32(dataAt + data.length));
    data.push(...bytes);
  }
  tiff.push(...u32(0), ...data);
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  return Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload]);
}

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f07-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, touch: spec.touch, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, hasTouch: spec.touch, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
    const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
    const shot = async (file, label, target, block = "start") => {
      if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(250); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
    const state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
    const poll = async (body, arg, label) => { for (let i = 0; i < 100; i += 1) { if (await state(body, arg)) return; await page.waitForTimeout(200); } throw new Error(`timed out: ${label}`); };

    await page.goto(baseUrl);
    await settle();
    // A real JPEG from the browser's canvas, then the synthetic EXIF block inserted right after its start marker.
    const canvasJpeg = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 64; canvas.height = 48;
      const g = canvas.getContext("2d");
      g.fillStyle = "#c8a46e"; g.fillRect(0, 0, 64, 48);
      g.fillStyle = "#3a2a1a"; g.fillRect(24, 8, 16, 36);
      return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
    }), "base64");
    assert.ok(canvasJpeg[0] === 0xff && canvasJpeg[1] === 0xd8);
    const jpeg = Buffer.concat([canvasJpeg.subarray(0, 2), exifSegment("2026:10:20 09:30:15", "+10:00"), canvasJpeg.subarray(2)]);
    const jpegSha = createHash("sha256").update(jpeg).digest("hex");
    run.fixture = { bytes: jpeg.length, sha256: jpegSha };

    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
    await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
    const panel = page.locator(".photo-evidence-panel");
    await panel.waitFor();
    const takePhoto = panel.getByRole("button", { name: "Take photo", exact: true });
    const camera = page.getByLabel("Take a site evidence photo with the camera");
    assert.equal(await camera.getAttribute("capture"), "environment", "the camera picker asks for the rear camera");

    if (spec.touch) {
      // 1t. A touch screen is offered the camera; the camera itself cannot run headless, so the JPEG is handed to its picker.
      await takePhoto.waitFor();
      check("camera-offered-on-touch", { button: "Take photo", capture: "environment" });
      await shot("01-touch-take-photo.png", "Tablet with a touch screen: the Take photo button beside Add photos, its picker set to the rear camera", panel, "center");
      await camera.setInputFiles({ name: NAME, mimeType: "image/jpeg", buffer: jpeg });
    } else {
      assert.equal(await takePhoto.count(), 0, "a mouse-driven screen is not offered the camera button");
      await page.getByLabel("Choose site evidence photos").setInputFiles({ name: NAME, mimeType: "image/jpeg", buffer: jpeg });
    }
    await poll("return s.job.photos.length === 1", null, "photo stored");
    const stored = await state("const p = s.job.photos[0]; return { id: p.id, sha256: p.sha256, capturedAt: p.capturedAt };");
    assert.equal(stored.capturedAt, CAPTURED, "the capture time the camera recorded is kept with its offset");
    assert.equal(stored.sha256, jpegSha, "the stored fingerprint is the SHA-256 of the bytes chosen");
    const card = panel.locator("article.photo-evidence-card").first();
    assert.equal(flat(await card.locator(`[data-photo-captured="${stored.id}"]`).innerText()), `Taken ${CAPTURED}`);
    const fit = await card.evaluate((el) => {
      const hash = el.querySelector(".photo-card-hash");
      const c = el.getBoundingClientRect(), h = hash.getBoundingClientRect();
      return { cardRight: Math.round(c.right), hashRight: Math.round(h.right), hashScroll: hash.scrollWidth, hashClient: hash.clientWidth };
    });
    assert.ok(fit.hashRight <= fit.cardRight && fit.hashScroll <= fit.hashClient + 1, `the SHA-256 line stays inside the card: ${JSON.stringify(fit)}`);
    check("capture-time-kept-and-hash-wraps", { capturedAt: stored.capturedAt, sha256: stored.sha256, fit });
    await shot("02-photo-card.png", "The stored photo card: Taken 2026-10-20T09:30:15+10:00, and the full SHA-256 wrapping inside the card", card, "center");

    if (!spec.touch) {
      // 2. The construction worksheet uses the photo's own capture time when none is typed.
      const workbench = page.locator(".industry-workbench");
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      await workbench.waitFor({ timeout: 20_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      await page.keyboard.press("Escape");
      const form = workbench.locator("form[data-construction-worksheet]");
      const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
      const pick = async (locator, value) => { await choose(locator, value); await locator.press("Escape"); };
      await fill(form.getByLabel("Punch list as-of date", { exact: true }), "2026-10-22");
      await press(form.getByRole("button", { name: "Add task", exact: true }));
      const task = section("Task 1");
      for (const [label, value] of [["Task", "T9"], ["Task title", "Fix door"], ["Task area", "Level 1"], ["Task assigned to (optional)", "Sam"]]) await fill(task.getByLabel(label, { exact: true }), value);
      await pick(task.getByLabel("Task status", { exact: true }), "closed");
      await fill(task.getByLabel("Task closed by", { exact: true }), "Foreman");
      await fill(task.getByLabel("Task closed at", { exact: true }), "2026-10-20T15:00:00+10:00");
      await press(form.getByRole("button", { name: "Add evidence", exact: true }));
      const item = section("Evidence 1");
      await fill(item.getByLabel("Evidence task", { exact: true }), "T9");
      await pick(item.getByLabel("Evidence stored photo", { exact: true }), stored.id);
      await fill(item.getByLabel("Evidence author", { exact: true }), "Foreman");
      assert.equal(await item.getByLabel("Evidence captured at (optional: the photo's own time is used)", { exact: true }).inputValue(), "", "no capture time typed");
      await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
      await form.locator("[data-construction-result]").waitFor();
      const text = flat(await form.locator('[data-construction-section="punch-list"]').innerText());
      assert.ok(text.includes(`Task T9 was closed with stored photo ${NAME} (fingerprint ${jpegSha.slice(0, 12)}...), captured ${CAPTURED}.`), text);
      assert.match(text, /No issues reported by this check\./, text);
      check("worksheet-uses-the-photos-own-time", {});
      await shot("03-worksheet-photo-time.png", "Punch list: T9 closed with the stored photo, its capture time read from the photo, none typed", form.locator('[data-construction-section="punch-list"]'));
    }
  } finally {
    await context.close();
  }
}

let failure = null;
try {
  for (const spec of RUNS) await runOne(spec);
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
} catch (error) {
  failure = error;
}
evidence.completedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : "PASS";
if (failure) evidence.failure = String(failure.stack ?? failure).split("\n").slice(0, 6).join("\n");
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}: ${evidence.runs.map((r) => `${r.name} ${r.checks.length} checks`).join("; ")}${failure ? `\n${evidence.failure}` : ""}`);
process.exit(failure ? 1 : 0);
