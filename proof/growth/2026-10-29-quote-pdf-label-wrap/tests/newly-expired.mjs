// Copied unchanged in logic from proof/growth/2026-10-29-e08-component-csv/tests/newly-expired.mjs (w-quality, 2026-10-30). Which ticked rows does THIS branch newly expire? Runs the register-wide expiry check at the branch tip and again, row by row, as if the integration tip were HEAD:
// a row is newly expired here when it is expired at the tip and none of the files that changed since its pin changed up to the integration tip.
// Usage: node proof/growth/2026-10-29-quote-pdf-label-wrap/tests/newly-expired.mjs <integration-tip-commit>
import { execFileSync } from "node:child_process";
const base = process.argv[2];
if (!base || !/^[0-9a-f]{7,40}$/.test(base)) throw new Error("give the integration tip this branch started from");
const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28 });
// proof-expiry exits 1 when a row is expired, which is the answer being asked for: read its output either way.
const expiryOutput = (() => { try { return run(process.execPath, ["scripts/proof-expiry.mjs", "--register", "--json"]); } catch (error) { if (error.stdout) return String(error.stdout); throw error; } })();
const report = JSON.parse(expiryOutput);
const expired = [...report.results.filter((r) => r.status === "expired").map((r) => ({ ...r, where: "pricing-rows" })), ...report.register.results.filter((r) => r.status === "expired").map((r) => ({ ...r, where: "register" }))];
const changedAtBase = (r) => run("git", ["diff", "--name-only", r.h0, base, "--", ...r.changed]).split(/\r?\n/).filter(Boolean);
const rows = expired.map((r) => ({ id: r.id, where: r.where, pin: r.h0.slice(0, 8), changedSincePin: r.changed, alreadyChangedAtBase: changedAtBase(r) }));
const newly = rows.filter((r) => r.alreadyChangedAtBase.length === 0);
console.log(`expired at the branch tip: ${rows.length} rows; already expired at ${base}: ${rows.length - newly.length}; newly expired by this branch: ${newly.length}`);
for (const r of newly) console.log(`NEW  ${r.id.padEnd(5)} pinned ${r.pin}, changed since: ${r.changedSincePin.join(", ")}`);
for (const r of rows.filter((x) => x.alreadyChangedAtBase.length)) console.log(`old  ${r.id.padEnd(5)} pinned ${r.pin}, already changed at ${base}: ${r.alreadyChangedAtBase.join(", ")}`);
