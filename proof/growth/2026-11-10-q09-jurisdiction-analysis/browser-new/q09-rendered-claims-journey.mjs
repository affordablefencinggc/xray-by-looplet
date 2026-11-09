// Q-09 "Jurisdiction and edition register": "Every compliance claim identifies applicable published criteria."
// The source-text guard of 2026-10-28 reads four worksheet folders. This journey reads what the product SHOWS: with real clicks, every Industry worksheet (roofing, HVAC, quantity surveying, residential building, plumbing,
// construction, fire, structural, electrical) is opened under Estimate, every closed disclosure inside it is opened, and the rendered text is split into sentences and classified:
//   - a CLAIM sentence uses a word that states compliance, certification or conformance (or "in accordance with", "meets AS ...") and is neither negated nor an exclusion;
//   - a CRITERIA sentence names a standard, code, Act or regulation; it is recorded with whether the SAME sentence gives an edition (a year, "edition", "amendment") and a jurisdiction (a state or country).
// Checks hold what the product promises (no rendered claim; the Queensland references say jurisdiction and review date). What it names without an edition or jurisdiction is an OBSERVATION, listed sentence by sentence.
// The roofing worksheet's sealed deliverable (Download JSON) is downloaded and read too. The main screens (Takeoff, Design, Checks, Drawings) are read the same way.
//   node q09-rendered-claims-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone]
// phone 390x844 is a look only (checks recorded as observations).
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, clean, makeEvidence, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag=")) ?? "--tag=run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const runTag = tag.slice(6);
const textDir = join(packageDir, "texts", runTag), shotDir = join(packageDir, "runs", runTag), fileDir = join(packageDir, "downloads", runTag);
for (const d of [textDir, shotDir, fileDir]) mkdirSync(d, { recursive: true });

// ------------------------------------------------------------------ the classifier (plain regexes written here)
const CLAIM = /\b(compl(?:y|ies|iant|iance)|certif(?:y|ies|ied|ication|icate)|conform(?:s|ance|ity)?|meets? (?:the )?(?:requirements|standard|code|AS\b|NCC)|in accordance with|deemed[- ]to[- ]satisfy|approved for|satisfies|is compliant)\b/i;
const NEGATION = /\b(no|not|nothing|never|nor|without|neither|excluded?|exclusions?|cannot|can't|isn't|aren't|doesn't|does not|do not|unverified|unchecked|except|unless)\b|n't/i;
const CRITERIA = /\b(AS\/NZS ?\d{3,5}(?:\.\d+)?|AS ?\d{3,5}(?:\.\d+)?|NCC(?: ?20\d\d)?|BCA|National Construction Code|Building Code of Australia|ISO ?\d{3,5}|IEC ?\d{3,5}|NZS ?\d{3,5}|NFPA ?\d+|ASHRAE ?\d*|Eurocode|BS ?\d{4,5}|WHS (?:Act|Regulation)(?: ?20\d\d)?|Work Health and Safety (?:Act|Regulation)|Code of Practice|Australian Standard|Plumbing Code|Gas Code|Wiring Rules)\b/;
const EDITION = /\b(19\d\d|20\d\d)\b|\bedition\b|\bamendment\b|\bvolume\b/i;
const JURISDICTION = /\b(Queensland|QLD|Qld|NSW|New South Wales|Victoria|VIC|South Australia|Tasmania|Western Australia|Northern Territory|ACT|Australian Capital Territory|Australia|New Zealand|Commonwealth)\b/;
const sentencesOf = (text) => text.split(/\n+/).flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/)).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => s.length > 12);
function classify(text) {
  const claims = [], criteria = [];
  for (const s of sentencesOf(text)) {
    if (CLAIM.test(s) && !NEGATION.test(s)) claims.push(s.slice(0, 260));
    const m = CRITERIA.exec(s);
    if (m) criteria.push({ names: m[0], sentence: s.slice(0, 260), editionInSentence: EDITION.test(s.replace(m[0], "")), jurisdictionInSentence: JURISDICTION.test(s), claimWord: CLAIM.test(s), negated: NEGATION.test(s) });
  }
  return { claims, criteria };
}

