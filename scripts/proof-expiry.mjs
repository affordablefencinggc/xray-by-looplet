// Usage: node scripts/proof-expiry.mjs [--json]
// Lists every row the pricing-rows register calls verified, the code commit its proof was pinned to, and whether any file the row depends on
// has changed since. Exit 1 when a verified row has expired or has no pin: that row must be re-proved (run its harness and verify again)
// or put back to partial before the register keeps claiming it. It reports; it never edits the register.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { evaluateExpiry, parseVerifyPin, summarise } from "./proof-expiry-lib.mjs";

const root = resolve(import.meta.dirname, "..");
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).trim();
const { rows } = await import(new URL("../proof/growth/2026-10-22-az-pricing-rows/rows.mjs", import.meta.url));

const pins = {};
for (const row of Object.values(rows)) {
  if (pins[row.pkg]) continue;
  const file = join(root, row.pkg, "verify.mjs");
  const pin = existsSync(file) ? parseVerifyPin(readFileSync(file, "utf8")) : null;
  if (pin) pins[row.pkg] = pin;
}
const changedFiles = (h0, paths) => (git(["diff", "--name-only", h0, "HEAD", "--", ...paths]) || "").split(/\r?\n/).filter(Boolean);
const results = evaluateExpiry(rows, pins, changedFiles);
for (const r of results.filter(x => x.status === "expired" || x.status === "stale")) r.commits = git(["log", "--format=%h %s", `${r.h0}..HEAD`, "--", ...r.changed]).split(/\r?\n/).filter(Boolean).slice(0, 6);
const summary = summarise(results);

if (process.argv.includes("--json")) console.log(JSON.stringify({ summary, results }, null, 2));
else {
  for (const r of results) {
    console.log(`${r.id.padEnd(5)} ${r.status.padEnd(9)} ${r.status === "expired" || r.status === "stale" ? "changed since " + r.h0.slice(0, 8) + ": " + r.changed.join(", ") : r.status === "current" || r.status === "fresh" ? "code unchanged since " + r.h0.slice(0, 8) : "no pinned verify.mjs for " + r.pkg}`);
    for (const c of r.commits ?? []) console.log("        " + c);
  }
  console.log(`
${summary.verified} verified rows: ${summary.current} current, ${summary.expired} expired, ${summary.unpinned} unpinned. ${summary.partialFresh + summary.partialStale} partial rows with a pinned proof: ${summary.partialFresh} fresh, ${summary.partialStale} stale (they still say partial; what they were proved against has moved).`);
  if (summary.expired || summary.unpinned) console.log("An expired row's proof no longer describes the code it depends on: re-run its harness and verify.mjs, or put the row back to partial.");
}
process.exitCode = summary.expired || summary.unpinned ? 1 : 0;
