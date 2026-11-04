// P-11 RFQ preparation and comparisons: tip-pinned re-run with an independent reader of the totals.
// Extends the 2026-10-29 harness (kept unchanged beside this file as p11-rfq-baseline.mjs). New here:
//   * THE READER. This file computes, from the typed inputs alone, every offer's line amounts (BigInt cents, rate x quantity rounded half up),
//     each line's status (matched, differs, not priced), the matched total, the scope count, the like-for-like group and the lowest offer.
//     It never reads an expected value back from the app. It compares them with what the screen shows, and again with what the app stored
//     (the stored RFQ is read from localStorage and fed through the same reader). A second implementation (Python decimal) cross-checks the
//     reader's cents before the browser opens.
//   * THE FIXTURE. RFQ-001 asks for three items. Offer A and B are full scope with the same exclusions (B in capitals); offer C does not price
//     the rail (an item the others include); offer D prices all three but its post is C350 not C450 (an unmatched line); offer E is full scope but
//     states a second exclusion, so it is added, shown to block the price comparison, then removed. Half-cent rates (12.345 x 7, 11.995 x 7)
//     separate exact rounding from float or truncated arithmetic. RFQ-002 is one item at the largest quantity the form accepts with rates one
//     millionth apart, plus an offer that prices nothing: totals near 10^21 cents, past what a Number can hold.
//   * SELF-WALK. empty (Prepare and Add offer disabled, a blank rate is not priced, an offer pricing nothing is never ranked), duplicate (a
//     second RFQ with the same reference in other case is refused; a supplier who has replied cannot reply again), huge (above), reload.
//   * EXPECTED-RED. --expect-red=<variant> applies ONE named deliberate break (several edits when more than one layer would mask it), runs the
//     journey at both sizes, requires the named checks to FAIL and nothing outside the named set, then restores the source byte for byte.
// Checks are soft (a failed check is recorded and the journey goes on) so a break shows exactly which checks it turns red.
//   node p11-rerun.mjs [base url] [--expect-red=variant] [--out=name]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-05-p11-rfq-rerun";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "unmatched-as-matched") : null;
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const outName = (argv.find((a) => a.startsWith("--out=")) ?? "").slice(6) || (redVariant ? `red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;
const NL = String.fromCharCode(10);
const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch (e) { return `git failed: ${e.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);

// ---------------------------------------------------------------- deliberate breaks (expected-red) ----------------------------------------------------------------
const PROC = "src/studio/pricing/procurement.ts", ACT = "src/studio/pricing/procurementActions.ts", SEC = "src/studio/pricing/RfqSection.tsx";
const PHASES = ["p1", "p2", "p3", "h", "r", "rh"]; // p1: A-D entered. p2: E added. p3: E removed. h: RFQ-002. r, rh: RFQ-001 and RFQ-002 after the reload
const GROUP = ["line-cells", "matched-totals", "scope", "exclusions", "verdict", "warnings"];
const ids = (phases, names) => phases.flatMap((p) => names.map((n) => `${p}-${n}`));
const BREAKS = {
  "unmatched-as-matched": {
    why: "compareRfqOffers treats every priced line as matched, so an offer whose product differs in grade is counted as covering the line",
    edits: [{ file: PROC, find: 'status: check.ok ? "matched" : "differs"', replace: 'status: "matched"' }],
    mustFail: [...ids(["p1", "p3", "r"], ["line-cells", "matched-totals", "scope", "verdict", "warnings"]), ...ids(["p2"], ["line-cells", "matched-totals", "scope", "warnings"]), ...ids(["p1", "p2", "p3", "r"], ["stored-totals"]), "p1-differing-line-reason", "p1-unmatched-offer-not-ranked"],
    mayFail: [],
  },
  "partial-offers-ranked": {
    why: "compareRfqOffers lets offers that do not cover every line into the price comparison (the cheaper partial offer is named lowest)",
    edits: [{ file: PROC, find: "const full = rfq.offers.filter((_, i) => offers[i].fullScope);", replace: "const full = rfq.offers.filter(() => true);" }],
    mustFail: ["p1-verdict", "p3-verdict", "r-verdict", "h-verdict", "h-warnings", "rh-verdict", "rh-warnings", "p1-scope-gap-offer-not-ranked", "p1-unmatched-offer-not-ranked", ...ids(["p1", "p3", "r", "h", "rh"], ["stored-totals"])],
    mayFail: [],
  },
  "scope-shown-as-full": {
    why: "the section marks every offer full scope and shows N of N lines (display layer only; the engine still knows the scope)",
    edits: [
      { file: SEC, find: 'data-full-scope={o.fullScope ? "yes" : "no"}', replace: 'data-full-scope="yes"' },
      { file: SEC, find: "<td>{o.matchedLines} of {comparison.lineCount} lines</td>", replace: "<td>{comparison.lineCount} of {comparison.lineCount} lines</td>" },
    ],
    mustFail: [...ids(PHASES, ["scope"]), "p1-scope-gap-offer-not-ranked", "p1-unmatched-offer-not-ranked", "h-empty-offer-never-lowest"], mayFail: [],
  },
  "unmatched-amount-in-total": {
    why: "the matched total adds every priced line, including a line whose product differs from the request",
    edits: [{ file: PROC, find: "matchedTotalMinor: matched.reduce((sum, l) => sum + (l.amountMinor ?? 0n), 0n)", replace: "matchedTotalMinor: lines.reduce((sum, l) => sum + (l.amountMinor ?? 0n), 0n)" }],
    mustFail: [...ids(["p1", "p2", "p3", "r"], ["matched-totals", "stored-totals"]), "p1-unmatched-offer-not-ranked"], mayFail: [],
  },
  "exclusions-ignored": {
    why: "compareRfqOffers no longer separates offers by their stated exclusions, so a full-scope offer with an extra exclusion is ranked with the others",
    edits: [{ file: PROC, find: "const exclusionKey = (offer: RfqOffer) => JSON.stringify([...new Set(offer.exclusions.map(normal))].sort());", replace: 'const exclusionKey = (_offer: RfqOffer) => "[]";' }],
    mustFail: ["p2-verdict", "p2-warnings", "p2-exclusion-difference-blocks-ranking", "p2-stored-totals"], mayFail: [],
  },
  "exclusions-dropped-on-save": {
    why: "addRfqOffer (the storage layer) throws away the exclusions the estimator typed, so the engine never sees them either",
    edits: [{ file: ACT, find: "exclusions: input.exclusions.map(e => e.trim()).filter(Boolean) });", replace: "exclusions: [] });" }],
    mustFail: [...ids(PHASES, ["exclusions", "stored"]), "p2-verdict", "p2-warnings", "p2-exclusion-difference-blocks-ranking"], mayFail: [],
  },
  "exclusions-column-hidden": {
    why: "the section shows None stated for every offer (display layer only; the engine still compares exclusions)",
    edits: [{ file: SEC, find: '{o.exclusions.length ? o.exclusions.join("; ") : "None stated"}', replace: '{o.exclusions.length ? "None stated" : "None stated"}' }],
    mustFail: [...ids(PHASES, ["exclusions"]), "p2-exclusion-difference-blocks-ranking"], mayFail: [],
  },
  "float-arithmetic": {
    why: "lineAmountMinor multiplies as Number and rounds once (Math.round of rate x quantity x 100) instead of exact integer arithmetic",
    edits: [{ file: PROC, find: "return (product + divisor / 2n) / divisor;", replace: "void product; void divisor; return BigInt(Math.round(Number(rateText) * Number(quantityText) * 100));" }],
    mustFail: [...ids(["p1", "p2", "p3", "r", "h", "rh"], ["line-cells", "matched-totals", "stored-totals"]), "h-verdict", "rh-verdict", "p1-unmatched-offer-not-ranked", "h-exact-beyond-number-precision"], mayFail: [],
  },
  "rounding-truncated": {
    why: "lineAmountMinor drops the fraction of a cent instead of rounding half up",
    edits: [{ file: PROC, find: "return (product + divisor / 2n) / divisor;", replace: "void divisor; return product / (10n ** 10n);" }],
    mustFail: [...ids(["p1", "p2", "p3", "r"], ["line-cells", "matched-totals", "stored-totals"]), "p1-unmatched-offer-not-ranked"], mayFail: [],
  },
};
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }
const applied = [];
function applyBreak(name) {
  for (const edit of BREAKS[name].edits) {
    const abs = join(repoRoot, edit.file);
    let entry = applied.find((a) => a.abs === abs);
    if (!entry) { const original = readFileSync(abs); entry = { abs, file: edit.file, original, originalSha256: sha(original), blobBefore: git(["hash-object", edit.file]), blobInHead: git(["rev-parse", `HEAD:${edit.file}`]) }; applied.push(entry); }
    const text = readFileSync(abs, "utf8");
    assert.equal(text.split(edit.find).length - 1, 1, `break target must occur exactly once in ${edit.file}: ${edit.find}`);
    writeFileSync(abs, text.replace(edit.find, () => edit.replace));
  }
}
function restoreAll() {
  const out = [];
  for (const entry of applied) {
    writeFileSync(entry.abs, entry.original);
    const now = readFileSync(entry.abs);
    out.push({ file: entry.file, originalSha256: entry.originalSha256, restoredSha256: sha(now), blobBefore: entry.blobBefore, blobInHead: entry.blobInHead, blobAfter: git(["hash-object", entry.file]),
      identical: sha(now) === entry.originalSha256 && git(["hash-object", entry.file]) === entry.blobInHead });
  }
  applied.length = 0;
  return out;
}
process.on("exit", () => { if (applied.length > 0) restoreAll(); });
process.on("SIGINT", () => { restoreAll(); process.exit(130); });
process.on("SIGTERM", () => { restoreAll(); process.exit(143); });

