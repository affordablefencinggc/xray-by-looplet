// Usage: node stage-slice.mjs --files a,b,c --suite <test path> [--after <existing manifest suite path>] [--apply]
// Stages one slice's code commit: the listed files, plus the manifest blob built from HEAD's exact text with only this
// slice's suite line inserted after the given anchor line. Other lanes' manifest lines stay unstaged. Dry run by default.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const git = (args, input) => execFileSync("git", args, { cwd: root, encoding: "utf8", input, maxBuffer: 1 << 28 });
const arg = (name) => { const i = process.argv.indexOf("--" + name); return i < 0 ? null : process.argv[i + 1]; };
const files = (arg("files") ?? "").split(",").filter(Boolean), suite = arg("suite"), after = arg("after"), apply = process.argv.includes("--apply");
if (!files.length || !suite) throw Error("Usage: stage-slice.mjs --files a,b --suite <path> [--after <path>] [--apply]");
if (git(["diff", "--cached", "--name-only"]).trim()) throw Error("The index is not empty:\n" + git(["diff", "--cached", "--name-only"]));

const head = git(["show", "HEAD:scripts/src-test-files.json"]);
const eol = head.includes("\r\n") ? "\r\n" : "\n";
const lines = head.split(/\r?\n/);
const line = `  "${suite}",`;
if (lines.some(l => l.trim() === line.trim())) throw Error("HEAD already lists " + suite);
let at = after ? lines.findIndex(l => l.includes(`"${after}"`)) : -1;
if (after && at < 0) throw Error("anchor not in HEAD manifest: " + after);
if (at < 0) at = lines.findIndex(l => l.trim() === "]") - 1;
lines.splice(at + 1, 0, line);
const text = lines.join(eol);
JSON.parse(text);
console.log(`files (${files.length}):\n  ${files.join("\n  ")}\nmanifest: + ${suite} after ${after ?? "(end)"}`);
console.log("modified files in the working tree that will stay unstaged:\n  " + git(["status", "--porcelain"]).split("\n").filter(l => l && !files.some(f => l.endsWith(f)) && !l.includes("proof/growth/2026-10-22-")).join("\n  "));
if (!apply) { console.log("(dry run; pass --apply)"); process.exit(0); }
git(["add", "--", ...files]);
const blob = git(["hash-object", "-w", "--stdin"], text).trim();
git(["update-index", "--add", "--cacheinfo", `100644,${blob},scripts/src-test-files.json`]);
console.log(git(["diff", "--cached", "--stat"]));
