import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { acceptedMatchPricingAvailable, previewAcceptedMatchPrice } from "../../../src/studio/procurement/acceptedMatchPricing.ts";
import { matchPricingFixture, matchPricingIds } from "./fixture.mjs";

const mode = process.argv[2];
assert.ok(["physical", "proposed", "old-host"].includes(mode));
const root = fileURLToPath(new URL("../../../", import.meta.url));
const previous = "7e47cdbf7ecd5d41651e1f25fc2f492f129b9199";
const host = "src/studio/pricing/PurchaseOrderSection.tsx";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

// Only transpile JSX for Node. In old-host mode replay the previous worksheet host.
registerHooks({
  load(url, context, nextLoad) {
    if (!url.startsWith("file:") || !url.endsWith(".tsx")) return nextLoad(url, context);
    const source = mode === "old-host" && url.endsWith("/" + host) ? git("show", previous + ":" + host) : readFileSync(new URL(url), "utf8");
    const compiled = ts.transpileModule(source, { fileName: fileURLToPath(url), compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
    } });
    return { format: "module", source: compiled.outputText, shortCircuit: true };
  },
});
const { PurchaseOrderSection } = await import("../../../src/studio/pricing/PurchaseOrderSection.tsx");
const { AcceptedMatchPriceReview } = await import("../../../src/studio/procurement/AcceptedMatchPriceSection.tsx");
const fixture = matchPricingFixture("fixture-p04-worksheet-ui");
let saves = 0;
const onSave = async () => { saves++; return true; };
const render = (library, disabled = false) => renderToStaticMarkup(createElement(PurchaseOrderSection, { library, disabled, onSave }));
const section = render(fixture);
console.log(JSON.stringify({ mode, commit: git("rev-parse", "HEAD"), sourceTree: git("rev-parse", "HEAD:src"), node: process.version,
  storageSupportsLink: acceptedMatchPricingAvailable(), hostShowsAction: section.includes('aria-label="Price an accepted match"') }));
if (mode === "physical") {
  assert.equal(acceptedMatchPricingAvailable(), false);
  assert.equal(section, "");
  assert.throws(() => matchPricingFixture(fixture.jobId, { pricedEast: true }), /cannot save an accepted product match/i);
  console.log("PASS original strict schema omits the action and refuses creating a linked priced line");
} else {
  assert.equal(acceptedMatchPricingAvailable(), true);
  assert.ok(section.includes('aria-label="Price an accepted match"'), "The ordinary worksheet host should render the explicit accepted-match action without an RFQ");
  assert.ok(section.includes(`value="${matchPricingIds.eastMatch}"`));
  assert.ok(section.includes(`value="${matchPricingIds.westMatch}"`));
  assert.match(section, /East bracket/);
  assert.match(section, /West bracket/);
  assert.doesNotMatch(section, /Add matched priced line/);
  assert.match(render(fixture, true), /<select[^>]*disabled/);
  console.log("PASS two distinct accepted match choices share the same source, start unselected and inherit the worksheet lock");

  const west = previewAcceptedMatchPrice(fixture, matchPricingIds.westMatch);
  const review = (disabled) => renderToStaticMarkup(createElement(AcceptedMatchPriceReview, { preview: west, disabled, onAdd: () => {} }));
  const content = review(false);
  assert.ok(content.includes(`data-accepted-match-preview="${matchPricingIds.westMatch}"`));
  for (const text of ["West bracket", "Grade", "Size", "Finish", "Unit", "40 mm", "zinc", "BR-A", "fixture-brackets.csv", "revision 1", "row 2", "Fixture estimator", "2026-12-04", "AUD 36.00", "Tax basis exclusive", "Add matched priced line"]) {
    assert.ok(content.includes(text), `Missing review information: ${text}`);
  }
  assert.match(review(true), /<button[^>]*disabled[^>]*>Add matched priced line/);
  console.log("PASS real West preview identifies source, accepted requirement, checker, date and AUD 36.00, and disables its add button when locked");

  const reopened = matchPricingFixture(fixture.jobId, { pricedEast: true });
  const receipt = render(reopened);
  assert.ok(receipt.includes(`data-priced-match-id="${matchPricingIds.eastMatch}"`));
  assert.ok(receipt.includes(`data-priced-request-id="${matchPricingIds.eastItem}"`));
  assert.ok(receipt.includes(`data-priced-line-id="${matchPricingIds.eastLine}"`));
  assert.ok(receipt.includes(`value="${matchPricingIds.westMatch}"`));
  assert.ok(!receipt.includes(`value="${matchPricingIds.eastMatch}"`));
  for (const text of ["East bracket", "3 ea", "AUD 36.00", "revision 1, row 2", "Fixture estimator"]) assert.ok(receipt.includes(text));
  console.log("PASS a prepriced and reopened project shows the correct East receipt with West still available");
}
assert.equal(saves, 0);
console.log("PASS all render checks were read-only");