// ---------------------------------------------------------------- the independent reader ----------------------------------------------------------------
// Everything below this line to "the fixture" uses only typed text and BigInt. It does not import the app.
const dec = (s) => { const [w, f = ""] = String(s).split("."); assert.match(w, /^\d+$/, `rate or quantity ${s}`); assert.match(f, /^\d*$/, `rate or quantity ${s}`); return { n: BigInt(w + f), scale: f.length }; };
/** rate x quantity in cents, rounded half up: floor((2 x scaled + den) / (2 x den)) with scaled = rate x quantity x 100 over 10^(both scales). */
const centsOf = (rate, qty) => { const r = dec(rate), q = dec(qty); const scaled = r.n * q.n * 100n, den = 10n ** BigInt(r.scale + q.scale); return (2n * scaled + den) / (2n * den); };
const money = (c) => { const s = c.toString().padStart(3, "0"); return `${s.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${s.slice(-2)}`; };
const norm = (s) => String(s).trim().replace(/\s+/g, " ").toLowerCase();
const STATUS_LABEL = { matched: "Matched", differs: "Differs from the request", "not-quoted": "Not priced" };
/** model: { currency, items: [{ desc, qty, req }], offers: [{ supplier, ref, lines: { [desc]: { rate, states, lead } }, exclusions: [] }] } */
function reader(model) {
  const rows = model.offers.map((o) => {
    const lines = model.items.map((it) => {
      const q = o.lines[it.desc];
      if (!q || String(q.rate).trim() === "") return { desc: it.desc, status: "not-quoted", cents: null, lead: null, problems: [] };
      const attrs = [["grade", "Grade"], ["size", "Size"], ["finish", "Finish"]].filter(([a]) => it.req[a]);
      const stated = (a) => (q.states?.[a] ?? "").trim();
      const problems = [
        ...attrs.filter(([a]) => stated(a) !== "" && norm(stated(a)) !== norm(it.req[a])).map(([a, label]) => `${label} differs: requested ${it.req[a]}, offered ${stated(a)}.`),
        ...attrs.filter(([a]) => stated(a) === "").map(([a, label]) => `${label} ${it.req[a]} is required but the supplier does not state it.`),
      ];
      return { desc: it.desc, status: problems.length ? "differs" : "matched", cents: centsOf(q.rate, it.qty), lead: (q.lead ?? "").trim() || null, problems };
    });
    const matched = lines.filter((l) => l.status === "matched");
    const exclusions = o.exclusions.map((e) => e.trim()).filter(Boolean);
    return { supplier: o.supplier, ref: o.ref, lines, matchedCount: matched.length, full: matched.length === model.items.length, matchedCents: matched.reduce((s, l) => s + l.cents, 0n), exclusions,
      exclusionKey: JSON.stringify([...new Set(exclusions.map(norm))].sort()) };
  });
  const groups = new Map();
  for (const r of rows.filter((x) => x.full)) groups.set(r.exclusionKey, [...(groups.get(r.exclusionKey) ?? []), r]);
  const like = groups.size === 1 ? [...groups.values()][0] : [];
  const lowest = like.reduce((a, b) => (a && a.matchedCents <= b.matchedCents ? a : b), null);
  const verdict = lowest ? `Lowest like-for-like offer: ${lowest.supplier}, ${model.currency} ${money(lowest.matchedCents)} (compared: ${like.map((r) => r.supplier).join(", ")}).` : "No offers can be compared on price yet.";
  const warnings = [...rows.filter((r) => !r.full).map((r) => `${r.supplier} covers ${r.matchedCount} of ${model.items.length} lines as asked, so it is not compared on price.`),
    ...(groups.size > 1 ? ["Full-scope offers state different exclusions, so they are not like for like. Price is compared only within one set of exclusions."] : [])];
  return { rows, verdict, warnings, lowest: lowest?.supplier ?? null };
}
const cellText = (l) => `${STATUS_LABEL[l.status]}${l.cents !== null ? ` | ${money(l.cents)}` : ""}${l.lead ? ` | ${l.lead}` : ""}${l.status === "differs" ? ` ${l.problems.join(" ")}` : ""}`;

