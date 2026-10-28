import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkMoney, checkPercent, checkWeeks, collectProblems } from "./formChecks.ts";
import { costEventSchema, preliminarySchema } from "./pricing/priceBooks.ts";

const uuid = "11111111-1111-4111-8111-111111111111", at = "2026-10-27T00:00:00.000Z";
const prelim = (extra: Record<string, unknown>) => preliminarySchema.safeParse({ id: uuid, label: "Site shed", kind: "fixed", currency: "AUD", taxBasis: "inclusive", taxPercent: null, source: "Quote 1", notInMeasuredRates: true, addedAt: at, ...extra }).success;
const costBase = { id: uuid, quoteId: uuid, quoteSha256: "a".repeat(64), currency: "AUD", at, source: "Invoice 1", label: "Posts" };
const variation = (amount: string) => costEventSchema.safeParse({ ...costBase, type: "variation-proposed", amount, reason: "Client" }).success;
const cost = (amount: string) => costEventSchema.safeParse({ ...costBase, type: "cost-recorded", amount, incurredOn: "2026-10-27" }).success;

const CORPUS = ["0", "5", "5.5", "5.", "0.5", ".5", "05", "007", "1,200", "1,200.50", "$5", "5 m", "5m", "abc", "-5", "-0", "-.5", "0.00", "00.50", "1234567890123", "123456789012", "123456789012.99", "12.345", "12.34", "", "  7 ", "1e3", "0x10", "1.2.3", "five", "NaN", "Infinity", "5%", "999", "1000", "999.99", "999.999", "12 000"];

describe("checkMoney agrees with the schema's own amount rules (so a refusal here is a refusal there, and nothing valid is blocked)", () => {
  for (const text of CORPUS) {
    it(`unsigned ${JSON.stringify(text)}`, () => {
      const accepted = prelim({ amount: text.trim() });
      assert.equal(checkMoney("Amount", text) === null, accepted, `checkMoney ${checkMoney("Amount", text)} vs schema ${accepted}`);
      assert.equal(checkMoney("Amount", text) === null, cost(text.trim()), "the cost amount rule is the same one");
    });
    it(`signed ${JSON.stringify(text)}`, () => {
      const accepted = variation(text.trim());
      assert.equal(checkMoney("Amount", text, { signed: true }) === null, accepted, `checkMoney ${checkMoney("Amount", text, { signed: true })} vs schema ${accepted}`);
    });
  }
});

describe("checkWeeks agrees with the schema's weeks rule", () => {
  for (const text of CORPUS) it(`weeks ${JSON.stringify(text)}`, () => {
    const accepted = prelim({ kind: "time-related", weeklyRate: "100", weeks: text.trim() });
    assert.equal(checkWeeks("Weeks", text) === null, accepted, `checkWeeks ${checkWeeks("Weeks", text)} vs schema ${accepted}`);
  });
});

describe("checkPercent never lets through a value the schema would refuse", () => {
  for (const text of ["0", "10", "10.5", "100", "100.5", "101", "-1", "abc", "", "5%", ".5", "5.", "1e1", "0x10", "Infinity"]) it(`percent ${JSON.stringify(text)}`, () => {
    if (checkPercent("Tax %", text) !== null) return;
    assert.equal(prelim({ taxBasis: "exclusive", taxPercent: Number(text.trim()), amount: "10" }), true, text);
  });
});

