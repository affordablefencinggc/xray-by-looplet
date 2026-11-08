// N-01 analysis (2026-11-08), probe 5: does the single-line diagram keep its promises on random records?
// The diagram says (its own description text) that each circuit and connected load is drawn once, boards are shown once, and schedule records without a circuit-list entry are named in
// the notes; its first note gives the load total against the schedule total. This probe builds the application's own diagram (buildElectricalSingleLineDiagram) from 300 seeded random
// forms (ids with letters in both cases, XML characters, accents, CJK, emoji, commas, inner spaces, 60 character ids, boards that differ only in case, duplicate rows) and checks:
//   I1 every circuit id (exact, after trim) has exactly one circuit node and one load node per circuit that has a load; I2 every board id has exactly one board node;
//   I3 the first note's two totals equal the sums of the input loads and say "Totals match"; I4 an unlisted circuit is named in a note;
//   I5 the SVG file the Export diagram SVG button would write is well-formed XML (read by Python's xml parser, an independent reader).
// A second section puts a control character (vertical tab, form feed, backspace, unit separator) in an id, as a paste from a PDF or a spreadsheet can, and reads the SVG the same way.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n01-analysis/probe/diagram-invariants.ts      writes diagram-invariants.out.txt
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildElectricalSingleLineDiagram } from "../../../../src/studio/industries/electrical/singleLineDiagram.ts";
import { createEmptyElectricalForm, electricalFormSchema } from "../../../../src/studio/industries/electrical/electricalForm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const chars = (...codes: number[]) => String.fromCharCode(...codes);
const BACKSLASH = String.fromCharCode(92);
const toAscii = (s: string) => Array.from(s).map((ch) => (ch.codePointAt(0)! > 126 || ch.charCodeAt(0) < 32 ? `${BACKSLASH}u{${ch.codePointAt(0)!.toString(16)}}` : ch)).join("");

// A small seeded generator (mulberry32) so the run is repeatable.
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const random = rng(20261108);
const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)]!;

const idPool = [
  "C1", "C2", "c1", "L1", "L2", "X-9", "GPO-3", "A&B", "<C>", "Q" + chars(34) + "1", "it" + chars(39) + "s", chars(0x00c9) + "1", chars(0x65e5, 0x672c) + "1", "E" + chars(0xd83d, 0xdca1) + "1",
  "C1,C2", "C 1", "W".repeat(60), "SPARE", "7", "12",
];
const boardPool = ["DB-1", "db-1", "DB-2", "MB-1", "SB" + chars(0x00e9) + "-3"];

function randomInput() {
  const circuitCount = 1 + Math.floor(random() * 10);
  const chosen = Array.from({ length: circuitCount }, () => pick(idPool));
  const listed = chosen.filter(() => random() < 0.7);
  if (listed.length === 0) listed.push(chosen[0]!);
  const wayCount = new Map<string, number>();
  const assignments = chosen.flatMap((circuitId) => (random() < 0.8 ? Array.from({ length: 1 + Math.floor(random() * 2) }, () => {
    const boardId = pick(boardPool);
    return { boardId, circuitId, wayNumber: 1 + Math.floor(random() * 12), phase: pick(["L1", "L2", "L3", "not stated"]), sourceReference: "SYNTHETIC way note" };
  }) : []));
  void wayCount;
  const loads = chosen.flatMap((circuitId) => (random() < 0.8 ? Array.from({ length: 1 + Math.floor(random() * 2) }, () => ({
    circuitId, boardId: pick(boardPool), connectedKw: Math.round(random() * 4000) / 100, phase: pick(["L1", "L2", "L3", "3-phase", "not stated"]), sourceReference: "SYNTHETIC load note",
  })) : []));
  const boardIds = [...new Set(boardPool.filter(() => random() < 0.6))];
  return {
    circuits: listed.map((circuitId) => ({ circuitId, boardId: pick(boardPool), description: "Synthetic circuit", sourceReference: "SYNTHETIC register row" })),
    boards: boardIds.map((boardId) => ({ boardId, totalWays: 12, sourceReference: "SYNTHETIC board note", feedType: "not stated", feedFromBoardId: "" })),
    assignments,
    loads,
  };
}