// ---------------------------------------------------------------- the fixture (typed inputs) ----------------------------------------------------------------
const POST = { desc: "Fence post", qty: "24", req: { grade: "C450", size: "65x65x2.5", finish: "Galvanised" } };
const RAIL = { desc: "Fence rail", qty: "40", req: { size: "2.4 m", finish: "Galvanised" } };
const LATCH = { desc: "Gate latch", qty: "7", req: { size: "100 mm", finish: "Zinc" } };
const RIVET = { desc: "Bulk rivet", qty: "9999999999.999999", req: {} };
const meets = (it) => ({ ...it.req });
const OFFER_A = { supplier: "Supplier A", ref: "A-17", exclusions: ["Delivery"], lines: { [POST.desc]: { rate: "48", states: meets(POST), lead: "5 days" }, [RAIL.desc]: { rate: "12.5", states: meets(RAIL), lead: "3 days" }, [LATCH.desc]: { rate: "12.345", states: meets(LATCH), lead: "In stock" } } };
const OFFER_B = { supplier: "Supplier B", ref: "B-03", exclusions: ["DELIVERY"], lines: { [POST.desc]: { rate: "45", states: meets(POST), lead: "In stock" }, [RAIL.desc]: { rate: "13", states: meets(RAIL), lead: "1 week" }, [LATCH.desc]: { rate: "12.4", states: meets(LATCH), lead: "" } } };
const OFFER_C = { supplier: "Supplier C", ref: "C-9", exclusions: ["Delivery"], lines: { [POST.desc]: { rate: "40", states: meets(POST), lead: "2 weeks" }, [LATCH.desc]: { rate: "11", states: meets(LATCH), lead: "" } } }; // no rail: an item the others include
const OFFER_D = { supplier: "Supplier D", ref: "D-21", exclusions: ["Delivery"], lines: { [POST.desc]: { rate: "30", states: { ...meets(POST), grade: "C350" }, lead: "4 days" }, [RAIL.desc]: { rate: "12", states: meets(RAIL), lead: "" }, [LATCH.desc]: { rate: "11.995", states: meets(LATCH), lead: "" } } }; // post is C350: an unmatched line
const OFFER_E = { supplier: "Supplier E", ref: "E-5", exclusions: ["Installation", "delivery"], lines: { [POST.desc]: { rate: "43", states: meets(POST), lead: "" }, [RAIL.desc]: { rate: "12.8", states: meets(RAIL), lead: "" }, [LATCH.desc]: { rate: "12.1", states: meets(LATCH), lead: "" } } }; // full scope, a second exclusion
const S1 = { supplier: "Supplier S1", ref: "S1-1", exclusions: ["Freight"], lines: { [RIVET.desc]: { rate: "999999999.999999", states: {}, lead: "" } } };
const S2 = { supplier: "Supplier S2", ref: "S2-1", exclusions: ["freight"], lines: { [RIVET.desc]: { rate: "999999999.999998", states: {}, lead: "" } } };
const S3 = { supplier: "Supplier S3", ref: "S3-0", exclusions: [], lines: {} }; // prices nothing
const RFQ1 = { reference: "RFQ-001", currency: "AUD", items: [POST, RAIL, LATCH], suppliers: ["Supplier A", "Supplier B", "Supplier C", "Supplier D", "Supplier E"] };
const RFQ2 = { reference: "RFQ-002", currency: "AUD", items: [RIVET], suppliers: ["Supplier S1", "Supplier S2", "Supplier S3"] };
const REPLY_BY = "30112026", REPLY_BY_ISO = "2026-11-30";
const model1 = (offers) => ({ ...RFQ1, offers }), model2 = (offers) => ({ ...RFQ2, offers });

