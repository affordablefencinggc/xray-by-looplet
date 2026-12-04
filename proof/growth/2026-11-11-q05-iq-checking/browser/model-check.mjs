// Q-04, second slice: the Design model check on Checks > Review issues, driven with real clicks in headless Chromium at desktop 1280x800 and tablet 834x1112 (fresh profile per size).
//   1. no design saved: it says there is nothing to check.
//   2. the demonstration design (Design > Architectural workspace > Load demonstration): no problems.
//   3. the stored design is damaged the way a bad import or a slip can damage it, in ways the loader ACCEPTS: a corner left open by 250 mm, a wall drawn twice, a wall overlapping
//      the partition, a patio slab overlapping the ground slab, and a ground slab that no longer reaches the workshop. The panel lists five problems with their measured numbers.
//   4. the damage is taken away: the panel goes quiet again.
//   5. a design the loader REFUSES (a slab that crosses itself): the panel says it could not be read and lists the problem by element, and the stored bytes are untouched.
//   node model-check.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `model-check-red${tag ? "-" + tag : ""}.json` : "model-check.json");
const evidence = makeEvidence({ schema: "xray.q04.model-check/v2", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/architect/modelCheck.ts", "src/studio/ModelCheckPanel.tsx", "src/studio/architect/geometry.ts", "src/studio/architect/model.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const panel = (page) => page.locator('section[aria-label="Design model check"]');
const openReview = async (page) => {
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Review issues", exact: true }).first().click(); await page.waitForTimeout(2600);
};
const panelText = async (page) => clean(await panel(page).innerText()).replace(/\s+/g, " ");
const showPanel = async (page) => { await panel(page).evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); };
const designKey = (page) => page.evaluate(() => Object.keys(localStorage).find((k) => /^xray:architect:v1:[^:]+$/.test(k)));

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    try {
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;

    // 1. No design saved.
    await openReview(page);
    let text = await panelText(page);
    note("no-design-says-nothing-to-check", `the panel reads: ${text.slice(0, 200)}`, /No architectural design is saved for this project yet, so there is nothing to check/.test(text));

    // 2. The demonstration design is sound.
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);
    await openReview(page);
    text = await panelText(page);
    note("the-demonstration-design-has-no-problems", `the panel reads: ${text.slice(0, 330)}`, /No problems found in 5 walls and 2 rooms\. Also checked: 1 slab and 1 roof\./.test(text));
    await showPanel(page);
    await shot(page, vp.name, "01-sound-design-no-problems.png", "the demonstration design: no problems found in 5 walls and 2 rooms, 1 slab and 1 roof");

    // 3. Damage the stored design in ways the loader accepts.
    const key = await designKey(page);
    const original = await page.evaluate((key) => localStorage.getItem(key), key);
    const damaged = await page.evaluate((key) => {
      const d = JSON.parse(localStorage.getItem(key));
      const clone = (w, id, name, patch) => ({ ...JSON.parse(JSON.stringify(w)), id, name, revision: 1, ...patch, layers: w.layers.map((l, i) => ({ ...l, id: id + "-l" + i })) });
      const corner = d.walls[3]; corner.b = [0, 250]; // the west wall now stops 250 mm short of the south wall
      d.walls.push(clone(d.walls[1], "q04-duplicate", "Wall copy", {})); // the east wall drawn twice
      d.walls.push(clone(d.walls[4], "q04-overlap", "Wall overlapping", { a: [6000, 3000], b: [6000, 9000] })); // runs along the partition for 3000 mm
      d.slabs[0].points = [[0, 0], [6000, 0], [6000, 6000], [0, 6000]]; // the ground slab no longer reaches the workshop
      d.slabs.push({ id: "q04-patio", revision: 1, levelId: d.slabs[0].levelId, name: "Patio slab", points: [[5000, 0], [7000, 0], [7000, 6000], [5000, 6000]], thickness: 150, offset: 0, material: "Concrete" });
      d.revision += 1;
      localStorage.setItem(key, JSON.stringify(d));
      return { walls: d.walls.length, slabs: d.slabs.length };
    }, key);
    note("the-damaged-design-is-stored", `the stored design now has ${damaged.walls} walls and ${damaged.slabs} slabs`, damaged.walls === 7 && damaged.slabs === 2);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
    await openReview(page);
    text = await panelText(page);
    const issueCodes = await panel(page).locator("li").evaluateAll((els) => els.map((e) => e.getAttribute("data-model-issue")));
    const issueText = Object.fromEntries(await panel(page).locator("li").evaluateAll((els) => els.map((e) => [e.getAttribute("data-model-issue"), e.innerText.replace(/\s+/g, " ")])));
    note("five-problems-are-found", `codes: ${issueCodes.join(", ")} | ${text.slice(0, 120)}`, issueCodes.slice().sort().join(",") === "duplicate-wall,overlapping-slabs,overlapping-walls,room-no-floor,room-not-enclosed" && /5 problems found in 7 walls and 2 rooms\./.test(text));
    note("the-open-corner-is-named-in-mm", clean(issueText["room-not-enclosed"] ?? ""),
      /Room "STUDIO" on level Ground is not enclosed: the walls around it do not form a closed loop, so the app finds no floor area for it\. The nearest break: wall "Wall \d" ends at \(0, (0|250)\) mm, 250 mm from the centre line of wall "Wall \d" \(170 mm clear of its face\)/.test(issueText["room-not-enclosed"] ?? ""));
    note("the-duplicate-says-what-the-quantities-take-and-what-the-exports-add-up-to", clean(issueText["duplicate-wall"] ?? ""),
      /The design quantities count 16\.08 m2 for "Wall 2" and 0\.00 m2 for "Wall copy", but the DXF and IFC exports contain both walls in full, so a program reading those files adds 32\.40 m2 of wall face where 16\.20 m2 is drawn/.test(issueText["duplicate-wall"] ?? "")
      && !/count twice/.test(issueText["duplicate-wall"] ?? ""));
    note("the-overlapping-wall-is-measured", clean(issueText["overlapping-walls"] ?? ""),
      /overlap for 3000 mm\..*adds 32\.40 m2 of wall face where 24\.30 m2 is drawn/.test(issueText["overlapping-walls"] ?? ""));
    note("the-overlapping-slabs-are-counted", clean(issueText["overlapping-slabs"] ?? ""),
      /Slabs "Ground slab" and "Patio slab" on level Ground overlap over 6\.00 m2\. The design quantities list 36\.00 m2 and 12\.00 m2 but together they cover 42\.00 m2, so 6\.00 m2 of slab is counted twice/.test(issueText["overlapping-slabs"] ?? ""));
    note("the-room-with-no-floor-is-named", clean(issueText["room-no-floor"] ?? ""),
      /Room "WORKSHOP" on level Ground is not over any floor slab, so its floor area is missing from the slab quantity/.test(issueText["room-no-floor"] ?? ""));
    await showPanel(page);
    await shot(page, vp.name, "02-five-problems-explained.png", "the damaged design: five problems, each in words with its measured numbers");

    // 4. Take the damage away: the check goes quiet again.
    await page.evaluate(([key, text]) => { localStorage.setItem(key, text); }, [key, original]);
    await page.waitForTimeout(2800);
    text = await panelText(page);
    note("after-the-repair-no-problems", `the panel reads: ${text.slice(0, 200)}`, /No problems found in 5 walls and 2 rooms\./.test(text));

    // 5. A design the loader refuses: a slab that crosses itself.
    const refusedRaw = await page.evaluate(([key, text]) => {
      const d = JSON.parse(text);
      d.slabs[0].points = [[0, 0], [9000, 6000], [9000, 0], [0, 4000]];
      const raw = JSON.stringify(d); localStorage.setItem(key, raw); return raw;
    }, [key, original]);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
    await openReview(page);
    text = await panelText(page);
    const refusal = await panel(page).locator("li").evaluateAll((els) => els.map((e) => [e.getAttribute("data-model-refusal"), e.innerText.replace(/\s+/g, " ")]));
    note("a-refused-design-is-explained-by-element", `the panel reads: ${text.slice(0, 120)} | ${clean(refusal.map((r) => r.join(": ")).join(" || "))}`,
      /The saved design could not be read, so it was not checked\. It is preserved\. 1 problem found in the stored design \(the loader itself stops at the first\):/.test(text)
      && refusal.length === 1 && refusal[0][0] === "boundary-crosses-itself"
      && /The slab "Ground slab" crosses itself: edge 1 \(0, 0\)-\(9000, 6000\) crosses edge 3 \(9000, 0\)-\(0, 4000\) at about \(3600, 2400\)\. Redraw its outline so the edges only meet at corners\./.test(refusal[0][1]));
    const after = await page.evaluate((key) => localStorage.getItem(key), key);
    note("the-stored-bytes-are-untouched", `stored length ${after?.length} against ${refusedRaw.length}`, after === refusedRaw);
    await showPanel(page);
    await shot(page, vp.name, "03-refused-design-explained.png", "a design the loader refuses: the slab that crosses itself is named, with the edges and the crossing point");

    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    } catch (error) { run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) { await showPanel(page).catch(() => {}); await shot(page, vp.name, "99-state-at-the-failing-check.png", "what the panel showed at the check that failed").catch(() => {}); }
      await context?.close().catch(() => {}); }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 700)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Model-check red run failed as expected: ${evidence.failure}` : "Model-check red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Model-check PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
