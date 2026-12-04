import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { addPricedLine, appendPriceBookRevision, emptyPriceBookLibrary, priceConditionsText, resolvePricedLine } from "../../../src/studio/pricing/priceBooks.ts";
import { addTypedPricedLine, buildTypedRateImport, isTypedRateSupplier } from "../../../src/studio/pricing/typedRate.ts";
import { patchTypedConditionDisplay, worksheetDisplayPath } from "./worksheet-preview.mjs";

// Render exactly the priced-line JSX that owns data-price-conditions. It uses the
// real resolved rate and text formatter. The rest of the Estimate shell is outside this check.
async function renderConditionsArm(source) {
  const tree = ts.createSourceFile("PriceBookPanel.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const arms = [];
  function visit(node) {
    if (ts.isJsxExpression(node) && node.expression && ts.isBinaryExpression(node.expression)) {
      const expr = node.expression;
      if (expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && ts.isJsxElement(expr.right)) {
        const attrs = expr.right.openingElement.attributes.properties;
        if (attrs.some(attr => ts.isJsxAttribute(attr) && attr.name.getText(tree) === "data-price-conditions") && expr.getText(tree).includes("resolved.row.conditions")) {
          arms.push(expr.getText(tree));
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.equal(arms.length, 1, "Expected one exact priced worksheet conditions arm");
  const body = ts.transpileModule("export default function(React,resolved,priceConditionsText,isTypedRateSupplier){return (" + arms[0] + ")}", {
    fileName: "worksheet-rehearsal.tsx", compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const { default: element } = await import("data:text/javascript," + encodeURIComponent(body));
  return resolved => renderToStaticMarkup(element(React, resolved, priceConditionsText, isTypedRateSupplier));
}
const raw = readFileSync(new URL("../../../" + worksheetDisplayPath, import.meta.url), "utf8");
const stock = await renderConditionsArm(raw);
const proposed = await renderConditionsArm(patchTypedConditionDisplay(raw));
const date = { today: "2026-12-04", now: "2026-12-04T01:00:00.000Z" };
const base = { description: "Fixture cartons", unit: "ea", rate: "12.50", quantity: "3", taxBasis: "exclusive" };
const conditions = { pack: "Carton of 6", delivery: "Collect by appointment" };

async function line(typed, terms) {
  const input = { ...base, conditions: terms };
  let library = emptyPriceBookLibrary("fixture-worksheet-terms");
  if (typed) library = (await addTypedPricedLine(library, input, date)).library;
  else {
    const data = await buildTypedRateImport(input, date);
    const supplied = { ...data, metadata: { ...data.metadata, supplier: "Fixture catalogue", sourceReference: "Fixture supplied sheet" } };
    library = appendPriceBookRevision(library, supplied, "Supplier catalogue", null, undefined, date.now);
    library = addPricedLine(library, library.books[0].id, 1, 2, "3");
  }
  return resolvePricedLine(library, library.worksheet[0]);
}
for (const [label, typed, terms, before, after] of [
  ["typed stated", true, conditions, false, true], ["typed blank", true, undefined, false, false],
  ["imported stated", false, conditions, true, true], ["imported blank", false, undefined, true, true],
]) {
  const rate = await line(typed, terms);
  const current = stock(rate), next = proposed(rate);
  assert.equal(Boolean(current), before);
  assert.equal(Boolean(next), after);
  if (after) {
    assert.match(next, /Stock: not stated/);
    assert.ok(next.includes(terms ? "Pack: Carton of 6" : "Pack: not stated"));
    assert.ok(next.includes(terms ? "Delivery: Collect by appointment" : "Delivery: not stated"));
  }
  if (before === after) assert.equal(current, next);
  console.log(JSON.stringify({ case: label, stockCard: Boolean(current), proposedCard: Boolean(next), proposedMarkup: next }));
}
