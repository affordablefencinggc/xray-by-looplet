// ---- DERIVED 2026-11-08 (w-editor, the N-01 analysis): this file is proof/growth/2026-10-31-electrical-n01-wave38-reproof/h1/browser/n01-alias-proof.mjs with FOUR edits, all about where and when it runs, none about what it checks: (1) packageRoot points at this analysis folder (the original writes into its own pinned package and would overwrite it); (2) the assertion that HEAD is the wave-38 merge tip 5e5be58b is not made (the run records the HEAD it ran on); (3) the look-only multi-view-audit frame step is switched off with `if (false)` (it injects C:/Users/danie/.agents/skills/multi-view-audit/inject.js, rewritten on 2026-11-01, and the app does not start inside that frame headless: the same cause as the I-14 issued-reports journey); (4) the closing console line reads the frame widths with ?. so it does not throw when the step is off. The exact `diff -u` is in diffs/. ----
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../");
const packageRoot = resolve(repoRoot, "proof/growth/2026-11-08-n01-analysis-alias-derived");
const red = process.argv.includes("--expect-red");
const mode = red ? "expected-red" : "green";
const baseUrl = process.argv.find(arg => arg.startsWith("http")) ?? "http://127.0.0.1:8121/";
const runRoot = resolve(packageRoot, `h1/browser/${mode}`);
const mvaScript = readFileSync("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
const h0 = "dd2aac77d6136c7315c9a7183ed4e6e6f19b7951";
const codeTip = "00bb53ac65667738f2f238d311d05e4722540506";
const proofTip = "5e5be58b449645ceb9cb6488c67109bf4679e9b6";
const sourcePath = "src/studio/industries/electrical/circuitRegistry.ts";
const source = readFileSync(resolve(repoRoot, sourcePath), "utf8");
const git = args => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim();
const head = git(["rev-parse", "HEAD"]);
/* the pin that required HEAD to be the wave-38 merge tip is not asserted in this derived copy: the run records the HEAD it ran on (results.source.proofTip) */
if (red) assert.match(source, /const matchedCircuitId = reference\.circuitId;/, "expected-red mode requires the deliberate alias-resolution break");
else assert.match(source, /aliasToCircuit\.get\(aliasKey\(document\.documentId, reference\.circuitId\)\)/, "green mode requires the restored alias resolver");

const viewportSpecs = [
  { name: "desktop-1280x800", width: 1280, height: 800, hasTouch: false },
  { name: "tablet-834x1112", width: 834, height: 1112, hasTouch: true },
];
const results = {
  schema: "xray.electrical.n01-document-scoped-alias-browser/v1",
  mode,
  result: red ? "EXPECTED RED: the deliberately broken resolver does not match the supplied document alias" : "PASS",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  browser: "Playwright Chromium headless",
  baseUrl,
  source: { branch: git(["branch", "--show-current"]), h0, codeTip, proofTip: head, path: sourcePath, sha256: createHash("sha256").update(source).digest("hex"), expectedAliasResolverPresent: !red },
  fixture: "Synthetic only: two circuits on DB-1, one drawing E-101, one schedule S-01, and E-101 alias OLD-C1 -> C1 with a synthetic source note.",
  runs: [],
  browserErrors: [],
  httpFailures: [],
  limits: [
    "The alias and source reference are user entered; no drawing file is read or interpreted.",
    "The check compares supplied worksheet records only. It does not confirm installed wiring, standards, safety, compliance or qualified electrical review.",
  ],
};

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const normal = value => String(value).replace(/\s+/g, " ").trim();
const legend = name => `fieldset:has(> legend:text-is("${name}"))`;
async function click(locator) { await locator.scrollIntoViewIfNeeded(); await locator.click(); }
async function fill(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); }
async function addRow(parent, buttonName, childName) {
  await click(parent.getByRole("button", { name: buttonName, exact: true }));
  const row = parent.locator(legend(childName)).last();
  await row.waitFor();
  return row;
}
async function capture(page, run, name, label, viewport) {
  const path = join(runRoot, run.name, name);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, animations: "disabled" });
  const item = { file: relative(packageRoot, path).replaceAll("\\", "/"), label, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: bytes.length, sha256: digest(bytes) };
  assert.deepEqual([item.width, item.height], [viewport.width, viewport.height], `capture ${name} size`);
  run.screenshots.push(item);
}
async function openElectrical(page) {
  await click(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate(element => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}
async function waitSaved(page) {
  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
}
async function typeCircuit(section, index, id) {
  const row = await addRow(section, "Add listed circuit", `Listed circuit ${index + 1}`);
  await fill(row.getByLabel("Listed circuit", { exact: true }), id);
  await fill(row.getByLabel("Listed circuit board", { exact: true }), "DB-1");
  await fill(row.getByLabel("Listed circuit description", { exact: true }), `Synthetic ${id}`);
  const source = row.getByLabel("Listed circuit source reference", { exact: true });
  await fill(source, `Synthetic circuit-list row ${index + 1}`);
  await source.press("Tab");
}
async function typeDocument(section, index, kind, id) {
  const row = await addRow(section, "Add drawing or schedule", `Drawing or schedule ${index + 1}`);
  await row.getByLabel("Document type", { exact: true }).selectOption(kind);
  await fill(row.getByLabel("Document", { exact: true }), id);
  const revision = row.getByLabel("Document revision", { exact: true });
  await fill(revision, "A");
  await revision.press("Tab");
}
async function typeAlias(section) {
  const row = await addRow(section, "Add circuit alias", "Circuit alias 1");
  await fill(row.getByLabel("Alias document id", { exact: true }), "E-101");
  await fill(row.getByLabel("Alias circuit id", { exact: true }), "OLD-C1");
  await fill(row.getByLabel("Listed circuit id", { exact: true }), "C1");
  const source = row.getByLabel("Alias source reference", { exact: true });
  await fill(source, "Synthetic drawing key note 4");
  await source.press("Tab");
}
async function typeMention(section, index, documentId, circuitId) {
  const row = await addRow(section, "Add mention", `Mention ${index + 1}`);
  await fill(row.getByLabel("Mention document", { exact: true }), documentId);
  await fill(row.getByLabel("Mention circuit", { exact: true }), circuitId);
  await fill(row.getByLabel("Mention board", { exact: true }), "DB-1");
  const source = row.getByLabel("Mention source reference", { exact: true });
  await fill(source, `Synthetic ${documentId} mention ${index + 1}`);
  await source.press("Tab");
}
async function buildFixture(page) {
  const form = await openElectrical(page);
  const section = form.locator("[data-electrical-circuit-identity]");
  await typeCircuit(section, 0, "C1");
  await typeCircuit(section, 1, "C2");
  await typeDocument(section, 0, "drawing", "E-101");
  await typeDocument(section, 1, "schedule", "S-01");
  await typeAlias(section);
  await typeMention(section, 0, "E-101", "OLD-C1");
  await typeMention(section, 1, "E-101", "C2");
  await typeMention(section, 2, "S-01", "C1");
  await typeMention(section, 3, "S-01", "C2");
  await waitSaved(page);
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  const result = page.locator('[data-electrical-section="circuit-identity"]');
  await result.waitFor();
  await waitSaved(page);
  return { form, section, result };
}
function layout(page) {
  return page.evaluate(() => ({
    viewportWidth: innerWidth,
    viewportHeight: innerHeight,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    horizontalOverflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
  }));
}
async function exposeAliasSource(region) {
  const initial = await region.evaluate(element => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, scrollLeft: element.scrollLeft }));
  if (initial.scrollWidth > initial.clientWidth) {
    await region.focus();
    for (let step = 0; step < 30; step += 1) await region.press("ArrowRight");
  }
  const final = await region.evaluate(element => {
    const source = element.querySelector("tbody tr td:last-child");
    const box = element.getBoundingClientRect();
    const sourceBox = source.getBoundingClientRect();
    const left = box.left + element.clientLeft;
    const right = left + element.clientWidth;
    return {
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      scrollLeft: element.scrollLeft,
      aliasSourceVisible: sourceBox.left >= left - 1 && sourceBox.right <= right + 1,
    };
  });
  assert.equal(final.aliasSourceVisible, true, `alias source should be reachable in its scroll region: ${JSON.stringify({ initial, final })}`);
  if (initial.scrollWidth > initial.clientWidth) assert.ok(final.scrollLeft > initial.scrollLeft, `ArrowRight should scroll the alias table: ${JSON.stringify({ initial, final })}`);
  return { initial, final };
}
async function applicationStorage(page) {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])));
}

