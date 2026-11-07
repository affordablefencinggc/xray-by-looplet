// B-12 fix proof (wk-b12fix, 2026-11-05): a stale window must not silently replace a newer 3D issue list, revision history, presentation record or viewer appearance.
//
// The 2026-11-04 proof (proof/growth/2026-11-04-b12-two-window-modules) found that these four stores replaced a newer record with the stale window's own copy and said
// nothing. This journey is the same scenario after the fix, with real clicks, in ONE browser profile with TWO pages (they share storage):
//
//   window A (holds the lease) opens the authored design in Visualise and, by real clicks, saves a revision, an issue, a presentation with one comment, and picks the
//          "Blueprint" visual preset. Its 'storage' events are muted by an init script, so the save path's own guard is all that stands between A and the newer bytes.
//   a second page B (no lease, read-only; stand-in for another tab on an older build) writes NEWER records straight into storage with the app's own plain writers:
//          a new issue AND a status change and comment on window A's issue, a new revision, a new presentation comment, and the "sunset" environment.
//   window A, which still shows its old lists, makes ONE MORE real click of each kind: Save issue, Save current revision, Add viewer comment, pick the "Carbon" preset.
//
// Expected (green): issues and revisions keep BOTH windows' work (the change is applied to the record as stored now) and say so; the presentation record and the
// appearance refuse the stale write, keep the newer bytes exactly, and the person is told; after the way forward each offers (the presentation: click Add again, now
// built on the newer record; the appearance: leave Visualise and come back, which reads the stored record again) the next save goes through.
//
// Modes:   node b12-model-stores-fix.mjs <baseUrl> [out-name] [--viewport=desktop|tablet]
//          node b12-model-stores-fix.mjs <baseUrl> red-<store> --expect-red=<issues|revisions|presentation|appearance>
//            (one deliberate single-line break of that store's new guard, restored byte for byte; at each size exactly that store's guard checks must fail)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { openDesignInVisualise } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const folderRel = "proof/growth/2026-11-05-b12-model-stores-fix";
const argv = process.argv.slice(2);
const flag = (name) => argv.find((a) => a.startsWith("--" + name + "="))?.slice(name.length + 3) ?? null;
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8123/";
const outName = positional[1] ?? "green";
const expectRed = flag("expect-red");
const viewportOnly = flag("viewport");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800, short: "desktop" },
  { name: "tablet-834x1112", width: 834, height: 1112, short: "tablet" },
].filter((v) => !viewportOnly || v.short === viewportOnly);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[\u2013\u2014]/g, "-").replace(/\u00b7/g, "|").replace(/\u00d7/g, "x").replace(/\u2192/g, "->").replace(/\u2026/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch { return null; } };
const pause = (page, ms) => page.waitForTimeout(ms);

