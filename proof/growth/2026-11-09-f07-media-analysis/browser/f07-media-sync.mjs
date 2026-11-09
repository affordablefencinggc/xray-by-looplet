// F-07 Photos, videos and geolocation: "Original media and capture context survive synchronization." (wk-ph01, 2026-11-09)
// Second journey (the 2026-10-29 one is proof/growth/2026-10-29-field-F-07/: one photo, its capture time, and the camera button). This one takes five photographs of different kinds through the
// only two ways the app moves a project between devices: a PROJECT BACKUP FILE (records and every original) and a WORKSHEET FIELD COPY (the worksheet only).
// The office imports five synthetic photographs through the real file chooser: a JPEG with an EXIF capture time and offset; a JPEG whose EXIF has a time but no offset; a JPEG with a time, an
// offset AND a GPS block; a PNG; a WebP. A video and a HEIC image are refused. A punch task is closed with a photograph as evidence (the photo's own capture time is used), another with a photograph
// that has no capture time (the worksheet asks for one; it never guesses). The project is backed up and restored on a fresh device: the records, the original bytes (SHA-256), the cards and the
// worksheet are read there. The office also saves a worksheet field copy, which a tablet (restored from a backup taken BEFORE the photographs existed) opens: the copy carries the references, not the
// photographs, and the tablet says so.
// Three devices are three separate browser contexts (separate storage). Expected values are literals computed in this file from the bytes it builds and the EXIF strings it types (nothing is read back
// from the app for an expectation); a dependency table (DEPENDS) written from reading the code predicts which checks a break turns red.
// Usage: node f07-media-sync.mjs [baseUrl] [outName] [--expect-red=variant] [--predict]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-09-f07-media-analysis";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8122/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "exif-reader-reads-nothing") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;
const sha = (v) => createHash("sha256").update(v).digest("hex");
const flat = (s) => s.replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- the fixtures: bytes built here, EXIF typed here
/** A little-endian TIFF block with an Exif IFD (DateTimeOriginal, optionally OffsetTimeOriginal) and optionally a GPS IFD (lat 10 N, lon 20 E: not a place of any customer), wrapped as a JPEG APP1 segment. */
function exifSegment({ dateTime, offset, gps }) {
  const u16 = (v) => [v & 0xff, (v >> 8) & 0xff], u32 = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
  const ascii = (s) => [...`${s}\0`].map((c) => c.charCodeAt(0));
  const exifTags = [[0x9003, 2, ascii(dateTime)], ...(offset ? [[0x9011, 2, ascii(offset)]] : [])];
  const rational = (n) => [...u32(n), ...u32(1)];
  const gpsTags = gps ? [[0x0001, 2, ascii("N")], [0x0002, 5, [...rational(10), ...rational(0), ...rational(0)]], [0x0003, 2, ascii("E")], [0x0004, 5, [...rational(20), ...rational(0), ...rational(0)]]] : [];
  const ifd0Count = 1 + (gps ? 1 : 0);
  const ifd0Size = 2 + 12 * ifd0Count + 4, exifSize = 2 + 12 * exifTags.length + 4, gpsSize = gps ? 2 + 12 * gpsTags.length + 4 : 0;
  const exifAt = 8 + ifd0Size, gpsAt = exifAt + exifSize, dataAt = gpsAt + gpsSize;
  const data = [];
  const entry = (tag, type, bytes) => {
    const count = type === 5 ? bytes.length / 8 : bytes.length;
    if (bytes.length <= 4) return [...u16(tag), ...u16(type), ...u32(count), ...bytes, ...new Array(4 - bytes.length).fill(0)];
    const at = dataAt + data.length; data.push(...bytes);
    return [...u16(tag), ...u16(type), ...u32(count), ...u32(at)];
  };
  const tiff = [0x49, 0x49, ...u16(42), ...u32(8), ...u16(ifd0Count), ...[0x69, 0x87].slice(0, 0)];
  tiff.length = 8;
  tiff.push(...u16(ifd0Count), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(exifAt));
  if (gps) tiff.push(...u16(0x8825), ...u16(4), ...u32(1), ...u32(gpsAt));
  tiff.push(...u32(0));
  tiff.push(...u16(exifTags.length)); for (const [t, ty, b] of exifTags) tiff.push(...entry(t, ty, b)); tiff.push(...u32(0));
  if (gps) { tiff.push(...u16(gpsTags.length)); for (const [t, ty, b] of gpsTags) tiff.push(...entry(t, ty, b)); tiff.push(...u32(0)); }
  tiff.push(...data);
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  return Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload]);
}
const FIXTURES = [
  { key: "p1", name: "Synthetic-door-exif.jpg", mime: "image/jpeg", exif: { dateTime: "2026:10:20 09:30:15", offset: "+10:00" }, captured: "2026-10-20T09:30:15+10:00", caption: "Door B2 before fix" },
  { key: "p2", name: "Synthetic-no-offset.jpg", mime: "image/jpeg", exif: { dateTime: "2026:10:21 08:00:00", offset: null }, captured: null, caption: "" },
  { key: "p3", name: "Synthetic-tagged.jpg", mime: "image/jpeg", exif: { dateTime: "2026:10:21 14:05:00", offset: "-05:00", gps: true }, captured: "2026-10-21T14:05:00-05:00", caption: "" },
  { key: "p4", name: "Synthetic-detail.png", mime: "image/png", exif: null, captured: null, caption: "" },
  { key: "p5", name: "Synthetic-view.webp", mime: "image/webp", exif: null, captured: null, caption: "" },
];
const REFUSED = [
  { name: "Synthetic-clip.mp4", mimeType: "video/mp4", buffer: Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0, 0, 0, 0, 0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d]), message: "Synthetic-clip.mp4 must be a JPEG, PNG, or WebP image." },
  { name: "Synthetic-shot.heic", mimeType: "image/heic", buffer: Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31, 0x68, 0x65, 0x69, 0x63]), message: "Synthetic-shot.heic must be a JPEG, PNG, or WebP image." },
];
const RECORD_KEYS = ["addedAt", "capturedAt", "caption", "gateIds", "id", "mimeType", "name", "order", "revision", "runIds", "sizeBytes", "sha256", "source", "updatedAt"].sort();
const T9_AT = "2026-10-20T15:00:00+10:00", T8_AT = "2026-10-21T08:00:00+10:00";

