/**
 * Z-01: what source a build (or a running development server) came from: the commit, and whether the working tree had changes on top of it.
 *
 * A build made from a tree with uncommitted changes is not the commit it names. So the identity carries the number of changed files and a
 * SHA-256 over exactly those changes: `git diff HEAD --binary` (every tracked change, staged or not) followed by each untracked file's path
 * and bytes, in path order. Two trees with the same commit and the same changes give the same hash; any other change gives another.
 * Ignored files (node_modules, build output) are not source and are not counted.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The identity of the source at `root`, or null when it is not a git working tree (or git is not available). */
export function sourceIdentity(root) {
  const git = (args, buffer = false) => execFileSync("git", args, { cwd: root, encoding: buffer ? "buffer" : "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  try {
    const commit = git(["rev-parse", "HEAD"]).trim();
    if (!/^[0-9a-f]{40}$/.test(commit)) return null;
    // With -z a rename is followed by its old path as a separate entry; only entries that start with a status are files.
    const status = git(["status", "--porcelain=v1", "--untracked-files=all", "-z"]).split("\0").filter((entry) => /^[ MADRCU?!]{2} /.test(entry));
    if (!status.length) return { commit, changedFiles: 0, diffSha256: null };
    const hash = createHash("sha256");
    hash.update(git(["diff", "HEAD", "--binary"], true));
    const untracked = status.filter((line) => line.startsWith("?? ")).map((line) => line.slice(3)).sort();
    for (const file of untracked) {
      hash.update(`\nuntracked ${file}\n`);
      try { hash.update(readFileSync(join(root, file))); } catch { hash.update("unreadable"); }
    }
    return { commit, changedFiles: status.length, diffSha256: hash.digest("hex") };
  } catch {
    return null;
  }
}

/** The identity as the `VITE_` variables the app reads (empty when there is no identity). */
export function sourceIdentityEnv(identity) {
  if (!identity) return {};
  return {
    VITE_XRAY_SOURCE_COMMIT: identity.commit,
    VITE_XRAY_SOURCE_CHANGED_FILES: String(identity.changedFiles),
    ...(identity.diffSha256 ? { VITE_XRAY_SOURCE_DIFF_SHA256: identity.diffSha256 } : {}),
  };
}