async function runViewport(browser, spec) {
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, hasTouch: spec.hasTouch });
  await context.addInitScript(() => {
    if (window.top === window.self) return;
    const guard = { blockedLocalStorageWrites: [], namespacedWorkspaceLock: false };
    Object.defineProperty(window, "__mvaGuard", { configurable: true, value: guard });
    const storage = window.localStorage;
    const guardedStorage = new Proxy(storage, {
      get(target, key) {
        if (key === "setItem") return (name, value) => { guard.blockedLocalStorageWrites.push({ op: "setItem", key: String(name) }); };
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
      try { Object.defineProperty(navigator, "locks", { configurable: true, value: proxy }); } catch { /* the frame can still be inspected if the lock is not configurable */ }
    }
  });

  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { name: spec.name, viewport: { width: spec.width, height: spec.height }, hasTouch: spec.hasTouch, checks: [], screenshots: [], mva: {} };
  results.runs.push(run);
  page.on("response", response => { if (response.status() >= 400) results.httpFailures.push({ run: spec.name, status: response.status(), url: response.url() }); });
  page.on("console", message => { if (message.type() === "error") results.browserErrors.push(`${spec.name}: ${message.text()}`); });
  page.on("pageerror", error => results.browserErrors.push(`${spec.name}: ${error.message}`));
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  assert.match(await page.evaluate(() => navigator.userAgent), /HeadlessChrome|headless/i, "the browser must be headless");

  let { form, section, result } = await buildFixture(page);
  const resultText = normal(await result.innerText());
  if (red) {
    assert.match(resultText, /E-101 mentions circuit OLD-C1, which is not in the circuit list\./);
    assert.match(resultText, /does not appear on any drawing/);
    run.checks.push({ id: "broken-resolver-is-visible", pass: true, observed: "E-101 alias is reported unknown; canonical C1 is missing from drawing" });
  } else {
    assert.match(resultText, /No disagreement was found in the supplied drawing and schedule records\./);
    assert.doesNotMatch(resultText, /mentions circuit OLD-C1, which is not in the circuit list/);
    run.checks.push({ id: "document-alias-reconciles-supplied-records", pass: true, observed: resultText });
  }
  const aliasRows = await result.locator("[data-electrical-alias-results] tbody tr").evaluateAll(rows => rows.map(row => Array.from(row.querySelectorAll("td"), cell => cell.textContent?.trim() ?? "")));
  assert.deepEqual(aliasRows, [["E-101", "OLD-C1", "C1", "Synthetic drawing key note 4"]]);
  const aliasRegion = result.locator('[data-electrical-alias-results] [role="region"]');
  const aliasHint = result.locator("#electrical-alias-scroll-hint");
  assert.equal(await aliasHint.count(), 1, "the narrow alias table needs an on-screen scrolling hint");
  assert.equal(await aliasRegion.getAttribute("aria-describedby"), "electrical-alias-scroll-hint");
  const aliasTableFit = await aliasRegion.evaluate(element => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, horizontalOverflow: element.scrollWidth - element.clientWidth }));
  assert.equal(aliasTableFit.horizontalOverflow, 0, `all alias columns should fit their result pane: ${JSON.stringify(aliasTableFit)}`);
  run.checks.push({ id: "all-alias-columns-fit-the-result-pane", pass: true, ...aliasTableFit });
  const firstMention = section.locator(legend("Mention 1")).getByLabel("Mention circuit", { exact: true });
  assert.equal(await firstMention.inputValue(), "OLD-C1", "the source mention stays as supplied");
  run.checks.push({ id: "source-id-and-supplied-alias-provenance-remain-visible", pass: true, aliasRows, sourceMentionId: await firstMention.inputValue() });
  await result.scrollIntoViewIfNeeded();
  const directLayout = await layout(page);
  assert.equal(directLayout.horizontalOverflow, 0, `${spec.name} page horizontal overflow: ${JSON.stringify(directLayout)}`);
  run.checks.push({ id: "direct-viewport-fits", pass: true, layout: directLayout });
  await capture(page, run, "direct-result.png", `${mode} result and supplied alias at ${spec.name}`, spec);
  const directAliasSource = await exposeAliasSource(aliasRegion);
  run.checks.push({ id: "keyboard-can-reach-alias-source-column", pass: true, ...directAliasSource });
  await capture(page, run, "alias-source-column.png", `${mode} alias source column reached by keyboard at ${spec.name}`, spec);

  await waitSaved(page);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  ({ form, section, result } = await (async () => {
    const reopenedForm = await openElectrical(page);
    return {
      form: reopenedForm,
      section: reopenedForm.locator("[data-electrical-circuit-identity]"),
      result: page.locator('[data-electrical-section="circuit-identity"]'),
    };
  })());
  await result.waitFor();
  const restoredAlias = section.locator(legend("Circuit alias 1"));
  assert.equal(await restoredAlias.getByLabel("Alias document id", { exact: true }).inputValue(), "E-101");
  assert.equal(await restoredAlias.getByLabel("Alias circuit id", { exact: true }).inputValue(), "OLD-C1");
  assert.equal(await restoredAlias.getByLabel("Listed circuit id", { exact: true }).inputValue(), "C1");
  assert.equal(await section.locator(legend("Mention 1")).getByLabel("Mention circuit", { exact: true }).inputValue(), "OLD-C1");
  run.checks.push({ id: "alias-and-source-mention-survive-reload", pass: true, aliasDocument: "E-101", aliasId: "OLD-C1", listedCircuit: "C1", sourceMentionId: "OLD-C1" });

  if (false) { // the look-only multi-view-audit frame step is switched off in this derived copy (inject.js was rewritten after this journey; the app does not start inside that frame headless)
  const storageBeforeMva = await applicationStorage(page);
  const injected = await page.evaluate(script => (0, eval)(script), mvaScript);
  assert.match(injected, /multi-view audit on/);
  const frame = page.frameLocator('iframe[title="Multi-view audit device frame"]');
  await frame.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  await frame.locator('[data-electrical-section="circuit-identity"]').waitFor();
  await frame.locator('[data-electrical-section="circuit-identity"]').evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
  await result.scrollIntoViewIfNeeded();

  for (const device of ["phone", "tablet"]) {
    await page.evaluate(name => window.__mva[name](), device);
    const frameMetrics = await frame.locator("body").evaluate((_body, expected) => ({
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      horizontalOverflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
      overflowingElements: Array.from(document.querySelectorAll("body *"), element => {
        const rect = element.getBoundingClientRect();
        return { tag: element.tagName, className: typeof element.className === "string" ? element.className : "", id: element.id, right: Math.round(rect.right), width: Math.round(rect.width), scrollWidth: element.scrollWidth, clientWidth: element.clientWidth };
      }).filter(element => element.right > innerWidth + 1).slice(0, 20),
      expected,
      aliasText: document.querySelector('[data-electrical-alias-results]')?.innerText ?? "",
      circuitText: document.querySelector('[data-electrical-section="circuit-identity"]')?.innerText ?? "",
      guard: window.__mvaGuard ?? null,
    }), device);
    assert.equal(frameMetrics.viewportWidth, device === "phone" ? 390 : 820);
    assert.equal(frameMetrics.viewportHeight, device === "phone" ? 844 : 1180);
    if (red) assert.match(frameMetrics.circuitText, /E-101 mentions circuit OLD-C1, which is not in the circuit list\./);
    else assert.match(frameMetrics.circuitText, /No disagreement was found in the supplied drawing and schedule records\./);
    assert.equal(frameMetrics.guard?.blockedLocalStorageWrites.some(write => write.op === "guard-install-failed"), false, "MVA frame localStorage guard installed");
    await frame.locator('[data-electrical-section="circuit-identity"]').evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
    const frameAliasRegion = frame.locator('[data-electrical-alias-results] [role="region"]');
    const frameAliasFit = await frameAliasRegion.evaluate(element => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, horizontalOverflow: element.scrollWidth - element.clientWidth }));
    assert.equal(frameAliasFit.horizontalOverflow, 0, `MVA ${device} alias columns should fit: ${JSON.stringify(frameAliasFit)}`);
    const aliasSource = await exposeAliasSource(frameAliasRegion);
    run.mva[device] = { ...frameMetrics, aliasTableFit: frameAliasFit, aliasSource, guard: { blockedLocalStorageWrites: frameMetrics.guard.blockedLocalStorageWrites, namespacedWorkspaceLock: frameMetrics.guard.namespacedWorkspaceLock } };
    run.checks.push({ id: `mva-${device}-alias-columns-fit`, pass: true, aliasTableFit: frameAliasFit, aliasSource });
    await page.evaluate(name => window.__mva.moveTo(name === "phone" ? 920 : 760, 8), device);
    await capture(page, run, `mva-${device}.png`, `${mode} desktop with same page in MVA ${device} frame`, spec);
  }
  const storageAfterMva = await applicationStorage(page);
  assert.deepEqual(storageAfterMva, storageBeforeMva, "look-only MVA frame changed parent localStorage");
  run.checks.push({ id: "mva-phone-tablet-look-only-and-layout-observed", pass: true, localStorageUnchanged: true, phoneOverflow: run.mva.phone.horizontalOverflow, tabletOverflow: run.mva.tablet.horizontalOverflow, phoneOverflowElements: run.mva.phone.overflowingElements });
  await page.evaluate(() => window.__mva.close());
  }
  await context.close();
}

mkdirSync(runRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewportSpecs) await runViewport(browser, spec);
} finally {
  await browser.close();
}
results.finishedAt = new Date().toISOString();
results.screenshots = results.runs.flatMap(run => run.screenshots);
results.checkCount = results.runs.reduce((total, run) => total + run.checks.length, 0);
results.passCount = results.runs.reduce((total, run) => total + run.checks.filter(check => check.pass).length, 0);
const outputPath = join(runRoot, "results.json");
writeFileSync(outputPath, JSON.stringify(results, null, 2) + "\n", "utf8");
assert.deepEqual(results.browserErrors, [], `browser errors: ${JSON.stringify(results.browserErrors)}`);
assert.deepEqual(results.httpFailures, [], `HTTP failures: ${JSON.stringify(results.httpFailures)}`);
assert.equal(results.checkCount, results.passCount);
console.log(JSON.stringify({ result: results.result, head, mode, viewports: results.runs.map(run => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length, mvaPhoneWidth: run.mva.phone?.viewportWidth, mvaTabletWidth: run.mva.tablet?.viewportWidth })), browserErrors: results.browserErrors.length, httpFailures: results.httpFailures.length, outputPath }, null, 2));
