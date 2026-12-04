// Q-05: a selected information-requirement rule set fails a design that lacks a required property, with that exact finding; the complete design
// passes; the choice and the result survive a reload. At 1280x800 and 834x1112, with real pointer and keyboard events:
//   Design > Architectural workspace > Load demonstration (its project address is empty);
//   Checks > Review issues > Information requirements: choose "Design handover v1" -> one finding, the project address;
//   reload -> the same rule set is still chosen and the same finding shown;
//   Design: type a project address in the inspector -> Checks > Review issues: the rule set passes; reload -> still chosen, still passes;
//   choose "Cost estimate v1" -> one finding for each missing rate property of each solid wall layer.
// Every expected finding is derived by this harness from the design record the app saved, never from the app's rule code.
//   node q05-information-requirements.mjs [--base=...] [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, conclude, eachViewport, finish, makeEvidence, openDesignWithDemonstration, repoRootOf, shotWriter, startApp, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `q05-information-requirements-red${tag ? "-" + tag : ""}.json` : "q05-information-requirements.json");
const evidence = makeEvidence({ schema: "xray.q05.information-requirements/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/architect/informationRequirements.ts", "src/studio/InformationRequirementsPanel.tsx", "src/studio/informationRequirements.css", "src/studio/ModelCheckPanel.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const ADDRESS = "1 Synthetic Street, Exampletown";

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const design = () => page.evaluate(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
    const section = page.locator('section[aria-label="Information requirements"]');
    const select = page.getByLabel("Information requirement rule set", { exact: true });
    const openChecks = async () => {
      await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
      await page.getByRole("button", { name: "Review issues", exact: true }).first().click(); await page.waitForTimeout(2600);
      await section.waitFor({ timeout: 20000 });
      await section.scrollIntoViewIfNeeded();
    };
    const choose = async (label) => {
      // As a person does it: click the list open, move to the option with the arrow keys and press Enter (the popup closes on Enter).
      const labels = await select.locator("option").allTextContents();
      const target = labels.indexOf(label), current = await select.evaluate((el) => el.selectedIndex);
      if (target < 0) throw Error("no rule set option " + label + " in " + JSON.stringify(labels));
      await select.click();
      await page.waitForTimeout(250);
      for (let i = 0; i < Math.abs(target - current); i++) await page.keyboard.press(target > current ? "ArrowDown" : "ArrowUp");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(500);
      const now = await select.evaluate((el) => el.selectedOptions[0]?.textContent);
      if (now !== label) throw Error("the keyboard choice did not take: " + now);
    };
    const shown = () => section.evaluate((el) => ({
      chosen: el.querySelector("select")?.selectedOptions[0]?.textContent ?? "",
      result: el.querySelector("[data-ir-result]")?.getAttribute("data-ir-result") ?? null,
      status: el.querySelector("[data-ir-result]")?.textContent ?? "",
      findings: [...el.querySelectorAll("li[data-ir-finding]")].map((li) => ({ requirement: li.dataset.irFinding, text: li.textContent })),
    }));
    const reload = async () => {
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    };

    // 1. The demonstration design: its saved record decides what must be missing.
    await openDesignWithDemonstration(page);
    const p = await design();
    step("the-demonstration-design-is-saved", p ? `${p.walls.length} walls; address "${p.address}"; revision "${p.designRevision}"; slab materials ${JSON.stringify(p.slabs.map((s) => s.material))}` : "no design",
      !!p && p.address === "" && p.designRevision !== "" && p.slabs.every((s) => s.material !== ""));

    // 2. Design handover v1 fails with exactly one finding: the project address.
    await openChecks();
    step("no-rule-set-is-chosen-at-first", JSON.stringify(await shown()), (await shown()).result === null);
    await choose("Design handover v1");
    const before = await shown();
    step("design-handover-fails-with-the-one-missing-property", JSON.stringify(before),
      before.result === "fail" && before.findings.length === 1 && before.findings[0].requirement === "IR-DH-01"
      && before.findings[0].text === "Project: project address is missing (IR-DH-01, Design handover v1)." && /^Fails Design handover v1: 1 required property is missing in 1 element\.$/.test(before.status));
    await shot(page, vp.name, "01-design-handover-fails.png", "Design handover v1 chosen: one finding, the project address");

    // 3. Reload: the choice and the finding are kept.
    await reload();
    await openChecks();
    const afterReload = await shown();
    step("the-choice-and-the-finding-survive-a-reload", JSON.stringify(afterReload),
      afterReload.chosen === "Design handover v1" && afterReload.result === "fail" && JSON.stringify(afterReload.findings) === JSON.stringify(before.findings));
    await shot(page, vp.name, "02-after-reload-still-fails.png", "after a reload: still Design handover v1, still the one finding");

    // 4. Fill the address in the design inspector with the keyboard; the rule set then passes, and still passes after a reload.
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    const address = page.getByLabel("Project address", { exact: true });
    await address.scrollIntoViewIfNeeded();
    await address.click();
    await page.keyboard.type(ADDRESS);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(900);
    const filled = await design();
    step("the-address-is-saved", filled?.address ?? "", filled?.address === ADDRESS);
    await openChecks();
    const slabs = filled.slabs.length;
    const passed = await shown();
    step("design-handover-passes-once-the-address-is-there", JSON.stringify(passed),
      passed.result === "pass" && passed.findings.length === 0 && passed.status === `Passes Design handover v1: all ${1 * 2 + slabs} required properties are present in ${1 + slabs} elements.`);
    await shot(page, vp.name, "03-design-handover-passes.png", "after the address is typed: Design handover v1 passes");
    await reload();
    await openChecks();
    const passedAfterReload = await shown();
    step("the-pass-survives-a-reload", JSON.stringify(passedAfterReload), passedAfterReload.chosen === "Design handover v1" && passedAfterReload.result === "pass");
    await shot(page, vp.name, "04-after-reload-still-passes.png", "after a reload: still chosen, still passes");

    // 5. Cost estimate v1: one finding per missing rate property per solid (non-void) wall layer, named by wall and layer.
    await choose("Cost estimate v1");
    const cost = await shown();
    const solid = filled.walls.flatMap((w) => w.layers.filter((l) => l.kind !== "void").map((l) => `${w.name}, layer ${l.name}`));
    const expected = ["IR-CE-01", "IR-CE-02", "IR-CE-03"].flatMap((r) => solid.map((e) => r + " " + e));
    const got = cost.findings.map((f) => f.requirement + " " + f.text.split(":")[0]);
    step("cost-estimate-names-every-solid-layer-without-a-rate", `${cost.findings.length} findings; expected ${expected.length}: ${JSON.stringify(got.slice(0, 6))}`,
      cost.result === "fail" && JSON.stringify(got) === JSON.stringify(expected) && !cost.findings.some((f) => /Cavity/.test(f.text)));
    await section.locator("li[data-ir-finding]").first().scrollIntoViewIfNeeded();
    await shot(page, vp.name, "05-cost-estimate-findings.png", "Cost estimate v1: each solid wall layer without a rate, supplier reference or rate revision");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "Q-05", red, failure, evidence });