// ---------------------------------------------------------------- what each check must observe, and what each break turns red
// DEPENDS lists, per check, the layers a break could change. A break names its layer; a check is predicted red when they meet.
const IDS = [
  "import-stores-originals-and-capture-times", "files-that-are-not-photos-are-refused", "cards-show-the-capture-time-only-when-known",
  "observation-no-location-is-kept-or-shown", "observation-a-photo-without-a-time-needs-one-typed", "worksheet-uses-the-photos-own-time",
  "backup-then-fresh-device-same-records", "backup-then-fresh-device-same-original-bytes", "backup-then-fresh-device-same-cards",
  "backup-then-fresh-device-worksheet-still-counts-the-photos", "field-copy-carries-the-reference-not-the-photograph", "tablet-without-the-photographs-says-so",
];
const DEPENDS = {
  "import-stores-originals-and-capture-times": ["exif"], "files-that-are-not-photos-are-refused": [], "cards-show-the-capture-time-only-when-known": ["exif"],
  "observation-no-location-is-kept-or-shown": [], "observation-a-photo-without-a-time-needs-one-typed": [], "worksheet-uses-the-photos-own-time": ["exif"],
  "backup-then-fresh-device-same-records": ["exif"], "backup-then-fresh-device-same-original-bytes": [], "backup-then-fresh-device-same-cards": ["exif"],
  "backup-then-fresh-device-worksheet-still-counts-the-photos": ["exif", "drafts"], "field-copy-carries-the-reference-not-the-photograph": ["copy-reference"], "tablet-without-the-photographs-says-so": ["copy-reference"],
};
const FC = "src/studio/industries/construction/fieldCopies.ts", EV = "src/studio/evidence.ts", PB = "src/studio/projectBackupStorage.ts";
const BREAKS = {
  "exif-reader-reads-nothing": { layer: "exif", why: "the EXIF reader returns no capture time for any photograph (evidence.ts)",
    edits: [{ file: EV, liveFind: "if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216) return null;", find: "if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;", replace: "if (true) return null;" }] },
  "offset-ignored": { layer: "exif", why: "the EXIF offset is replaced by +00:00 when the capture time is built (evidence.ts)",
    edits: [{ file: EV, find: "const iso = `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}${zone}`;", replace: "const iso = `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:${parts[6]}+00:00`;" }] },
  "backup-drops-drafts": { layer: "drafts", why: "a project backup no longer captures the industry drafts (projectBackupStorage.ts)", edits: [{ file: PB, find: "industryDrafts: localStorage.getItem(industryDraftKey(jobId)),", replace: "industryDrafts: null," }] },
  "field-copy-drops-the-photo-reference": { layer: "copy-reference", why: "a saved field copy writes every photo reference blank (fieldCopies.ts)",
    edits: [{ file: FC, find: "text: `${JSON.stringify(file, null, 1)}\\n`,", replace: "text: `${JSON.stringify(file, (k, v) => (k === \"photoId\" ? \"\" : v), 1)}\\n`," }] },
};
const predicted = (variant) => IDS.filter((id) => DEPENDS[id].includes(BREAKS[variant].layer)).sort();
if (process.argv.includes("--predict")) { for (const v of Object.keys(BREAKS)) console.log(v.padEnd(40), predicted(v).join(", ")); process.exit(0); }
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const ALL_RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const only = argv.find((a) => a.startsWith("--only="))?.split("=")[1];
const RUNS = only ? ALL_RUNS.filter((r) => r.name.startsWith(only)) : ALL_RUNS;
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const evidence = {
  schema: "xray.f07.media-sync/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f07-media-sync.mjs", sha256: sha(readFileSync(import.meta.filename)) },
  devices: "three separate browser contexts in one headless installed Chrome (separate cookies, localStorage and IndexedDB): the office, a tablet restored from an early backup, and a fresh device restored from the final backup",
  input: "Playwright locator clicks (trusted mouse events), typing, native select choices, real file choosers and downloads", only: only ?? null,
  fixtures: FIXTURES.map((f) => ({ key: f.key, name: f.name, mime: f.mime, exif: f.exif, expectedCapturedAt: f.captured })), depends: DEPENDS, runs: [], browserErrors: [],
};
if (redVariant) evidence.break = { variant: redVariant, layer: BREAKS[redVariant].layer, why: BREAKS[redVariant].why, predictedToFail: predicted(redVariant), edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })) };

