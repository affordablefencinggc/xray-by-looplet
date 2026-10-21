// Usage: node pin-verify.mjs --rows E-05[,E-06...] --h0 <sha> --h1 <sha>
// H2 for the given rows (rows that share a package, E-08 and E-09, are passed together): writes the package's
// commit-pinned verify.mjs, runs it into verification.log, and rewrites the steps files with the H1 hash.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { rows } from "../rows.mjs";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const arg = (name) => { const i = process.argv.indexOf("--" + name); return i < 0 ? null : process.argv[i + 1]; };
const ids = (arg("rows") ?? "").split(",").filter(Boolean), h0 = arg("h0"), h1 = arg("h1");
if (!ids.length || !h0 || !h1) throw Error("Usage: pin-verify.mjs --rows <ID[,ID]> --h0 <sha> --h1 <sha>");
const full = (rev) => spawnSync("git", ["rev-parse", "--verify", rev + "^{commit}"], { cwd: root, encoding: "utf8" }).stdout.trim();
const H0 = full(h0), H1 = full(h1);
if (!H0 || !H1) throw Error("unknown commit");
const pkgs = [...new Set(ids.map(id => rows[id].pkg))];
if (pkgs.length !== 1) throw Error("pass rows of one package at a time");
const pkg = pkgs[0];
const verify = `// Commit-pinned verification for ${ids.join(" and ")}. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): ${H0}
// H1 (proof): ${H1}
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ${JSON.stringify(ids)}, h0: "${H0}", h1: "${H1}" });
`;
writeFileSync(join(root, pkg, "verify.mjs"), verify);
spawnSync("node", ["proof/growth/2026-10-22-az-pricing-rows/tools/gen-steps.mjs", "--h0", H0, "--h1", H1, "--rows", ids.join(",")], { cwd: root, stdio: "inherit" });
const result = spawnSync("node", [join(pkg, "verify.mjs")], { cwd: root, encoding: "utf8" });
const log = `verification of ${ids.join(", ")} at ${new Date().toISOString()}\nH0 ${H0}\nH1 ${H1}\n\n${result.stdout}${result.stderr}`;
writeFileSync(join(root, pkg, "verification.log"), log);
console.log(result.stdout.split("\n").slice(-4).join("\n"));
process.exitCode = result.status ?? 1;