// The sentences the person is shown (the same text as in src; a check compares the screen with these).
const SENTENCES = {
  issuesKept: "Another window saved changes to the issues while this one was open. They were kept and are shown with your change.",
  revisionsKept: "Another window saved revisions while this one was open. They were kept and are listed with yours.",
  presentationNewer: "The presentation changed in another window, so this change was not saved and the newer copy was kept. The newer copy is shown now; add your comment or decision again if it is still needed.",
  appearanceNotSaved: "Appearance works here, but these settings could not be saved.",
};
const TEXT = {
  issueA1: "Issue from window A, first", issueA2: "Issue from window A, second", issueNewer: "Issue from the newer writer", issueNewerComment: "Comment on A's issue from the newer writer",
  revisionNewer: "Revision from the newer writer", commentA1: "Comment from window A, first", commentA2: "Comment from window A, second", commentNewer: "Comment from the newer writer",
};

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// Expected-red breaks: each removes ONE store's new guard (a single-line replacement), nothing else.
const BREAKS = {
  issues: { file: "src/studio/modelReviewConcurrency.ts",
    find: "    stored = raw === null ? [] : parseModelIssueArchive(raw, projectId);",
    replace: "    stored = [...shown]; void raw; /* B12-RED: the stored issue list is not re-read */",
    token: "stored=raw===null?[]:parseModelIssueArchive(raw,projectId);",
    red: ["issues-newer-issue-kept", "issues-newer-changes-to-shared-issue-kept", "issues-screen-shows-all", "issues-kept-note-shown"] },
  revisions: { file: "src/studio/modelReviewConcurrency.ts",
    find: "    stored = raw === null ? [] : parseModelRevisionArchive(raw, projectId, sceneId);",
    replace: "    stored = [...shown]; void raw; /* B12-RED: the stored revision history is not re-read */",
    token: "stored=raw===null?[]:parseModelRevisionArchive(raw,projectId,sceneId);",
    red: ["revisions-newer-revision-kept", "revisions-screen-shows-all", "revisions-kept-note-shown"] },
  presentation: { file: "src/studio/modelReviewConcurrency.ts",
    find: "      if (basedOn === null || modelPresentationArchive(current) !== modelPresentationArchive(basedOn)) return { saved: false, current };",
    replace: "      /* B12-RED: the stored presentation is not compared with the one this change was built on */",
    token: "basedOn===null||modelPresentationArchive(current)!==modelPresentationArchive(basedOn)",
    red: ["presentation-refusal-shown", "presentation-newer-bytes-preserved", "presentation-refused-comment-not-stored", "presentation-screen-shows-newer", "presentation-typed-text-kept", "presentation-way-forward-builds-on-newer"] },
  appearance: { file: "src/studio/buildingAppearance.ts",
    find: "  throwIfChangedInAnotherWindow(storage, key, APPEARANCE_CHANGED_ELSEWHERE);",
    replace: "  /* B12-RED: the stored appearance is not compared with what this window read */",
    token: "throwIfChangedInAnotherWindow(storage,key,APPEARANCE_CHANGED_ELSEWHERE);",
    red: ["appearance-refusal-shown", "appearance-newer-bytes-preserved", "appearance-newer-settings-kept", "appearance-way-forward-reads-newer"] },
};

const evidence = {
  schema: "xray.b12.model-stores-fix/v1", mode: expectRed ? "expect-red:" + expectRed : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/b12-model-stores-fix.mjs", sha256: sha(readFileSync(fileURLToPath(import.meta.url))) }, runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const sourceState = () => ({ commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]),
  changes: git(["status", "--porcelain", "--", "src"]) ?? "", changesOutsideFolder: (git(["status", "--porcelain"]) ?? "").split("\n").filter((l) => l && !l.includes(folderRel)).join("\n") });
evidence.source = sourceState();