const unescapeXml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, chars(34)).replace(/&apos;/g, chars(39)).replace(/&amp;/g, "&");
function nodeIds(svg: string, kind: string): string[] {
  const re = new RegExp(`<g data-node-kind="${kind}" data-(?:circuit|board)-id="([^"]*)"`, "g");
  return [...svg.matchAll(re)].map((m) => unescapeXml(m[1]!));
}
const trimmed = (s: string) => s.trim();

const dir = mkdtempSync(join(tmpdir(), "xray-n01-svg-"));
const svgs: Array<{ name: string; svg: string }> = [];
let ready = 0, over = 0;
const failures: Record<string, string[]> = { I1: [], I2: [], I3: [], I4: [] };
const RUNS = 300;
for (let run = 0; run < RUNS; run += 1) {
  const input = randomInput();
  let result;
  try { result = buildElectricalSingleLineDiagram(input); } catch (error) { failures.I1!.push(`run ${run}: builder threw ${(error as Error).message.slice(0, 120)}`); continue; }
  if (result.status !== "ready") { over += 1; continue; }
  ready += 1;
  const svg = result.svg;
  svgs.push({ name: `run-${run}.svg`, svg });
  // expected sets, with the id rules the schema applies (trim) and exact matching
  const circuitIds = new Set([...input.circuits.map((c) => trimmed(c.circuitId)), ...input.assignments.map((a) => trimmed(a.circuitId)), ...input.loads.map((l) => trimmed(l.circuitId))]);
  const withLoads = new Set(input.loads.map((l) => trimmed(l.circuitId)));
  const circuitNodes = nodeIds(svg, "circuit"), loadNodes = nodeIds(svg, "load"), boardNodes = nodeIds(svg, "board");
  for (const id of circuitIds) {
    if (circuitNodes.filter((n) => n === id).length !== 1) failures.I1!.push(`run ${run}: circuit ${toAscii(id)} has ${circuitNodes.filter((n) => n === id).length} circuit nodes`);
  }
  for (const id of withLoads) {
    if (loadNodes.filter((n) => n === id).length !== 1) failures.I1!.push(`run ${run}: circuit ${toAscii(id)} has ${loadNodes.filter((n) => n === id).length} load nodes`);
  }
  const boardIds = new Set([...input.boards.map((b) => trimmed(b.boardId)), ...input.circuits.map((c) => trimmed(c.boardId)), ...input.assignments.map((a) => trimmed(a.boardId)), ...input.loads.map((l) => trimmed(l.boardId))]);
  for (const id of boardIds) {
    if (boardNodes.filter((n) => n === id).length !== 1) failures.I2!.push(`run ${run}: board ${toAscii(id)} has ${boardNodes.filter((n) => n === id).length} board nodes`);
  }
  const total = input.loads.reduce((sum, l) => sum + l.connectedKw, 0);
  const totalNote = /Diagram load total ([0-9.e+-]+) kW; load schedule total ([0-9.e+-]+) kW\.( Totals match\.)?/.exec(svg);
  if (!totalNote || Math.abs(Number(totalNote[1]) - total) > 1e-6 || Math.abs(Number(totalNote[2]) - total) > 1e-6 || !totalNote[3]) failures.I3!.push(`run ${run}: totals note ${totalNote ? totalNote[0] : "missing"} against input total ${total}`);
  const unlisted = [...circuitIds].filter((id) => !input.circuits.some((c) => trimmed(c.circuitId) === id));
  if (unlisted.length > 0 && !/not in the circuit list/.test(svg)) failures.I4!.push(`run ${run}: ${unlisted.length} unlisted circuits but no note`);
}

