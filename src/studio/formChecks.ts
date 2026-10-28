/**
 * Plain-words checks for the figures a person types into the estimate forms (preliminaries, variations, costs). Each one answers the same
 * question the library's own schema asks, in the same terms, but names the field and what was typed and says what to type instead, so a
 * refusal never reaches the screen as a raw schema message such as "Invalid input: expected number, received NaN".
 * The schema stays the authority: these only run first, and when one returns null the library still gets the final say.
 * The shapes are copied from src/studio/pricing/priceBooks.ts (prelimMoney, variationMoney, costMoney, prelimWeeks, and the 0 to 100 tax
 * percent) and formChecks.test.ts pins the boundaries, including that every shape accepted here is one the schema accepts.
 */

const shown = (text: string) => `"${text.length > 24 ? text.slice(0, 24) + "..." : text}"`;

/** A number the way a person types it: optional minus, digits, at most one point. Anything else is explained by whyNotANumber. */
const NUMBER_SHAPE = /^-?(\d+\.?\d*|\.\d+)$/;

/** Why a string that is not a plain number cannot be used, in the words a builder would use. */
function whyNotANumber(name: string, typed: string, example: string): string {
  if (/[$£€]/.test(typed) || /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(typed))
    return `${name} ${shown(typed)} has a currency sign or a comma. Type digits and a point only, for example ${example}.`;
  if (/^[-+]?(\d+\.?\d*|\.\d+)\s*[a-zA-Z%]+$/.test(typed)) return `${name} ${shown(typed)} includes letters or a symbol. Type only the number, for example ${example}.`;
  return `${name} ${shown(typed)} is not a number. Type digits only, for example ${example}.`;
}

/** What is wrong with a number-shaped text that does not fit a digits-before-the-point and digits-after-the-point rule, or null if it fits. */
function whyShapeFails(name: string, typed: string, maxWhole: number, maxDecimals: number, example: string, unit: string): string | null {
  const body = typed.replace(/^-/, "");
  const [whole = "", fraction = ""] = body.split(".");
  if (whole === "") return `${name} ${shown(typed)} has no digit before the point. Type it as 0${body}, for example ${example}.`;
  if (body.endsWith(".")) return `${name} ${shown(typed)} ends with a point. Leave the point off or type the digits after it, for example ${example}.`;
  if (whole.length > 1 && whole.startsWith("0")) return `${name} ${shown(typed)} starts with a zero. Type it without the leading zero, for example ${example}.`;
  if (whole.length > maxWhole) return `${name} ${shown(typed)} has more than ${maxWhole} digits before the point. Check the number.`;
  if (fraction.length > maxDecimals) return `${name} ${shown(typed)} has more than ${maxDecimals === 2 ? "two" : maxDecimals} decimal places. ${unit}, for example ${example}.`;
  return null;
}

/** An amount in dollars and cents: up to 12 digits before the point, up to 2 after, no signs or commas. Signed amounts may be negative (a credit) but not zero. */
export function checkMoney(name: string, text: string, rule: { signed?: boolean } = {}): string | null {
  const typed = text.trim();
  if (typed === "") return `${name} is empty. Type an amount, for example 450.00.`;
  if (!NUMBER_SHAPE.test(typed)) return whyNotANumber(name, typed, "450.00");
  if (typed.startsWith("-") && !rule.signed) return `${name} ${shown(typed)} is below zero. Type an amount of zero or more, for example 450.00.`;
  const shape = whyShapeFails(name, typed, 12, 2, "450.25", "Amounts are in dollars and cents");
  if (shape) return shape;
  if (rule.signed && !/[1-9]/.test(typed)) return `${name} ${shown(typed)} is zero. A variation changes the price, so type an amount above or below zero (negative for a credit).`;
  return null;
}

/** A number of weeks: up to 3 digits before the point and 2 after. */
export function checkWeeks(name: string, text: string): string | null {
  const typed = text.trim();
  if (typed === "") return `${name} is empty. Type the number of weeks, for example 6 or 2.5.`;
  if (!NUMBER_SHAPE.test(typed)) return whyNotANumber(name, typed, "6 or 2.5");
  if (typed.startsWith("-")) return `${name} ${shown(typed)} is below zero. Type zero or more weeks, for example 6.`;
  const whole = typed.split(".")[0] ?? "";
  if (whole.length > 3) return `${name} ${shown(typed)} is more than 999 weeks. Check the number.`;
  return whyShapeFails(name, typed, 3, 2, "2.25", "Type weeks to two places at most");
}

/** A percentage from 0 to 100. The leading-point and trailing-point spellings are fine here: the library reads this one as a plain number. */
export function checkPercent(name: string, text: string): string | null {
  const typed = text.trim();
  if (typed === "") return `${name} is empty. Type a percentage from 0 to 100, for example 10.`;
  if (/^-?(\d+\.?\d*|\.\d+)\s*%$/.test(typed)) return `${name} ${shown(typed)} includes the percent sign. Type only the number, for example 10.`;
  if (!NUMBER_SHAPE.test(typed)) return whyNotANumber(name, typed, "10");
  if (typed.startsWith("-")) return `${name} ${shown(typed)} is below zero. Type a percentage from 0 to 100, for example 10.`;
  if (Number(typed) > 100) return `${name} ${shown(typed)} is above 100. Type a percentage from 0 to 100, for example 10.`;
  return null;
}

/** The problems in a list of checks, in the order the fields are on the form. */
export function collectProblems(checks: readonly (string | null)[]): string[] {
  return checks.filter((problem): problem is string => problem !== null);
}

export type ReferenceRowProblem = { row: number; field: "description" | "unit" | "rate"; message: string };

/**
 * The lines of Settings > Price sheets that cannot be saved, each named by its position (and its description, when it has one) and by the box that is wrong.
 * The rule is the one the save has always applied: a description, a unit and a rate that is a number of zero or more.
 */
export function checkReferenceRows(rows: readonly { description: string; unit: string; rate: string }[]): ReferenceRowProblem[] {
  const problems: ReferenceRowProblem[] = [];
  rows.forEach((row, i) => {
    const description = row.description.trim(), rate = row.rate.trim();
    const line = `Line ${i + 1}${description ? ` (${description.length > 30 ? description.slice(0, 30) + "..." : description})` : ""}`;
    if (!description) problems.push({ row: i, field: "description", message: `${line}: the description is empty. Type what it is, for example Treated pine post.` });
    if (!row.unit.trim()) problems.push({ row: i, field: "unit", message: `${line}: the unit is empty. Type how it is sold, for example m, m2 or each.` });
    if (!rate) problems.push({ row: i, field: "rate", message: `${line}: the rate is empty. Type the price for one unit, for example 12.50.` });
    else if (!Number.isFinite(Number(rate))) problems.push({ row: i, field: "rate", message: `${line}: the rate ${shown(rate)} is not a number. Type the price for one unit, for example 12.50.` });
    else if (Number(rate) < 0) problems.push({ row: i, field: "rate", message: `${line}: the rate ${shown(rate)} is below zero. Type 0 or more.` });
  });
  return problems;
}
