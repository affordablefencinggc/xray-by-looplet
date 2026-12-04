// Refresh the inventory while preserving the team's hand-written handoff.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { categories } from "../planning/professional-coverage/catalogue.mjs";
import { readAssessment } from "../planning/professional-coverage/assessment.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--check")) {
  throw new Error("Usage: node scripts/module-todo.mjs [--check]");
}

const register = readFileSync(new URL("../PROFESSIONAL-A-Z-CHECKLIST.md", import.meta.url), "utf8");
const ids = categories.flatMap(group => group.items.map(item => item.id));
const sectionIds = new Set(categories.map(group => group.id));
const { rows } = readAssessment(register, ids);
const requirements = new Map();
const headings = new Map();
for (const line of register.split(/\r?\n/)) {
  const row = line.match(/^- \[[ x]\] \*\*([A-Z]{1,2}-\d{2}) ([^*]+)\*\*/);
  if (row) requirements.set(row[1], { title: row[2], line });
  const heading = line.match(/^#{2,3} ([A-Z]{1,2}) — (.*)$/);
  if (heading) {
    const [, id, title] = heading;
    if (!sectionIds.has(id) || headings.has(id) || !title.trim()) throw Error("Invalid or duplicate reviewed heading for " + id);
    headings.set(id, title.trim());
  }
}
for (const id of sectionIds) if (!headings.has(id)) throw Error("Missing reviewed heading for " + id);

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
const pending = "**DeepSeek review** · Pending / 10";
const archiveDivider = "<!-- previous-deepseek-reviews -->";

function readSectionNotes(inventory) {
  const reviews = new Map();
  const work = new Map();
  let section, open, afterResult = false;
  for (const match of inventory.matchAll(/^([^\r\n]*)(?:\r?\n|$)/gm)) {
    const line = match[1];
    if (!open) {
      const anchor = line.match(/^<a id="module-([a-z]+)"><\/a>$/);
      if (anchor) section = anchor[1].toUpperCase();
      if (line.startsWith("**Work recorded**")) {
        if (!sectionIds.has(section) || !afterResult || work.has(section) || !/^\*\*Work recorded\*\* · \S/.test(line)) {
          throw Error("Malformed, duplicate or misplaced Work recorded line for " + section);
        }
        work.set(section, line);
      }
      if (line.trim()) afterResult = line.startsWith("**Result** · ");
    }
    if (!/<!--\s*\/?\s*deepseek\b/i.test(line)) continue;
    const begin = line.match(/^<!-- deepseek:([A-Z]{1,2}):([a-f0-9]{12}) -->$/);
    const close = line.match(/^<!-- \/deepseek:([A-Z]{1,2}) -->$/);
    if (begin && !open && sectionIds.has(begin[1]) && begin[1] === section && !reviews.has(section)) {
      open = { id: section, hash: begin[2], contentStart: match.index + line.length };
    } else if (close && open && close[1] === open.id) {
      reviews.set(open.id, { hash: open.hash, body: inventory.slice(open.contentStart, match.index) });
      open = undefined;
    } else {
      throw Error("Malformed, duplicate or misplaced DeepSeek review marker: " + line);
    }
  }
  // Only the old inventory has no review fields. An incomplete new inventory must never discard notes.
  const legacy = reviews.size === 0 && !/\*\*(?:DeepSeek review|Verified coverage)\*\*/i.test(inventory);
  if (open || (!legacy && reviews.size !== sectionIds.size)) throw Error("Missing DeepSeek review marker in MODULE-TODO.md");
  return { reviews, work };
}

function renderReview(id, hash, previous) {
  let body = newline + pending + newline;
  if (previous?.hash === hash) {
    body = previous.body;
  } else if (previous) {
    const parts = previous.body.split(/^<!-- previous-deepseek-reviews -->(?=\r?$)/m);
    if (parts.length > 2) throw Error("Duplicate DeepSeek review history divider for " + id);
    const [oldReview, history = ""] = parts;
    const hasNotes = oldReview.trim() !== "" && oldReview.trim() !== pending;
    if (hasNotes || history) {
      body += newline + archiveDivider;
      if (hasNotes) {
        body += newline + "<details>" + newline + "<summary>Previous DeepSeek review for " + previous.hash + "</summary>" +
          newline + oldReview + newline + "</details>" + newline;
      }
      body += history;
    }
  }
  return "<!-- deepseek:" + id + ":" + hash + " -->" + body + "<!-- /deepseek:" + id + " -->";
}

function score(done, total) {
  return (total ? 10 * done / total : 0).toFixed(1);
}

function refreshHandoffProgress(prefix) {
  const pieces = prefix.split(/(\r?\n)/);
  let active = false, counting = false, done = 0, total = 0;
  for (let index = 0; index < pieces.length; index += 2) {
    const line = pieces[index];
    if (/^#{1,2} /.test(line)) {
      active = /^## (?:Current module|One module ahead)\b/.test(line);
      counting = active;
      done = total = 0;
    }
    if (!active) continue;
    if (/^\*\*Result\*\*/.test(line)) counting = false;
    const task = counting && line.match(/^\s*[-*+] \[([ xX])\] /);
    if (task) { total++; if (task[1].toLowerCase() === "x") done++; }
    if (/^\*\*Handoff progress\*\*/.test(line)) {
      pieces[index] = `**Handoff progress** · ${score(done, total)} / 10 · ${done} of ${total} steps complete.`;
      counting = false;
    }
  }
  return pieces.join("");
}

const { reviews, work } = readSectionNotes(current.slice(startAt + start.length, endAt));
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
for (const { id, items } of categories) {
  let done = 0;
  const title = headings.get(id);
  const openStates = new Map();
  const evidence = [id, title];
  lines.push("", `<a id="module-${id.toLowerCase()}"></a>`, "", `### ${id} — ${title}`, "");
  for (const item of items) {
    const row = rows.get(item.id);
    const reviewed = requirements.get(item.id);
    if (!reviewed) throw new Error(`Missing reviewed title for ${item.id}`);
    if (row.checked) done++;
    else openStates.set(row.state, (openStates.get(row.state) ?? 0) + 1);
    evidence.push(item.acceptance, reviewed.line);
    lines.push(`- [${row.checked ? "x" : " "}] **${item.id}** ${reviewed.title} — ${row.state}`);
  }
  const breakdown = [...openStates].sort(([a], [b]) => a.localeCompare(b)).map(([state, count]) => count + " " + state);
  const detail = breakdown.length ? " (" + breakdown.join(", ") + ")" : "";
  lines.push("", `**Result** · ${done} of ${items.length} verified. ${items.length - done} open${detail}.`);
  if (work.has(id)) {
    lines.push("", work.get(id));
    evidence.push(work.get(id));
  }
  const hash = createHash("sha256").update(JSON.stringify(evidence)).digest("hex").slice(0, 12);
  lines.push("", "<br>", "",
    `**Verified coverage** · ${score(done, items.length)} / 10`, "", renderReview(id, hash, reviews.get(id)));
}
lines.push("");

const prefix = refreshHandoffProgress(current.slice(0, startAt));
const next = prefix + start + newline + lines.join(newline) + newline + current.slice(endAt);
if (next !== current) {
  if (args[0] === "--check") throw new Error("MODULE-TODO.md is stale. Run node scripts/module-todo.mjs");
  writeFileSync(checklist, next);
}
console.log(`MODULE-TODO.md matches ${rows.size} requirements (${checked} checked, ${rows.size - checked} open).`);