// fixture self-checks (a failure here is a fixture mistake, not an app result)
const E1 = reader(model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D])), E1E = reader(model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D, OFFER_E])), E2 = reader(model2([S1, S2, S3]));
const byName = (e, n) => e.rows.find((r) => r.supplier === n);
assert.equal(E1.lowest, "Supplier B"); assert.equal(E1E.lowest, null); assert.equal(E2.lowest, "Supplier S2");
assert.ok(byName(E1, "Supplier C").matchedCents < byName(E1, "Supplier B").matchedCents && byName(E1, "Supplier D").matchedCents < byName(E1, "Supplier B").matchedCents, "the partial offers must be the cheaper ones, or the test proves nothing");
assert.ok(byName(E1E, "Supplier E").matchedCents < byName(E1E, "Supplier B").matchedCents, "offer E must be the cheapest full-scope offer");
const floatCents = (r, q) => BigInt(Math.round(Number(r) * Number(q) * 100));
const pairs = [...[OFFER_A, OFFER_B, OFFER_C, OFFER_D, OFFER_E].flatMap((o) => Object.entries(o.lines).map(([d, l]) => [l.rate, [POST, RAIL, LATCH].find((i) => i.desc === d).qty])), [S1.lines[RIVET.desc].rate, RIVET.qty], [S2.lines[RIVET.desc].rate, RIVET.qty]];
const cross = (() => {
  const py = process.env.P11_PYTHON ?? "python";
  try {
    const out = JSON.parse(execFileSync(py, ["-I", join(browserDir, "decimal-crosscheck.py")], { input: JSON.stringify(pairs), encoding: "utf8", timeout: 30000 }));
    const mine = pairs.map(([r, q]) => centsOf(r, q).toString());
    return { python: py, pairs: pairs.length, agree: JSON.stringify(out) === JSON.stringify(mine), differences: out.map((v, i) => (v === mine[i] ? null : { pair: pairs[i], python: v, reader: mine[i] })).filter(Boolean) };
  } catch (e) { return { python: py, error: String(e.message).slice(0, 300), agree: false }; }
})();
assert.ok(cross.agree, `the reader and Python decimal disagree: ${JSON.stringify(cross)}`);

// ---------------------------------------------------------------- the browser journey ----------------------------------------------------------------
async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); if (value === "") await locator.press("Delete"); else await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
async function addItem(section, it) {
  await typeText(section.getByLabel("Requested item", { exact: true }), it.desc);
  await typeText(section.getByLabel("Requested quantity", { exact: true }), it.qty);
  await typeText(section.getByLabel("Requested unit", { exact: true }), "ea");
  for (const a of ["grade", "size", "finish"]) await typeText(section.getByLabel(`Required ${a}`, { exact: true }), it.req[a] ?? "");
  await section.getByRole("button", { name: "Add requested item" }).click(); await section.page().waitForTimeout(700);
}
async function enterOffer(card, offer, items) {
  const form = card.locator('fieldset[aria-label^="Enter an offer"]');
  await chooseByKeyboard(form.getByLabel("Offer from", { exact: true }), offer.supplier);
  await typeText(form.getByLabel("Supplier quote reference", { exact: true }), offer.ref);
  for (const it of items) {
    const q = offer.lines[it.desc]; if (!q) continue; // a blank rate: the line is not priced
    await typeText(form.getByLabel(`${it.desc} rate`, { exact: true }), q.rate);
    for (const a of ["grade", "size", "finish"]) if (it.req[a]) await typeText(form.getByLabel(`${it.desc} supplier states ${a}`, { exact: true }), q.states[a] ?? "");
    if (q.lead) await typeText(form.getByLabel(`${it.desc} lead time`, { exact: true }), q.lead);
  }
  if (offer.exclusions.length) await typeText(form.getByLabel("Offer exclusions", { exact: true }), offer.exclusions.join(NL));
  await form.getByRole("button", { name: "Add offer" }).click();
  await card.locator(`tr[data-offer="${offer.supplier}"]`).waitFor({ timeout: 30000 }); await card.page().waitForTimeout(300);
}
const readCard = (card) => card.evaluate((el) => {
  const t = (n) => (n?.innerText ?? "").replace(/\s+/g, " ").trim();
  const rows = [...el.querySelectorAll("tr[data-offer]")].map((tr) => { const total = tr.querySelector("[data-matched-total]"); return {
    supplier: tr.getAttribute("data-offer"), fullScope: tr.getAttribute("data-full-scope"), head: t(tr.querySelector("th")), scope: t(tr.children[1]),
    lines: [...tr.querySelectorAll("td[data-line-status]")].map((td) => ({ status: td.getAttribute("data-line-status"), text: t(td) })),
    totalAttr: total.getAttribute("data-matched-total"), totalText: t(total), exclusions: t(total.nextElementSibling) }; });
  const verdict = el.querySelector("[data-rfq-verdict]");
  return { heading: t(el.querySelector("h3")), rows, verdict: verdict ? t(verdict) : null, warnings: [...el.querySelectorAll("[data-rfq-warning]")].map(t) };
});
const readStored = async (page) => {
  const all = await page.evaluate(() => { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("xray:price-books:v1:")) out.push({ key: k, raw: localStorage.getItem(k) }); } return out; });
  assert.equal(all.length, 1, `one stored price-book library expected, found ${all.length}`);
  return JSON.parse(all[0].raw);
};
/** The stored RFQ turned back into the reader's model (rates and attributes as stored, not as typed). */
function storedModel(lib, reference) {
  const rfq = (lib.procurement?.rfqs ?? []).find((r) => r.reference === reference);
  assert.ok(rfq, `${reference} is stored`);
  const items = rfq.lines.map((l) => ({ desc: l.description, qty: l.quantity, unit: l.unit, req: l.attributes }));
  const byId = Object.fromEntries(rfq.lines.map((l) => [l.itemId, l.description]));
  return { reference, currency: rfq.currency, items, suppliers: rfq.suppliers, dueDate: rfq.dueDate,
    offers: rfq.offers.map((o) => ({ supplier: o.supplier, ref: o.supplierReference, exclusions: o.exclusions, lines: Object.fromEntries(o.lines.map((l) => [byId[l.itemId], { rate: l.rate, states: l.offered, lead: l.leadTime ?? "" }])) })) };
}
/** What the typed offer should have become in storage (blank attributes are not stored; a blank lead time is not stored). */
const typedAsStored = (offers, items) => offers.map((o) => ({ supplier: o.supplier, ref: o.ref, exclusions: o.exclusions.map((e) => e.trim()).filter(Boolean),
  lines: Object.fromEntries(items.filter((it) => o.lines[it.desc]).map((it) => { const q = o.lines[it.desc]; return [it.desc, { rate: q.rate, states: Object.fromEntries(Object.entries(q.states).filter(([, v]) => v !== "")), lead: q.lead || "" }]; })) }));

