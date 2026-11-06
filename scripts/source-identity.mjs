/**
 * Z-01: what source a build (or a running development server) came from: the commit, and whether the working tree had changes on top of it.
 *
 * A build made from a tree with uncommitted changes is not the commit it names. So the identity carries the number of changed files and a
 * SHA-256 over exactly those changes: `git diff HEAD --binary` (every tracked change, staged or not) followed by each untracked file's path
 * and bytes, in path order. Two trees with the same commit and the same changes give the same hash; any other change gives another.
 * Ignored files (node_modules, build output) are not source and are not counted.
 *
 * `sourceChanges` is the same reading of the tree with the changes themselves kept: each changed path with its git status, and the exact bytes
 * the hash is taken over. `sourceIdentity` is derived from it, so the hash and the bytes can never disagree.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The uncommitted changes of the tree at `root`, or null when it is not a git working tree (or git is not available).
 *   entries: one per changed file, `{ status, path }` with git's two-letter porcelain status (" M" edited, "??" untracked, " D" deleted, "R " renamed ...),
 *            plus `from` for a rename or copy and `bytes` (how many bytes of the file the hash covers) for an untracked file;
 *   bytes:   the exact bytes `diffSha256` covers: `git diff HEAD --binary`, then "\nuntracked <path>\n" and the file's bytes for each untracked file, in path order;
 *   trackedDiffBytes: how many of those bytes are the git diff (the rest are the untracked files).
 */
export function sourceChanges(root) {
  const git = (args, buffer = false) => execFileSync("git", args, { cwd: root, encoding: buffer ? "buffer" : "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  try {
    const commit = git(["rev-parse", "HEAD"]).trim();
    if (!/^[0-9a-f]{40}$/.test(commit)) return null;
    // With -z a rename or copy is followed by its old path as a separate entry, which is not a file of its own.
    const parts = git(["status", "--porcelain=v1", "--untracked-files=all", "-z"]).split("\0");
    const entries = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!/^[ MADRCU?!]{2} /.test(part)) continue;
      const entry = { status: part.slice(0, 2), path: part.slice(3) };
      if ((entry.status[0] === "R" || entry.status[0] === "C") && parts[i + 1]) entry.from = parts[++i];
      entries.push(entry);
    }
    if (!entries.length) return { commit, changedFiles: 0, diffSha256: null, entries, bytes: Buffer.alloc(0), trackedDiffBytes: 0 };
    const chunks = [git(["diff", "HEAD", "--binary"], true)];
    const trackedDiffBytes = chunks[0].length;
    for (const entry of entries.filter((e) => e.status === "??").sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
      let body;
      try { body = readFileSync(join(root, entry.path)); } catch { body = Buffer.from("unreadable"); }
      entry.bytes = body.length;
      chunks.push(Buffer.from(`\nuntracked ${entry.path}\n`), body);
    }
    const bytes = Buffer.concat(chunks);
    return { commit, changedFiles: entries.length, diffSha256: createHash("sha256").update(bytes).digest("hex"), entries, bytes, trackedDiffBytes };
  } catch {
    return null;
  }
}

/** The identity of the source at `root`, or null when it is not a git working tree (or git is not available). */
export function sourceIdentity(root) {
  const found = sourceChanges(root);
  return found ? { commit: found.commit, changedFiles: found.changedFiles, diffSha256: found.diffSha256 } : null;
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