// control characters in ids
const controlCases = [chars(0x0b), chars(0x0c), chars(0x08), chars(0x1f)].map((c) => "C" + c + "1");
for (const [index, id] of controlCases.entries()) {
  const r = buildElectricalSingleLineDiagram({
    circuits: [{ circuitId: id, boardId: "DB-1", description: "Synthetic", sourceReference: "SYNTHETIC register row" }],
    boards: [{ boardId: "DB-1", totalWays: 12, sourceReference: "SYNTHETIC board note", feedType: "not stated", feedFromBoardId: "" }],
    assignments: [{ boardId: "DB-1", circuitId: id, wayNumber: 1, phase: "L1", sourceReference: "SYNTHETIC way note" }],
    loads: [{ circuitId: id, boardId: "DB-1", connectedKw: 1, phase: "L1", sourceReference: "SYNTHETIC load note" }],
  });
  if (r.status === "ready") svgs.push({ name: `control-${index}.svg`, svg: r.svg });
}

mkdirSync(dir, { recursive: true });
for (const { name, svg } of svgs) writeFileSync(join(dir, name), svg, "utf8");
const py = [
  "import sys, os, json, xml.etree.ElementTree as ET",
  "bad = {}",
  "for name in sorted(os.listdir(sys.argv[1])):",
  "    try: ET.parse(os.path.join(sys.argv[1], name))",
  "    except ET.ParseError as e: bad[name] = str(e)",
  "print(json.dumps(bad))",
].join("\n");
const bad = JSON.parse(execFileSync("python", ["-I", "-c", py, dir], { encoding: "utf8" })) as Record<string, string>;
rmSync(dir, { recursive: true, force: true });

say("N-01 probe 5: the single-line diagram on 300 random forms (seed 20261108), checked against its own promises");
say(`${RUNS} forms: ${ready} drew a diagram, ${over} hit the ${300} row limit and said so (status limit-exceeded). Id pool: ${idPool.length} ids (cases, XML characters, accents, CJK, emoji, commas, inner space, 60 character id); boards that differ in case: DB-1 and db-1.`);
say();
const names: Record<string, string> = {
  I1: "each circuit id has exactly one circuit node, and one load node when it has a load",
  I2: "each board id has exactly one board node",
  I3: "the first note gives the input load total twice and says Totals match",
  I4: "an unlisted circuit is named in a note",
};
for (const key of Object.keys(failures)) say(`${key}  ${names[key]}: ${failures[key]!.length === 0 ? `held in all ${ready} diagrams` : `FAILED ${failures[key]!.length} times, first: ${failures[key]![0]}`}`);
const randomBad = Object.entries(bad).filter(([name]) => name.startsWith("run-"));
const controlBad = Object.entries(bad).filter(([name]) => name.startsWith("control-"));
say(`I5  the SVG text is well-formed XML (Python xml parser): ${randomBad.length === 0 ? `held in all ${ready} random diagrams` : `FAILED ${randomBad.length} of ${ready}, first: ${randomBad[0]![0]} ${randomBad[0]![1]}`}`);
say();
say("Control characters in an id (a paste from a PDF or a spreadsheet can carry them; the form accepts them because an id only has to be non-empty after trim):");
for (const [index, id] of controlCases.entries()) {
  const entry = bad[`control-${index}.svg`];
  say(`  id ${toAscii(id).padEnd(12)} diagram built; XML read: ${entry === undefined ? "well-formed" : "NOT well-formed (" + entry + ")"}`);
}
const accepted = (() => { try { const f = createEmptyElectricalForm(); f.identityCircuits = [{ circuitId: controlCases[0]!, boardId: "DB-1", description: "Synthetic", sourceReference: "SYNTHETIC register row" }]; electricalFormSchema.parse(f); return true; } catch { return false; } })();
say(`  The worksheet's own schema ${accepted ? "ACCEPTS" : "refuses"} a circuit-list row whose id holds a control character.`);
say(controlBad.length > 0 ? `  ${controlBad.length} of ${controlCases.length} control-character ids make the SVG that Export diagram SVG would save unreadable as XML. The on-screen diagram (the page's HTML parser is forgiving) still draws.` : "  All four read as XML.");
writeFileSync(join(here, "diagram-invariants.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