const evidence = {
  schema: "xray.p11.rfq-rerun/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: gitChanges() },
  harness: { file: "browser/p11-rerun.mjs", sha256: sha(readFileSync(import.meta.filename)), baselineCopy: "browser/p11-rfq-baseline.mjs (byte-identical to proof/growth/2026-10-29-p11-rfq/browser/p11-rfq.mjs)", baselineSha256: sha(readFileSync(join(browserDir, "p11-rfq-baseline.mjs"))),
    crosscheck: "browser/decimal-crosscheck.py (Python decimal, ROUND_HALF_UP) computes the same line amounts from the same typed rates and quantities", crosscheckSha256: sha(readFileSync(join(browserDir, "decimal-crosscheck.py"))) },
  fixture: { synthetic: true, replyBy: REPLY_BY_ISO,
    typedAmountsCents: { rfq1: Object.fromEntries(E1.rows.map((r) => [r.supplier, { lines: r.lines.map((l) => [l.desc, l.status, l.cents === null ? null : l.cents.toString()]), matchedTotal: r.matchedCents.toString(), full: r.full, exclusions: r.exclusions }])),
      rfq1WithE: Object.fromEntries(E1E.rows.map((r) => [r.supplier, r.matchedCents.toString()])), rfq2: Object.fromEntries(E2.rows.map((r) => [r.supplier, { matchedTotal: r.matchedCents.toString(), full: r.full }])) },
    expected: { phase1: { verdict: E1.verdict, warnings: E1.warnings }, phase2: { verdict: E1E.verdict, warnings: E1E.warnings }, huge: { verdict: E2.verdict, warnings: E2.warnings } },
    floatWouldDiffer: Object.fromEntries(pairs.filter(([r, q]) => floatCents(r, q) !== centsOf(r, q)).map(([r, q]) => [`${r} x ${q}`, { exactCents: centsOf(r, q).toString(), floatCents: floatCents(r, q).toString() }])),
    crosscheck: cross },
  runs: [], browserErrors: [],
};
if (redVariant) evidence.break = { variant: redVariant, why: BREAKS[redVariant].why, edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })), mustFail: BREAKS[redVariant].mustFail, mayFail: BREAKS[redVariant].mayFail };