describe("the sentences name the field and what was typed, and say what to type instead", () => {
  it("a word", () => assert.equal(checkMoney("Amount", "twelve"), 'Amount "twelve" is not a number. Type digits only, for example 450.00.'));
  it("a currency sign or a thousands comma", () => {
    assert.equal(checkMoney("Amount", "$1,200.50"), 'Amount "$1,200.50" has a currency sign or a comma. Type digits and a point only, for example 450.00.');
    assert.match(checkMoney("Amount", "1,200") ?? "", /currency sign or a comma/);
  });
  it("letters after the digits", () => assert.equal(checkMoney("Weekly rate", "450 pw"), 'Weekly rate "450 pw" includes letters or a symbol. Type only the number, for example 450.00.'));
  it("too many decimals", () => assert.equal(checkMoney("Amount", "12.345"), 'Amount "12.345" has more than two decimal places. Amounts are in dollars and cents, for example 450.25.'));
  it("negative where only zero or more is allowed", () => assert.equal(checkMoney("Cost amount", "-50"), 'Cost amount "-50" is below zero. Type an amount of zero or more, for example 450.00.'));
  it("a negative variation is a credit and is fine", () => assert.equal(checkMoney("Variation amount", "-50", { signed: true }), null));
  it("a zero variation says why it is refused, not that the text is wrong", () => {
    assert.match(checkMoney("Variation amount", "0.00", { signed: true }) ?? "", /^Variation amount "0.00" is zero\. A variation changes the price/);
  });
  it("an empty box", () => assert.equal(checkMoney("Amount", "  "), "Amount is empty. Type an amount, for example 450.00."));
  it("a leading point, a trailing point and a leading zero are each explained", () => {
    assert.match(checkMoney("Amount", ".5") ?? "", /has no digit before the point\. Type it as 0\.5/);
    assert.match(checkMoney("Amount", "5.") ?? "", /ends with a point/);
    assert.match(checkMoney("Amount", "05") ?? "", /starts with a zero/);
  });
  it("more than twelve digits", () => assert.match(checkMoney("Amount", "1234567890123") ?? "", /has more than 12 digits before the point/));
  it("weeks: over 999 and over two decimals", () => {
    assert.match(checkWeeks("Weeks", "1000") ?? "", /is more than 999 weeks/);
    assert.match(checkWeeks("Weeks", "2.555") ?? "", /has more than two decimal places\. Type weeks to two places at most/);
  });
  it("percent: sign, range, word", () => {
    assert.equal(checkPercent("Tax %", "10%"), 'Tax % "10%" includes the percent sign. Type only the number, for example 10.');
    assert.equal(checkPercent("Tax %", "101"), 'Tax % "101" is above 100. Type a percentage from 0 to 100, for example 10.');
    assert.equal(checkPercent("Tax %", "-1"), 'Tax % "-1" is below zero. Type a percentage from 0 to 100, for example 10.');
    assert.equal(checkPercent("Tax %", "abc"), 'Tax % "abc" is not a number. Type digits only, for example 10.');
    assert.equal(checkPercent("Tax %", "10"), null);
  });
  it("never prints a raw schema message", () => {
    for (const text of CORPUS) for (const message of [checkMoney("Amount", text), checkMoney("Amount", text, { signed: true }), checkWeeks("Weeks", text), checkPercent("Tax %", text)])
      if (message) assert.doesNotMatch(message.replace(/"[^"]*"/g, ""), /expected|received|NaN|Invalid (input|string)|pattern|\/\^/, message);
  });
  it("a very long entry is cut in the message", () => assert.ok((checkMoney("Amount", "x".repeat(300)) ?? "").length < 150));
  it("collectProblems keeps the order and drops the fields that are fine", () => {
    assert.deepEqual(collectProblems([null, "a", null, "b"]), ["a", "b"]);
    assert.deepEqual(collectProblems([null, null]), []);
  });
});

import { checkReferenceRows } from "./formChecks.ts";
describe("checkReferenceRows names each line and box that blocks Save price sheet", () => {
  const row = (description: string, unit: string, rate: string) => ({ description, unit, rate });
  it("returns nothing for lines that can be saved", () => assert.deepEqual(checkReferenceRows([row("Treated pine post", "each", "12.5"), row("Rail", "m", "0")]), []));
  it("returns nothing for no lines", () => assert.deepEqual(checkReferenceRows([]), []));
  it("names the line, its description and the empty box", () => {
    assert.deepEqual(checkReferenceRows([row("Treated pine post", "each", "12.5"), row("Gate", "each", "")]), [{ row: 1, field: "rate", message: "Line 2 (Gate): the rate is empty. Type the price for one unit, for example 12.50." }]);
    assert.deepEqual(checkReferenceRows([row("", "m", "3")]), [{ row: 0, field: "description", message: "Line 1: the description is empty. Type what it is, for example Treated pine post." }]);
    assert.deepEqual(checkReferenceRows([row("Rail", "  ", "3")]), [{ row: 0, field: "unit", message: "Line 1 (Rail): the unit is empty. Type how it is sold, for example m, m2 or each." }]);
  });
  it("says a negative rate is below zero and a non-number is not a number", () => {
    assert.deepEqual(checkReferenceRows([row("Rail", "m", "-5")]), [{ row: 0, field: "rate", message: 'Line 1 (Rail): the rate "-5" is below zero. Type 0 or more.' }]);
    assert.match(checkReferenceRows([row("Rail", "m", "abc")])[0].message, /the rate "abc" is not a number/);
    assert.match(checkReferenceRows([row("Rail", "m", "Infinity")])[0].message, /is not a number/);
  });
  it("reports every bad box on every bad line, in line order", () => {
    const found = checkReferenceRows([row("", "", ""), row("Rail", "m", "-1"), row("Gate", "each", "")]);
    assert.deepEqual(found.map((p) => `${p.row}:${p.field}`), ["0:description", "0:unit", "0:rate", "1:rate", "2:rate"]);
  });
  it("cuts a very long description in the message", () => assert.ok(checkReferenceRows([row("x".repeat(200), "m", "")])[0].message.length < 120));
});
