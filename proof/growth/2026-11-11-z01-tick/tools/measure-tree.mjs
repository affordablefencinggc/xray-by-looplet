// Z-01: measure what source a working tree is, by this harness's own code, at the moment a server or build starts.
//
//   node measure-tree.mjs <repo root> --out=<file.json>
//
// The definition is the one scripts/source-identity.mjs documents (the commit; every changed file, tracked or untracked, by
// `git status --porcelain=v1 --untracked-files=all`; a SHA-256 over `git diff HEAD --binary` then each untracked file's path and bytes
// in path order). This is a separate implementation of that definition, so a fault in the app's copy (a file it misses) shows up as a
// difference. Ignored files (node_modules, build output) are not source.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function measureTree(root) {
  const git = (args, encoding = "utf8") => execFileSync("git", args, { cwd: root, encoding, maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "ignore"] });
  const commit = git(["rev-parse", "HEAD"]).trim();
  // -z: NUL-separated; a rename or copy entry is followed by its source path as a bare entry, which is not a file of its own.
  const parts = git(["status", "--porcelain=v1", "--untracked-files=all", "-z"]).split("\0");
  const entries = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    const code = part.slice(0, 2), path = part.slice(3);
    entries.push({ code, path });
    if (code[0] === "R" || code[0] === "C") i++;
  }
  if (!entries.length) return { commit, changedFiles: 0, diffSha256: null, entries };
  const hash = createHash("sha256");
  hash.update(git(["diff", "HEAD", "--binary"], "buffer"));
  for (const path of entries.filter((e) => e.code === "??").map((e) => e.path).sort()) {
    hash.update("\nuntracked " + path + "\n");
    hash.update(readFileSync(join(root, path)));
  }
  return { commit, changedFiles: entries.length, diffSha256: hash.digest("hex"), entries };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(process.argv[2] ?? ".");
  const out = (process.argv.find((a) => a.startsWith("--out=")) ?? "").slice(6);
  const measured = { measuredAt: new Date().toISOString(), root, ...measureTree(root) };
  const text = JSON.stringify(measured, null, 2) + "\n";
  if (out) writeFileSync(out, text);
  process.stdout.write(text);
}
