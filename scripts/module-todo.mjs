// Refresh the inventory while preserving the team's hand-written handoff.
import { readFileSync, writeFileSync } from "node:fs";
import { categories } from "../planning/professional-coverage/catalogue.mjs";
import { readAssessment } from "../planning/professional-coverage/assessment.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--check")) {
  throw new Error("Usage: node scripts/module-todo.mjs [--check]");
}

const register = readFileSync(new URL("../PROFESSIONAL-A-Z-CHECKLIST.md", import.meta.url), "utf8");
const ids = categories.flatMap(group => group.items.map(item => item.id));
const { rows } = readAssessment(register, ids);
const titles = new Map(Array.from(
  register.matchAll(/^- \[[ x]\] \*\*([A-Z]{1,2}-\d{2}) ([^*]+)\*\*/gm),
  ([, id, title]) => [id, title],
));
const counts = new Map();
let checked = 0;
for (const row of rows.values()) {
  counts.set(row.state, (counts.get(row.state) ?? 0) + 1);
  if (row.checked) checked++;
}

const lines = [
  "",
  `**${checked} checked · ${rows.size - checked} open · ${rows.size} requirements across ${categories.length} modules.**`,
  "",
  "| Register state | Rows |",
  "| --- | ---: |",
];
for (const [state, count] of [...counts].sort((a, b) => a[0].localeCompare(b[0]))) {
  lines.push(`| ${state} | ${count} |`);
}
lines.push("", categories.map(({ id }) => `[${id}](#module-${id.toLowerCase()})`).join(" · "));
for (const { id, title, items } of categories) {
  const done = items.filter(item => rows.get(item.id).checked).length;
  lines.push("", `<a id="module-${id.toLowerCase()}"></a>`, "", `### ${id} — ${title}`, "", `${done} of ${items.length} checked.`, "");
  for (const item of items) {
    const row = rows.get(item.id);
    if (!titles.has(item.id)) throw new Error(`Missing reviewed title for ${item.id}`);
    lines.push(`- [${row.checked ? "x" : " "}] **${item.id}** ${titles.get(item.id)} — ${row.state}`);
  }
}
lines.push("");

const checklist = new URL("../MODULE-TODO.md", import.meta.url);
const current = readFileSync(checklist, "utf8");
const start = "<!-- module-register:start -->";
const end = "<!-- module-register:end -->";
const startAt = current.indexOf(start);
const endAt = current.indexOf(end);
if (startAt < 0 || endAt < startAt + start.length ||
    startAt !== current.lastIndexOf(start) || endAt !== current.lastIndexOf(end)) {
  throw new Error("Expected one ordered pair of module-register markers in MODULE-TODO.md");
}
const newline = current.includes("\r\n") ? "\r\n" : "\n";
const next = current.slice(0, startAt + start.length) + newline + lines.join(newline) + newline + current.slice(endAt);
if (next !== current) {
  if (args[0] === "--check") throw new Error("MODULE-TODO.md is stale. Run node scripts/module-todo.mjs");
  writeFileSync(checklist, next);
}
console.log(`MODULE-TODO.md matches ${rows.size} requirements (${checked} checked, ${rows.size - checked} open).`);