let broken = null, servedBefore = false;
function applyBreak(name) {
  const spec = BREAKS[name]; assert.ok(spec, "unknown break " + name);
  const path = join(repoRoot, spec.file), original = readFileSync(path), text = original.toString("utf8");
  assert.equal(text.split(spec.find).length - 1, 1, "the break target must occur exactly once in " + spec.file);
  writeFileSync(path, text.replace(spec.find, () => spec.replace), "utf8");
  broken = { name, path, original, sha256: sha(original), file: spec.file, blobBefore: git(["rev-parse", "HEAD:" + spec.file]) };
  evidence.break = { store: name, file: spec.file, find: clean(spec.find), replace: clean(spec.replace), originalSha256: broken.sha256, diffWhileBroken: clean(git(["diff", "--stat", "--", "src"]) ?? "") };
}
function restoreBreak() {
  if (!broken) return;
  writeFileSync(broken.path, broken.original);
  const after = sha(readFileSync(broken.path));
  evidence.restore = { file: broken.file, sha256Equal: after === broken.sha256, hashObject: git(["hash-object", broken.file]), headBlob: broken.blobBefore, blobEqual: git(["hash-object", broken.file]) === broken.blobBefore, diffStatAfter: git(["diff", "--stat", "--", "src"]) ?? "" };
  broken = null;
}
// What the dev server serves for a source file right now, whitespace removed: the token is in the served text only while the guard is in place.
async function servedText(file) { const r = await fetch(baseUrl.replace(/\/$/, "") + "/" + file + "?b12fix=" + Date.now()); return (await r.text()).replace(/\s+/g, ""); }
async function waitServedGuard(file, token, present) { for (let i = 0; i < 60; i++) { if ((await servedText(file)).includes(token) === present) return true; await new Promise((r) => setTimeout(r, 500)); } return false; }

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
const checks = []; let current = null;
async function check(name, fn) {
  let ok = false, detail = "";
  try { const r = await fn(); ok = r === undefined ? true : r === true || (r && r.ok === true); detail = r && typeof r === "object" && r.detail ? clean(r.detail) : ""; if (r === false) detail = "returned false"; }
  catch (e) { ok = false; detail = clean(e instanceof Error ? e.message : e).slice(0, 400); }
  checks.push({ ...current, name, ok, detail });
  console.log("   " + (ok ? "ok  " : "FAIL") + " " + name + (detail ? " :: " + detail.slice(0, 220) : ""));
  return ok;
}
async function shot(page, file, label, reveal) {
  if (reveal) await reveal().catch(() => {});
  // A panel that was scrolled sideways by an earlier fill or scroll would clip the left of its text in the picture: put every horizontal scroll back to the start first.
  await page.evaluate(() => { for (const el of document.querySelectorAll("*")) if (el.scrollLeft) el.scrollLeft = 0; }).catch(() => {});
  await pause(page, 500);
  const relative = "runs-" + outName + "/" + current.viewport + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width); assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ viewport: current.viewport, label, file: relative, bytes: bytes.length, sha256: sha(bytes) });
}
// Scrolls the first of the given locators that exists into the middle of the view (inner scrollers included, left edge aligned) so a capture shows it.
const centre = (...locators) => async () => {
  for (const l of locators) if (await l.count()) { await l.first().evaluate((el) => el.scrollIntoView({ block: "center", inline: "start" })); return; }
};
const bodyText = (page) => page.evaluate(() => document.body.innerText);
const textOf = async (locator) => (await locator.count()) ? (await locator.first().innerText()).replace(/\s+/g, " ").trim() : null;

