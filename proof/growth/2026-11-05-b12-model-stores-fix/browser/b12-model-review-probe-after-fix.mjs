// B-12 probe AFTER THE FIX (wk-b12fix, 2026-11-05): the 2026-11-04 probe with ONE change, marked in the file (the stale presentation comment is clicked, not waited for). Original header follows.
// B-12 probe (wk-b12, 2026-11-05): do the 3D review records and the viewer appearance survive a stale window's real click?
//
// The stores walked in b12-two-window-modules.mjs either refuse a stale write or re-read the stored record at the moment of the write and merge into it. The
// writers of the 3D review records (model issues, model revision history) and of the viewer appearance read the stored bytes only to check that they are
// readable, and the screens write the list or record they hold in memory. This probe asks the question the harness asks of every other store, with real clicks:
//
//   window A (holds the lease) opens the authored design in Visualise and saves a revision and an issue (and changes the appearance preset) by real clicks;
//   a second page (stand-in for another tab or an older build with no lease) stores a NEWER issues archive, revision history and appearance record, written with
//   the app's own writer functions; window A then makes ONE MORE real click of the same kind from the list it still holds.
//
// Result: DEFECT-CONFIRMED when the newer writer's content is gone from storage after window A's click with no word to the person; PROTECTED otherwise.
// It does not fix or break anything in src. Nothing is clicked that is not an edit of the record being tested.
//
//   node b12-model-review-probe.mjs <baseUrl> [out-name] [--viewport=desktop|tablet]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { openDesignInVisualise } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = join(packageDir, "..", "..", "..");
const argv = process.argv.slice(2);
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8123/", outName = positional[1] ?? "probe-model-review";
const only = argv.find((a) => a.startsWith("--viewport="))?.slice(11) ?? null;
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800, short: "desktop" }, { name: "tablet-834x1112", width: 834, height: 1112, short: "tablet" }].filter((v) => !only || v.short === only);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch { return null; } };
const clean = (t) => String(t ?? "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
const pause = (p, ms) => p.waitForTimeout(ms);
const evidence = { schema: "xray.b12.model-review-probe/v1", baseUrl, startedAt: new Date().toISOString(), source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src"]) ?? "" },
  harness: { file: "browser/b12-model-review-probe.mjs", sha256: sha(readFileSync(new URL(import.meta.url))) }, runs: [], screenshots: [], browserErrors: [], result: "RUNNING" };

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    const errors = [];
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const A = await context.newPage(); A.setDefaultTimeout(60_000);
    for (const [n, p] of [["A", A]]) { p.on("pageerror", (e) => errors.push(n + " pageerror: " + e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(n + " console: " + m.text()); }); }
    const run = { viewport: vp.name, steps: {} };
    try {
      await A.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await A.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await pause(A, 2500);
      await openDesignInVisualise(A);
      const canvas = A.locator('canvas[aria-label="Interactive source building model"]').first();
      await canvas.waitFor({ state: "visible", timeout: 90_000 });
      const review = A.getByTestId("model-review-issues"); await review.waitFor({ state: "visible" });
      const objectIds = await canvas.evaluate((el) => JSON.parse(el.dataset.visibleObjectIds ?? "[]"));
      assert.ok(objectIds.length >= 1, "the authored model exposes visible object ids");
      const jobId = await A.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);

      // --- window A: a revision and an issue, by real clicks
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
      await issueForm("Issue from window A, first");
      await A.waitForFunction(() => document.querySelector('[data-testid="model-review-issues"]')?.getAttribute("data-issue-count") === "1");

      // --- window A: a presentation record with one comment
      await A.getByTestId("model-presentation-controls").locator("summary").click();
      await A.waitForFunction(() => { const b = document.querySelector('[data-testid="model-presentation-start"]'); return b && !b.disabled; });
      await A.getByTestId("model-presentation-start").click();
      await A.getByTestId("model-presentation-record").waitFor({ state: "visible" });
      const comment = async (text) => { await A.getByTestId("presentation-comment-author").fill("Review Example"); await A.getByTestId("presentation-comment-text").fill(text); await A.getByTestId("presentation-comment-add").click(); await A.getByText(text).first().waitFor({ state: "visible" }); };
      await comment("Comment from window A, first");

      // --- window A: the viewer appearance, by a real choice in the Visual settings panel
      await A.locator('[aria-controls="building-visual-panel"]').first().click(); await pause(A, 600);
      await A.getByLabel("Visual preset", { exact: true }).selectOption("blueprint"); await pause(A, 800);
      const readAll = () => A.evaluate(async (id) => {
        const mi = await import("/src/studio/modelIssues.ts"), mc = await import("/src/studio/modelComparison.ts"), ba = await import("/src/studio/buildingAppearance.ts");
        const revKey = Object.keys(localStorage).find((k) => k.startsWith("xray:model-revisions:v1:")) ?? null;
        const rev = revKey ? JSON.parse(localStorage.getItem(revKey)) : null;
        let appearance = null; try { appearance = JSON.parse(localStorage.getItem(ba.projectAppearanceKey(id))).appearance; } catch { appearance = null; }
        const presKey = Object.keys(localStorage).find((k) => k.startsWith("xray:") && /presentation/.test(k)) ?? null;
        let comments = [], presIdentity = null;
        if (presKey) { const parsed = JSON.parse(localStorage.getItem(presKey)); const rec = parsed.record ?? parsed.presentation ?? parsed; comments = (rec.comments ?? []).map((c) => c.text); presIdentity = { projectId: rec.projectId, documentId: rec.documentId, sourceSha256: rec.sourceSha256, sceneId: rec.sceneId, sceneSha256: rec.sceneSha256 }; }
        return { presentationComments: comments, presentationKey: presKey, presentationIdentity: presIdentity, issueTitles: mi.readModelIssues(localStorage, id).map((i) => i.title), revisionLabels: rev ? rev.revisions.map((r) => r.label) : [], revisionKey: revKey, sceneId: rev?.sceneId ?? null,
          preset: appearance?.preset ?? null, environment: appearance?.environment ?? null, issuesRaw: localStorage.getItem(mi.modelIssueStorageKey(id)), revisionsRaw: revKey ? localStorage.getItem(revKey) : null };
      }, jobId);
      run.steps.afterA = await readAll();
      assert.deepEqual(run.steps.afterA.issueTitles, ["Issue from window A, first"]);
      assert.equal(run.steps.afterA.revisionLabels.length, 1);
      assert.equal(run.steps.afterA.preset, "blueprint");
      assert.deepEqual(run.steps.afterA.presentationComments, ["Comment from window A, first"]);

      // --- the stand-in writer: a second page that holds no lease writes NEWER records with the app's own writers
      const B = await context.newPage(); B.setDefaultTimeout(60_000);
      await B.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await B.getByText("Project is currently open in another window (Read-Only Mode)").waitFor({ timeout: 40_000 });
      run.steps.newerWrites = await B.evaluate(async ([id, sceneId, presIdentity]) => {
        const mi = await import("/src/studio/modelIssues.ts"), mc = await import("/src/studio/modelComparison.ts"), ba = await import("/src/studio/buildingAppearance.ts");
        const out = {};
        const issues = mi.readModelIssues(localStorage, id);
        const issue = mi.createModelIssue({ projectId: id, title: "Issue from the newer writer", author: "Other Writer", references: issues[0].references, modelView: mi.savedViewForIssue(issues[0]) }, { id: "newer-writer-issue", now: new Date().toISOString() });
        out.issues = mi.writeModelIssues(localStorage, id, [issue, ...issues]);
        const revs = mc.readModelRevisions(localStorage, id, sceneId);
        const first = revs[0];
        const clone = { ...first, id: "newer-writer-revision", label: "Revision from the newer writer", capturedAt: new Date().toISOString() };
        out.revisions = mc.writeModelRevisions(localStorage, id, sceneId, [clone, ...revs]);
        const current = JSON.parse(localStorage.getItem(ba.projectAppearanceKey(id))).appearance;
        ba.saveAppearance(localStorage, id, { ...current, environment: "sunset" });
        out.appearance = JSON.parse(localStorage.getItem(ba.projectAppearanceKey(id))).appearance.environment === "sunset";
        const mp = await import("/src/studio/modelPresentation.ts");
        const presCurrent = mp.readModelPresentation(localStorage, presIdentity);
        out.presentation = mp.writeModelPresentation(localStorage, mp.addPresentationComment(presCurrent, { author: "Other Writer", text: "Comment from the newer writer" }, { id: "newer-writer-comment", now: new Date().toISOString() }));
        return out;
      }, [jobId, run.steps.afterA.sceneId, run.steps.afterA.presentationIdentity]);
      assert.deepEqual(run.steps.newerWrites, { issues: true, revisions: true, appearance: true, presentation: true }, "the newer writer's records are stored");
      await B.close();
      run.steps.afterNewer = await readAll();
      assert.deepEqual(run.steps.afterNewer.issueTitles, ["Issue from the newer writer", "Issue from window A, first"]);
      assert.equal(run.steps.afterNewer.revisionLabels.length, 2);
      assert.equal(run.steps.afterNewer.environment, "sunset");
      assert.deepEqual(run.steps.afterNewer.presentationComments, ["Comment from window A, first", "Comment from the newer writer"]);

      // --- window A: one more real click of each kind, from the lists and values it still holds
      await issueForm("Issue from window A, second"); await pause(A, 1200);
      await A.getByTestId("model-revision-comparison").scrollIntoViewIfNeeded();
      await A.getByTestId("model-revision-save").click(); await pause(A, 1200);
      // After the fix the presentation refuses this stale comment (the text stays in the box, so it is not on screen as a comment): click, do not wait for it to appear.
      await A.getByTestId("presentation-comment-author").fill("Review Example"); await A.getByTestId("presentation-comment-text").fill("Comment from window A, second"); await A.getByTestId("presentation-comment-add").click(); await pause(A, 1500);
      await A.getByLabel("Visual preset", { exact: true }).selectOption("carbon"); await pause(A, 1000);
      run.steps.afterStale = await readAll();
      run.steps.shownInA = { issueCount: await A.getByTestId("model-review-issues").getAttribute("data-issue-count"), issueError: await A.getByTestId("model-issue-error").count(), revisionError: await A.getByTestId("model-revision-error").count(),
        presentationError: await A.getByTestId("model-presentation-error").count(),
        anotherWindowWords: (await A.evaluate(() => document.body.innerText)).match(/changed in another window|newer (revision|copy|record)/gi) ?? [] };
      const shotPath = join(packageDir, "runs-" + outName.replace(/^probe-?/, "probe-") , vp.name); mkdirSync(shotPath, { recursive: true });
      for (const [file, locator] of [["01-window-a-issue-list.png", A.locator('[aria-label="3D model issues"]')], ["02-window-a-presentation-comments.png", A.getByTestId("model-presentation-record")]]) {
        await locator.first().evaluate((el) => el.scrollIntoView({ block: "center" })); await pause(A, 400);
        const bytes = await A.screenshot({ path: join(shotPath, file) });
        evidence.screenshots.push({ file: shotPath.slice(packageDir.length + 1).replace(/\\/g, "/") + "/" + file, viewport: vp, sha256: sha(bytes) });
      }
      const s = run.steps.afterStale;
      run.verdict = {
        issues: s.issueTitles.includes("Issue from the newer writer") ? "PROTECTED" : "DEFECT: the newer writer's issue is gone",
        revisions: s.revisionLabels.includes("Revision from the newer writer") ? "PROTECTED" : "DEFECT: the newer writer's revision is gone",
        presentation: s.presentationComments.includes("Comment from the newer writer") ? "PROTECTED" : "DEFECT: the newer writer's presentation comment is gone",
        appearance: s.environment === "sunset" ? "PROTECTED" : "DEFECT: the newer writer's environment (sunset) was replaced by " + s.environment,
      };
    } catch (e) { run.failure = clean(e instanceof Error ? e.message : e).slice(0, 500); }
    evidence.runs.push(run);
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(run.verdict ?? { failure: run.failure }));
    await context.close();
  }
  const failed = evidence.runs.filter((r) => r.failure);
  evidence.result = failed.length ? "PROBE-INCOMPLETE" : evidence.runs.every((r) => Object.values(r.verdict).every((v) => v === "PROTECTED")) ? "PROTECTED" : "DEFECT-CONFIRMED";
} catch (error) { evidence.result = "PROBE-ERROR"; evidence.failure = clean(error instanceof Error ? error.message : error); console.error(evidence.failure); process.exitCode = 1; }
finally {
  try { await browser?.close(); } catch { /* closed */ }
  evidence.sourceAfter = { changes: git(["status", "--porcelain", "--", "src"]) ?? "" };
  evidence.finishedAt = new Date().toISOString();
  // The stored archives are kept whole as evidence and hold typographic dashes from model labels; they are written as \u escapes so the file stays ASCII (still valid JSON).
  writeFileSync(join(browserDir, outName + ".json"), JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7F]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
  console.log(evidence.result + " (" + outName + ".json)");
}
