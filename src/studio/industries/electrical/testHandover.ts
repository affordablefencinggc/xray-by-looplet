import { z } from "zod";
import { ELECTRICAL_ESTIMATE_LABEL, ELECTRICAL_SCOPE_RULE } from "./electricalPolicy.ts";

const text = z.string().trim().min(1);
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Not a real calendar date.");
const positive = z.number().finite().positive().max(Number.MAX_SAFE_INTEGER);

const requirementSchema = z.object({
  circuitId: text,
  // A test type as the project names it (for example "insulation resistance"). Matched as exact text.
  testType: text,
  // Pass criterion supplied by the designer or standard-holder: a measured value must be at or above a
  // minimum, or at or below a maximum. This module holds no limit of its own.
  direction: z.enum(["at-least", "at-most"]),
  limit: z.object({ value: positive, unit: text, sourceReference: text }).strict(),
}).strict();

const resultSchema = z.object({
  resultId: text,
  circuitId: text,
  testType: text,
  measured: z.object({ value: z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER), unit: text }).strict(),
  testedOn: calendarDate,
  testedBy: text,
  instrumentId: text,
  // Where an imported value came from (the file and the line). Judged exactly like a typed value; only recorded.
  sourceReference: text.optional(),
}).strict();

const instrumentSchema = z.object({
  instrumentId: text,
  calibrationDueOn: calendarDate,
}).strict();

export const testHandoverInputSchema = z.object({
  requirements: z.array(requirementSchema).min(1),
  results: z.array(resultSchema),
  instruments: z.array(instrumentSchema),
}).strict();

export type TestHandoverIssue =
  | { kind: "duplicate-requirement"; circuitId: string; testType: string }
  | { kind: "duplicate-result-id"; resultId: string }
  | { kind: "duplicate-instrument-id"; instrumentId: string }
  | { kind: "result-for-unrequired-test"; resultId: string; circuitId: string; testType: string; looksLike?: { circuitId: string; testType: string } }
  | { kind: "required-test-has-no-result"; circuitId: string; testType: string }
  | { kind: "unit-differs-from-limit"; resultId: string; resultUnit: string; limitUnit: string }
  | { kind: "result-fails-limit"; resultId: string; measured: number; direction: string; limit: number }
  | { kind: "unknown-instrument"; resultId: string; instrumentId: string }
  | { kind: "instrument-calibration-expired-at-test"; resultId: string; instrumentId: string; calibrationDueOn: string; testedOn: string };

/** A test with several results dated the same day as the latest one: the one lower in the list is judged, the others are set aside. A note, never a finding. */
export type TestHandoverSameDay = { circuitId: string; testType: string; testedOn: string; judgedResultId: string; setAsideResultIds: string[] };

/** What the handover says about which result is judged. Shown under the handover; the rule is in checkTestHandover. */
export const TEST_HANDOVER_JUDGING_NOTE = "Where a test has several results the latest test date is the one judged. If two are dated the same day, the one lower in the list is judged and the other is set aside.";

function wordList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

/** One plain sentence for a same-day case: the test, the date, the result judged and every result set aside. */
export function sameDayResultSentence(entry: TestHandoverSameDay): string {
  const all = [...entry.setAsideResultIds, entry.judgedResultId];
  return "For the " + entry.testType + " test on circuit " + entry.circuitId + ", results " + wordList(all) + " are " + (all.length === 2 ? "both" : "all") + " dated " + entry.testedOn + ". " +
    entry.judgedResultId + ", lower in the list, is judged; " + wordList(entry.setAsideResultIds) + (entry.setAsideResultIds.length === 1 ? " is" : " are") + " set aside.";
}

/** Text as a person sees it: letter case and invisible (format) characters ignored. Used only to say what a result looks like; matching stays exact. */
function lookAlikeKey(value: string): string {
  return value.replace(/\p{Cf}/gu, "").toLowerCase();
}

/**
 * Handover check: every required test on every circuit needs a recorded result that meets the limit the
 * project supplied, was measured in the limit's unit (never converted), and used an instrument whose
 * calibration was in date on the test day (the due date itself counts as in date). When a circuit-and-test
 * has several results, the latest test date is the one judged; on the same date the later entry (the one
 * lower in the list) is judged, and sameDayResults names the ones set aside. The handover is
 * complete only with no issues. This holds no limits, no test methods and no standard.
 */
