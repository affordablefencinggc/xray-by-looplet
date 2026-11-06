import test from "node:test";
import assert from "node:assert/strict";
import { FORMULA_FUNCTIONS, FORMULA_MAX_LENGTH, FormulaError, evaluateFormula, formulaNames, parseFormula, workOutFormulas } from "./parameterFormulas.ts";

// C-11: the formula language of a parameter. Numbers, parameter names (any case), + - * / and brackets, and min, max, abs, ceil, floor and round (the last three with an optional step). Read by a small parser, never `eval`.
const values: Record<string, number> = { width: 4000, depth: 3000, gap: 800, wall_1: 110, a2: 7, b: 1_000_000 };
const valueOf = (name: string) => values[name.toLowerCase()];
const run = (text: string, owner?: string) => evaluateFormula(text, valueOf, owner);
/** The sentence an error carries, tested as the message (an anchored pattern then means what it says). */
const sentence = (make: () => unknown, pattern: RegExp, why?: string) => assert.throws(make, (e: unknown) => e instanceof FormulaError && pattern.test(e.message), why ?? String(pattern));
const refused = (text: string, pattern: RegExp, owner?: string) => assert.throws(() => run(text, owner), (e: unknown) => e instanceof FormulaError && pattern.test(e.message), text);

test("numbers, brackets and the four operators follow the usual order, and a minus sign can stand in front", () => {
  assert.equal(run("2 + 3 * 4"), 14);
  assert.equal(run("(2 + 3) * 4"), 20);
  assert.equal(run("10 / 4"), 2.5);
  assert.equal(run("10 - 4 - 3"), 3, "left to right");
  assert.equal(run("100 / 5 / 4"), 5, "left to right");
  assert.equal(run("-3 + 5"), 2);
  assert.equal(run("2 * -3"), -6);
  assert.equal(run("- -4"), 4);
  assert.equal(run("+7"), 7);
  assert.equal(run(".5 * 8"), 4);
  assert.equal(run("2.5*4"), 10, "no spaces needed");
  assert.equal(run("((((1 + 1))))"), 2);
});

test("a parameter name is read in any case, may hold digits and underscores, and takes its value from the design", () => {
  assert.equal(run("Width * 0.75"), 3000);
  assert.equal(run("WIDTH - depth"), 1000);
  assert.equal(run("Wall_1 * 2 + a2"), 227);
  assert.equal(run("(Width - 2 * Wall_1) / 3"), 1260);
  assert.deepEqual(formulaNames("Width * 0.75 + width - Gap"), ["Width", "Gap"], "each once, as first spelt, case ignored");
  assert.deepEqual(formulaNames("min(a2, Depth) + abs(-Gap)"), ["a2", "Depth", "Gap"], "a function name is not a parameter");
  assert.deepEqual(formulaNames("2 + 3"), []);
});

test("min, max and abs take their numbers; ceil, floor and round take one, or a number and a step (a multiple to round to)", () => {
  assert.equal(run("min(Width, Depth)"), 3000);
  assert.equal(run("max(Width, Depth, 5000, 100)"), 5000);
  assert.equal(run("abs(Depth - Width)"), 1000);
  assert.equal(run("ceil(2.1)"), 3);
  assert.equal(run("floor(2.9)"), 2);
  assert.equal(run("floor(-2.5)"), -3);
  assert.equal(run("round(2.5)"), 3);
  assert.equal(run("ceil(Width, 600)"), 4200, "rounded up to a multiple of 600");
  assert.equal(run("ceil(4200, 600)"), 4200, "a multiple stays");
  assert.equal(run("ceil(0.1 * 3, 0.1)"), 3 * 0.1, "floating point noise (0.1 * 3 is a hair over 0.3) does not push a multiple up a step");
  assert.equal(run("ceil(5000 * 0.07, 50)"), 350, "5000 * 0.07 is 350.00000000000006 in floating point: still 350, not 400");
  assert.equal(run("ceil(6000 * 1.1, 600)"), 6600, "a 10 percent allowance on 6000 rounded up to a 600 module is 11 modules (6600.000000000001 in floating point), not 12");
  assert.equal(run("floor(Width - 1, 600)"), 3600);
  assert.equal(run("floor(4200, 600)"), 4200);
  assert.equal(run("floor(0.3, 0.1)"), 3 * 0.1, "and 0.3 / 0.1 is a hair under 3, which does not drop a multiple down a step");
  assert.equal(run("round(Width, 600)"), 4200);
  assert.equal(run("round(3800, 600)"), 3600);
  assert.equal(run("CEIL(Width, 600) + Max(1, 2)"), 4202, "function names in any case");
  assert.equal(run("ceil(Width / ceil(Width / 1200), 50)"), 1000, "functions inside functions: 4000 in 4 bays of at most 1200, 1000 each, already a multiple of 50");
  assert.equal(run("ceil(4100 / ceil(4100 / 1200), 50)"), 1050, "4100 in 4 bays of at most 1200 is 1025 each, rounded up to a multiple of 50");
});

test("a formula that is empty, too long, nested too deeply or has too many parts is refused with a sentence", () => {
  sentence(() => run("   "), /^The formula is empty\.$/);
  assert.throws(() => run("", undefined), FormulaError);
  sentence(() => run("  ", "Depth"), /^The formula of Depth is empty\.$/);
  refused("1+".repeat(FORMULA_MAX_LENGTH), /is too long: at most 200 characters\./);
  refused(Array.from({ length: 70 }, () => "1").join("+"), /is too long: at most 120 numbers, names and signs\./);
  refused("(".repeat(30) + "1" + ")".repeat(30), /is nested too deeply: at most 24 brackets deep\./);
  assert.equal(run("(".repeat(20) + "1" + ")".repeat(20)), 1, "twenty deep is fine");
});

