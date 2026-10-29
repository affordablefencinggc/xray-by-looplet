import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const h1Dir = dirname(fileURLToPath(import.meta.url));
const root = resolve(h1Dir, "../../../../");
const packageRoot = resolve(root, "proof/growth/2026-10-30-electrical-n13-reproof");
const h0 = execFileSync("git", ["rev-parse", "cc3e40ed7a9fc4be721f6495d37b63e5faa476b5"], { cwd: root, encoding: "utf8" }).trim();
const review = execFileSync("git", ["rev-parse", "5a929941"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(execFileSync("git", ["merge-base", "--is-ancestor", h0, "HEAD"], { cwd: root, encoding: "utf8" }).trim(), "", "Pinned integration code must be an ancestor of the proof branch");
assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), "feature/electrical-n13-instrumentation-loop");
const red = process.argv.includes("--expect-red");
const suffixIndex = process.argv.indexOf("--suffix");
const suffix = suffixIndex < 0 ? "r1" : process.argv[suffixIndex + 1];
assert.match(suffix ?? "", /^[a-z0-9-]+$/);
const baseIndex = process.argv.indexOf("--base-url");
const baseUrl = baseIndex < 0 ? "http://127.0.0.1:8101/" : process.argv[baseIndex + 1];
assert.ok(baseUrl.startsWith("http://127.0.0.1:"), "Proof server must be loopback-only");
const mode = red ? "expect-red" : "green";
const sourceBlobCommit = red ? review : h0;
const sharedFiles = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/industryDrafts.css",
];
const codeFiles = red ? sharedFiles : [...sharedFiles,
  "src/studio/industries/electrical/instrumentationLoopSchedule.ts",
  "src/studio/industries/electrical/instrumentationLoopImport.ts",
];
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const sourceFiles = codeFiles.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(sourceBlobCommit, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `${path} does not match proof source ${sourceBlobCommit}`);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(expected), sourceBlobCommit };
});
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const runName = `runs-${red ? "red" : "green"}-${suffix}`;
const browserPath = resolve(packageRoot, `h1/browser/N-13-${red ? "red" : "green"}-${suffix}.json`);
assert.equal(existsSync(browserPath), false, `Refusing to overwrite ${browserPath}`);
mkdirSync(dirname(browserPath), { recursive: true });
const evidence = {
  schema: "xray.electrical.n13-instrumentation-browser/v1",
  mode,
  result: "running",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  runner: "Playwright headless Chromium with real locator clicks and fills; Multi-View Audit phone and tablet frames on desktop",
  runnerPid: process.pid,
  preview: { baseUrl },
  source: { branch: "feature/electrical-n13-instrumentation-loop", headCommit: h0, reviewCommit: review, h0Commit: "71bda4aa266e38a0a691aced7b44542b66ecdde4", sourceBlobCommit, sourceFilesMatchPinnedBlobs: true, files: sourceFiles },
  input: "Synthetic instrument ids, device descriptions, source notes, loop endpoints, document lines and CSV only.",
  runs: [],
  browserErrors: [],
  screenshots: [],
  limits: [
    "The journey covers records and typed document lines supplied to this worksheet; it does not read or edit drawing files.",
    "It does not establish instrument selection, field wiring, process behavior, a standard, safety, compliance or qualified engineering review.",
  ],
};
let failure = null;
const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of viewports) {
    const runDir = resolve(packageRoot, `h1/${runName}/${viewport.name}`);
    assert.equal(existsSync(runDir), false, `Refusing to overwrite ${runDir}`);
    mkdirSync(runDir, { recursive: true });
    const run = { name: viewport.name, viewport: { width: viewport.width, height: viewport.height }, runDir: `h1/${runName}/${viewport.name}`, checks: [], screenshots: [], browserErrors: [] };
    evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
    await context.addInitScript(() => {
      if (window.top === window.self) return;
      const guard = { blockedLocalStorageWrites: [], namespacedWorkspaceLock: false };
      Object.defineProperty(window, "__mvaGuard", { configurable: true, value: guard });
      const storage = window.localStorage;
      const guardedStorage = new Proxy(storage, {
        get(target, key) {
          if (key === "setItem") return name => { guard.blockedLocalStorageWrites.push({ op: "setItem", key: String(name) }); };
          if (key === "removeItem") return name => { guard.blockedLocalStorageWrites.push({ op: "removeItem", key: String(name) }); };
          if (key === "clear") return () => { guard.blockedLocalStorageWrites.push({ op: "clear" }); };
          const value = Reflect.get(target, key, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
        set(_target, key) { guard.blockedLocalStorageWrites.push({ op: "assign", key: String(key) }); return true; },
        deleteProperty(_target, key) { guard.blockedLocalStorageWrites.push({ op: "delete", key: String(key) }); return true; },
      });
      try { Object.defineProperty(window, "localStorage", { configurable: true, value: guardedStorage }); } catch { guard.blockedLocalStorageWrites.push({ op: "guard-install-failed" }); }
      const locks = navigator.locks;
      if (locks?.request) {
        const proxy = new Proxy(locks, {
          get(target, key) {
            if (key === "request") return (name, ...args) => {
              const scoped = name === "xray:editing-workspace:v1" ? `${name}:mva-read-only-proof` : name;
              if (scoped !== name) guard.namespacedWorkspaceLock = true;
              return target.request.call(target, scoped, ...args);
            };
            const value = Reflect.get(target, key, target);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
        try { Object.defineProperty(navigator, "locks", { configurable: true, value: proxy }); } catch { /* the frame remains read-only */ }
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on("pageerror", error => run.browserErrors.push("pageerror: " + error.message));
    page.on("console", message => { if (message.type() === "error") run.browserErrors.push("console.error: " + message.text()); });
    const capture = async (name, label) => {
      const path = join(runDir, name);
      const bytes = await page.screenshot({ path, animations: "disabled" });
      const shot = { file: `${run.runDir}/${name}`, label, bytes: bytes.length, sha256: digest(bytes) };
      run.screenshots.push(shot);
      evidence.screenshots.push({ run: viewport.name, viewport: run.viewport, ...shot });
    };
    const openElectrical = async () => {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
      await page.locator("nav.workflow-nav .workflow-main-tabs button:nth-child(5)").click();
      const workbench = page.locator("details.industry-workbench");
      await workbench.waitFor({ state: "visible" });
      if (!(await workbench.evaluate(element => element.open))) await workbench.locator(":scope > summary").click();
      await page.locator('select[aria-label="Industry worksheet"]').selectOption("electrical");
      await page.locator('form[data-electrical-worksheet="true"]').waitFor({ state: "visible" });
      await page.locator('[data-draft-save="saved"]').waitFor({ state: "visible" });
    };
    const field = suffix => page.locator(`input[id$="-${suffix}"]`);
    const fill = async (suffix, value) => {
      const input = field(suffix);
      await input.waitFor({ state: "visible" });
      await input.fill(value);
    };
    const waitForSavedForm = async expected => page.waitForFunction((data) => {
      const host = document.querySelector("[data-draft-save]");
      if (host?.getAttribute("data-draft-save") !== "saved") return false;
      const entry = Object.entries(localStorage).find(([key]) => key.startsWith("xray.industry-drafts.v1:"));
      if (!entry) return false;
      try {
        const form = JSON.parse(entry[1]).drafts?.electrical?.form;
        return Boolean(form && form.instrumentationTags?.length === data.tags && form.instrumentationLoops?.length === data.loops && form.instrumentationDocumentReferences?.length === data.references);
      } catch { return false; }
    }, expected, { timeout: 30_000 });

    try {
      await openElectrical();
      const instrumentSection = page.locator("[data-electrical-instrumentation-loops]");
      if (red) {
        const present = await instrumentSection.count();
        run.checks.push({ id: "review-parent-has-no-instrumentation-schedule", pass: present === 0, sectionCount: present });
        await page.locator('form[data-electrical-worksheet="true"]').evaluate(element => element.scrollIntoView({ block: "start" }));
        await capture("01-instrumentation-schedule-absent.png", "Electrical worksheet at the review parent; the N-13 schedule is absent.");
        assert.equal(present, 0, "Review parent must not show the N-13 instrumentation schedule");
      } else {
        assert.equal(await instrumentSection.count(), 1, "H0 must show the instrumentation schedule");
        await page.getByRole("button", { name: "Add instrument tag", exact: true }).click();
        await page.waitForFunction(() => document.querySelectorAll("[data-electrical-instrumentation-tag-row]").length === 1);
        await fill("instrumentation-tag-0-id", "LT-101");
        await fill("instrumentation-tag-0-device", "Level transmitter");
        await fill("instrumentation-tag-0-area", "Tank A");
        await fill("instrumentation-tag-0-source", "Synthetic instrument list, revision A");
        await page.getByRole("button", { name: "Add instrument tag", exact: true }).click();
        await page.waitForFunction(() => document.querySelectorAll("[data-electrical-instrumentation-tag-row]").length === 2);
        await fill("instrumentation-tag-1-id", "FV-101");
        await fill("instrumentation-tag-1-device", "Control valve");
        await fill("instrumentation-tag-1-area", "Tank A");
        await fill("instrumentation-tag-1-source", "Synthetic instrument list, revision A");
        await waitForSavedForm({ tags: 2, loops: 0, references: 0 });
        await instrumentSection.scrollIntoViewIfNeeded();
        run.checks.push({ id: "two-sourced-tags-are-entered", pass: true, tags: 2 });
        await capture("01-sourced-instrument-tags.png", "Two typed instrument tags with device, area and source details.");

        const importBox = page.locator("[data-instrumentation-tag-import]");
        await importBox.locator("textarea").fill("tag,device,area\nPT-101,Pressure transmitter,Tank B");
        await importBox.getByRole("button", { name: "Import instrument tags", exact: true }).click();
        await page.locator('[data-instrumentation-tag-import-status="imported"]').waitFor({ state: "visible" });
        await page.waitForFunction(() => document.querySelectorAll("[data-electrical-instrumentation-tag-row]").length === 3);
        assert.equal(await field("instrumentation-tag-2-source").inputValue(), "Imported from pasted CSV 1, line 2", "CSV source file and physical line should be retained");
        await waitForSavedForm({ tags: 3, loops: 0, references: 0 });
        run.checks.push({ id: "fixed-header-csv-import-keeps-source-line", pass: true, importedTag: "PT-101" });
        await capture("02-bounded-tag-csv-import.png", "Fixed-header CSV tag imported with its physical-line source.");

        await page.getByRole("button", { name: "Add instrumentation loop", exact: true }).click();
        await page.waitForFunction(() => document.querySelectorAll("[data-electrical-instrumentation-loop-row]").length === 1);
        await fill("instrumentation-loop-0-id", "LIC-101");
        await fill("instrumentation-loop-0-from", "LT-101");
        await fill("instrumentation-loop-0-to", "FV-101");
        await fill("instrumentation-loop-0-description", "Level control");
        await fill("instrumentation-loop-0-source", "Synthetic loop sheet, revision A");
        for (let index = 0; index < 2; index += 1) {
          await page.getByRole("button", { name: "Add document line", exact: true }).click();
          await page.waitForFunction((count) => document.querySelectorAll("[data-electrical-instrumentation-document-row]").length === count, index + 1);
        }
        const references = [
          ["LT-101", "PID-SYN-01", "A", "12", "LT-101 sends signal to FV-101; LT-101X is separate.", "Synthetic P&ID, revision A, line 12"],
          ["LT-101", "IO-SYN-02", "B", "7", "Alarm input from LT-101.", "Synthetic I/O list, revision B, line 7"],
        ];
        for (const [index, row] of references.entries()) {
          const [tagId, documentId, revision, line, lineText, source] = row;
          await fill(`instrumentation-document-${index}-tag`, tagId);
          await fill(`instrumentation-document-${index}-id`, documentId);
          await fill(`instrumentation-document-${index}-revision`, revision);
          await fill(`instrumentation-document-${index}-line`, line);
          await fill(`instrumentation-document-${index}-text`, lineText);
          await fill(`instrumentation-document-${index}-source`, source);
        }
        await waitForSavedForm({ tags: 3, loops: 1, references: 2 });
        run.checks.push({ id: "loop-endpoints-and-document-lines-are-sourced", pass: true, loops: 1, documentLines: 2 });

        await page.locator('select[aria-label="Listed tag to rename"]').selectOption("LT-101");
        await fill("instrumentation-tag-rename-next", "LT-101A");
        const preview = page.locator("[data-electrical-instrumentation-rename-preview]");
        await preview.waitFor({ state: "visible" });
        await page.waitForFunction(() => document.querySelectorAll("[data-electrical-instrumentation-rename-preview] li").length === 2);
        const previewText = await preview.innerText();
        assert.ok(previewText.includes("PID-SYN-01") && previewText.includes("IO-SYN-02") && previewText.includes("LT-101A"), "Preview should name both affected lines and the replacement tag");
        assert.ok(previewText.includes("LT-101X is separate"), "Rename preview should preserve a longer identifier that shares the old prefix");
        await preview.scrollIntoViewIfNeeded();
        run.checks.push({ id: "rename-preview-lists-every-line-and-preserves-similar-id", pass: true, lines: 2 });
        await capture("03-all-document-lines-in-rename-preview.png", "Preview lists both affected lines and preserves LT-101X as a distinct tag.");

        await page.getByRole("button", { name: "Apply tag rename to listed records", exact: true }).click();
        await page.getByRole("alert").filter({ hasText: "Renamed LT-101 to LT-101A" }).waitFor({ state: "visible" });
        assert.equal(await field("instrumentation-tag-0-id").inputValue(), "LT-101A");
        assert.equal(await field("instrumentation-loop-0-from").inputValue(), "LT-101A");
        assert.ok((await field("instrumentation-document-0-text").inputValue()).includes("LT-101A"));
        assert.ok((await field("instrumentation-document-0-text").inputValue()).includes("LT-101X"));
        assert.ok((await field("instrumentation-document-1-text").inputValue()).includes("LT-101A"));
        await waitForSavedForm({ tags: 3, loops: 1, references: 2 });
        run.checks.push({ id: "tag-rename-propagates-through-owned-records", pass: true, renamedTag: "LT-101A", loopEndpoint: "LT-101A", documentLines: 2 });
        await instrumentSection.scrollIntoViewIfNeeded();
        await capture("04-renamed-tag-propagated-to-owned-lists.png", "The new tag appears in the instrument list, loop endpoint and document line records.");

        await page.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
        const result = page.locator('[data-electrical-section="instrumentation-loops"]');
        await result.waitFor({ state: "visible" });
        await page.waitForFunction(() => document.querySelector('[data-electrical-section="instrumentation-loops"]')?.innerText.includes("Status: draft, unverified."));
        const resultText = await result.innerText();
        assert.ok(resultText.includes("No duplicate or unresolved links were found"), "Complete synthetic rows should compare without findings");
        assert.ok(resultText.includes("LT-101A") && resultText.includes("LT-101X") && resultText.includes("Imported from pasted CSV 1, line 2"));
        assert.equal(await page.locator("[data-electrical-instrumentation-tags-result] tbody tr").count(), 3);
        assert.equal(await page.locator("[data-electrical-instrumentation-loops-result] tbody tr").count(), 1);
        assert.equal(await page.locator("[data-electrical-instrumentation-documents-result] tbody tr").count(), 2);
        await result.scrollIntoViewIfNeeded();
        await capture("05-draft-result-and-cross-checks.png", "Draft result shows sourced tags, loop endpoints and typed document lines.");
        const tableRegions = await page.locator("[data-electrical-instrumentation-tags-result], [data-electrical-instrumentation-loops-result], [data-electrical-instrumentation-documents-result]").all();
        assert.equal(tableRegions.length, 3);
        const scrollChecks = [];
        for (const region of tableRegions) {
          const state = await region.evaluate(element => {
            element.scrollLeft = element.scrollWidth;
            const bounds = element.getBoundingClientRect();
            const lastHeader = element.querySelector("thead th:last-child")?.getBoundingClientRect();
            return { clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, lastColumnVisible: Boolean(lastHeader && lastHeader.left >= bounds.left - 2 && lastHeader.right <= bounds.right + 2) };
          });
          assert.ok(state.lastColumnVisible, "Last table column should be reachable without being clipped");
          scrollChecks.push(state);
        }
        run.checks.push({ id: "instrumentation-result-columns-remain-reachable", pass: true, tables: scrollChecks });
        const documentsTable = page.locator("[data-electrical-instrumentation-documents-result]");
        await documentsTable.scrollIntoViewIfNeeded();
        await capture("05b-document-source-columns-after-horizontal-scroll.png", "The document text and source columns remain reachable at the right end of the table.");
        for (const region of tableRegions) await region.evaluate(element => { element.scrollLeft = 0; });
        await waitForSavedForm({ tags: 3, loops: 1, references: 2 });

        await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
        await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
        await page.locator("nav.workflow-nav .workflow-main-tabs button:nth-child(5)").click();
        const workbench = page.locator("details.industry-workbench");
        await workbench.waitFor({ state: "visible" });
        if (!(await workbench.evaluate(element => element.open))) await workbench.locator(":scope > summary").click();
        await page.locator('select[aria-label="Industry worksheet"]').selectOption("electrical");
        await page.locator('[data-draft-save="saved"]').waitFor({ state: "visible" });
        await page.waitForFunction(() => !!document.querySelector('[data-electrical-section="instrumentation-loops"]'));
        assert.equal(await field("instrumentation-tag-0-id").inputValue(), "LT-101A");
        assert.equal(await field("instrumentation-loop-0-from").inputValue(), "LT-101A");
        assert.ok((await field("instrumentation-document-1-text").inputValue()).includes("LT-101A"));
        assert.ok((await page.locator('[data-electrical-section="instrumentation-loops"]').innerText()).includes("Status: draft, unverified."));
        await page.locator('[data-electrical-section="instrumentation-loops"]').scrollIntoViewIfNeeded();
        run.checks.push({ id: "instrumentation-schedule-survives-reload", pass: true, tags: 3, loops: 1, documentLines: 2 });
        await capture("06-schedule-and-result-after-reload.png", "The renamed tag, loop, source lines and draft result remain after reload.");
      }
      if (viewport.name === "desktop-1280x800") {
        const storageBeforeMva = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])));
        const mvaScript = readFileSync("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
        const mvaMessage = await page.evaluate(script => (0, eval)(script), mvaScript);
        assert.match(mvaMessage, /multi-view audit on:/);
        const mvaFrame = page.frameLocator('iframe[title="Multi-view audit device frame"]');
        await page.locator('iframe[title="Multi-view audit device frame"]').waitFor({ state: "attached" });
        await mvaFrame.locator('[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
        for (const device of ["phone", "tablet"]) {
          await page.evaluate(name => window.__mva[name](), device);          await mvaFrame.locator("body").evaluate(body => {
            const doc = body.ownerDocument;
            const sections = [...doc.querySelectorAll('[data-electrical-section="instrumentation-loops"]')];
            const target = sections.at(-1) ?? doc.querySelector('form[data-electrical-worksheet="true"]');
            target?.scrollIntoView({ block: "center", behavior: "instant" });
          });
          const frameMetrics = await mvaFrame.locator("body").evaluate(body => {
            const doc = body.ownerDocument;
            const html = doc.documentElement;
            return {
              viewportWidth: doc.defaultView.innerWidth,
              viewportHeight: doc.defaultView.innerHeight,
              documentWidth: html.scrollWidth,
              bodyWidth: body.scrollWidth,
              horizontalOverflow: Math.max(html.scrollWidth, body.scrollWidth) - doc.defaultView.innerWidth,
              instrumentationVisible: Boolean(doc.querySelector('[data-electrical-section="instrumentation-loops"]')),
              targetInView: (() => { const sections = [...doc.querySelectorAll('[data-electrical-section="instrumentation-loops"]')]; const target = sections.at(-1) ?? doc.querySelector('form[data-electrical-worksheet="true"]'); if (!target) return false; const rect = target.getBoundingClientRect(); return rect.bottom > 0 && rect.top < doc.defaultView.innerHeight; })(),
              resultText: doc.querySelector('[data-electrical-section="instrumentation-loops"]')?.innerText ?? "",
              tableRegions: [...doc.querySelectorAll('[data-electrical-instrumentation-tags-result], [data-electrical-instrumentation-loops-result], [data-electrical-instrumentation-documents-result]')].map(node => ({ clientWidth: node.clientWidth, scrollWidth: node.scrollWidth })),
              guard: doc.defaultView.__mvaGuard ?? null,
            };
          });
          assert.equal(frameMetrics.viewportWidth, device === "phone" ? 390 : 820, `MVA ${device} frame width`);
          assert.equal(frameMetrics.viewportHeight, device === "phone" ? 844 : 1180, `MVA ${device} frame height`);
          assert.equal(frameMetrics.instrumentationVisible, !red, `MVA ${device} frame should match green/red instrumentation visibility`);
          assert.equal(frameMetrics.targetInView, true, `MVA ${device} target should be visible in the frame`);
          if (!red) assert.match(frameMetrics.resultText, /Status: draft, unverified\./, `MVA ${device} result state`);
          assert.equal(frameMetrics.guard?.namespacedWorkspaceLock, true, `MVA ${device} should use an isolated, read-only workspace lease`);
          assert.equal(frameMetrics.guard?.blockedLocalStorageWrites.some(write => write.op === "guard-install-failed"), false, `MVA ${device} localStorage write guard`);
          run.checks.push({ id: `mva-${device}-frame`, pass: true, ...frameMetrics, guard: { blockedLocalStorageWrites: frameMetrics.guard.blockedLocalStorageWrites, namespacedWorkspaceLock: frameMetrics.guard.namespacedWorkspaceLock } });
          await page.evaluate(name => window.__mva.moveTo(name === "phone" ? 920 : 760, 8), device);
          await capture(`mva-${device}-${device === "phone" ? "390x844" : "820x1180"}.png`, `Desktop with the same saved state in the MVA ${device} frame.`);
        }
        const storageAfterMva = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])));
        assert.deepEqual(storageAfterMva, storageBeforeMva, "Look-only MVA frame changed parent application storage");
        run.checks.push({ id: "mva-look-only-parent-storage-unchanged", pass: true, localStorageUnchanged: true });
        await page.evaluate(() => window.__mva.close());
      }      assert.deepEqual(run.browserErrors, [], `${viewport.name} browser runtime and console errors`);
      run.verdict = "PASS";
    } catch (error) {
      run.verdict = "FAIL";
      run.failure = error instanceof Error ? error.stack ?? error.message : String(error);
      try {
        run.diagnostics = await page.evaluate(() => ({
          renameText: document.querySelector("[data-electrical-instrumentation-tag-rename]")?.innerText ?? null,
          renameFields: [...document.querySelectorAll("[data-electrical-instrumentation-tag-rename] input, [data-electrical-instrumentation-tag-rename] select")].map(element => ({ label: element.getAttribute("aria-label") || element.labels?.[0]?.textContent || "", value: element.value })),
          tagIds: [...document.querySelectorAll("[data-electrical-instrumentation-tag-row] input")].map(element => element.value),
          loopFields: [...document.querySelectorAll("[data-electrical-instrumentation-loop-row] input")].map(element => element.value),
          documentFields: [...document.querySelectorAll("[data-electrical-instrumentation-document-row] input")].map(element => element.value),
        }));
        await capture("99-failure-state.png", "Captured browser state for a failed proof attempt.");
      } catch { }
      throw error;
    } finally {
      await context.close();
    }
  }
  evidence.browserErrors = evidence.runs.flatMap(run => run.browserErrors.map(error => `${run.name}: ${error}`));
  evidence.result = red ? "EXPECTED RED: review parent has no N-13 instrumentation schedule" : "PASS";
} catch (error) {
  failure = error instanceof Error ? error.stack ?? error.message : String(error);
  evidence.result = "FAIL";
  evidence.failure = failure;
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(browserPath, JSON.stringify(evidence, null, 2) + "\n", "utf8");
  await browser.close();
}
if (failure) {
  console.error(failure);
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ result: evidence.result, sourceBlobCommit, runs: evidence.runs.map(run => ({ name: run.name, verdict: run.verdict, checks: run.checks.length, screenshots: run.screenshots.length, browserErrors: run.browserErrors.length })), output: browserPath }, null, 2));
}


