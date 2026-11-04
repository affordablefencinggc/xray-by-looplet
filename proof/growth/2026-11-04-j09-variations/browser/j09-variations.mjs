// J-09 (change events and approvals): a proposed variation never enters the approved total before a named, sourced decision.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile, real clicks and key presses for everything a person does.
// The only writes made from the page context are the planted stored records in step 7 (that is the point of that step), and each is put back.
// Estimate: "Synthetic fence" 7 each at 148.57 AUD, tax excluded 10%; draft quote Q-J09 approved and issued (sealed total AUD 1143.99).
//   Three variations: V1 Extra gate +200.00 (will be approved), V2 Retaining wall change +350.00 (will be rejected), V3 Extra post +75.00 (stays proposed).
//   1. Proposing V1, V2, V3 leaves the approved total at 1143.99 (proposed 625.00 is shown and not counted).
//   2. Approving V1 needs a typed name AND a typed source; with both typed the approved total moves by exactly 200.00 (1343.99), once even on a double click.
//   3. Rejecting V2 with its reason leaves the approved total at 1343.99; V3 is still proposed and still not counted.
//   4. After a reload the three records and every total are the same.
//   5. Stored records planted in the same storage the app reads (a decision with no proposal, stored before its proposal, repeated, citing another hash)
//      are each refused when read, in plain words; nothing is approved; the stored bytes are kept; putting the original back restores the figures.
//   6. Self-walk: empty fields, a blank name, a zero amount, a 13-digit amount, and a 12-digit proposal that is shown and not counted.
//   Observation (not a pass/fail claim): a decision DATED before its proposal but stored after it is accepted; see the README.
//   node j09-variations.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "./walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8124/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `j09-variations-red${tag ? "-" + tag : ""}.json` : "j09-variations.json");
const evidence = makeEvidence({ schema: "xray.j09.variations/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/costControl.ts", "src/studio/pricing/CostControlSection.tsx", "src/studio/pricing/priceBooks.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
async function addTypedRate(page, description, quantity, rate) {
  const details = page.locator("details.price-typed-details");
  if (!(await details.evaluate((el) => el.open))) { await details.locator("summary").click(); await page.waitForFunction(() => document.querySelector("details.price-typed-details")?.open === true); }
  await typeText(page.getByLabel("What is it", { exact: true }), description);
  await typeText(page.getByLabel("Quantity", { exact: true }), quantity);
  await typeText(page.getByLabel("Unit", { exact: true }), "each");
  await typeText(page.getByLabel("Your rate for one unit (AUD)", { exact: true }), rate);
  await chooseByKeyboard(page.locator("label").filter({ hasText: "Is tax in that rate?" }).locator("select"), "exclusive");
  await typeText(page.getByLabel("Tax percent (optional)", { exact: true }), "10");
  await page.getByRole("button", { name: "Add priced line", exact: true }).click();
  await page.waitForTimeout(900);
}
const facts = (section) => section.locator("[data-reconciliation] > div").evaluateAll((els) => Object.fromEntries(els.map((d) => [d.querySelector("dt").textContent.trim(), d.querySelector("dd").textContent.replace(/\s+/g, " ").trim()])));
const cards = (section) => section.locator("article[data-variation-status]").evaluateAll((els) => els.map((a) => ({ status: a.getAttribute("data-variation-status"),
  title: a.querySelector("h3").textContent.replace(/\s+/g, " ").trim(), detail: a.querySelector("p").textContent.replace(/\s+/g, " ").trim() })));
const cents = (text) => { const negative = text.startsWith("-"), [whole, part = ""] = text.replace("-", "").split("."); const n = BigInt(whole + part.padEnd(2, "0")); return negative ? -n : n; };
const view = (f) => `approved total ${f["Approved total"]}, approved variations ${f["Approved variations"]}, proposed ${f["Proposed (not counted)"]}, rejected ${f["Rejected (not counted)"]}, cost to complete ${f["Cost to complete"]}`;

const V1 = { label: "Extra gate", amount: "200.00", reason: "Client added a second gate", source: "Synthetic request R-9" };
const V2 = { label: "Retaining wall change", amount: "350.00", reason: "Client asked for a taller retaining wall", source: "Synthetic request R-10" };
const V3 = { label: "Extra post", amount: "75.00", reason: "One more post at the corner", source: "Synthetic request R-11" };
const DECIDER = "QA approver", APPROVE_SOURCE = "Synthetic variation order VO-9", REJECT_SOURCE = "Synthetic: client declined the extra cost, letter L-3";
const READ_REFUSAL = "Saved price books could not be read. They are preserved; saving is blocked. Reload after recovery.";

async function propose(section, v) {
  await typeText(section.getByLabel("Variation label", { exact: true }), v.label);
  await typeText(section.getByLabel("Variation amount", { exact: true }), v.amount);
  await typeText(section.getByLabel("Variation reason", { exact: true }), v.reason);
  await typeText(section.getByLabel("Variation source", { exact: true }), v.source);
  await section.getByRole("button", { name: "Propose variation", exact: true }).click(); await section.page().waitForTimeout(800);
}
async function reopen(page) {
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
}
const showFacts = (section) => section.locator("[data-reconciliation]").evaluate((el) => el.scrollIntoView({ block: "start" }));
const showCards = (section) => section.locator("article[data-variation-status]").first().evaluate((el) => el.scrollIntoView({ block: "start" }));
const storageKeys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:price-books:v1:")));
const readRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const writeRaw = (page, key, raw) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, raw]);
/** What the app's own reader says about a stored string: the exact rule that refuses it, or null when it reads it. Read-only (no write). */
const readerSays = (page, raw, jobId) => page.evaluate(async ([text, job]) => {
  const { parsePriceBookLibrary, priceBookError } = await import("/src/studio/pricing/priceBooks.ts");
  try { parsePriceBookLibrary(text, job); return null; } catch (e) { return priceBookError(e); }
}, [raw, jobId]);

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [], observations: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    const observe = (id, text) => run.observations.push({ id, text: clean(text) });
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('form[aria-label="Price a line with your own rate"]').waitFor({ state: "visible" });
      await addTypedRate(page, "Synthetic fence", "7", "148.57");
      const draft = page.locator('details[aria-label="Draft quote"]');
      await draft.locator("summary").first().scrollIntoViewIfNeeded(); await draft.locator("summary").first().click(); await page.waitForTimeout(300);
      await typeText(draft.getByLabel("Quote from", { exact: true }), "QA Fencing Co");
      await typeText(draft.getByLabel("Quote customer", { exact: true }), "QA customer");
      await typeText(draft.getByLabel("Quote reference", { exact: true }), "Q-J09");
      await draft.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(800);
      await typeText(draft.getByLabel("Approved by", { exact: true }), "QA approver");
      await typeText(draft.getByLabel("Quote exclusions", { exact: true }), "None");
      await draft.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1200);
      const section = page.locator('[aria-label="Variations and cost to complete"]'); await section.waitFor({ timeout: 30000 });
      let f = await facts(section);
      note("setup-sealed-quote-is-the-original-budget", JSON.stringify(f), f["Original budget (sealed)"] === "AUD 1143.99" && f["Approved total"] === "1143.99" && f["Approved variations"] === "0.00");
      const baseline = cents(f["Approved total"]);

      // 1. Proposals never move the approved total.
      await propose(section, V1); await showFacts(section); f = await facts(section);
      note("proposing-a-variation-leaves-the-approved-total-unchanged", view(f),
        cents(f["Approved total"]) === baseline && f["Proposed (not counted)"] === "200.00" && f["Approved variations"] === "0.00" && f["Cost to complete"] === "1143.99");
      await propose(section, V2); await propose(section, V3); await showFacts(section); f = await facts(section);
      let c = await cards(section);
      note("three-proposals-are-shown-and-none-is-counted", `${view(f)} | ${c.map((x) => x.status + ": " + x.title).join(" ; ")}`,
        cents(f["Approved total"]) === baseline && f["Proposed (not counted)"] === "625.00" && c.length === 3 && c.every((x) => x.status === "proposed")
        && !(await section.locator("p.price-help").filter({ hasText: "Quote hash" }).innerText()).includes("DOES NOT RECONCILE"));
      await shot(page, vp.name, "01-three-proposed-none-counted.png", "three proposed variations: approved total still 1143.99, proposed 625.00 not counted");
      await showCards(section); await shot(page, vp.name, "01b-three-proposed-cards.png", "the three variation cards, all (proposed), each waiting for a decided-by name and a decision source");

      // The decision needs a named decider AND a source: the buttons stay off without both.
      const approveV1 = section.getByRole("button", { name: "Approve Extra gate", exact: true }), rejectV1 = section.getByRole("button", { name: "Reject Extra gate", exact: true });
      const offEmpty = (await approveV1.isDisabled()) && (await rejectV1.isDisabled());
      await typeText(section.getByLabel("Decided by for Extra gate", { exact: true }), DECIDER);
      const offNameOnly = (await approveV1.isDisabled()) && (await rejectV1.isDisabled());
      note("a-decision-needs-a-typed-name-and-a-typed-source", `empty: approve and reject off=${offEmpty}; name only: off=${offNameOnly}`, offEmpty && offNameOnly);

      // Self-walk (blank name): a name made only of spaces is refused under the button; nothing is decided, nothing counted.
      await typeText(section.getByLabel("Decided by for Extra post", { exact: true }), "   ");
      await typeText(section.getByLabel("Decision source for Extra post", { exact: true }), "Synthetic blank-name test");
      await section.getByRole("button", { name: "Approve Extra post", exact: true }).click(); await page.waitForTimeout(700);
      const blankProblem = clean(await section.locator("article", { hasText: "Extra post" }).locator("[data-form-problems]").innerText().catch(() => ""));
      f = await facts(section); c = await cards(section);
      note("a-blank-name-is-refused-and-nothing-is-counted", `${blankProblem} | ${view(f)} | Extra post is ${c.find((x) => x.title.startsWith("Extra post"))?.status}`,
        blankProblem.length > 0 && cents(f["Approved total"]) === baseline && c.find((x) => x.title.startsWith("Extra post"))?.status === "proposed");
      await section.locator("article", { hasText: "Extra post" }).scrollIntoViewIfNeeded(); await shot(page, vp.name, "02-blank-name-refused.png", "a decision with a name made of spaces is refused under its button: Extra post still proposed");

      // 2. Approve V1 (double click: counted once).
      await typeText(section.getByLabel("Decided by for Extra gate", { exact: true }), DECIDER);
      await typeText(section.getByLabel("Decision source for Extra gate", { exact: true }), APPROVE_SOURCE);
      const enabledBoth = !(await approveV1.isDisabled());
      await approveV1.dblclick(); await page.waitForTimeout(1200);
      await showFacts(section); f = await facts(section); c = await cards(section);
      const v1 = c.find((x) => x.title.startsWith("Extra gate"));
      note("approving-with-name-and-source-moves-the-approved-total-by-exactly-that-amount",
        `buttons on with both typed=${enabledBoth}; ${view(f)} | ${v1?.title} | ${v1?.detail}`,
        enabledBoth && cents(f["Approved total"]) - baseline === cents(V1.amount) && f["Approved total"] === "1343.99" && f["Approved variations"] === "200.00" && f["Proposed (not counted)"] === "425.00"
        && v1?.status === "approved" && v1.detail.includes(`decided by ${DECIDER} (${APPROVE_SOURCE})`) && v1.detail.includes(`source: ${V1.source}`));
      const afterApprove = cents(f["Approved total"]);
      note("a-double-click-on-approve-counted-it-once", `approved variations ${f["Approved variations"]} (one 200.00, not 400.00)`, f["Approved variations"] === "200.00" && (await cards(section)).filter((x) => x.status === "approved").length === 1);
      await shot(page, vp.name, "03-approved-counted-exactly-once.png", "Extra gate approved by QA approver with its source: approved total 1343.99 (+200.00 exactly); the other two still proposed, not counted");

      // 3. Reject V2 with its reason.
      await typeText(section.getByLabel("Decided by for Retaining wall change", { exact: true }), DECIDER);
      await typeText(section.getByLabel("Decision source for Retaining wall change", { exact: true }), REJECT_SOURCE);
      await section.getByRole("button", { name: "Reject Retaining wall change", exact: true }).click(); await page.waitForTimeout(1000);
      await showFacts(section); f = await facts(section); c = await cards(section);
      const v2 = c.find((x) => x.title.startsWith("Retaining wall change"));
      note("a-rejected-variation-is-kept-with-its-reason-and-never-counted", `${view(f)} | ${v2?.title} | ${v2?.detail}`,
        cents(f["Approved total"]) === afterApprove && f["Rejected (not counted)"] === "350.00" && f["Proposed (not counted)"] === "75.00" && v2?.status === "rejected"
        && v2.detail.includes(`decided by ${DECIDER} (${REJECT_SOURCE})`) && v2.detail.includes(V2.reason));
      await shot(page, vp.name, "04-rejected-never-counted.png", "Retaining wall change rejected with its reason: approved total unchanged at 1343.99, rejected 350.00 not counted, Extra post still proposed");
      await showCards(section); await shot(page, vp.name, "04b-three-states-cards.png", "the three cards: Extra gate (approved, decided by QA approver with its source), Retaining wall change (rejected, with its reason), Extra post (proposed)");
      const settled = { facts: f, cards: c, raw: null };

      // 4. Reload: all three records and every total persisted.
      await reopen(page);
      const again = page.locator('[aria-label="Variations and cost to complete"]'); await again.waitFor({ timeout: 30000 });
      await showFacts(again); const keptFacts = await facts(again), keptCards = await cards(again);
      note("after-a-reload-the-three-records-and-the-totals-are-the-same", `${view(keptFacts)} | ${keptCards.map((x) => x.status + ": " + x.title).join(" ; ")}`,
        JSON.stringify(keptFacts) === JSON.stringify(settled.facts) && JSON.stringify(keptCards) === JSON.stringify(settled.cards) && keptCards.length === 3
        && keptCards.map((x) => x.status).sort().join(",") === "approved,proposed,rejected" && !(await again.locator("p.price-help").filter({ hasText: "Quote hash" }).innerText()).includes("DOES NOT RECONCILE"));
      await shot(page, vp.name, "05-after-reload-same-records.png", "after a reload: the same three records (approved, rejected, proposed) and the same totals");
      await showCards(again); await shot(page, vp.name, "05b-after-reload-cards.png", "after a reload: the three cards in the same states");

      // 5. Planted stored records are refused when read.
      const keys = await storageKeys(page);
      note("one-price-book-record-is-stored-for-this-project", keys.join(", "), keys.length === 1);
      const key = keys[0], raw0 = await readRaw(page, key), lib0 = JSON.parse(raw0), jobId = lib0.jobId;
      const events = lib0.costControl, proposal = events.find((e) => e.type === "variation-proposed" && e.label === V1.label), decision = events.find((e) => e.type === "variation-decided" && e.variationId === proposal.id);
      note("the-stored-record-holds-three-proposals-and-two-decisions-in-order", events.map((e) => e.type + (e.label ? ":" + e.label : e.decision ? ":" + e.decision : "")).join(" | "),
        events.length === 5 && events.filter((e) => e.type === "variation-proposed").length === 3 && events.filter((e) => e.type === "variation-decided").length === 2 && events.indexOf(proposal) < events.indexOf(decision));
      const plants = [
        { id: "a-decision-with-no-proposal", rule: /must follow its proposal/i, shotName: null, mutate: (lib) => { lib.costControl = lib.costControl.filter((e) => e.id !== proposal.id); } },
        { id: "a-decision-stored-before-its-proposal", rule: /must follow its proposal/i, shotName: "06-refused-decision-before-its-proposal.png", mutate: (lib) => { const d = lib.costControl.find((e) => e.id === decision.id); lib.costControl = [d, ...lib.costControl.filter((e) => e !== d)]; } },
        { id: "a-second-decision-on-the-same-variation", rule: /decided once/i, shotName: "07-refused-second-decision.png", mutate: (lib) => { lib.costControl = [...lib.costControl, { ...decision, id: "00000000-0000-4000-8000-0000000000d2", decision: "rejected" }]; } },
        { id: "a-decision-citing-another-quotes-hash", rule: /cite a sealed issued quote and its exact hash/i, shotName: "08-refused-wrong-hash.png", mutate: (lib) => { lib.costControl = lib.costControl.map((e) => e.id === decision.id ? { ...e, quoteSha256: "b".repeat(64) } : e); } },
      ];
      for (const plant of plants) {
        const lib = JSON.parse(raw0); plant.mutate(lib); const planted = JSON.stringify(lib);
        const says = await readerSays(page, planted, jobId);
        await writeRaw(page, key, planted); await reopen(page);
        const alertText = clean(await page.locator('section[aria-label="Project price books"] [role="alert"]').filter({ hasText: "could not be read" }).first().innerText().catch(() => ""));
        const sections = await page.locator('[aria-label="Variations and cost to complete"]').count(), approvedLabels = await page.getByText("Approved total", { exact: true }).count();
        const kept = (await readRaw(page, key)) === planted;
        note(`${plant.id}-is-refused-when-read-in-plain-words-and-nothing-is-approved`, `${alertText} | cost-control sections shown: ${sections}; "Approved total" shown: ${approvedLabels}; stored bytes kept: ${kept}`,
          alertText === READ_REFUSAL && sections === 0 && approvedLabels === 0 && kept);
        if (plant.shotName) { await page.locator('section[aria-label="Project price books"] [role="alert"]').first().scrollIntoViewIfNeeded(); await shot(page, vp.name, plant.shotName, `${plant.id}: the stored record is refused on read; no approved total is shown; saving is blocked`); }
        // The app does not print which rule refused the record (its one sentence is the same for every case), so the rule is read from the app's own reader.
        note(`${plant.id}-the-app-reader-names-the-rule-that-refused-it`, `reader says: ${says}`, !!says && plant.rule.test(says));
        await writeRaw(page, key, raw0); await reopen(page);
        const back = page.locator('[aria-label="Variations and cost to complete"]'); await back.waitFor({ timeout: 30000 });
        const backFacts = await facts(back), backCards = await cards(back);
        note(`${plant.id}-putting-the-original-back-restores-the-same-figures`, view(backFacts),
          JSON.stringify(backFacts) === JSON.stringify(settled.facts) && JSON.stringify(backCards) === JSON.stringify(settled.cards));
      }
      await showFacts(page.locator('[aria-label="Variations and cost to complete"]')); await shot(page, vp.name, "09-original-record-restored.png", "the original record put back: the same three records and totals as before the planted ones");

      // Observation: a decision DATED before its proposal but stored after it. Not a claim: recorded as found.
      { const lib = JSON.parse(raw0); const d = lib.costControl.find((e) => e.id === decision.id); const proposalAt = lib.costControl.find((e) => e.id === proposal.id).at; d.at = "2000-01-01T00:00:00.000Z";
        const dated = JSON.stringify(lib), says = await readerSays(page, dated, jobId);
        await writeRaw(page, key, dated); await reopen(page);
        const dback = page.locator('[aria-label="Variations and cost to complete"]'), shown = await dback.count() ? await facts(dback) : null;
        observe("a-decision-dated-before-its-proposal-but-stored-after-it", `proposal at ${proposalAt}; decision at ${d.at}; reader says: ${says === null ? "reads it without complaint" : says}; app shows: ${shown ? view(shown) : "the refusal"}`);
        if (shown) { await showFacts(dback); await shot(page, vp.name, "10-observation-decision-dated-before-proposal.png", "OBSERVATION only: a decision dated 2000-01-01 (before its proposal) but stored after it is read without complaint; no date is shown on screen"); }
        await writeRaw(page, key, raw0); await reopen(page); await page.locator('[aria-label="Variations and cost to complete"]').waitFor({ timeout: 30000 }); }

      // 6. Self-walk on the form: empty, zero, huge.
      const live = page.locator('[aria-label="Variations and cost to complete"]');
      await typeText(live.getByLabel("Variation label", { exact: true }), "Huge allowance"); await typeText(live.getByLabel("Variation reason", { exact: true }), "Synthetic size test"); await typeText(live.getByLabel("Variation source", { exact: true }), "Synthetic test S-1");
      const proposeButton = live.getByRole("button", { name: "Propose variation", exact: true });
      const offNoAmount = await proposeButton.isDisabled();
      await typeText(live.getByLabel("Variation amount", { exact: true }), "0.00"); await proposeButton.click(); await page.waitForTimeout(500);
      const zeroProblem = clean(await live.locator("#variation-problems").innerText().catch(() => ""));
      await typeText(live.getByLabel("Variation amount", { exact: true }), "1000000000000.00"); await proposeButton.click(); await page.waitForTimeout(500);
      const bigProblem = clean(await live.locator("#variation-problems").innerText().catch(() => ""));
      f = await facts(live);
      note("empty-zero-and-thirteen-digit-amounts-are-refused-in-plain-words-and-add-nothing",
        `amount empty: button off=${offNoAmount}; zero: ${zeroProblem} | 13 digits: ${bigProblem} | ${view(f)}`,
        offNoAmount && /zero/i.test(zeroProblem) && bigProblem.length > 0 && (await cards(live)).length === 3 && JSON.stringify(f) === JSON.stringify(settled.facts));
      await live.locator("#variation-problems").scrollIntoViewIfNeeded(); await shot(page, vp.name, "11-thirteen-digit-amount-refused.png", "a 13-digit variation amount is refused in plain words under the button; no record added");
      await typeText(live.getByLabel("Variation amount", { exact: true }), "999999999999.99"); await proposeButton.click(); await page.waitForTimeout(900);
      await showFacts(live); f = await facts(live); c = await cards(live);
      note("a-twelve-digit-proposal-is-shown-and-not-counted",
        `${view(f)} | ${c.map((x) => x.status + ": " + x.title).join(" ; ")}`,
        f["Approved total"] === "1343.99" && f["Proposed (not counted)"] === "1000000000074.99" && c.length === 4 && c.find((x) => x.title.startsWith("Huge allowance"))?.status === "proposed"
        && !(await live.locator("p.price-help").filter({ hasText: "Quote hash" }).innerText()).includes("DOES NOT RECONCILE"));
      await shot(page, vp.name, "12-huge-proposal-not-counted.png", "a 999999999999.99 proposal is shown as proposed: approved total still 1343.99, proposed 1000000000074.99");
      await live.locator("article", { hasText: "Huge allowance" }).evaluate((el) => el.scrollIntoView({ block: "center" })); await shot(page, vp.name, "12b-huge-proposal-card.png", "the Huge allowance card: 999999999999.99 (proposed), waiting for a decision");
      const hugeFacts = f;
      await reopen(page); const last = page.locator('[aria-label="Variations and cost to complete"]'); await last.waitFor({ timeout: 30000 }); await showFacts(last);
      const lastFacts = await facts(last);
      note("after-a-final-reload-the-four-records-and-the-same-totals", view(lastFacts), JSON.stringify(lastFacts) === JSON.stringify(hugeFacts) && (await cards(last)).length === 4);
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 700)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `J-09 red run failed as expected: ${evidence.failure}` : "J-09 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`J-09 variations PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
