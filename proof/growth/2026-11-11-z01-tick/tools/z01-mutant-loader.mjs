// Z-01 tick-prep (2026-11-11): a Node module customization hook that serves ONE of the two identity scripts with ONE textual change,
// named by the environment variable Z01_TICK_MUTANT. The changes are read from z01-tick-predictions.json (written before any red run).
// No file on disk is edited, so nothing needs restoring. Without Z01_TICK_MUTANT the hook changes nothing. If the text to replace is not
// in the file exactly once the hook throws, so a mutant can never silently be the original. Idea taken from the 2026-11-10 analysis
// (proof/growth/2026-11-10-z01-analysis/tools/mutant-loader.mjs in the clone xray-engine-w-reprove, read only).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MUTANTS = JSON.parse(readFileSync(fileURLToPath(new URL("./z01-tick-predictions.json", import.meta.url)), "utf8")).mutants;

export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  const name = process.env.Z01_TICK_MUTANT;
  if (!name) return result;
  const change = MUTANTS[name];
  if (!change) throw new Error(`Unknown mutant ${name}`);
  if (!url.endsWith("/" + change.file)) return result;
  const source = typeof result.source === "string" ? result.source : new TextDecoder().decode(result.source);
  if (source.split(change.from).length !== 2) throw new Error(`Mutant ${name}: the text to replace must be in ${change.file} exactly once`);
  process.stderr.write(`[z01-mutant] ${name} served to ${url}\n`);
  return { ...result, source: source.replace(change.from, () => change.to), shortCircuit: true };
}