test("text that is not a formula is refused in a sentence that says what is wrong and, when it is given, whose it is", () => {
  refused("Width # 2", /^The formula "Width # 2" has a character it cannot read: "#" \(character 7\)\.$/);
  refused("Width *", /^The formula "Width \*" ends too soon: it needs a number, a parameter or a bracket after "\*"\.$/);
  refused("*", /has "\*" where a number, a parameter or a bracket belongs\.$/);
  refused("(Width + 2", /is missing a closing bracket\.$/);
  refused("Width + 2)", /has a closing bracket with no opening one\.$/);
  refused("2 3", /has "3" where an operator or the end belongs\.$/);
  refused("(2 3)", /has "3" where a closing bracket belongs\.$/);
  refused("max(1 2)", /has "2" where a comma or a closing bracket belongs\.$/);
  refused("max(1,", /ends too soon/);
  refused("1.5e3", /has "e3" where an operator or the end belongs\.$/, undefined);
  refused("sqrt(4)", new RegExp(`uses sqrt, which is not a function here \\(${FORMULA_FUNCTIONS.join(", ")}\\)\\.$`));
  refused("ceil(1, 2, 3)", /gives ceil 3 numbers; it takes 1 to 2\.$/);
  refused("abs()", /gives abs 0 numbers; it takes 1\.$/);
  refused("abs(1, 2)", /gives abs 2 numbers; it takes 1\.$/);
  refused("Width # 2", /^The formula of Depth, "Width # 2", has a character/, "Depth");
  refused("Widht * 2", /^The formula of Depth, "Widht \* 2", uses Widht, which is not a parameter\.$/, "Depth");
  refused("Widht * 2", /^The formula "Widht \* 2" uses Widht, which is not a parameter\.$/);
  refused("Width / (Depth - Depth)", /divides by zero\.$/);
  refused(Array.from({ length: 60 }, () => "b").join("*"), /does not give a number\.$/);
  refused("ceil(4000, 0)", /gives ceil a step of 0: a step is above zero\.$/);
  refused("floor(4000, -5)", /gives floor a step of -5/);
  assert.throws(() => parseFormula("2 +"), FormulaError);
  assert.ok(parseFormula("2 + 3"), "a formula that is fine parses");
});

test("the values of the formulas are worked out in dependency order, whatever order the parameters are in, and plain parameters are left alone", () => {
  const limits = { min: 1, max: 1_000_000 };
  const params = [{ name: "Total", value: 1, formula: "Half + Width" }, { name: "Half", value: 1, formula: "width / 2" }, { name: "Width", value: 4000 }, { name: "Gap", value: 800 }];
  const worked = workOutFormulas(params, limits);
  assert.deepEqual([...worked.entries()].sort(), [["half", 2000], ["total", 6000]]);
  assert.deepEqual([...workOutFormulas([...params].reverse(), limits).entries()].sort(), [["half", 2000], ["total", 6000]], "the same in the reverse order");
  assert.equal(workOutFormulas([{ name: "A", value: 5 }], limits).size, 0, "nothing to work out");
  assert.equal(params[0]!.value, 1, "the parameters given are not changed");
});

test("a circle of formulas, a formula that uses itself, a name that is not a parameter and a value outside 1 to 1,000,000 mm are refused naming the parameters", () => {
  const limits = { min: 1, max: 1_000_000 };
  sentence(() => workOutFormulas([{ name: "A", value: 1, formula: "B + 1" }, { name: "B", value: 1, formula: "A * 2" }], limits), /^A and B work each other out in a circle \(A = B \+ 1; B = A \* 2\)\.$/);
  sentence(() => workOutFormulas([{ name: "A", value: 1, formula: "C" }, { name: "B", value: 1, formula: "A" }, { name: "C", value: 1, formula: "B" }], limits), /^A, C and B work each other out in a circle|^A, B and C work each other out in a circle|^B, A and C|^C, B and A|^B, C and A|^C, A and B/);
  sentence(() => workOutFormulas([{ name: "A", value: 1, formula: "A + 1" }], limits), /^A uses itself: A = A \+ 1\.$/);
  sentence(() => workOutFormulas([{ name: "Depth", value: 1, formula: "Widht * 2" }, { name: "Width", value: 4000 }], limits), /^The formula of Depth, "Widht \* 2", uses Widht, which is not a parameter\.$/);
  sentence(() => workOutFormulas([{ name: "Depth", value: 1, formula: "Width - 5000" }, { name: "Width", value: 4000 }], limits), /^The formula of Depth, "Width - 5000", gives -1000 mm: a parameter is from 1 to 1,000,000 mm\.$/);
  sentence(() => workOutFormulas([{ name: "Depth", value: 1, formula: "Width * 1000" }, { name: "Width", value: 4000 }], limits), /gives 4000000 mm: a parameter is from 1 to 1,000,000 mm\./);
  sentence(() => workOutFormulas([{ name: "Depth", value: 1, formula: "Width / 3 - Width / 3 + 0.4" }, { name: "Width", value: 4000 }], limits), /gives 0\.4 mm/, "a value of a fraction of a millimetre is below the smallest parameter");
  assert.equal(workOutFormulas([{ name: "Depth", value: 1, formula: "Width / 3" }, { name: "Width", value: 4000 }], limits).get("depth"), 4000 / 3, "no rounding of what a formula gives");
});