async function runOne(vp, browser) {
  const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], screenshots: [], failure: null };
  evidence.runs.push(run);
  const errors = [];
  let context = null, page = null;
  const verify = async (id, fn) => {
    try { const detail = await fn(); run.checks.push({ id, pass: true, ...(detail ? { detail } : {}) }); }
    catch (error) { if (error instanceof assert.AssertionError) run.checks.push({ id, pass: false, message: clean(String(error.message)).slice(0, 700) }); else throw error; }
  };
  const shot = async (file, label) => {
    await page.waitForTimeout(250);
    const relative = `${runsRoot}/${vp.name}/${file}`, path = join(packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path, fullPage: false });
    assert.equal(bytes.readUInt32BE(16), vp.width); assert.equal(bytes.readUInt32BE(20), vp.height);
    run.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  const showAt = async (locator, block = "start") => { await locator.evaluate((el, b) => el.scrollIntoView({ block: b }), block); await page.waitForTimeout(250); };
  // one family of six checks per comparison: the screen against the reader (typed inputs), line by line
  const compareScreen = async (prefix, card, model) => {
    const exp = reader(model), view = await readCard(card);
    await verify(`${prefix}-line-cells`, () => {
      assert.deepEqual(view.rows.map((r) => r.supplier), exp.rows.map((r) => r.supplier), "the offers shown, in the order entered");
      assert.deepEqual(view.rows.map((r) => r.lines.map((l) => l.status)), exp.rows.map((r) => r.lines.map((l) => l.status)), "line statuses");
      assert.deepEqual(view.rows.map((r) => r.lines.map((l) => clean(l.text))), exp.rows.map((r) => r.lines.map(cellText)), "line cells (status, amount, lead time, reason)");
      return { cells: view.rows.map((r) => r.lines.map((l) => clean(l.text))) };
    });
    await verify(`${prefix}-matched-totals`, () => {
      assert.deepEqual(view.rows.map((r) => [r.supplier, r.totalAttr, r.totalText]), exp.rows.map((r) => [r.supplier, r.matchedCents.toString(), money(r.matchedCents)]));
      return { totals: view.rows.map((r) => [r.supplier, r.totalText]) };
    });
    await verify(`${prefix}-scope`, () => {
      assert.deepEqual(view.rows.map((r) => [r.supplier, clean(r.head), r.fullScope, r.scope]), exp.rows.map((r) => [r.supplier, `${r.supplier} ${r.ref}`, r.full ? "yes" : "no", `${r.matchedCount} of ${model.items.length} lines`]));
      return { scope: view.rows.map((r) => [r.supplier, r.scope, r.fullScope]) };
    });
    await verify(`${prefix}-exclusions`, () => {
      assert.deepEqual(view.rows.map((r) => [r.supplier, clean(r.exclusions)]), exp.rows.map((r) => [r.supplier, r.exclusions.length ? r.exclusions.join("; ") : "None stated"]));
      return { exclusions: view.rows.map((r) => [r.supplier, r.exclusions]) };
    });
    await verify(`${prefix}-verdict`, () => { assert.equal(clean(view.verdict), exp.verdict); return { verdict: clean(view.verdict) }; });
    await verify(`${prefix}-warnings`, () => { assert.deepEqual(view.warnings.map(clean), exp.warnings); return { warnings: view.warnings.map(clean) }; });
    return { exp, view };
  };
  // the stored copy: as typed, then through the same reader, then against the screen
  const compareStored = async (prefix, reference, typedModel, view) => {
    const lib = await readStored(page);
    await verify(`${prefix}-stored`, () => {
      const stored = storedModel(lib, reference);
      assert.deepEqual(stored.items.map((i) => [i.desc, i.qty, i.unit, i.req]), typedModel.items.map((i) => [i.desc, i.qty, "ea", i.req]), "the RFQ keeps a frozen copy of each line as asked");
      assert.deepEqual(stored.suppliers, typedModel.suppliers);
      const want = typedAsStored(typedModel.offers, typedModel.items);
      assert.deepEqual(stored.offers.map((o) => ({ supplier: o.supplier, ref: o.ref, exclusions: o.exclusions, lines: o.lines })), want, "the stored offers are what was typed");
      return { offers: stored.offers.length };
    });
    await verify(`${prefix}-stored-totals`, () => {
      const exp = reader(storedModel(lib, reference));
      assert.deepEqual(view.rows.map((r) => [r.supplier, r.totalAttr]), exp.rows.map((r) => [r.supplier, r.matchedCents.toString()]), "matched totals from the stored rates, read by the reader, against the screen");
      assert.equal(clean(view.verdict), exp.verdict, "the lowest offer from the stored rates against the screen");
      return { fromStored: exp.rows.map((r) => [r.supplier, money(r.matchedCents)]), lowest: exp.lowest };
    });
  };
  const openWorksheet = async () => {
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    const books = page.locator('section[aria-label="Project price books"]'); await books.waitFor({ timeout: 60000 });
    await books.getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
    await page.locator('[aria-label="Requested items and product matching"]').waitFor({ timeout: 60000 });
  };
  const fits = (ref) => page.evaluate((r) => { const c = document.querySelector(`article[data-rfq='${r}']`); const p = c.parentElement.getBoundingClientRect(), b = c.getBoundingClientRect(); const wrap = c.querySelector(".price-table-wrap");
    return { page: document.documentElement.scrollWidth - window.innerWidth, card: Math.round(b.right - p.right), tableScrollsInsideItsWrapper: wrap ? wrap.scrollWidth > wrap.clientWidth : false }; }, ref);
  const scrollTable = async (card, toEnd) => card.locator(".price-table-wrap").evaluate((el, end) => { el.scrollLeft = end ? el.scrollWidth : 0; }, toEnd);

  try {
    ({ context, page } = await boot(browser, vp, baseUrl, errors));
    await openWorksheet();
    const section = page.locator('[aria-label="Requested items and product matching"]');
    for (const it of [POST, RAIL, LATCH]) await addItem(section, it);
    const rfqs = page.locator('section[aria-label="Requests for quotation"]');
    const prepare = rfqs.getByRole("button", { name: "Prepare RFQ" });
    await verify("w-empty-form-cannot-prepare", async () => { assert.equal(await prepare.isDisabled(), true, "Prepare RFQ is disabled with nothing typed"); });

    // ---- RFQ-001
    await typeText(rfqs.getByLabel("RFQ reference", { exact: true }), RFQ1.reference);
    await typeText(rfqs.getByLabel("RFQ currency", { exact: true }), RFQ1.currency);
    const date = rfqs.getByLabel("Reply by", { exact: true }); await date.scrollIntoViewIfNeeded(); await date.focus(); await date.pressSequentially(REPLY_BY, { delay: 5 });
    await verify("p0-reply-date-typed", async () => { assert.equal(await date.inputValue(), REPLY_BY_ISO); });
    await typeText(rfqs.getByLabel("RFQ prepared by", { exact: true }), "QA estimator");
    await typeText(rfqs.getByLabel("Suppliers to ask", { exact: true }), RFQ1.suppliers.join(NL));
    for (const it of RFQ1.items) await rfqs.getByLabel(`Ask for ${it.desc}`, { exact: true }).check();
    await prepare.click(); await page.waitForTimeout(800);
    const card1 = rfqs.locator("article[data-rfq='RFQ-001']");
    await card1.locator("summary", { hasText: "Request text to send" }).click();
    const text = await card1.locator("[data-rfq-text]").innerText();
    await verify("p0-request-text-lists-each-item-with-its-requirements", () => {
      const attrs = (it) => ["grade", "size", "finish"].filter((a) => it.req[a]).map((a) => `${a[0].toUpperCase()}${a.slice(1)} ${it.req[a]}`).join(", ");
      const wanted = RFQ1.items.map((it, i) => `${i + 1}. ${it.desc}: ${it.qty} ea. ${attrs(it)}.`);
      for (const line of wanted) assert.ok(text.includes(line), `request text lacks: ${line}`);
      assert.ok(text.includes(`Reply by ${REPLY_BY_ISO}.`) && text.includes("Prices in AUD, tax excluded") && /Prepared by QA estimator on \d{4}-\d{2}-\d{2}\./.test(text), "the request names who, when, the currency and the reply-by date");
      return { text: clean(text).replace(/\n/g, " / ") };
    });
    await showAt(card1.locator("[data-rfq-text]"), "center"); await page.evaluate(() => window.scrollTo(0, 0));
    await shot("01-rfq-request-text.png", "RFQ-001 prepared: the request text lists the three items with grade, size and finish");

    // duplicate reference in another case is refused, and nothing is stored for it
    await typeText(rfqs.getByLabel("RFQ reference", { exact: true }), "rfq-001");
    await rfqs.getByLabel("Ask for Fence post", { exact: true }).check();
    await typeText(rfqs.getByLabel("Suppliers to ask", { exact: true }), "Supplier Z");
    await prepare.click(); await page.waitForTimeout(800);
    const refusal = clean(await rfqs.locator(":scope > p[role='alert']").innerText().catch(() => ""));
    await verify("w-duplicate-reference-refused", async () => {
      assert.match(refusal, /own identity and reference/i, `a sentence refusing the duplicate reference: ${refusal}`);
      assert.equal(await rfqs.locator("article[data-rfq]").count(), 1, "still one RFQ card");
      assert.equal((await readStored(page)).procurement.rfqs.length, 1, "still one stored RFQ");
      return { refusal };
    });
    if (refusal) await showAt(rfqs.locator(":scope > p[role='alert']"), "center"); await shot("02-duplicate-reference-refused.png", "a second RFQ with the same reference in lower case is refused in a sentence; one RFQ is stored");
    await rfqs.getByLabel("Ask for Fence post", { exact: true }).uncheck();
    await typeText(rfqs.getByLabel("Suppliers to ask", { exact: true }), ""); await typeText(rfqs.getByLabel("RFQ reference", { exact: true }), "");

    const form1 = () => card1.locator('fieldset[aria-label^="Enter an offer"]');
    await verify("w-add-offer-disabled-until-a-supplier-is-chosen", async () => { assert.equal(await form1().getByRole("button", { name: "Add offer" }).isDisabled(), true); });
    for (const o of [OFFER_A, OFFER_B, OFFER_C, OFFER_D]) await enterOffer(card1, o, RFQ1.items);
    // phase 1: A and B full scope with the same exclusions, C not priced on the rail, D with a C350 post
    await verify("p1-replied-supplier-cannot-reply-again", async () => {
      const options = await form1().getByLabel("Offer from", { exact: true }).evaluate((el) => [...el.options].map((o) => o.value));
      assert.deepEqual(options, ["", "Supplier E"], "only the supplier who has not replied is offered");
      return { options };
    });
    const p1 = await compareScreen("p1", card1, model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D]));
    await verify("p1-scope-gap-offer-not-ranked", () => {
      const c = byName(p1.exp, "Supplier C"), view = p1.view.rows.find((r) => r.supplier === "Supplier C");
      assert.equal(c.full, false); assert.equal(view.fullScope, "no"); assert.equal(view.scope, "2 of 3 lines");
      assert.equal(view.lines[1].status, "not-quoted", "the rail line is a scope gap");
      assert.ok(!clean(p1.view.verdict).includes("Supplier C"), "the cheaper offer with a scope gap is not in the verdict");
      assert.ok(p1.view.warnings.map(clean).includes("Supplier C covers 2 of 3 lines as asked, so it is not compared on price."));
    });
    await verify("p1-unmatched-offer-not-ranked", () => {
      const view = p1.view.rows.find((r) => r.supplier === "Supplier D");
      assert.equal(view.lines[0].status, "differs"); assert.equal(view.fullScope, "no");
      assert.ok(!clean(p1.view.verdict).includes("Supplier D"), "the cheaper offer with an unmatched line is not in the verdict");
      assert.ok(p1.view.warnings.map(clean).includes("Supplier D covers 2 of 3 lines as asked, so it is not compared on price."));
      assert.equal(view.totalText, money(byName(p1.exp, "Supplier D").matchedCents), "the differing post is not in D's matched total");
    });
    await verify("p1-differing-line-reason", () => {
      const cell = clean(p1.view.rows.find((r) => r.supplier === "Supplier D").lines[0].text);
      assert.ok(cell.includes("Grade differs: requested C450, offered C350."), `the unmatched line names its reason: ${cell}`);
    });
    await verify("p1-fits-column", async () => { const f = await fits("RFQ-001"); assert.ok(f.page <= 0 && f.card <= 0, JSON.stringify(f)); return f; });
    await compareStored("p1", "RFQ-001", model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D]), p1.view);
    await showAt(card1.locator("table"), "start"); await scrollTable(card1, false);
    await shot("03-phase1-comparison-left.png", "offers A to D: statuses, amounts and the matched totals; B is lowest like for like; C and D are named, not ranked");
    const wide = (await fits("RFQ-001")).tableScrollsInsideItsWrapper;
    if (wide) { await scrollTable(card1, true); await shot("04-phase1-comparison-right.png", "the same table scrolled to its right end inside its own wrapper: matched totals and exclusions"); await scrollTable(card1, false); }
    await showAt(card1.locator("[data-rfq-verdict]"), "center"); await shot("05-phase1-verdict.png", "verdict and warnings under the table: B lowest like for like, C and D named as partial");

    // phase 2: E is full scope and cheapest, but states a second exclusion
    await enterOffer(card1, OFFER_E, RFQ1.items);
    const p2 = await compareScreen("p2", card1, model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D, OFFER_E]));
    await verify("p2-exclusion-difference-blocks-ranking", () => {
      assert.equal(clean(p2.view.verdict), "No offers can be compared on price yet.");
      assert.ok(p2.view.warnings.map(clean).includes("Full-scope offers state different exclusions, so they are not like for like. Price is compared only within one set of exclusions."));
      const e = p2.view.rows.find((r) => r.supplier === "Supplier E");
      assert.equal(e.fullScope, "yes"); assert.equal(clean(e.exclusions), "Installation; delivery");
      assert.ok(BigInt(e.totalAttr) < BigInt(p2.view.rows.find((r) => r.supplier === "Supplier B").totalAttr), "E is cheaper than B yet is not named lowest");
    });
    await compareStored("p2", "RFQ-001", model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D, OFFER_E]), p2.view);
    await showAt(card1.locator("table"), "start"); await scrollTable(card1, false);
    await shot("06-phase2-left.png", "offer E added: full scope and cheapest, with a second exclusion");
    if (wide) { await scrollTable(card1, true); await shot("07-phase2-right.png", "offer E's exclusions (Installation; delivery) beside the others' Delivery"); await scrollTable(card1, false); }
    await showAt(card1.locator("[data-rfq-verdict]"), "center"); await shot("08-phase2-verdict.png", "no offer is named lowest: the full-scope offers state different exclusions");

    // phase 3: E removed, the comparison returns
    await card1.getByRole("button", { name: "Remove offer from Supplier E" }).click();
    await card1.locator('tr[data-offer="Supplier E"]').waitFor({ state: "detached", timeout: 30000 }); await page.waitForTimeout(400);
    const p3 = await compareScreen("p3", card1, model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D]));
    await verify("p3-removed-supplier-can-reply-again", async () => {
      const options = await form1().getByLabel("Offer from", { exact: true }).evaluate((el) => [...el.options].map((o) => o.value));
      assert.deepEqual(options, ["", "Supplier E"]);
    });
    await compareStored("p3", "RFQ-001", model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D]), p3.view);
    await showAt(card1.locator("[data-rfq-verdict]"), "center"); await shot("09-phase3-after-remove.png", "offer E removed: B is lowest like for like again, as before E");

    // ---- RFQ-002: the largest quantity, rates one millionth apart, and an offer that prices nothing
    await addItem(section, RIVET);
    await typeText(rfqs.getByLabel("RFQ reference", { exact: true }), RFQ2.reference);
    await typeText(rfqs.getByLabel("Suppliers to ask", { exact: true }), RFQ2.suppliers.join(NL));
    await rfqs.getByLabel("Ask for Bulk rivet", { exact: true }).check();
    await prepare.click(); await page.waitForTimeout(800);
    const card2 = rfqs.locator("article[data-rfq='RFQ-002']"); await card2.waitFor({ timeout: 30000 });
    for (const o of [S1, S2, S3]) await enterOffer(card2, o, RFQ2.items);
    const h = await compareScreen("h", card2, model2([S1, S2, S3]));
    await verify("h-empty-offer-never-lowest", () => {
      const view = h.view.rows.find((r) => r.supplier === "Supplier S3");
      assert.equal(view.scope, "0 of 1 lines"); assert.equal(view.totalText, "0.00"); assert.equal(view.lines[0].status, "not-quoted");
      assert.ok(!clean(h.view.verdict).includes("Supplier S3"), "an offer that prices nothing is never named lowest");
    });
    await verify("h-exact-beyond-number-precision", () => {
      const s2 = h.view.rows.find((r) => r.supplier === "Supplier S2"), exact = centsOf("999999999.999998", RIVET.qty);
      assert.equal(s2.totalAttr, exact.toString(), "S2's total to the cent");
      assert.notEqual(floatCents("999999999.999998", RIVET.qty).toString(), exact.toString(), "the fixture is one a float cannot hold");
      return { s2: s2.totalText, exactCents: exact.toString() };
    });
    await verify("h-fits-column", async () => { const f = await fits("RFQ-002"); assert.ok(f.page <= 0 && f.card <= 0, JSON.stringify(f)); return f; });
    await compareStored("h", "RFQ-002", model2([S1, S2, S3]), h.view);
    await showAt(card2.locator("table"), "start"); await shot("10-rfq002-huge-amounts.png", "RFQ-002: totals near 10^19 currency units shown to the cent; S2 lowest; S3 prices nothing and is not ranked");
    await showAt(card2.locator("[data-rfq-verdict]"), "center"); await shot("11-rfq002-verdict.png", "RFQ-002 verdict and warnings");

    // ---- reload: both comparisons come back whole
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
    await openWorksheet();
    const r1 = await compareScreen("r", page.locator("article[data-rfq='RFQ-001']"), model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D]));
    await compareStored("r", "RFQ-001", model1([OFFER_A, OFFER_B, OFFER_C, OFFER_D]), r1.view);
    const r2 = await compareScreen("rh", page.locator("article[data-rfq='RFQ-002']"), model2([S1, S2, S3]));
    await compareStored("rh", "RFQ-002", model2([S1, S2, S3]), r2.view);
    await verify("r-same-verdicts-as-before-the-reload", () => { assert.equal(clean(r1.view.verdict), clean(p3.view.verdict)); assert.equal(clean(r2.view.verdict), clean(h.view.verdict)); });
    await showAt(page.locator("article[data-rfq='RFQ-001'] table"), "start"); await scrollTable(page.locator("article[data-rfq='RFQ-001']"), false);
    await shot("12-after-reload-rfq001.png", "after a reload: RFQ-001 offers A to D as before");
    await showAt(page.locator("article[data-rfq='RFQ-001'] [data-rfq-verdict]"), "center"); await shot("13-after-reload-rfq001-verdict.png", "after a reload: the same verdict and warnings");
    await showAt(page.locator("article[data-rfq='RFQ-002'] table"), "start"); await shot("14-after-reload-rfq002.png", "after a reload: RFQ-002 totals the same to the cent");

    await verify("z-no-browser-errors", () => { const real = errors.filter((e) => !/pricing-research|Failed to load resource/.test(e)); assert.deepEqual(real, [], "browser errors"); });
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  } catch (error) {
    run.failure = clean(String(error?.stack ?? error)).split(NL).slice(0, 8).join(" / ");
    if (page) await shot("99-state-at-the-failure.png", "the page where the run stopped").catch(() => {});
  } finally { await context?.close().catch(() => {}); }
}

