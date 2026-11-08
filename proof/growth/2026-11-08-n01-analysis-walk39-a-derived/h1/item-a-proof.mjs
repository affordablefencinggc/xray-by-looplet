// DERIVED COPY (N-01 analysis, 2026-11-08): the original item-a-proof.mjs, with the voltage run field label used to FILL the field changed from "Nominal voltage (V)" to its current word "Supply nominal voltage (V)" (one place; the refusal sentence still says "Nominal voltage (V) source reference", so the later check keeps the old word) and the failure message of the five-references check extended with the refusal text the page shows. Exact change in diffs/item-a-proof.mjs.diff. Nothing else differs.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [url, root, flag] = process.argv.slice(2);
const mode = flag === "--expect-red" ? "expect-red" : flag === "--green" ? "green" : "";
if (!url || !root || !["expect-red", "green"].includes(mode)) throw new Error("Usage: item-a-proof.mjs <url> <root> <--expect-red|--green>");
const sizes = [{ tag: "desktop", width: 1280, height: 800 }, { tag: "tablet", width: 834, height: 1112 }];
const jsonPath = join(root, "verification.json");
const report = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, "utf8")) : { task: "Walk 39 item A", runs: [] };
const run = { mode, url, viewports: [] };
mkdirSync(root, { recursive: true });
const browser = await chromium.launch({ headless: true });
const exact = { exact: true };
const form = (p) => p.locator("form[data-electrical-worksheet]");
const section = (p, name) => form(p).locator('fieldset:has(> legend:text-is("' + name + '"))').first();
const assert = (ok, message) => { if (!ok) throw new Error(message); };

async function open(p) {
  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
  await p.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 });
  await p.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const workbench = p.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((n) => n.hasAttribute("open")))) await workbench.locator("> summary").click();
  await workbench.getByLabel("Industry worksheet", exact).selectOption("electrical");
  await form(p).waitFor();
}
async function job(p) {
  const boards = section(p, "Board ways and spares");
  await boards.getByRole("button", { name: "Add board", exact: true }).click();
  const board = boards.locator('fieldset:has(> legend:text-is("Board 1"))');
  await board.getByLabel("Board", exact).fill("DB-1");
  await board.getByLabel("Total ways", exact).fill("6");
  await board.getByLabel("Source reference for the number of ways", exact).fill("SYNTHETIC board note");

  const identity = section(p, "Circuit identity");
  await identity.getByRole("button", { name: "Add listed circuit", exact: true }).click();
  const listed = identity.locator('fieldset:has(> legend:text-is("Listed circuit 1"))');
  await listed.getByLabel("Listed circuit", exact).fill("R1");
  await listed.getByLabel("Listed circuit board", exact).fill("DB-1");
  await listed.getByLabel("Listed circuit description", exact).fill("Synthetic range");
  await listed.getByLabel("Listed circuit source reference", exact).fill("SYNTHETIC circuit list");

  const loads = section(p, "Load schedule");
  await loads.getByRole("button", { name: "Add circuit load", exact: true }).click();
  const load = loads.locator('fieldset:has(> legend:text-is("Circuit load 1"))');
  await load.getByLabel("Circuit", exact).fill("R1");
  await load.getByLabel("Board", exact).fill("DB-1");
  await load.locator("select").first().selectOption("L1");
  await load.getByLabel("Connected load (kW)", exact).fill("7.2");
  await load.getByLabel("Connected load (kW) source reference", exact).fill("SYNTHETIC load note");

  await boards.getByRole("button", { name: "Add circuit way", exact: true }).click();
  const way = boards.locator('fieldset:has(> legend:text-is("Circuit way 1"))');
  await way.getByLabel("Board", exact).fill("DB-1");
  await way.getByLabel("Circuit", exact).fill("R1");
  await way.getByLabel("Way number", exact).fill("1");
  await way.locator("select").first().selectOption("L1");
  const button = form(p).getByRole("button", { name: "Calculate electrical draft", exact: true });
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await form(p).locator('[data-electrical-result="true"]').waitFor();
}
async function diagram(p) {
  return form(p).locator("[data-electrical-single-line]").evaluate((host) => {
    const svg = host.querySelector("svg");
    const arrows = [...svg.querySelectorAll("path[marker-end]")].map((n) => ({ d: n.getAttribute("d") ?? "", markerEnd: n.getAttribute("marker-end") ?? "" }));
    const section = host.closest('[data-electrical-section="single-line-diagram"]');
    return {
      svgWidth: Number(svg.getBoundingClientRect().width.toFixed(1)),
      visibleWidth: host.clientWidth,
      sourceLabel: svg.querySelector('g[data-node-kind="source"] .node-label')?.textContent?.trim() ?? "",
      sourceToBoard: arrows.find((a) => a.d.startsWith("M218,") && a.d.endsWith("H245")) ?? null,
      fitNote: !!section?.querySelector("[data-electrical-diagram-fit-note]"),
      sidewaysNote: !!section?.querySelector("[data-electrical-diagram-scroll-note]"),
    };
  });
}
async function voltageValues(run) {
  await run.getByLabel("Circuit", exact).fill("R1");
  const fields = [["Supply nominal voltage (V)", "400"], ["Load current (A)", "10.4"], ["Route length (m)", "32"], ["Cable drop (mV per amp per metre)", "5.0"], ["Allowed drop (% of nominal)", "5"]];
  for (const [label, value] of fields) await run.getByLabel(label, exact).fill(value);
}

