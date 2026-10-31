// Read-only audit of every folder in C:/repos: is it a git clone, a worktree or plain files, is it clean, is all its work pushed.
import { execFileSync } from "node:child_process";
import { readdirSync, statSync, existsSync, writeFileSync } from "node:fs";
const root = "C:/repos";
const git = (cwd, args) => { try { return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 120000 }).trim(); } catch { return null; } };
const rows = [];
for (const name of readdirSync(root)) {
  const dir = `${root}/${name}`;
  let st; try { st = statSync(dir); } catch { continue; }
  if (!st.isDirectory()) continue;
  const gp = `${dir}/.git`;
  const kind = !existsSync(gp) ? "plain" : statSync(gp).isDirectory() ? "clone" : "worktree";
  const r = { name, kind, mtime: st.mtime.toISOString().slice(0, 16) };
  if (kind !== "plain") {
    const s = git(dir, ["status", "--porcelain"]);
    r.dirty = s === null ? "?" : s ? s.split("\n").length : 0;
    r.branch = git(dir, ["branch", "--show-current"]) || "(detached)";
    const inRemote = git(dir, ["branch", "-r", "--contains", "HEAD"]);
    r.headPushed = inRemote === null ? "?" : inRemote ? "yes" : "NO";
    const unp = git(dir, ["log", "--branches", "--not", "--remotes", "--oneline"]);
    r.unpushedCommits = unp === null ? "?" : unp ? unp.split("\n").length : 0;
    const stash = git(dir, ["stash", "list"]);
    r.stashes = stash === null ? "?" : stash ? stash.split("\n").length : 0;
    r.remote = (git(dir, ["remote", "get-url", "origin"]) || "").replace(/.*github.com[/:]/, "");
  }
  rows.push(r);
  console.log(JSON.stringify(r));
}
writeFileSync("C:/tmp/audit-repos.json", JSON.stringify(rows, null, 1));
console.log("done", rows.length);
