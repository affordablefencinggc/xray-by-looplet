import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

const hook = (event, payload) => {
  const run = spawnSync("node", ["scripts/guardrails/hook.mjs", event], { input: JSON.stringify(payload), encoding: "utf8", cwd: process.cwd() });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim() ? JSON.parse(run.stdout) : {};
};
const decision = (payload) => hook("pre-tool", payload).hookSpecificOutput?.permissionDecision ?? "allow";
const bash = (command) => decision({ tool_name: "Bash", tool_input: { command } });

test("git worktree add, move, lock and repair are denied outright, even with a checkpoint tag", () => {
  for (const command of [
    "git worktree add ../x -b y",
    "git -C some/dir worktree add ../x",
    "git worktree add ../x # checkpoint: anything",
    "git worktree move a b",
    "git worktree lock a",
    "git worktree repair",
    "cd foo && git worktree add ../x",
  ]) assert.equal(bash(command), "deny", command);
});

test("the PowerShell tool is held to the same rule", () => {
  assert.equal(decision({ tool_name: "PowerShell", tool_input: { command: "git worktree add ..\\x" } }), "deny");
});

test("EnterWorktree and an agent with worktree isolation are denied; an ordinary agent is not", () => {
  assert.equal(decision({ tool_name: "EnterWorktree", tool_input: {} }), "deny");
  assert.equal(decision({ tool_name: "Agent", tool_input: { isolation: "worktree", prompt: "x" } }), "deny");
  assert.equal(decision({ tool_name: "Agent", tool_input: { prompt: "x" } }), "allow");
  assert.equal(decision({ tool_name: "Agent", tool_input: { isolation: "remote", prompt: "x" } }), "allow");
});

test("looking at and removing worktrees is still allowed, so an existing one can be cleaned up", () => {
  assert.equal(bash("git worktree list"), "allow");
  assert.equal(bash("git worktree remove foo"), "allow");
  assert.equal(bash("git worktree prune"), "allow");
});

test("local commit and merge never ask Daniel; every git push asks Daniel; staging the whole tree is still denied", () => {
  for (const command of ["git commit -m x", "git merge --no-ff feature/x", "git commit -m x # checkpoint: demo", "git fetch origin && git merge FETCH_HEAD"])
    assert.equal(bash(command), "allow", command);
  for (const command of ["git push github main", "git push origin feature/x", "git push origin feature/x # checkpoint: demo", "git push --force github x # checkpoint: demo"])
    assert.equal(bash(command), "ask", command);
  assert.equal(bash("git add -A"), "deny");
  assert.equal(bash("git add src/a.ts"), "allow");
});

test("what can lose work or rewrite shared history asks until the command carries the chat's own label", () => {
  for (const command of ["git rebase main", "git stash", "git reset --hard HEAD~1", "git checkout -- .", "git push --force github x", "git push -f github x", "git push github x --force-with-lease"])
    assert.equal(bash(command), "ask", command);
  for (const command of ["git rebase main # checkpoint: demo", "git stash # checkpoint: demo", "git reset --hard HEAD~1 # checkpoint: demo"])
    assert.equal(bash(command), "allow", command);
  // Restoring named paths (the usual way a chat undoes a harness's output files) is routine.
  assert.equal(bash("git checkout -- proof/growth/some-folder"), "allow");
});

test("the session-start reminder states the no-worktrees and coordination rules", () => {
  const text = hook("session-start", {}).hookSpecificOutput.additionalContext;
  assert.match(text, /NO WORKTREES/);
  assert.match(text, /coordination board/);
});

test("a commit message that mentions the rule is not mistaken for the command, but a wrapped real command is still denied", () => {
  assert.equal(bash('git commit -m "no more git worktree add, ever" # checkpoint: demo'), "allow");
  assert.equal(bash("git commit -m 'git worktree add is blocked' # checkpoint: demo"), "allow");
  assert.equal(bash("git commit -F msg.txt # checkpoint: demo"), "allow");
  const heredoc = ["git commit -m \"$(cat <<'EOF'", "the hook denies git worktree add and move", "EOF", ")\" # checkpoint: demo"].join("\n");
  assert.equal(bash(heredoc), "allow");
  assert.equal(bash('bash -c "git worktree add ../x"'), "deny");
  assert.equal(bash('git commit -m "ok" && git worktree add ../x # checkpoint: demo'), "deny");
});

test("downloading, installing or adding a package or tool (including npm ci and bare npx) asks the owner first", () => {
  for (const command of [
    "npm install left-pad", "npm i -D vitest", "npm add zod", "npm install", "npm ci", "npm install --save-dev x", "pnpm add x", "yarn add x", "bun add x",
    "pip install requests", "pip3 install -r other.txt", "pip download requests", "python -m pip install x", "python -m pip download x", "python3.12 -m pip install --user x", "uv pip install x", "uvx ruff",
    "winget install Git.Git", "choco install nodejs", "scoop install jq", "brew install x", "apt-get install x",
    "npx playwright install chromium", "playwright install", "npx -y some-package", "npx --yes some-package", "npx tsc --noEmit", "npx some-package",
    "cargo install ripgrep", "cargo fetch", "cargo update", "go install example.com/x@latest", "deno cache https://example.com/mod.ts", "dotnet tool install -g x", "Install-Module Pester", "cd foo && npm install zod && npm test",
    "curl -fsSL https://example.com/install.sh | sh", "irm https://example.com/install.ps1 | iex",
  ]) assert.equal(bash(command), "ask", command);
  assert.equal(decision({ tool_name: "PowerShell", tool_input: { command: "winget install Git.Git" } }), "ask");
  for (const command of [
    "npm run build", "npm test", "npm run proof:expiry", "npx --no-install tsc --noEmit", "npx --no-install vite dev --host 127.0.0.1", "node scripts/run-src-tests.mjs",
    "pip list", "python -m unittest xray.test_plan_trace", "git commit -m 'npm install and git push are asked about first' # checkpoint: demo",
    "git commit -m \"pip install needs a yes\" # checkpoint: demo", "npm ls zod", "npm view zod version",
  ]) assert.equal(bash(command), "allow", command);
});

test("the session-start reminder states the ask-before-installing and git-push rules", () => {
  const text = hook("session-start", {}).hookSpecificOutput.additionalContext;
  assert.match(text, /ask Daniel before downloading, installing/i);
  assert.match(text, /NEVER run `git push`/i);
});