// Sentences the classifier flags that a person read and judged NOT to be a claim about the product's output: they state the legal duty of the user.
const REVIEWED_NOT_CLAIMS = [/^Under WHS Act 2011 s26A, a PCBU must comply with an approved code or manage work hazards and risks by a different method/];

// ------------------------------------------------------------------ driving the page
const WORKSHEETS = [["roofing", "Roofing areas"], ["hvac", "HVAC duct material"], ["quantity-surveying", "Quantity classification"], ["residential-building", "Residential building"], ["plumbing", "Plumbing and drainage"], ["construction", "Construction"], ["fire", "Fire"], ["structural", "Structural"], ["electrical", "Electrical"]];
const mainTabs = ["Takeoff", "Design", "Checks", "Drawings"];
const openAllDetails = async (scope) => { for (let pass = 0; pass < 4; pass++) { const closed = scope.locator("details:not([open]) > summary"); const n = await closed.count(); if (!n) break; for (let i = 0; i < Math.min(n, 40); i++) await closed.nth(0).click({ timeout: 4000 }).catch(() => {}); } };
function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const row = { viewport: walk.name, stage, id, pass: !!pass, detail };
    if (lookOnly) { evidence.observations.push(row); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${detail}`); }
    else { evidence.checks.push(row); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${detail}`); }
    return !!pass;
  };
}
const observe = (evidence, walk, stage, id, data, says) => { evidence.observations.push({ viewport: walk.name, stage, id, data, says }); console.log(`  obs  ${walk.name} ${stage} ${id}: ${says}`); };
async function shot(page, evidence, walk, name) {
  const file = `${walk.name}-${name}.png`, path = join(shotDir, file);
  const bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${runTag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  try {
    // ---------------------------------------------------------------- S1 the nine worksheets
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await page.waitForTimeout(1200);
    const bench = page.locator(".industry-workbench"); await bench.waitFor({ timeout: 30000 });
    if (!(await bench.evaluate((el) => el.hasAttribute("open")))) await bench.locator("> summary").click();
    const texts = {}, found = {};
    for (const [value, label] of WORKSHEETS) {
      await bench.getByLabel("Industry worksheet", { exact: true }).selectOption(value); await page.waitForTimeout(1800);
      await openAllDetails(bench); await page.waitForTimeout(500);
      const text = (await bench.evaluate((el) => el.innerText)).replace(/[ \t]+/g, " "); // the live element: innerText puts a line break between blocks, so sentences do not run together
      texts[value] = text; found[value] = classify(text);
      writeFileSync(join(textDir, `${vp.name}-worksheet-${value}.txt`), clean(text));
      if (value === "roofing") await shot(page, evidence, walk, "S1-roofing-worksheet");
    }
    const worksheetFlags = Object.entries(found).flatMap(([k, v]) => v.claims.map((s) => ({ worksheet: k, sentence: s })));
    const worksheetClaims = worksheetFlags.filter((f) => !REVIEWED_NOT_CLAIMS.some((re) => re.test(f.sentence))).map((f) => `${f.worksheet}: ${f.sentence}`);
    const reviewed = worksheetFlags.filter((f) => REVIEWED_NOT_CLAIMS.some((re) => re.test(f.sentence)));
    observe(evidence, walk, "S1", "sentences-the-classifier-flagged-and-i-read-as-not-a-claim-about-the-product", { reviewed }, `${reviewed.length} flagged sentence(s) read as the statement of a legal duty of the user, not a claim about what the product's output meets: ${reviewed.map((r) => `${r.worksheet}: "${clean(r.sentence).slice(0, 110)}..."`).join("; ") || "none"}`);
    record("S1", "all-nine-worksheets-opened-and-showed-text", WORKSHEETS.every(([v]) => (texts[v] ?? "").length > 150), WORKSHEETS.map(([v]) => `${v} ${(texts[v] ?? "").length}`).join(", "));
    record("S1", "no-worksheet-shows-a-compliance-certification-or-conformance-claim", worksheetClaims.length === 0, worksheetClaims.length ? `${worksheetClaims.length} sentence(s): ${worksheetClaims.slice(0, 3).join(" || ")}` : `${Object.values(found).reduce((n, v) => n + v.criteria.length, 0)} sentences name a criterion and none of the ${sentencesOf(Object.values(texts).join("\n")).length} rendered sentences claims compliance outside a negation or exclusion`);
    const res = texts["residential-building"] ?? "";
    record("S1", "the-residential-worksheet-names-jurisdiction-review-date-and-edition-beside-its-criteria", /Queensland/.test(res) && /reviewed 20 Oct 2026/i.test(res) && /Excavation Work Code of Practice 2021/.test(res) && /WHS Regulation 2011/.test(res), `Queensland ${/Queensland/.test(res)}, reviewed 20 Oct 2026 ${/reviewed 20 Oct 2026/i.test(res)}, Excavation Work Code of Practice 2021 ${/Excavation Work Code of Practice 2021/.test(res)}, WHS Regulation 2011 ${/WHS Regulation 2011/.test(res)}`);
    const table = Object.entries(found).map(([k, v]) => ({ worksheet: k, criteriaSentences: v.criteria.length, withoutEditionAndJurisdictionInTheSentence: v.criteria.filter((c) => !c.negated && !c.editionInSentence && !c.jurisdictionInSentence).length }));
    observe(evidence, walk, "S1", "criteria-named-on-screen-by-worksheet", { table, sentences: Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.criteria.map((c) => ({ names: c.names, edition: c.editionInSentence, jurisdiction: c.jurisdictionInSentence, negated: c.negated, sentence: clean(c.sentence) }))])) },
      table.filter((t) => t.criteriaSentences).map((t) => `${t.worksheet}: ${t.criteriaSentences} naming a criterion, ${t.withoutEditionAndJurisdictionInTheSentence} of them with neither an edition nor a jurisdiction in the sentence and not negated`).join("; ") || "no worksheet sentence names a criterion");

    // ---------------------------------------------------------------- S2 the roofing sealed deliverable (a real download)
    await bench.getByLabel("Industry worksheet", { exact: true }).selectOption("roofing"); await page.waitForTimeout(1500);
    await page.locator('[data-testid="flashing-fixings-panel"]').first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(500);
    await shot(page, evidence, walk, "S2-roofing-flashing-fixings-panel"); // capture only (added after the predictions; no check was added or changed)
    const dlButton = bench.getByRole("button", { name: /Download Sealed Deliverable/ }).first();
    if (await dlButton.count() && await dlButton.isEnabled().catch(() => false)) {
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), dlButton.click()]);
      const path = join(fileDir, `${vp.name}-${dl.suggestedFilename()}`); await dl.saveAs(path);
      const text = readFileSync(path, "utf8"), c = classify(text.replace(/[{}\[\]",]+/g, "\n"));
      observe(evidence, walk, "S2", "the-roofing-sealed-deliverable-json-names-its-criteria", { file: dl.suggestedFilename(), bytes: text.length, namesAS4055: /AS ?4055/.test(text), namesAS1170: /AS ?1170/.test(text), windClassification: (/"windClassification":\s*"([^"]+)"/.exec(text) ?? [])[1] ?? null, claimSentences: c.claims.slice(0, 5) },
        `downloaded ${dl.suggestedFilename()} (${text.length} bytes): names AS 4055 ${/AS ?4055/.test(text)}, names AS 1170 ${/AS ?1170/.test(text)}, wind classification field ${(/"windClassification":\s*"([^"]+)"/.exec(text) ?? [])[1] ?? "none"}, claim sentences ${c.claims.length}`);
    } else observe(evidence, walk, "S2", "the-roofing-sealed-deliverable-json-names-its-criteria", { downloadAvailable: false }, "the roofing worksheet offers no enabled sealed-deliverable download in this state");
    // The CSV transmittal goes to the clipboard (the app's own button): read it back.
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(baseUrl).origin }).catch(() => {});
    const csvButton = bench.getByRole("button", { name: /Export CSV Transmittal/ }).first();
    if (await csvButton.count() && await csvButton.isEnabled().catch(() => false)) {
      await csvButton.click(); await page.waitForTimeout(600);
      const csv = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => "(clipboard unreadable: " + e.message + ")");
      writeFileSync(join(fileDir, `${vp.name}-roofing-transmittal.csv.txt`), clean(csv));
      const standardLines = csv.split(/\r?\n/).filter((l) => /AS ?\d{3,5}/.test(l)), c = classify(csv);
      observe(evidence, walk, "S2", "the-roofing-csv-transmittal-names-its-criteria", { characters: csv.length, standardLines: standardLines.map((l) => clean(l).slice(0, 160)), editionYearNextToAStandard: /AS ?(?:4055|1170(?:\.2)?)[ -]?(?:19|20)\d\d/.test(csv), claimSentences: c.claims.slice(0, 5) },
        `the CSV the app copies (${csv.length} characters) has ${standardLines.length} line(s) naming a standard: ${standardLines.map((l) => clean(l).slice(0, 70)).join(" | ")}; an edition year next to a standard: ${/AS ?(?:4055|1170(?:\.2)?)[ -]?(?:19|20)\d\d/.test(csv)}`);
    } else observe(evidence, walk, "S2", "the-roofing-csv-transmittal-names-its-criteria", { available: false }, "no enabled CSV transmittal button in this state");

    // ---------------------------------------------------------------- S3 the main screens
    const screens = {};
    for (const name of mainTabs) {
      await page.getByLabel("Main workflow").getByRole("button", { name, exact: true }).click().catch(() => {}); await page.waitForTimeout(1500);
      const text = (await page.evaluate(() => document.body.innerText)).replace(/[ \t]+/g, " ");
      screens[name] = classify(text); writeFileSync(join(textDir, `${vp.name}-screen-${name}.txt`), clean(text));
    }
    const screenClaims = Object.entries(screens).flatMap(([k, v]) => v.claims.map((s) => `${k}: ${s}`));
    record("S3", "no-main-screen-shows-a-compliance-certification-or-conformance-claim", screenClaims.length === 0, screenClaims.length ? `${screenClaims.length}: ${screenClaims.slice(0, 3).join(" || ")}` : `Takeoff, Design, Checks and Drawings read: ${Object.entries(screens).map(([k, v]) => `${k} ${v.criteria.length} criteria sentences`).join(", ")}`);
    observe(evidence, walk, "S3", "criteria-named-on-the-main-screens", { sentences: Object.fromEntries(Object.entries(screens).map(([k, v]) => [k, v.criteria.map((c) => ({ names: c.names, edition: c.editionInSentence, jurisdiction: c.jurisdictionInSentence, negated: c.negated, sentence: clean(c.sentence) }))])) }, Object.entries(screens).map(([k, v]) => `${k}: ${v.criteria.length}`).join(", "));
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.q09-rendered-claims/v1", baseUrl, mode: runTag, repoRoot, sourcePaths: ["src/studio/industries/roofing/FlashingFixingsPanel.tsx", "src/studio/industries/roofing/flashingSchedules.ts", "src/studio/industries/fire/firePolicy.ts"] });
evidence.observations = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, observations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `q09-rendered-claims-${runTag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`q09-rendered-claims ${runTag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