const applied = [];
function applyBreak(name) {
  for (const edit of BREAKS[name].edits) {
    const abs = join(repoRoot, edit.file);
    let entry = applied.find((a) => a.abs === abs);
    if (!entry) { const original = readFileSync(abs); entry = { abs, file: edit.file, original, originalSha256: sha(original) }; applied.push(entry); }
    const text = readFileSync(abs, "utf8");
    assert.equal(text.split(edit.find).length - 1, 1, `break target must occur exactly once in ${edit.file}: ${edit.find}`);
    writeFileSync(abs, text.replace(edit.find, () => edit.replace));
  }
}
function restoreAll() {
  const out = [];
  for (const entry of applied) {
    writeFileSync(entry.abs, entry.original);
    const now = sha(readFileSync(entry.abs));
    out.push({ file: entry.file, originalSha256: entry.originalSha256, restoredSha256: now, identical: now === entry.originalSha256, blob: git(["hash-object", entry.file]), headBlob: git(["rev-parse", `HEAD:${entry.file}`]) });
  }
  applied.length = 0;
  return out;
}
process.on("exit", () => { if (applied.length > 0) restoreAll(); });
process.on("SIGINT", () => { restoreAll(); process.exit(130); });
process.on("SIGTERM", () => { restoreAll(); process.exit(143); });

const SHOTS_IN_RED = new Set(["02-office-photo-cards.png", "04-fresh-device-photo-cards.png"]);