const readAll = (page, jobId) => page.evaluate((id) => {
  const L = localStorage, keys = Object.keys(L);
  const issuesKey = "xray:model-issues:v1:" + id, appKey = "xray:building-appearance:v2:" + encodeURIComponent(id);
  const revKey = keys.find((k) => k.startsWith("xray:model-revisions:v1:")) ?? null, presKey = keys.find((k) => k.startsWith("xray:model-presentation:v1:")) ?? null;
  const parse = (raw) => { try { return JSON.parse(raw); } catch { return null; } };
  const issuesRaw = L.getItem(issuesKey), revisionsRaw = revKey ? L.getItem(revKey) : null, presentationRaw = presKey ? L.getItem(presKey) : null, appearanceRaw = L.getItem(appKey);
  return { issuesKey, revKey, presKey, appKey, issuesRaw, revisionsRaw, presentationRaw, appearanceRaw,
    issues: parse(issuesRaw)?.issues ?? [], revisions: parse(revisionsRaw)?.revisions ?? [], presentation: parse(presentationRaw), appearance: parse(appearanceRaw)?.appearance ?? null };
}, jobId);

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
async function sizeRun(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const A = await context.newPage(); A.setDefaultTimeout(60_000);
  // Window A learns nothing from 'storage' events: the save path's own guard is the only thing standing between A's click and the newer bytes.
  await A.addInitScript(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true));
  const errors = [];
  A.on("pageerror", (e) => errors.push("A pageerror: " + e.message));
  A.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("A console: " + m.text()); });
  try {
    current = { viewport: vp.name, store: "setup" };
    await A.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await A.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await pause(A, 2500);
    await openDesignInVisualise(A);
    const canvas = A.locator('canvas[aria-label="Interactive source building model"]').first();
    await canvas.waitFor({ state: "visible", timeout: 90_000 });
    const review = A.getByTestId("model-review-issues"); await review.waitFor({ state: "visible" });
    const objectIds = await canvas.evaluate((el) => JSON.parse(el.dataset.visibleObjectIds ?? "[]"));
    assert.ok(objectIds.length >= 1, "the authored model exposes visible object ids");
    const jobId = await A.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);

    // --- window A, real clicks: a revision, an issue, a presentation with one comment, the Blueprint preset
    const revisionDetails = A.getByTestId("model-revision-comparison"); await revisionDetails.scrollIntoViewIfNeeded(); await revisionDetails.locator("summary").click();
    await A.waitForFunction(() => { const b = document.querySelector('[data-testid="model-revision-save"]'); return b && !b.disabled; });
    await A.getByTestId("model-revision-save").click();
    await A.waitForFunction(() => /1 saved/.test(document.querySelector('[data-testid="model-revision-comparison"] summary')?.textContent ?? ""));
    await A.locator('[data-testid="model-review-issues"] summary').filter({ hasText: "3D issues" }).click();
    const issueForm = async (title) => {
      await A.getByTestId("model-issue-title").fill(title); await A.getByTestId("model-issue-author").fill("Alex Builder");
      await A.getByTestId("model-issue-references").fill(objectIds[0]);
      await A.waitForFunction(() => { const b = document.querySelector('[data-testid="model-issue-create"]'); return b && !b.disabled; });
      await A.getByTestId("model-issue-create").click();
    };
    await issueForm(TEXT.issueA1);
    await A.waitForFunction(() => document.querySelector('[data-testid="model-review-issues"]')?.getAttribute("data-issue-count") === "1");
    await A.getByTestId("model-presentation-controls").locator("summary").click();
    await A.waitForFunction(() => { const b = document.querySelector('[data-testid="model-presentation-start"]'); return b && !b.disabled; });
    await A.getByTestId("model-presentation-start").click();
    await A.getByTestId("model-presentation-record").waitFor({ state: "visible" });
    const typeComment = async (text) => { await A.getByTestId("presentation-comment-author").fill("Review Example"); await A.getByTestId("presentation-comment-text").fill(text); };
    await typeComment(TEXT.commentA1); await A.getByTestId("presentation-comment-add").click();
    await A.waitForFunction((t) => document.querySelector('[data-testid="model-presentation-record"]')?.innerText.includes(t), TEXT.commentA1);
    await A.locator('[aria-controls="building-visual-panel"]').first().click(); await pause(A, 600);
    await A.getByLabel("Visual preset", { exact: true }).selectOption("blueprint"); await pause(A, 800);
    const afterA = await readAll(A, jobId);
    const canvasEnvironment = async () => JSON.parse((await canvas.getAttribute("data-appearance")) ?? "{}").environment ?? null;

    await check("setup-window-a-saved-all-four-by-clicks", async () => ({
      ok: afterA.issues.length === 1 && afterA.issues[0].title === TEXT.issueA1 && afterA.revisions.length === 1 && afterA.presentation?.comments?.length === 1 && afterA.appearance?.preset === "blueprint",
      detail: `issues ${afterA.issues.length}, revisions ${afterA.revisions.length}, comments ${afterA.presentation?.comments?.length}, preset ${afterA.appearance?.preset}` }));

    // --- the stand-in writer: a second page that holds no lease writes NEWER records with the app's own plain writers
    const B = await context.newPage(); B.setDefaultTimeout(60_000);
    await B.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await B.getByText("Project is currently open in another window (Read-Only Mode)").waitFor({ timeout: 40_000 });
    const written = await B.evaluate(async ([id, sceneId, presIdentity, t]) => {
      const mi = await import("/src/studio/modelIssues.ts"), mc = await import("/src/studio/modelComparison.ts"), ba = await import("/src/studio/buildingAppearance.ts"), mp = await import("/src/studio/modelPresentation.ts");
      const now = () => new Date().toISOString(), out = {};
      const issues = mi.readModelIssues(localStorage, id);
      const changed = mi.updateModelIssue(mi.addModelIssueComment(issues, issues[0].id, { author: "Other Writer", text: t.issueNewerComment }, { id: "newer-writer-issue-comment", now: now() }), issues[0].id, { status: "resolved" }, now());
      const issue = mi.createModelIssue({ projectId: id, title: t.issueNewer, author: "Other Writer", references: issues[0].references, modelView: mi.savedViewForIssue(issues[0]) }, { id: "newer-writer-issue", now: now() });
      out.issues = mi.writeModelIssues(localStorage, id, [issue, ...changed]);
      const revs = mc.readModelRevisions(localStorage, id, sceneId);
      out.revisions = mc.writeModelRevisions(localStorage, id, sceneId, [{ ...revs[0], id: "newer-writer-revision", label: t.revisionNewer, capturedAt: now() }, ...revs]);
      const presCurrent = mp.readModelPresentation(localStorage, presIdentity);
      out.presentation = mp.writeModelPresentation(localStorage, mp.addPresentationComment(presCurrent, { author: "Other Writer", text: t.commentNewer }, { id: "newer-writer-comment", now: now() }));
      const app = JSON.parse(localStorage.getItem(ba.projectAppearanceKey(id))).appearance;
      ba.saveAppearance(localStorage, id, { ...app, environment: "sunset" });
      out.appearance = JSON.parse(localStorage.getItem(ba.projectAppearanceKey(id))).appearance.environment === "sunset";
      return out;
    }, [jobId, afterA.revisions[0]?.identity?.sceneId, { projectId: afterA.presentation?.projectId, documentId: afterA.presentation?.documentId, sourceSha256: afterA.presentation?.sourceSha256, sceneId: afterA.presentation?.sceneId, sceneSha256: afterA.presentation?.sceneSha256 }, TEXT]);
    await B.close();
    const afterNewer = await readAll(A, jobId);
    await check("setup-newer-writer-stored-all-four", async () => ({
      ok: written.issues && written.revisions && written.presentation && written.appearance && afterNewer.issues.length === 2 && afterNewer.revisions.length === 2 && afterNewer.presentation.comments.length === 2 && afterNewer.appearance.environment === "sunset"
        && afterNewer.issues.find((i) => i.title === TEXT.issueA1)?.status === "resolved",
      detail: JSON.stringify(written) + `; issues ${afterNewer.issues.length}, revisions ${afterNewer.revisions.length}, comments ${afterNewer.presentation.comments.length}, environment ${afterNewer.appearance.environment}` }));
    await check("setup-window-a-has-not-learned-of-the-newer-records", async () => {
      const summary = (await textOf(A.locator('[data-testid="model-revision-comparison"] summary'))) ?? "";
      const count = await A.getByTestId("model-review-issues").getAttribute("data-issue-count");
      const record = (await textOf(A.getByTestId("model-presentation-record"))) ?? "";
      const env = await canvasEnvironment();
      return { ok: count === "1" && /1 saved/.test(summary) && /Viewer comments \S+ 1/.test(record) && env !== "sunset", detail: `issues shown ${count}; "${summary}"; environment shown ${env}` };
    });

    // --- window A: ONE MORE real click of each kind, from the lists and values it still holds
    current = { viewport: vp.name, store: "issues" };
    await issueForm(TEXT.issueA2); await pause(A, 1500);
    const afterIssues = await readAll(A, jobId);
    await check("issues-newer-issue-kept", async () => { const mine = afterIssues.issues.find((i) => i.id === "newer-writer-issue"), theirs = afterNewer.issues.find((i) => i.id === "newer-writer-issue"); return { ok: !!mine && JSON.stringify(mine) === JSON.stringify(theirs), detail: "stored titles: " + afterIssues.issues.map((i) => i.title).join(" | ") }; });
    await check("issues-newer-changes-to-shared-issue-kept", async () => { const mine = afterIssues.issues.find((i) => i.title === TEXT.issueA1), theirs = afterNewer.issues.find((i) => i.title === TEXT.issueA1); return { ok: !!mine && JSON.stringify(mine) === JSON.stringify(theirs) && mine.status === "resolved" && mine.comments.some((c) => c.text === TEXT.issueNewerComment), detail: mine ? `status ${mine.status}, comments ${mine.comments.length}` : "issue missing" }; });
    await check("issues-own-issue-stored", async () => ({ ok: afterIssues.issues.some((i) => i.title === TEXT.issueA2), detail: afterIssues.issues.length + " stored" }));
    await check("issues-screen-shows-all", async () => { const count = await A.getByTestId("model-review-issues").getAttribute("data-issue-count"), t = await bodyText(A); return { ok: count === "3" && [TEXT.issueA1, TEXT.issueA2, TEXT.issueNewer].every((s) => t.includes(s)), detail: "issue count on screen " + count }; });
    await check("issues-kept-note-shown", async () => ({ ok: (await textOf(A.getByTestId("model-issue-kept-others"))) === SENTENCES.issuesKept, detail: String(await textOf(A.getByTestId("model-issue-kept-others"))) }));
    await check("issues-no-error-shown", async () => ({ ok: (await A.getByTestId("model-issue-error").count()) === 0 }));
    await shot(A, "01-issues-after-stale-click.png", "window A after its stale Save issue click: the issue list and the note", centre(A.getByTestId("model-issue-kept-others"), A.locator('[aria-label="3D model issues"]')));

    current = { viewport: vp.name, store: "revisions" };
    await A.getByTestId("model-revision-comparison").scrollIntoViewIfNeeded();
    await A.getByTestId("model-revision-save").click(); await pause(A, 1500);
    const afterRevisions = await readAll(A, jobId);
    await check("revisions-newer-revision-kept", async () => { const mine = afterRevisions.revisions.find((r) => r.id === "newer-writer-revision"), theirs = afterNewer.revisions.find((r) => r.id === "newer-writer-revision"); return { ok: !!mine && JSON.stringify(mine) === JSON.stringify(theirs), detail: "stored labels: " + afterRevisions.revisions.map((r) => r.label).join(" | ") }; });
    await check("revisions-own-revision-stored", async () => ({ ok: afterRevisions.revisions.some((r) => r.label === "Revision 2") && afterRevisions.revisions.some((r) => r.label === "Revision 1"), detail: afterRevisions.revisions.length + " stored" }));
    await check("revisions-screen-shows-all", async () => { const summary = (await textOf(A.locator('[data-testid="model-revision-comparison"] summary'))) ?? ""; const options = await A.getByTestId("model-revision-baseline").locator("option").allInnerTexts(); return { ok: /3 saved/.test(summary) && options.some((o) => o.includes(TEXT.revisionNewer)), detail: `"${summary}", ${options.length} baseline options` }; });
    await check("revisions-kept-note-shown", async () => ({ ok: (await textOf(A.getByTestId("model-revision-kept-others"))) === SENTENCES.revisionsKept, detail: String(await textOf(A.getByTestId("model-revision-kept-others"))) }));
    await check("revisions-no-error-shown", async () => ({ ok: (await A.getByTestId("model-revision-error").count()) === 0 }));
    await shot(A, "02-revisions-after-stale-click.png", "window A after its stale Save current revision click: the history, the baseline list and the note", centre(A.getByTestId("model-revision-kept-others"), A.getByTestId("model-revision-save")));

    current = { viewport: vp.name, store: "presentation" };
    await typeComment(TEXT.commentA2); await A.getByTestId("presentation-comment-add").click(); await pause(A, 1500);
    const afterPresentation = await readAll(A, jobId);
    await check("presentation-refusal-shown", async () => ({ ok: (await textOf(A.getByTestId("model-presentation-error"))) === SENTENCES.presentationNewer, detail: String(await textOf(A.getByTestId("model-presentation-error"))) }));
    await check("presentation-newer-bytes-preserved", async () => ({ ok: afterPresentation.presentationRaw === afterNewer.presentationRaw, detail: "stored comments: " + (afterPresentation.presentation?.comments ?? []).map((c) => c.text).join(" | ") }));
    await check("presentation-refused-comment-not-stored", async () => ({ ok: !(afterPresentation.presentation?.comments ?? []).some((c) => c.text === TEXT.commentA2) }));
    await check("presentation-screen-shows-newer", async () => { const record = (await textOf(A.getByTestId("model-presentation-record"))) ?? ""; return { ok: record.includes(TEXT.commentNewer) && record.includes(TEXT.commentA1) && /Viewer comments \S+ 2/.test(record), detail: record.slice(0, 160) }; });
    await check("presentation-typed-text-kept", async () => { const v = await A.getByTestId("presentation-comment-text").inputValue(); return { ok: v === TEXT.commentA2, detail: "text box holds: " + v }; });
    await shot(A, "03a-presentation-comments-and-typed-text.png", "window A after the refused comment: the newer copy's comments and the typed text still in the box", centre(A.getByTestId("presentation-comment-text")));
    await shot(A, "03b-presentation-refusal-sentence.png", "window A after the refused comment: the sentence", centre(A.getByTestId("model-presentation-error"), A.getByTestId("presentation-comment-add")));
    // the way forward: Add again, now built on the newer record
    await check("presentation-way-forward-builds-on-newer", async () => {
      const add = A.getByTestId("presentation-comment-add");
      if (await add.isDisabled()) return { ok: false, detail: "Add viewer comment cannot be clicked (the text box was cleared)" };
      await add.click(); await pause(A, 1500);
      const s = await readAll(A, jobId), texts = (s.presentation?.comments ?? []).map((c) => c.text);
      const gone = (await A.getByTestId("model-presentation-error").count()) === 0;
      return { ok: JSON.stringify(texts) === JSON.stringify([TEXT.commentA1, TEXT.commentNewer, TEXT.commentA2]) && gone, detail: "stored comments: " + texts.join(" | ") + "; sentence gone " + gone };
    });
    await shot(A, "03c-presentation-after-way-forward.png", "window A after adding the comment again: all three comments", centre(A.getByTestId("presentation-comment-text")));

    current = { viewport: vp.name, store: "appearance" };
    await A.locator('[aria-controls="building-visual-panel"]').first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
    const panelOpen = await A.locator("#building-visual-panel").isVisible().catch(() => false);
    if (!panelOpen) { await A.locator('[aria-controls="building-visual-panel"]').first().click(); await pause(A, 500); }
    await A.getByLabel("Visual preset", { exact: true }).selectOption("carbon"); await pause(A, 1500);
    const afterAppearance = await readAll(A, jobId);
    await check("appearance-refusal-shown", async () => ({ ok: (await textOf(A.locator('#building-visual-panel [role="status"]'))) === SENTENCES.appearanceNotSaved, detail: String(await textOf(A.locator('#building-visual-panel [role="status"]'))) }));
    await check("appearance-newer-bytes-preserved", async () => ({ ok: afterAppearance.appearanceRaw === afterNewer.appearanceRaw, detail: "stored preset " + afterAppearance.appearance?.preset + ", environment " + afterAppearance.appearance?.environment }));
    await check("appearance-newer-settings-kept", async () => ({ ok: afterAppearance.appearance?.environment === "sunset" && afterAppearance.appearance?.preset === "blueprint", detail: `preset ${afterAppearance.appearance?.preset}, environment ${afterAppearance.appearance?.environment}` }));
    evidence.observations = [...(evidence.observations ?? []), { viewport: vp.name, headerStatusAfterRefusals: clean((await bodyText(A)).match(/Saved on this device|Not saved[^\n]*/)?.[0] ?? "(no header status text found)") }];
    await shot(A, "04-appearance-after-stale-choice.png", "window A after choosing Carbon from a stale copy: the Visual settings panel with its sentence", centre(A.locator('#building-visual-panel [role="status"]'), A.getByLabel("Visual preset", { exact: true })));
    // the way forward: leave Visualise and come back; the viewer reads the stored record again, then the next choice is saved
    await check("appearance-way-forward-reads-newer", async () => {
      await A.getByRole("button", { name: "Design", exact: true }).first().click(); await pause(A, 1500);
      await A.getByRole("button", { name: "Visualise", exact: true }).first().click(); await pause(A, 2000);
      const authored = A.getByRole("button", { name: /^Authored design/ });
      if (await authored.count()) await authored.first().click().catch(() => {});
      await canvas.waitFor({ state: "visible", timeout: 90_000 }); await pause(A, 2500);
      const env = await canvasEnvironment();
      if (!(await A.locator("#building-visual-panel").isVisible().catch(() => false))) { await A.locator('[aria-controls="building-visual-panel"]').first().click(); await pause(A, 500); }
      await A.getByLabel("Visual preset", { exact: true }).selectOption("carbon"); await pause(A, 1500);
      const s = await readAll(A, jobId), warn = await A.locator('#building-visual-panel [role="status"]').count();
      return { ok: env === "sunset" && s.appearance?.preset === "carbon" && warn === 0, detail: `environment after coming back ${env}; stored preset ${s.appearance?.preset}; sentence shown ${warn > 0}` };
    });
    await shot(A, "05-appearance-after-way-forward.png", "window A after leaving Visualise and coming back and choosing Carbon again", centre(A.getByLabel("Visual preset", { exact: true })));
  } finally {
    evidence.browserErrors.push(...errors.map((e) => vp.name + " " + clean(e)));
    await context.close();
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
let browser = null;
try {
  if (expectRed) {
    assert.ok(BREAKS[expectRed], "unknown --expect-red store " + expectRed);
    assert.equal(evidence.source.changes, "", "refusing to start: src has uncommitted changes before the break:\n" + evidence.source.changes);
    assert.equal(evidence.source.changesOutsideFolder, "", "refusing to start: the working tree has changes outside this folder:\n" + evidence.source.changesOutsideFolder);
    const spec = BREAKS[expectRed];
    assert.equal(await waitServedGuard(spec.file, spec.token, true), true, "before the break the dev server serves the guard");
    applyBreak(expectRed); servedBefore = true;
    evidence.break.servedWithBreak = await waitServedGuard(spec.file, spec.token, false);
    assert.ok(evidence.break.servedWithBreak, "the dev server must serve the module without its guard");
  }
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    console.log("[" + vp.name + "]");
    // A run that cannot get going at all (the page never became ready, a timeout before the first check) is tried once more in a fresh context; both attempts are recorded.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const mark = { checks: checks.length, shots: evidence.screenshots.length, errors: evidence.browserErrors.length };
      try { await sizeRun(browser, vp); break; }
      catch (e) {
        const detail = clean(e instanceof Error ? e.message : e).slice(0, 400);
        if (attempt === 1) {
          evidence.retries = [...(evidence.retries ?? []), { viewport: vp.name, attempt, error: detail, checksDiscarded: checks.splice(mark.checks).map((c) => c.name) }];
          evidence.screenshots.splice(mark.shots); evidence.browserErrors.splice(mark.errors);
          console.log("   RETRY after: " + detail.slice(0, 200));
        } else { checks.push({ viewport: vp.name, store: "run", name: "size-run-aborted", ok: false, detail }); console.log("   FAIL size-run-aborted :: " + detail.slice(0, 300)); }
      }
    }
  }
  evidence.checks = checks;
  const failed = checks.filter((c) => !c.ok);
  if (expectRed) {
    const redSet = BREAKS[expectRed].red;
    evidence.redSummary = { expected: redSet };
    for (const vp of viewports) {
      const here = failed.filter((c) => c.viewport === vp.name).map((c) => c.name).sort();
      evidence.redSummary[vp.name] = here;
      assert.deepEqual(here, [...redSet].sort(), "at " + vp.name + " exactly the guard checks must fail with the break in; failed: " + here.join(", "));
    }
    evidence.result = "EXPECTED-RED-CONFIRMED";
  } else {
    assert.deepEqual(failed.map((c) => c.viewport + " " + c.store + " " + c.name + " " + c.detail), [], "every check passes");
    evidence.result = "PASS";
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser console or page errors");
} catch (error) {
  evidence.result = expectRed ? "EXPECTED-RED-NOT-CONFIRMED" : "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } catch { /* closed */ }
  restoreBreak();
  if (servedBefore) evidence.restore = { ...evidence.restore, servedRestored: await waitServedGuard(BREAKS[expectRed].file, BREAKS[expectRed].token, true) };
  evidence.sourceAfter = sourceState();
  evidence.checks = checks;
  evidence.checkTotals = Object.fromEntries(viewports.map((vp) => [vp.name, { total: checks.filter((c) => c.viewport === vp.name).length, passed: checks.filter((c) => c.viewport === vp.name && c.ok).length }]));
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName + ".json"), JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7F]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
  console.log(evidence.result + " (" + outName + ".json)");
}
