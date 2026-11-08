// N-14 analysis (2026-11-08): a Node module customization hook that serves src/studio/industries/electrical/testHandover.ts with ONE textual change, named by the environment variable N14_MUTANT.
// It exists so that the recount probe (invariants.ts) can be shown to go red: the application is run with a deliberately broken handover check and no file on disk is edited, so nothing needs restoring
// and no claim on the board is needed. Without N14_MUTANT the hook changes nothing. If the text to replace is not found the hook throws, so a mutant can never silently be the original.
export const MUTANTS = {
  "M1-same-day-tie-keeps-the-earlier-entry": ["result.testedOn >= current.testedOn", "result.testedOn > current.testedOn"],
  "M2-calibration-due-day-counts-as-expired": ["dueOn < result.testedOn", "dueOn <= result.testedOn"],
  "M3-at-least-needs-more-than-the-limit": ["result.measured.value >= requirement.limit.value : result.measured.value <= requirement.limit.value", "result.measured.value > requirement.limit.value : result.measured.value <= requirement.limit.value"],
  "M4-units-compared-ignoring-letter-case": ["result.measured.unit !== requirement.limit.unit", "result.measured.unit.toLowerCase() !== requirement.limit.unit.toLowerCase()"],
  "M5-one-finding-still-counts-as-complete": ["handoverComplete: issues.length === 0", "handoverComplete: issues.length <= 1"],
  "M6-first-result-judged-not-the-latest-date": ["if (!current || result.testedOn >= current.testedOn) latest.set(key, result);", "if (!current) latest.set(key, result);"],
};

export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  const name = process.env.N14_MUTANT;
  if (!name || !url.endsWith("/electrical/testHandover.ts")) return result;
  const change = MUTANTS[name];
  if (!change) throw new Error(`Unknown mutant ${name}`);
  const source = typeof result.source === "string" ? result.source : new TextDecoder().decode(result.source);
  if (!source.includes(change[0])) throw new Error(`Mutant ${name}: the text to replace was not found in testHandover.ts`);
  return { ...result, source: source.replace(change[0], change[1]), shortCircuit: true };
}
