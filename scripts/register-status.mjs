#!/usr/bin/env node
// Prints the register's state per category, from the generated coverage file (public/industry-coverage/requirements.csv), and the rows still to go in a lane.
//   node scripts/register-status.mjs                       a table: each category, its rows and their states
//   node scripts/register-status.mjs --lane A              the rows still to go in lane A (codex-t2, trades, engineering, imports, procurement) with their state
//   node scripts/register-status.mjs --lane B              the same for lane B (codex-b, the core app path)
//   node scripts/register-status.mjs --rows N,H            the rows still to go in the named categories
//   node scripts/register-status.mjs --check-export        compare all reviewed row definitions with the published CSV
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readAssessment } from "../planning/professional-coverage/assessment.mjs";

/** Who takes which categories (planning in codex-work/WORK-MAP.md). A: trades, engineering, imports and procurement. B: the core drawing, takeoff, review, usability and release path. Later: the rest, split in the map. */
export const LANES = {
  A: ["N", "H", "S", "F", "I", "P", "G", "L", "M", "Y"],
  B: ["B", "C", "D", "E", "Q", "R", "T", "U", "X", "Z", "SO", "PH", "A", "J", "K", "O", "V", "W"],
};
export const LAUNCH_SCOPE = ["B", "C", "D", "E", "I", "P", "Q", "R", "T", "U", "X", "Z", "F", "S", "H", "N"];

/** Reads the quoted CSV the register generator writes (a BOM, doubled quotes, newlines inside cells). */
export function parseCsv(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  const input = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text; // the generator writes a byte order mark
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quoted) { if (ch === '"') { if (input[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; } else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && input[i + 1] === "\n") i += 1; row.push(cell); cell = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((values) => Object.fromEntries(header.map((name, index) => [name, values[index] ?? ""])));
}
export const categoryOf = (id) => id.split("-")[0];
/** The register as { id, category, name, state, requirement } rows. */
export function readRegister(root) {
  return parseCsv(readFileSync(join(root, "public", "industry-coverage", "requirements.csv"), "utf8"))
    .map((r) => ({ id: r.ID, category: categoryOf(r.ID), name: r.Category, requirement: r.Requirement, state: r.State }));
}
export function summarise(rows) {
  const order = [], by = new Map();
  for (const row of rows) { if (!by.has(row.category)) { by.set(row.category, { category: row.category, name: row.name, total: 0, states: {} }); order.push(row.category); } const entry = by.get(row.category); entry.total += 1; entry.states[row.state] = (entry.states[row.state] ?? 0) + 1; }
  return order.map((category) => { const entry = by.get(category); return { ...entry, toGo: entry.total - (entry.states.verified ?? 0) }; });
}
export const toGo = (rows, categories) => rows.filter((r) => categories.includes(r.category) && r.state !== "verified");

// generate.mjs normally inserts a full stop before "State:". Internal punctuation,
// including decimal points and ellipses, belongs to the acceptance sentence.
function sameAcceptance(reviewed, exported) {
  return reviewed === exported || (reviewed === `${exported}.` &&
    (!reviewed.endsWith("...") || exported.endsWith("...")));
}

export function checkRegisterExport(markdown, csv) {
  const differences = [];
  const reviewed = new Map();
  for (const line of markdown.split(/\r?\n/)) {
    const id = line.match(/^- \[[^\]]*\]\s+\*\*([A-Z]{1,2}-\d{2})\b/)?.[1];
    if (!id) continue;
    if (reviewed.has(id)) {
      differences.push(`${id}: duplicate ID in register`);
      continue;
    }
    // The reviewed assessment reader owns state, tick and assessment text. The
    // leading Markdown definition also carries the title and acceptance.
    const definition = line.match(/^.*?\*\*[A-Z]{1,2}-\d{2} (.+?)\*\*\s*[-–—]\s*(.+?)\s+State: [a-z-]+\b/);
    try {
      if (!definition) throw new Error(`${id}: malformed register definition`);
      const row = readAssessment(line, [id]).rows.get(id);
      reviewed.set(id, {
        Requirement: definition[1], "Acceptance test": definition[2],
        State: row.state, Checked: row.checked ? "yes" : "no", Assessment: row.assessmentText.trimEnd(),
      });
    } catch (error) {
      differences.push(error.message);
    }
  }
  if (!reviewed.size) differences.push("No reviewed requirement rows found in register");

  const exported = parseCsv(csv);
  const seen = new Set();
  for (const row of exported) {
    const id = row.ID;
    if (seen.has(id)) {
      differences.push(`${id}: duplicate ID in CSV`);
      continue;
    }
    seen.add(id);
    if (!reviewed.has(id)) {
      differences.push(`${id || "(missing ID)"}: CSV row absent from register`);
      continue;
    }
    for (const [field, expected] of Object.entries(reviewed.get(id))) {
      const actual = row[field];
      if (expected === actual || (field === "Acceptance test" && typeof actual === "string" && sameAcceptance(expected, actual))) continue;
      if (field === "Assessment" && typeof actual === "string") {
        let offset = 0;
        while (offset < expected.length && expected[offset] === actual[offset]) offset++;
        differences.push(`${id} ${field}: differs at character ${offset + 1}`);
      } else {
        differences.push(`${id} ${field}: register ${JSON.stringify(expected)}, CSV ${JSON.stringify(actual) ?? "(missing column)"}`);
      }
    }
  }
  for (const id of reviewed.keys()) if (!seen.has(id)) differences.push(`${id}: missing from CSV`);
  return { registerRows: reviewed.size, csvRows: exported.length, differences };
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  if (args.includes("--check-export")) {
    if (args.length !== 1) throw new Error("--check-export checks the whole register and takes no other arguments.");
    const markdown = readFileSync(join(root, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8");
    const csv = readFileSync(join(root, "public", "industry-coverage", "requirements.csv"), "utf8");
    const { registerRows, csvRows, differences } = checkRegisterExport(markdown, csv);
    for (const difference of differences) console.error(difference);
    console.log(`Checked ${registerRows} register rows against ${csvRows} CSV rows. Differences: ${differences.length}.`);
    return differences.length ? 1 : 0;
  }
  const rows = readRegister(root);
  const laneIndex = args.indexOf("--lane"), rowsIndex = args.indexOf("--rows");
  const categories = laneIndex >= 0 ? LANES[args[laneIndex + 1]?.toUpperCase()] : rowsIndex >= 0 ? args[rowsIndex + 1].split(",").map((c) => c.trim().toUpperCase()) : null;
  if (laneIndex >= 0 && !categories) { console.error("Lane must be A or B."); process.exit(1); }
  if (categories) {
    for (const row of toGo(rows, categories)) console.log(`${row.id.padEnd(6)} ${row.state.padEnd(19)} ${row.requirement}`);
    console.log(`${toGo(rows, categories).length} rows to go in ${categories.join(", ")}`);
  } else {
    const table = summarise(rows);
    for (const entry of table) console.log(`${entry.category.padEnd(3)} ${String(entry.total).padStart(3)} rows, ${String(entry.toGo).padStart(3)} to go  ${Object.entries(entry.states).map(([s, n]) => `${s} ${n}`).join(", ").padEnd(60)} ${entry.name}`);
    const verified = rows.filter((r) => r.state === "verified").length;
    console.log(`${verified} of ${rows.length} verified; ${rows.length - verified} to go; launch scope (${LAUNCH_SCOPE.join(" ")}): ${toGo(rows, LAUNCH_SCOPE).length} to go`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main() ?? 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
