import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// Q-09, whole product: "Every compliance claim identifies applicable published criteria."
// The older guard (src/studio/industries/fire/fireForm.test.ts) reads the top-level files of four worksheet folders for a short word list. This suite reads ALL product source,
// recursively: src and engine/python/xray, every .ts, .tsx and .py file that is not a test, for a longer list of words that state compliance, certification or conformance.
// A sentence that uses one is accepted only when it is negated in the same sentence ("Nothing here certifies ..."), sits in an exclusions list, or is on the reviewed allow-list below
// (each entry a sentence a person read and judged NOT to be a claim about what the product's output meets, with the reason). Every allow-list entry must still match something, so it cannot rot.
// A named standard, code or Act WITHOUT an edition and a jurisdiction in the same sentence is REPORTED (test diagnostics), not failed; roofing's AS 4055, AS 1170.2 and AS 1562.1 are the listed
// pending exception until the owner answers which editions the product means (ROAD 205). The page-level text (rendered screens) is read by the journey in proof/growth/2026-11-10-q09-jurisdiction-analysis.
const root = join(import.meta.dirname, "..", "..");
const SCOPES = ["src", "engine/python/xray"];
const SOURCE = /\.(ts|tsx|py)$/;
const TEST_FILE = /(\.test\.tsx?$|\.spec\.tsx?$|(^|\/)test_[^/]*\.py$|_test\.py$)/;
const SKIP_DIRS = new Set(["node_modules", "__pycache__", ".git", "tests", "test", "__tests__", "dist"]);