let restored = [], setupFailure = null, browser = null;
try {
  if (evidence.source.changes !== "") throw new Error(`the source is not clean before the run: ${evidence.source.changes}`);
  if (redVariant) { applyBreak(redVariant); await new Promise((r) => setTimeout(r, 2500)); evidence.break.diffWhileBroken = git(["diff", "--", "src"]); }
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) await runOne(vp, browser);
} catch (error) { setupFailure = error; }
finally { await browser?.close().catch(() => {}); restored = restoreAll(); await new Promise((r) => setTimeout(r, 1500)); }
evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = gitChanges(); evidence.source.srcDiffAfterRun = git(["diff", "--stat", "--", "src"]);
if (redVariant) evidence.break.restored = restored;
const failedIds = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);
const listed = (spec, id) => spec.includes(id);
let ok;
if (setupFailure) { evidence.result = "FAIL"; evidence.failure = clean(String(setupFailure.stack ?? setupFailure)).split(NL).slice(0, 6).join(" / "); ok = false; }
else if (!redVariant) {
  ok = evidence.runs.length === viewports.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && r.checks.length >= 60) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "" && evidence.source.srcDiffAfterRun === "";
  evidence.result = ok ? "PASS" : "FAIL";
} else {
  const { mustFail, mayFail } = BREAKS[redVariant];
  evidence.break.perRun = evidence.runs.map((r) => ({ name: r.name, failedChecks: failedIds(r), passedChecks: r.checks.filter((c) => c.pass).length, totalChecks: r.checks.length, threw: r.failure,
    missingExpectedFailures: mustFail.filter((id) => !failedIds(r).includes(id)), unexpectedFailures: failedIds(r).filter((id) => !listed(mustFail, id) && !listed(mayFail, id)) }));
  ok = evidence.runs.length === viewports.length && evidence.break.perRun.every((p) => !p.threw && p.missingExpectedFailures.length === 0 && p.unexpectedFailures.length === 0)
    && restored.length > 0 && restored.every((x) => x.identical) && evidence.source.changesAfterRun === "" && evidence.source.srcDiffAfterRun === "";
  evidence.result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}${NL}`);
console.log(`${evidence.result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length} passed${failedIds(r).length ? `, failed: ${failedIds(r).join(" ")}` : ""}${r.failure ? `, THREW: ${r.failure.slice(0, 300)}` : ""}`).join("; ")}; browser errors ${evidence.browserErrors.length}; source clean after: ${evidence.source.changesAfterRun === "" && evidence.source.srcDiffAfterRun === ""}${evidence.failure ? ` ${evidence.failure}` : ""}${redVariant ? ` | per run: ${JSON.stringify(evidence.break?.perRun?.map((p) => ({ n: p.name, missing: p.missingExpectedFailures, unexpected: p.unexpectedFailures })))}` : ""}`);
process.exit(ok ? 0 : 1);