async function runOne(browser, spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const scratch = mkdtempSync(join(tmpdir(), "xray-f07b-files-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], found: {}, failure: null };
  evidence.runs.push(run);
  const contexts = [];
  const device = async (label) => {
    const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1, acceptDownloads: true });
    contexts.push(context);
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage();
    page.setDefaultTimeout(90_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name} ${label}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name} ${label}]: ${e.message}`));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    return page;
  };
  const verify = async (id, expected, fn) => {
    try { const observed = await fn(); assert.deepEqual(observed, expected); run.checks.push({ id, pass: true }); }
    catch (error) { run.checks.push({ id, pass: false, message: String(error.message ?? error).slice(0, 1800) }); }
  };
  const tools = (page) => {
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await locator.press("Escape"); await page.waitForTimeout(150); };
    const shot = async (file, label, target, block = "start") => {
      if (redVariant && (spec.name !== ALL_RUNS[0].name || !SHOTS_IN_RED.has(file))) return;
      if (target && (await target.count()) > 0) { await target.first().evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(300); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const settle = () => page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const openEvidence = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
      await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
      const panel = page.locator(".photo-evidence-panel");
      await panel.waitFor();
      return panel;
    };
    let form;
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      const workbench = page.locator(".industry-workbench");
      await workbench.waitFor({ timeout: 60_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      form = workbench.locator("form[data-construction-worksheet]");
      await form.waitFor({ timeout: 60_000 });
      return form;
    };
    const section = (name) => form.locator("fieldset", { has: page.locator(`legend:text-is("${name}")`) }).last();
    const saved = async () => { await page.getByText("Draft inputs saved on this device for this project.").waitFor({ timeout: 30_000 }); await page.waitForTimeout(1200); };
    const download = async (button, name) => {
      const [file] = await Promise.all([page.waitForEvent("download"), press(button)]);
      const path = join(scratch, name);
      await file.saveAs(path);
      return { path, bytes: readFileSync(path) };
    };
    const projectId = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const records = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.photos.map((p) => JSON.parse(JSON.stringify(p))));
    // The original bytes as this device holds them, read back through the app's own photo store and fingerprinted here.
    const originals = () => page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { createBrowserPhotoStore } = await import("/src/studio/evidence.ts");
      const job = useStudio.getState().job, store = createBrowserPhotoStore(), out = {};
      for (const p of job.photos) {
        const c = await store.get(job.id, p.id, p);
        if (!c) { out[p.name] = null; continue; }
        const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", c.bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
        out[p.name] = { bytes: c.bytes.byteLength, sha256: digest };
      }
      return out;
    });
    const cards = () => page.locator("article.photo-evidence-card").evaluateAll((els) => els.map((el) => ({ name: el.querySelector(".photo-card-title strong")?.textContent ?? "", taken: el.querySelector("[data-photo-captured]")?.textContent?.trim() ?? null, unavailable: /Original unavailable|could not be retrieved/.test(el.textContent ?? "") })));
    const calculate = async () => {
      await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
      await form.locator("[data-construction-result], [data-construction-error]").first().waitFor();
      await page.waitForTimeout(400);
    };
    const punchText = async () => ((await form.locator('[data-construction-section="punch-list"]').count()) > 0 ? flat(await form.locator('[data-construction-section="punch-list"]').innerText()) : "");
    const errorText = async () => ((await form.locator("[data-construction-error]").count()) > 0 ? flat(await form.locator("[data-construction-error]").innerText()) : "");
    return { press, fill, choose, shot, settle, openEvidence, openWorksheet, section, saved, download, projectId, records, originals, cards, calculate, punchText, errorText, form: () => form };
  };
  const restoreBackup = async (page, t, backupPath, projectId) => {
    await t.press(page.getByRole("button", { name: "Project", exact: true }).first());
    await t.press(page.locator("button.backup-trigger").first());
    await page.getByText("Keep a named copy of this project").waitFor();
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(backupPath);
    await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60_000 });
    await t.press(page.getByRole("button", { name: "Review restore impact" }));
    const restore = page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60_000 });
    await t.press(restore);
    await page.waitForLoadState("domcontentloaded");
    const openWorkspace = page.getByRole("button", { name: "Open workspace" });
    await openWorkspace.waitFor({ timeout: 90_000 });
    await t.press(openWorkspace);
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    assert.equal(await t.projectId(), projectId, "the device holds the same project");
  };
  const saveBackup = async (page, t, label) => {
    await t.press(page.getByRole("button", { name: "Project", exact: true }).first());
    await t.press(page.locator("button.backup-trigger").first());
    await page.getByText("Keep a named copy of this project").waitFor();
    await t.fill(page.getByLabel("Backup name", { exact: true }), label);
    await t.press(page.getByRole("button", { name: "Save project backup" }));
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
    const file = await t.download(page.getByRole("button", { name: "Download" }).first(), `${label.replace(/\W+/g, "-")}.xray-backup.json`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    if (await page.getByText("Keep a named copy of this project").isVisible().catch(() => false)) await t.press(page.getByRole("button", { name: /^Close/ }).first());
    return file;
  };

  try {
    // ---- 1. The office. A real save of the worksheet first (its device name), so the project has a draft, and the early backup (no photographs yet).
    const officePage = await device("office");
    const o = tools(officePage);
    let form = await o.openWorksheet();
    await o.fill(form.getByLabel("This device's name", { exact: true }), "Office");
    await o.saved();
    const projectId = await o.projectId();
    const early = await saveBackup(officePage, o, "Before any photograph");

    // ---- 2. The fixtures: real JPEG, PNG and WebP images from the browser's canvas; the synthetic EXIF block inserted into the three JPEGs.
    const canvas = await officePage.evaluate(() => {
      const draw = (hue) => { const c = document.createElement("canvas"); c.width = 64; c.height = 48; const g = c.getContext("2d"); g.fillStyle = `hsl(${hue} 40% 60%)`; g.fillRect(0, 0, 64, 48); g.fillStyle = "#3a2a1a"; g.fillRect(24, 8, 16, 36); return c; };
      const b64 = (c, type, q) => c.toDataURL(type, q).split(",")[1];
      return { jpeg1: b64(draw(30), "image/jpeg", 0.9), jpeg2: b64(draw(120), "image/jpeg", 0.9), jpeg3: b64(draw(210), "image/jpeg", 0.9), png: b64(draw(300), "image/png"), webp: b64(draw(60), "image/webp", 0.9) };
    });
    const withExif = (b64, exif) => { const jpeg = Buffer.from(b64, "base64"); assert.ok(jpeg[0] === 0xff && jpeg[1] === 0xd8); return Buffer.concat([jpeg.subarray(0, 2), exifSegment(exif), jpeg.subarray(2)]); };
    const BYTES = { p1: withExif(canvas.jpeg1, FIXTURES[0].exif), p2: withExif(canvas.jpeg2, FIXTURES[1].exif), p3: withExif(canvas.jpeg3, FIXTURES[2].exif), p4: Buffer.from(canvas.png, "base64"), p5: Buffer.from(canvas.webp, "base64") };
    assert.ok(BYTES.p3.includes(Buffer.from([0x25, 0x88])), "the third JPEG carries a GPS IFD pointer");
    assert.equal(BYTES.p5.toString("ascii", 8, 12), "WEBP");
    const FIXED = FIXTURES.map((f) => ({ ...f, bytes: BYTES[f.key], sha256: sha(BYTES[f.key]) }));
    run.found.fixtures = FIXED.map((f) => ({ name: f.name, bytes: f.bytes.length, sha256: f.sha256 }));

    // ---- 3. The office imports the five photographs through the real file chooser, then offers the two files that are not photographs.
    const panel = await o.openEvidence();
    await officePage.getByLabel("Choose site evidence photos").setInputFiles(FIXED.map((f) => ({ name: f.name, mimeType: f.mime, buffer: f.bytes })));
    for (let i = 0; i < 100 && (await o.records()).length < 5; i += 1) await officePage.waitForTimeout(250);
    const refusals = [];
    for (const r of REFUSED) {
      await officePage.getByLabel("Choose site evidence photos").setInputFiles({ name: r.name, mimeType: r.mimeType, buffer: r.buffer });
      await officePage.waitForTimeout(800);
      const alertBox = panel.locator(".photo-evidence-error");
      refusals.push((await alertBox.count()) > 0 ? flat(await alertBox.innerText()) : "");
    }
    // a caption typed on the first photograph
    const firstCard = panel.locator("article.photo-evidence-card").first();
    await o.fill(firstCard.getByLabel("Caption", { exact: true }), FIXED[0].caption);
    await officePage.waitForTimeout(800);
    const officeRecords = await o.records();
    run.found.officeRecordKeys = officeRecords[0] ? Object.keys(officeRecords[0]).sort() : null;
    const byName = (rs, n) => rs.find((r) => r.name === n);
    const expectedRecords = FIXED.map((f) => ({ name: f.name, mimeType: f.mime, sizeBytes: f.bytes.length, sha256: f.sha256, capturedAt: f.captured, caption: f.caption }));
    const pickRecords = (rs) => FIXED.map((f) => { const r = byName(rs, f.name); return r ? { name: r.name, mimeType: r.mimeType, sizeBytes: r.sizeBytes, sha256: r.sha256, capturedAt: r.capturedAt, caption: r.caption } : null; });
    await verify(IDS[0], expectedRecords, async () => pickRecords(officeRecords));
    await verify(IDS[1], { messages: REFUSED.map((r) => r.message), storedCount: 5 }, async () => ({ messages: refusals.map((m) => m.replace(/^Photo evidence needs attention\s*/, "")), storedCount: officeRecords.length }));
    const wantCards = FIXED.map((f) => ({ name: f.name, taken: f.captured === null ? null : `Taken ${f.captured}`, unavailable: false }));
    const orderOf = (cs) => FIXED.map((f) => cs.find((c) => c.name === f.name) ?? null);
    await verify(IDS[2], wantCards, async () => orderOf(await o.cards()));
    await o.shot("02-office-photo-cards.png", "Office: five photographs stored, the capture time shown only where the camera recorded it with an offset; a video and a HEIC image refused", panel, "start");
    await verify(IDS[3], { recordKeys: RECORD_KEYS, locationWordsOnCards: false }, async () => ({ recordKeys: Object.keys(officeRecords[0] ?? {}).sort(), locationWordsOnCards: /\b(GPS|latitude|longitude|location|geotag)/i.test(await panel.innerText()) }));

    // ---- 4. The worksheet. T8 is closed with the photograph that has no capture time: Calculate asks for one. Then it is typed. T9 is closed with the photograph that has one: its own time is used.
    form = await o.openWorksheet();
    const pick = async (locator, value) => { await o.choose(locator, value); };
    await o.fill(form.getByLabel("Punch list as-of date", { exact: true }), "2026-10-22");
    const addTask = async (n, id, title, photoName, closedAt) => {
      await o.press(form.getByRole("button", { name: "Add task", exact: true }));
      const task = o.section(`Task ${n}`);
      for (const [label, v] of [["Task", id], ["Task title", title], ["Task area", "Level 1"], ["Task assigned to (optional)", "Sam"]]) await o.fill(task.getByLabel(label, { exact: true }), v);
      await pick(task.getByLabel("Task status", { exact: true }), "closed");
      await o.fill(task.getByLabel("Task closed by", { exact: true }), "Foreman");
      await o.fill(task.getByLabel("Task closed at", { exact: true }), closedAt);
      await o.press(form.getByRole("button", { name: "Add evidence", exact: true }));
      const item = o.section(`Evidence ${n}`);
      await o.fill(item.getByLabel("Evidence task", { exact: true }), id);
      const photo = byName(await o.records(), photoName);
      await pick(item.getByLabel("Evidence stored photo", { exact: true }), photo.id);
      await o.fill(item.getByLabel("Evidence author", { exact: true }), "Foreman");
      return item;
    };
    const item8 = await addTask(1, "T8", "Fix skirting", FIXTURES[1].name, T8_AT);
    await o.calculate();
    await verify(IDS[4], { error: "Evidence 1 capture time: enter the date and time with its time zone, like 2026-10-20T09:30:00+10:00.", fieldLabel: "Evidence captured at" }, async () => ({
      error: await o.errorText(),
      fieldLabel: (await item8.locator("label", { hasText: /^Evidence captured at/ }).first().innerText()).trim(),
    }));
    await o.fill(item8.getByLabel("Evidence captured at", { exact: true }), T8_AT);
    await addTask(2, "T9", "Fix door", FIXTURES[0].name, T9_AT);
    await o.calculate();
    await verify(IDS[5], { t9: `Task T9 was closed with stored photo ${FIXED[0].name} (fingerprint ${FIXED[0].sha256.slice(0, 12)}...), captured ${FIXTURES[0].captured}.`, t8: `Task T8 was closed with stored photo ${FIXED[1].name} (fingerprint ${FIXED[1].sha256.slice(0, 12)}...), captured ${T8_AT}.`, noIssues: true }, async () => {
      const text = (await o.punchText()) || await o.errorText();
      const has = (s) => text.includes(s) ? s : `NOT FOUND in: ${text.slice(0, 600)}`;
      return { t9: has(`Task T9 was closed with stored photo ${FIXED[0].name} (fingerprint ${FIXED[0].sha256.slice(0, 12)}...), captured ${FIXTURES[0].captured}.`), t8: has(`Task T8 was closed with stored photo ${FIXED[1].name} (fingerprint ${FIXED[1].sha256.slice(0, 12)}...), captured ${T8_AT}.`), noIssues: /No issues reported by this check\./.test(text) };
    });
    await o.saved();

    // ---- 5. The final backup (photographs and worksheet), and the worksheet's field copy.
    const final = await saveBackup(officePage, o, "After the photographs");
    form = await o.openWorksheet();
    const copyButton = form.locator("[data-field-copies]").getByRole("button", { name: "Save a field copy", exact: true });
    const copy = await o.download(copyButton, "copy.json");
    const copyText = copy.bytes.toString("utf8"), copyJson = JSON.parse(copyText);
    const officeP1 = byName(officeRecords, FIXTURES[0].name);
    writeFileSync(join(runDir, "field-copy.xray-field-copy.json"), copy.bytes);
    run.found.fieldCopyBytes = copy.bytes.length;

    // ---- 6. A fresh device restored from the final backup.
    const freshPage = await device("fresh");
    const f = tools(freshPage);
    await restoreBackup(freshPage, f, final.path, projectId);
    const freshPanel = await f.openEvidence();
    await freshPage.waitForTimeout(1500);
    const freshRecords = await f.records();
    await verify(IDS[6], expectedRecords, async () => pickRecords(freshRecords));
    const wantBytes = Object.fromEntries(FIXED.map((x) => [x.name, { bytes: x.bytes.length, sha256: x.sha256 }]));
    await verify(IDS[7], wantBytes, async () => await f.originals());
    await verify(IDS[8], wantCards, async () => orderOf(await f.cards()));
    await f.shot("04-fresh-device-photo-cards.png", "A fresh device restored from the office's backup: the same five photographs and capture times, originals available", freshPanel, "start");
    const fform = await f.openWorksheet();
    await f.calculate();
    await verify(IDS[9], { t9: true, t8: true }, async () => { const text = (await f.punchText()) || await f.errorText(); return { t9: text.includes(`Task T9 was closed with stored photo ${FIXED[0].name} (fingerprint ${FIXED[0].sha256.slice(0, 12)}...), captured ${FIXTURES[0].captured}.`), t8: text.includes(`Task T8 was closed with stored photo ${FIXED[1].name} (fingerprint ${FIXED[1].sha256.slice(0, 12)}...), captured ${T8_AT}.`) }; });
    void fform;

    // ---- 7. A tablet restored from the EARLY backup (no photographs) opens the worksheet's field copy.
    const tabletPage = await device("tablet");
    const t = tools(tabletPage);
    await restoreBackup(tabletPage, t, early.path, projectId);
    const tform = await t.openWorksheet();
    await t.fill(tform.getByLabel("This device's name", { exact: true }), "Site tablet");
    await t.saved();
    await tform.getByLabel("Open a copy from another device", { exact: true }).setInputFiles(copy.path);
    await t.section("Offline synchronisation").locator("[data-field-copy-of]").waitFor({ timeout: 30_000 }).catch(() => {});
    await t.saved();
    const tabletPhotos = (await t.records()).length;
    const evidenceRows = copyJson.sections?.["punch-list"]?.punchEvidence ?? [];
    await verify(IDS[10], { photoReferences: [officeP1.id, byName(officeRecords, FIXTURES[1].name).id].sort(), rowsWithBytes: 0, copyKilobytesUnder: 100 }, async () => ({
      photoReferences: evidenceRows.map((r) => r.photoId).filter((x) => x !== "").sort(),
      rowsWithBytes: evidenceRows.filter((r) => Object.keys(r).some((k) => /bytes|base64|data/i.test(k))).length + (copyText.includes(FIXED[0].bytes.toString("base64").slice(0, 80)) ? 1 : 0),
      copyKilobytesUnder: copy.bytes.length < 100_000 ? 100 : Math.round(copy.bytes.length / 1000),
    }));
    await t.calculate();
    const n9 = FIXTURES[0].name, n8 = FIXTURES[1].name;
    await verify(IDS[11], { tabletHoldsPhotographs: 0, sentences: [`Task T8's evidence photo ${n8} is no longer in the project, so it is not counted as evidence.`, `Task T8 is marked closed, but none of its evidence counts, so it is counted as open.`, `Task T9's evidence photo ${n9} is no longer in the project, so it is not counted as evidence.`, `Task T9 is marked closed, but none of its evidence counts, so it is counted as open.`].sort((a, b) => a.localeCompare(b)) }, async () => {
      const lines = (await t.form().locator('[data-construction-section="punch-list"] li').evaluateAll((lis) => lis.map((li) => li.textContent))).map(flat);
      return { tabletHoldsPhotographs: tabletPhotos, sentences: lines.filter((l) => /evidence photo|none of its evidence counts/.test(l)).sort((a, b) => a.localeCompare(b)) };
    });
    await t.shot("05-tablet-says-the-photographs-are-not-here.png", "The tablet restored from the early backup, with the field copy opened: the evidence photographs are not in the project, so the tasks count as open", t.form().locator('[data-construction-section="punch-list"]'), "start");
  } catch (error) {
    run.failure = String(error.stack ?? error).split("\n").slice(0, 8).join("\n");
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    try { rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { console.warn(`scratch folder not removed: ${scratch}`); }
  }
}

const squash = (s) => s.replace(/\s+/g, "");
const servedHasOriginal = async (edit) => squash(await (await fetch(new URL(`/${edit.file}`, baseUrl))).text()).includes(squash(edit.liveFind ?? edit.find));
async function waitServed(edits, original, label) {
  for (let i = 0; i < 240; i += 1) {
    const now = await Promise.all(edits.map(servedHasOriginal));
    if (now.every((has) => has === original)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`the dev server did not serve the ${label} module within 120 s: ${edits.map((e) => e.file).join(", ")}`);
}
let restored = [];
let setupFailure = null;
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
try {
  if (evidence.source.changes !== "") throw new Error(`the source is not clean before the run: ${evidence.source.changes}`);
  if (redVariant) {
    const edits = BREAKS[redVariant].edits;
    await waitServed(edits, true, "original");
    applyBreak(redVariant);
    await waitServed(edits, false, "broken");
    await new Promise((r) => setTimeout(r, 1000));
    evidence.break.diffWhileBroken = git(["diff", "--", "src"]);
  }
  for (const spec of RUNS) await runOne(browser, spec);
} catch (error) {
  setupFailure = error;
} finally {
  await browser.close().catch(() => {});
  restored = restoreAll();
  try { if (redVariant) await waitServed(BREAKS[redVariant].edits, true, "restored"); } catch (error) { setupFailure ??= error; }
  await new Promise((r) => setTimeout(r, 1000));
}
evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = gitChanges();
if (redVariant) evidence.break.restored = restored;
const failedIds = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);
const CHECKS = IDS.length;
let result, ok;
if (setupFailure) { result = "FAIL"; evidence.failure = String(setupFailure.stack ?? setupFailure).split("\n").slice(0, 6).join("\n"); ok = false; }
else if (!redVariant) {
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && r.checks.length === CHECKS) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
  result = ok ? "PASS" : "FAIL";
} else {
  const want = predicted(redVariant);
  evidence.break.perRun = evidence.runs.map((r) => {
    const failed = failedIds(r).sort();
    return { name: r.name, predictedToFail: want, failedChecks: failed, missing: want.filter((id) => !failed.includes(id)), unexpected: failed.filter((id) => !want.includes(id)), passedChecks: r.checks.filter((c) => c.pass).length, totalChecks: r.checks.length, threw: r.failure };
  });
  ok = evidence.runs.length === RUNS.length && evidence.break.perRun.every((p) => !p.threw && p.predictedToFail.length > 0 && p.missing.length === 0 && p.unexpected.length === 0 && p.totalChecks === CHECKS)
    && restored.length > 0 && restored.every((x) => x.identical && x.blob === x.headBlob) && evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks passed${failedIds(r).length ? `, failed: ${failedIds(r).join(" ")}` : ""}${r.failure ? `, THREW: ${r.failure.split("\n")[0]}` : ""}`).join("; ")}`);
if (redVariant && evidence.break.perRun) console.log(JSON.stringify(evidence.break.perRun.map((p) => ({ name: p.name, missing: p.missing, unexpected: p.unexpected })), null, 0));
process.exit(ok ? 0 : 1);