async function viewport(v) {
  const context = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: 1, acceptDownloads: true });
  const p = await context.newPage();
  p.setDefaultTimeout(45000);
  const pageErrors = [], consoleErrors = [], httpFailures = [], failedRequests = [];
  p.on("pageerror", (e) => pageErrors.push(e.message.slice(0, 300)));
  p.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 300)); });
  p.on("response", (r) => { if (r.status() >= 400) httpFailures.push({ status: r.status(), url: r.url() }); });
  p.on("requestfailed", (r) => failedRequests.push({ url: r.url(), error: r.failure()?.errorText ?? "unknown" }));
  const row = { tag: v.tag, viewport: { width: v.width, height: v.height } };
  try {
    await open(p);
    await job(p);
    const identity = form(p).locator('[data-electrical-section="circuit-identity"]');
    const identityText = (await identity.innerText()).replace(/\s+/g, " ").trim();
    const issueCount = await identity.locator("li").count();
    const loadText = await form(p).locator('[data-electrical-section="load-schedule"]').innerText();
    const firstDiagram = await diagram(p);
    row.before = { identityText, issueCount, loadContains72: loadText.includes("7.2 kW"), diagram: firstDiagram };

    if (mode === "expect-red") {
      const vd = section(p, "Voltage drop");
      const run = vd.locator('fieldset:has(> legend:text-is("Run 1"))');
      await voltageValues(run);
      const localButtonCount = await vd.getByRole("button", { name: "Calculate voltage drop", exact: true }).count();
      const fullButton = form(p).getByRole("button", { name: "Calculate electrical draft", exact: true });
      await fullButton.scrollIntoViewIfNeeded();
      await fullButton.click();
      const error = form(p).locator('[data-electrical-error="true"]');
      await error.waitFor();
      const resultCount = await form(p).locator('[data-electrical-result="true"]').count();
      const localErrorCount = await vd.locator("[data-electrical-voltage-drop-error]").count();
      const red = {
        falseIdentityFinding: issueCount > 0 && /do not all agree/.test(identityText),
        noLocalCalculate: localButtonCount === 0,
        refusalNotBesideVoltage: localErrorCount === 0,
        priorResultsRemoved: resultCount === 0,
        diagramTooWide: firstDiagram.svgWidth > firstDiagram.visibleWidth + 1,
        oldSourceLabel: firstDiagram.sourceLabel === "Source - R1",
        sourceArrowAlreadyCorrect: !!firstDiagram.sourceToBoard,
      };
      row.afterRefusal = { localButtonCount, localErrorCount, resultCount, errorText: (await error.innerText()).replace(/\s+/g, " ").trim() };
      row.red = red;
      assert(Object.values(red).every(Boolean), "Baseline did not reproduce each expected regression: " + JSON.stringify(red));
      await p.screenshot({ path: join(root, "red-" + v.tag + ".png") });
    } else {
      assert(identityText.includes("No drawings or schedules are listed, so there is nothing to compare the circuits with."), "Missing no-document explanation.");
      assert(issueCount === 0, "No-document check reported a false identity finding.");
      assert(row.before.loadContains72, "Initial full result missed the 7.2 kW load.");
      assert(firstDiagram.svgWidth <= firstDiagram.visibleWidth + 1, "Diagram exceeds the visible width.");
      assert(firstDiagram.fitNote && !firstDiagram.sidewaysNote, "Diagram fit note missing.");
      assert(firstDiagram.sourceLabel === "Source reference - R1", "Source node label is not a source-reference label.");
      assert(!!firstDiagram.sourceToBoard, "Source arrow is not directed to the board.");

      const vd = section(p, "Voltage drop");
      const run = vd.locator('fieldset:has(> legend:text-is("Run 1"))');
      await voltageValues(run);
      const localButton = vd.getByRole("button", { name: "Calculate voltage drop", exact: true });
      await localButton.scrollIntoViewIfNeeded();
      await localButton.click();
      const alert = vd.locator("[data-electrical-voltage-drop-error]");
      await alert.waitFor();
      const alertText = (await alert.innerText()).replace(/\s+/g, " ").trim();
      const labels = ["Nominal voltage (V)", "Load current (A)", "Route length (m)", "Cable drop (mV per amp per metre)", "Allowed drop (% of nominal)"];
      const named = labels.map((label) => ({ label, present: alertText.includes(label + " source reference") }));
      const resultCount = await form(p).locator('[data-electrical-result="true"]').count();
      const loadAfter = await form(p).locator('[data-electrical-section="load-schedule"]').innerText();
      const diagramCount = await form(p).locator("[data-electrical-single-line] svg").count();
      const previousNotice = await form(p).locator("[data-electrical-previous-sections]").count();
      const focused = await alert.evaluate((n) => document.activeElement === n);
      assert(named.every((x) => x.present) && (alertText.match(/source reference/g) ?? []).length === 5, "Refusal did not name all five missing source references. Text now: " + alertText);
      assert(focused, "Refusal alert was not focused.");
      assert(resultCount === 1 && loadAfter.includes("7.2 kW") && diagramCount === 1, "Refusal hid previous load or diagram results.");
      assert(previousNotice === 1, "Previous full-result status is missing.");
      await p.screenshot({ path: join(root, "green-" + v.tag + "-refusal.png") });

      await run.getByLabel("Source for the figures on this run", exact).fill("SYNTHETIC voltage note");
      const refs = await Promise.all(labels.map(async (label) => ({ label, value: await run.getByLabel(label + " source reference", exact).inputValue() })));
      assert(refs.every((x) => x.value === "SYNTHETIC voltage note"), "One source box did not fill all five references.");
      await localButton.click();
      const voltageResult = form(p).locator('[data-electrical-section="voltage-drop"]');
      await voltageResult.waitFor();
      const voltageText = (await voltageResult.innerText()).replace(/\s+/g, " ").trim();
      assert(voltageText.includes("1.664") && voltageText.includes("0.416"), "Expected 1.664 V and 0.416 percent: " + voltageText);
      assert(await form(p).locator('[data-electrical-section="load-schedule"]').count() === 1, "Load result disappeared after local calculation.");
      assert(await form(p).locator("[data-electrical-single-line] svg").count() === 1, "Diagram disappeared after local calculation.");
      await voltageResult.evaluate((n) => n.scrollIntoView({ block: "start", behavior: "instant" }));
      await p.screenshot({ path: join(root, "green-" + v.tag + "-voltage-result.png") });
      const host = form(p).locator("[data-electrical-single-line]");
      await host.evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
      await p.screenshot({ path: join(root, "green-" + v.tag + "-diagram.png") });
      row.green = {
        missingSourceRefs: named,
        missingSourceCount: (alertText.match(/source reference/g) ?? []).length,
        alertFocused: focused,
        resultPreserved: resultCount === 1,
        loadContains72AfterRefusal: loadAfter.includes("7.2 kW"),
        diagramPreservedAfterRefusal: diagramCount === 1,
        previousNotice,
        sharedSourceValues: refs,
        voltageResult: voltageText,
        finalDiagram: await diagram(p),
      };
    }
    row.browser = { pageErrors, consoleErrors, httpFailures, failedRequests, expectedDevAuth404s: httpFailures.filter((x) => x.url.includes("/api/auth/get-session")).length };
    assert(pageErrors.length === 0, "Browser page error: " + pageErrors.join(" | "));
    assert(httpFailures.every((x) => x.url.includes("/api/auth/get-session")), "Unexpected HTTP failure: " + JSON.stringify(httpFailures));
    const unexpectedFailed = failedRequests.filter((x) => !x.url.includes("/api/auth/get-session") && !(x.url.includes("/api/pricing-research") && x.error === "net::ERR_ABORTED"));
    assert(unexpectedFailed.length === 0, "Unexpected failed request: " + JSON.stringify(unexpectedFailed));
    run.viewports.push(row);
    console.log(mode + " " + v.tag + " PASS");
  } catch (e) {
    row.error = e instanceof Error ? e.message : String(e);
    row.browser = { pageErrors, consoleErrors, httpFailures, failedRequests };
    run.viewports.push(row);
    console.error(mode + " " + v.tag + " FAIL " + row.error);
    throw e;
  } finally {
    await context.close();
  }
}

try {
  for (const size of sizes) await viewport(size);
  run.finishedAt = new Date().toISOString();
  report.runs = (report.runs ?? []).filter((x) => x.mode !== mode).concat(run);
  writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n");
} finally {
  await browser.close();
}
