// Usage: node gen-steps.mjs --h0 <sha> [--h1 <sha>] [--rows E-05,E-06] [--out <dir>]
// Writes <package>/steps/<ROW>.md from rows.mjs and the package's own logs and browser JSON. Nothing is typed by hand:
// counts come from the logs, results from the browser JSON, and the limits from rows.mjs.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { ROW_ORDER, rows } from "../rows.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const arg = (name, fallback = null) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const h0 = arg("h0", "<H0>"), h1 = arg("h1", "<H1>"), only = arg("rows") ? arg("rows").split(",") : ROW_ORDER, outRoot = arg("out");
const read = (p) => readFileSync(join(root, p), "utf8");
const sha = (p) => createHash("sha256").update(readFileSync(join(root, p))).digest("hex");
const counts = (log) => ({ tests: Number((log.match(/^ℹ tests (\d+)/m) ?? [])[1] ?? NaN), pass: Number((log.match(/^ℹ pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((log.match(/^ℹ fail (\d+)/m) ?? [])[1] ?? NaN) });
const fullTotal = (log) => ({ tests: [...log.matchAll(/^ℹ tests (\d+)/gm)].reduce((s, m) => s + Number(m[1]), 0), fail: [...log.matchAll(/^ℹ fail (\d+)/gm)].reduce((s, m) => s + Number(m[1]), 0), batches: [...log.matchAll(/^ℹ tests (\d+)/gm)].length });
const bullets = (items) => items.map(item => "- " + item).join("\n");

for (const id of only) {
  const row = rows[id];
  if (!row) throw Error("Unknown row " + id);
  const pkg = row.pkg, dir = join(outRoot ?? join(root, pkg), outRoot ? pkg : "steps");
  const jsonPath = `${pkg}/browser/${row.harness}.json`;
  const evidence = existsSync(join(root, jsonPath)) ? JSON.parse(read(jsonPath)) : null;
  const lines = [];
  lines.push(`# ${id} - ${row.title}`, "");
  lines.push(`Requirement: **${id} ${row.title}** - ${row.acceptance}`, "");
  const stateText = row.state === "verified" ? "verified" : "partial (not ticked)";
  lines.push(`Result: **${stateText}** on ${row.date ?? "2026-10-22"} against the code commit \`${h0}\` (the shared H0 code commit for this lane). The proof commit for this row is \`${h1}\`; the commit-pinned verifier and its log are added after it.`, "");
  lines.push("## Acceptance and landing state", "",
    `The register's acceptance text for ${id} is: "${row.acceptance}" Before this work the row was **${row.priorState}**.`,
    row.state === "verified"
      ? "The executed evidence below covers that acceptance text as stated, with the limits listed at the end; the row is ticked."
      : "The executed evidence below covers only part of what the acceptance text implies; the row stays partial and is NOT ticked. The remaining boundary is stated under Limits.", "",
    "Acceptance and limits side by side:", "", `- Acceptance: "${row.acceptance}"`, ...(row.reading ? ["- My reading of it: " + row.reading] : []), ...row.limits.map(limit => "- Limit: " + limit), "");
  lines.push("## What changed", "", row.summary, "", "Files:", "", bullets(row.changed), "");
  lines.push("## Unit and build gates", "");
  for (const suite of row.suites) {
    const path = `${pkg}/${suite.log}`;
    if (existsSync(join(root, path))) { const c = counts(read(path)); lines.push(`- \`${suite.log}\`: ${suite.name} (${suite.note}) - ${c.pass}/${c.tests} passed, ${c.fail} failed.`); }
    else lines.push(`- \`${suite.log}\`: not yet captured.`);
  }
  const fullPath = `${pkg}/tests/src-tests.log`;
  if (existsSync(join(root, fullPath))) { const t = fullTotal(read(fullPath)); lines.push(`- \`tests/src-tests.log\`: the standing source suite (\`node scripts/run-src-tests.mjs\`) ran ${t.tests} tests in ${t.batches} batches with ${t.fail} failures.`); }
  const tcPath = `${pkg}/tests/typecheck-and-build.log`;
  if (existsSync(join(root, tcPath))) { const text = read(tcPath); const exits = [...text.matchAll(/^exit: (\d+)/gm)].map(m => m[1]); lines.push(`- \`tests/typecheck-and-build.log\`: \`npm run typecheck\` exit ${exits[0] ?? "?"}; \`vite build\` exit ${exits[1] ?? "?"} (the database migration step is not run: \`DATABASE_URL\` is unset).`); }
  lines.push("", "Tests were broken on purpose and watched failing:", "", bullets(row.red), "");
  lines.push("## Browser evidence", "");
  if (evidence) {
    lines.push(`The harness is \`${pkg}/browser/${row.harness}.mjs\` (real pointer and keyboard events in Chromium ${evidence.browser?.version ?? ""}). The result is \`${jsonPath}\`: result **${evidence.result}**, ${evidence.runs.length} runs, ${evidence.screenshots.length} screenshots, ${evidence.browserErrors.length} browser console or page errors${evidence.source ? `, source commit \`${evidence.source.commit}\`, source.changes ${evidence.source.changes ? "(" + JSON.stringify(evidence.source.changes) + ")" : "empty"}` : ""}.`, "");
  } else lines.push(`The harness is \`${pkg}/browser/${row.harness}.mjs\`; its result file has not been captured yet.`, "");
  lines.push(bullets(row.browser), "");
  if (evidence) {
    lines.push("Inspected captures:", "");
    for (const shot of evidence.screenshots) lines.push(`- \`${pkg}/${shot.file}\` (${shot.viewport.width}x${shot.viewport.height}, SHA-256 \`${shot.sha256.slice(0, 16)}...\`) - ${shot.kind}`);
    lines.push("");
  }
  lines.push("Fixtures and tests are synthetic: invented suppliers, rates and ids only; no customer plan, address, model or source document is involved.", "");
  const fixtures = (evidence?.fixtures ?? evidence?.fixture) ? Object.values(evidence.fixtures ?? { f: evidence.fixture }) : [];
  if (fixtures.length) { lines.push("Fixture hashes:", ""); for (const f of fixtures) if (f?.path) lines.push(`- \`${f.path}\` SHA-256 \`${f.sha256}\``); lines.push(""); }
  lines.push("## Limits", "", bullets(row.limits), "", "Development browser only. No production, native or hardware claim. Jev review is pending and no Jev approval is claimed.", "");
  lines.push("## Register", "", `The row is ${row.state === "verified" ? "ticked as verified" : "left unticked with state partial"} in \`PROFESSIONAL-A-Z-CHECKLIST.md\`. The state table, the reconciliation line, the checked-row list, \`planning/professional-coverage/validation.json\`, the crosswalk test expectations and the generated \`public/industry-coverage/*\` are moved together by the proof commit; the exact counts are in that commit and in the walkthrough entry.`, "");
  lines.push("## Commit-pinned verification", "", "`verify.mjs` pins the H0 code commit and this row's proof commit, recomputes the fixture and screenshot hashes from the git blobs, and checks the logs, the browser journey, the register row and this record. Its result is recorded in `verification.log`.", "");
  const out = join(dir, `${id}.md`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, lines.join("\n"));
  console.log("wrote " + out.replace(root, "").replaceAll("\\", "/"));
}