export function checkTestHandover(input: unknown) {
  const parsed = testHandoverInputSchema.parse(input);
  const issues: TestHandoverIssue[] = [];

  const requirements = new Map<string, (typeof parsed.requirements)[number]>();
  for (const requirement of parsed.requirements) {
    const key = `${requirement.circuitId}\u0000${requirement.testType}`;
    if (requirements.has(key)) issues.push({ kind: "duplicate-requirement", circuitId: requirement.circuitId, testType: requirement.testType });
    else requirements.set(key, requirement);
  }
  const instruments = new Map<string, string>();
  for (const instrument of parsed.instruments) {
    if (instruments.has(instrument.instrumentId)) issues.push({ kind: "duplicate-instrument-id", instrumentId: instrument.instrumentId });
    else instruments.set(instrument.instrumentId, instrument.calibrationDueOn);
  }

  const resultIds = new Set<string>();
  const latest = new Map<string, (typeof parsed.results)[number]>();
  const sameDay = new Map<string, Array<(typeof parsed.results)[number]>>();
  for (const result of parsed.results) {
    if (resultIds.has(result.resultId)) {
      issues.push({ kind: "duplicate-result-id", resultId: result.resultId });
      continue;
    }
    resultIds.add(result.resultId);
    const key = `${result.circuitId}\u0000${result.testType}`;
    if (!requirements.has(key)) {
      const alike = parsed.requirements.find((requirement) => lookAlikeKey(requirement.circuitId) === lookAlikeKey(result.circuitId) && lookAlikeKey(requirement.testType) === lookAlikeKey(result.testType));
      issues.push({ kind: "result-for-unrequired-test", resultId: result.resultId, circuitId: result.circuitId, testType: result.testType, ...(alike ? { looksLike: { circuitId: alike.circuitId, testType: alike.testType } } : {}) });
      continue;
    }
    const current = latest.get(key);
    if (!current || result.testedOn > current.testedOn) {
      latest.set(key, result);
      sameDay.set(key, [result]);
    } else if (result.testedOn === current.testedOn) {
      latest.set(key, result);
      sameDay.get(key)?.push(result);
    }
  }

  let passed = 0;
  for (const [key, requirement] of requirements) {
    const result = latest.get(key);
    if (!result) {
      issues.push({ kind: "required-test-has-no-result", circuitId: requirement.circuitId, testType: requirement.testType });
      continue;
    }
    let ok = true;
    if (result.measured.unit !== requirement.limit.unit) {
      issues.push({ kind: "unit-differs-from-limit", resultId: result.resultId, resultUnit: result.measured.unit, limitUnit: requirement.limit.unit });
      ok = false;
    } else {
      const meets = requirement.direction === "at-least" ? result.measured.value >= requirement.limit.value : result.measured.value <= requirement.limit.value;
      if (!meets) {
        issues.push({ kind: "result-fails-limit", resultId: result.resultId, measured: result.measured.value, direction: requirement.direction, limit: requirement.limit.value });
        ok = false;
      }
    }
    const dueOn = instruments.get(result.instrumentId);
    if (dueOn === undefined) {
      issues.push({ kind: "unknown-instrument", resultId: result.resultId, instrumentId: result.instrumentId });
      ok = false;
    } else if (dueOn < result.testedOn) {
      issues.push({ kind: "instrument-calibration-expired-at-test", resultId: result.resultId, instrumentId: result.instrumentId, calibrationDueOn: dueOn, testedOn: result.testedOn });
      ok = false;
    }
    if (ok) passed += 1;
  }

  const sameDayResults: TestHandoverSameDay[] = [];
  for (const [key, requirement] of requirements) {
    const group = sameDay.get(key);
    if (!group || group.length < 2) continue;
    const judged = group[group.length - 1]!;
    sameDayResults.push({
      circuitId: requirement.circuitId,
      testType: requirement.testType,
      testedOn: judged.testedOn,
      judgedResultId: judged.resultId,
      setAsideResultIds: group.slice(0, -1).map((entry) => entry.resultId),
    });
  }

  return {
    status: "draft-unverified" as const,
    estimateLabel: ELECTRICAL_ESTIMATE_LABEL,
    scopeRule: ELECTRICAL_SCOPE_RULE,
    verifiedQuoteEligible: false as const,
    ruleset: "electrical-test-handover-v1" as const,
    requiredCount: requirements.size,
    passedCount: passed,
    handoverComplete: issues.length === 0,
    issues,
    sameDayResults,
    resultSources: parsed.results.flatMap((result) => result.sourceReference ? [{ resultId: result.resultId, sourceReference: result.sourceReference }] : []),
    exclusions: ["test methods", "pass limits", "certification", "retest scheduling"] as const,
  };
}