/** Words and phrases that STATE compliance, certification or conformance (case-insensitive, whole words). */
export const CLAIM = new RegExp([
  "compl(?:y|ies|ying|ied|iant|iance)",
  "certif(?:y|ies|ied|ying|ication|icate|icates)",
  "conform(?:s|ed|ing|ance|ity)?",
  "in accordance with",
  "in line with (?:the )?(?:AS|NCC|BCA|standard|standards|code)",
  "meets? (?:the )?(?:requirements|standard|standards|code|AS|NCC|BCA)",
  "satisf(?:y|ies|ied|ying) (?:the )?(?:requirements|standard|standards|code|AS|NCC|BCA)",
  "deemed[- ]to[- ]satisfy",
  "follows? (?:the )?(?:standard|standards|code|AS|NCC|BCA)",
  "passes (?:the )?(?:standard|code|AS|NCC|BCA)",
  "approved for",
  "up to code",
].map((p) => `\\b(?:${p})\\b`).join("|"), "gi");
const NEGATION = /\b(no|not|nothing|never|nor|without|neither|cannot|unless|except|unverified|unchecked)\b|n't/i; // "exclusions" is NOT a negation: an exclusions list is recognised by its opening bracket below
const SENTENCE_END = /[.!?](?=\s|$)|[\n"`]/;
const SENTENCE_BREAKS = /[.!?](?=\s|$)|[\n"`]/g;

export type Hit = { file: string; line: number; word: string; sentence: string };
/** Every claim-word sentence in `source` that is neither negated nor in an exclusions list (the allow-list is applied by the caller). */
export function claimSentences(source: string, file: string): Hit[] {
  const text = source.replace(/\r?\n\s*(?:\*|\/\/|#)\s?/g, (m) => " ".repeat(m.length)); // a comment that runs over several lines is read as one sentence (same length, so positions and line numbers stay true)
  const lower = text.toLowerCase();
  const hits: Hit[] = [];
  for (const match of text.matchAll(CLAIM)) {
    const at = match.index ?? 0;
    let listStart = -1; // the end of the opening bracket of the nearest list named "exclusions" or "excluded" before this word, if it has not been closed since
    for (const m of lower.slice(0, at).matchAll(/(?:exclusions|excluded)\W{0,12}\[/g)) listStart = (m.index ?? 0) + m[0].length;
    if (listStart >= 0 && !text.slice(listStart, at).includes("]")) continue; // an item of an exclusions list (it ends at the closing bracket)
    let start = 0;
    for (const m of text.slice(0, at).matchAll(SENTENCE_BREAKS)) start = (m.index ?? 0) + 1;
    const rest = text.slice(at), end = SENTENCE_END.exec(rest);
    const sentence = text.slice(start, at + (end ? end.index : rest.length)).replace(/\s+/g, " ").trim();
    if (NEGATION.test(sentence)) continue;
    hits.push({ file, line: source.slice(0, at).split("\n").length, word: match[0], sentence });
  }
  return hits;
}

/** Sentences a person read and judged not to be a claim about what the product's output meets (2026-11-10, scan of 1,635 files; see proof/growth/2026-11-10-q09-jurisdiction-analysis/tests/classify-scan-rows.json). */
export const ALLOWED: ReadonlyArray<{ file: string; contains: string; why: string }> = [
  { file: "engine/python/xray/engine.py", contains: "returns a dict conforming to", why: "a code comment: the engine's output dict conforms to the pack's own data schema; not a regulatory claim" },
  { file: "engine/python/xray/markup_writer.py", contains: "standards-compliant PDF viewer", why: "about the PDF file format (ISO 32000): any viewer that follows the format shows the scaled measurement; not a claim about the product's output" },
  { file: "src/studio/ModelReviewControls.tsx", contains: "Approved for this review", why: "a label for a model-view approval step inside a review: a person approves a view for a review, not a compliance statement" },
  { file: "src/studio/architect/ArchitectCadExchange.tsx", contains: "structural or regulatory certification is implied", why: "the end of a notice whose negation is on the previous JSX line: 'No structural or regulatory certification is implied.'" },
  { file: "src/studio/architect/alterationSchedules.ts", contains: "certified tip/recycling receipts require licensed cartage contractor", why: "an 'unknowns' entry: says a licensed person must supply the certified receipts; the product certifies nothing" },
  { file: "src/studio/architect/alterationSchedules.ts", contains: "requires registered structural engineer certification", why: "an 'unknowns' entry: says a registered engineer must certify; the product certifies nothing" },
  { file: "src/studio/architect/layoutAi.ts", contains: "Design, egress, accessibility, structure and jurisdiction compliance require review", why: "a disclaimer: it says compliance questions need a person's review, which is the opposite of a claim" },
  { file: "src/studio/industries/residential-building/ResidentialBuildingDraftPanel.tsx", contains: "a PCBU must comply with an approved code", why: "states the legal duty of the person using the draft (WHS Act 2011 s26A, Queensland references section); not a claim about what the product's output meets" },
];

/** Named criteria without an edition and a jurisdiction that are a known, pending owner decision (ROAD 205): roofing's schedule names AS 4055, AS 1170.2 and AS 1562.1. */
export const PENDING_EXCEPTION: ReadonlyArray<{ file: string; names: string; why: string }> = [
  { file: "src/studio/industries/roofing/FlashingFixingsPanel.tsx", names: "AS 4055", why: "panel text: wind classification and fixing schedule named per AS 4055" },
  { file: "src/studio/industries/roofing/FlashingFixingsPanel.tsx", names: "AS 1170.2", why: "panel text: fastener schedule named per AS 1170.2" },
  { file: "src/studio/industries/roofing/flashingSchedules.ts", names: "AS 4055", why: "schedule text and CSV transmittal line: wind classification (AS 4055)" },
  { file: "src/studio/industries/roofing/flashingSchedules.ts", names: "AS 1170.2", why: "CSV transmittal heading: FASTENER SCHEDULE (AS 1170.2)" },
  { file: "src/studio/industries/roofing/flashingSchedules.ts", names: "AS 1562.1", why: "comment naming the sheet roofing standard" },
];

function sourceFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name)); continue; }
      const path = join(dir, entry.name), rel = relative(root, path).split("\\").join("/");
      if (SOURCE.test(entry.name) && !TEST_FILE.test(rel)) out.push(rel);
    }
  };
  for (const scope of SCOPES) walk(join(root, scope));
  return out.sort();
}
const read = (file: string) => readFileSync(join(root, file), "utf8");
const allowedFor = (hit: Hit) => ALLOWED.find((a) => a.file === hit.file && hit.sentence.includes(a.contains));

test("Q-09 whole product: no source file states compliance, certification or conformance outside a negation, an exclusions list or the reviewed allow-list", (t) => {
  const files = sourceFiles();
  assert.ok(files.length > 800, `expected to read the whole product source, read ${files.length} files`);
  assert.ok(files.some((f) => f.startsWith("engine/python/xray/")) && files.some((f) => f.startsWith("src/studio/industries/roofing/")) && files.some((f) => f.startsWith("src/lib/")), "the scan reaches the engine, the roofing worksheet and src/lib");
  const hits = files.flatMap((f) => claimSentences(read(f), f));
  const offenders = hits.filter((h) => !allowedFor(h));
  t.diagnostic(`read ${files.length} source files; ${hits.length} claim-word sentence(s) not negated and not in an exclusions list; ${hits.length - offenders.length} on the reviewed allow-list (${ALLOWED.length} entries); ${offenders.length} offender(s)`);
  assert.deepEqual(offenders.map((h) => `${h.file}:${h.line}: ${h.sentence.slice(0, 200)}`), [], "a product source file states a compliance claim without its published criteria (negate it, move it to an exclusions list, or have a person review it onto the allow-list)");
});

test("Q-09 whole product: every allow-list entry still matches a sentence (the list cannot rot)", () => {
  const stale: string[] = [];
  for (const entry of ALLOWED) {
    let source = "";
    try { source = read(entry.file); } catch { stale.push(`${entry.file}: the file is gone`); continue; }
    if (!claimSentences(source, entry.file).some((h) => h.sentence.includes(entry.contains))) stale.push(`${entry.file}: no claim sentence contains "${entry.contains}" any more`);
  }
  assert.deepEqual(stale, [], "an allow-list entry no longer matches: remove it");
});

test("Q-09 whole product: the guard recognises claims, negations and exclusions (synthetic sentences)", () => {
  const flagged = (text: string) => claimSentences(text, "x.ts").length;
  for (const claim of ["// This sprinkler layout complies with the standard.", "// This duct layout is in accordance with AS 4254.", "// This duct sizing meets AS 4254.", "// Sprinkler design follows AS 2118.1.", "const note = \"Certified to the code.\";", "// The frame is deemed-to-satisfy.", "label = 'conforms to NCC 2022';", "// Approved for use in bushfire areas.", "// exclusions: certification of any plumbing standard"]) assert.equal(flagged(claim), 1, claim);
  for (const fine of ["// Nothing here certifies the design.", "// This layout does not comply with any standard.", "const x = { exclusions: [\"certification of compliance with any standard\", \"retest scheduling\"] };", "// No\n// certification is implied.", "const AdminCompliancePage = 1;", "// The reviewed uniform scale is shown."]) assert.equal(flagged(fine), 0, fine);
  assert.equal(flagged("const items = [\"a\", \"b\"];\nconst exclusions = [\"x\"];\nconst y = \"complies\";"), 1, "an exclusions list ends at its closing bracket");
  assert.deepEqual(claimSentences("// Fine.\n// The layout complies with AS 4254.\n// Fine again.", "x.ts").map((h) => h.line), [2], "the line of the claim is reported");
});

test("Q-09 whole product: named standards, codes and Acts without an edition and a jurisdiction in the same sentence are REPORTED, not failed (roofing is the listed pending exception)", (t) => {
  const CRITERIA = /\b(AS\/NZS ?\d{3,5}(?:\.\d+)?|AS ?\d{3,5}(?:\.\d+)?|NCC(?: ?20\d\d)?|BCA|National Construction Code|Building Code of Australia|ISO ?\d{3,5}|IEC ?\d{3,5}|NZS ?\d{3,5}|NFPA ?\d+|ASHRAE ?\d*|Eurocode|BS ?\d{4,5}|WHS (?:Act|Regulation)(?: ?20\d\d)?|Work Health and Safety (?:Act|Regulation)|Code of Practice)\b/;
  const EDITION = /\b(19\d\d|20\d\d)\b|\bedition\b|\bamendment\b/i;
  const JURISDICTION = /\b(Queensland|QLD|Qld|NSW|New South Wales|Victoria|South Australia|Tasmania|Western Australia|Northern Territory|Australian Capital Territory|Australia|New Zealand)\b/;
  const files = sourceFiles();
  const perFile = new Map<string, number>();
  const tokens = new Map<string, Set<string>>();
  for (const file of files) {
    const text = read(file).replace(/\r?\n\s*(\*|\/\/|#)\s?/g, " ");
    for (const line of text.split(/\n|(?<=[.!?])\s+/)) {
      const m = CRITERIA.exec(line);
      if (!m || NEGATION.test(line) || EDITION.test(line.replace(m[0], "")) || JURISDICTION.test(line)) continue;
      perFile.set(file, (perFile.get(file) ?? 0) + 1);
      for (const named of line.match(new RegExp(CRITERIA.source, "g")) ?? []) { const set = tokens.get(file) ?? new Set<string>(); set.add(named); tokens.set(file, set); }
    }
  }
  const pendingFiles = new Set(PENDING_EXCEPTION.map((p) => p.file));
  const pending = [...perFile.entries()].filter(([f]) => pendingFiles.has(f)), other = [...perFile.entries()].filter(([f]) => !pendingFiles.has(f));
  t.diagnostic(`REPORT (not a failure): ${[...perFile.values()].reduce((a, b) => a + b, 0)} source sentence(s) name a published criterion with neither an edition nor a jurisdiction in the sentence and are not negated, in ${perFile.size} file(s). Pending exception (roofing, ROAD 205): ${pending.map(([f, n]) => `${f.replace("src/studio/industries/roofing/", "roofing/")} ${n}`).join(", ")}. Other: ${other.map(([f, n]) => `${f} ${n}`).join("; ")}`);
  // The pending exception must be real: each listed (file, standard) still occurs, so fixing roofing means deleting its entries here.
  const unreal = PENDING_EXCEPTION.filter((p) => !(read(p.file).includes(p.names))).map((p) => `${p.file}: no longer names ${p.names}`);
  assert.deepEqual(unreal, [], "a pending exception no longer applies: remove it from PENDING_EXCEPTION");
  assert.ok(files.length > 800);
});
