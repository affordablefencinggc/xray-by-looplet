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

test("commit, push and merge never ask Daniel, with or without a checkpoint label; staging the whole tree is still denied", () => {
  for (const command of ["git commit -m x", "git push github main", "git merge --no-ff feature/x", "git commit -m x # checkpoint: demo", "git fetch origin && git merge FETCH_HEAD"])
    assert.equal(bash(command), "allow", command);
  assert.equal(bash("git add -A"), "deny");
  assert.equal(bash("git add src/a.ts"), "allow");
});

test("what can lose work or rewrite shared history asks until the command carries the chat's own label", () => {
  for (const command of ["git rebase main", "git stash", "git reset --hard HEAD~1", "git checkout -- .", "git push --force github x", "git push -f github x", "git push github x --force-with-lease"])
    assert.equal(bash(command), "ask", command);
  for (const command of ["git rebase main # checkpoint: demo", "git stash # checkpoint: demo", "git reset --hard HEAD~1 # checkpoint: demo", "git push --force github x # checkpoint: demo"])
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

test("installing or adding a package or tool asks the owner first; restoring the locked dependencies does not", () => {
  for (const command of [
    "npm install left-pad", "npm i -D vitest", "npm add zod", "npm install", "npm install --save-dev x", "pnpm add x", "yarn add x", "bun add x",
    "pip install requests", "pip3 install -r other.txt", "python -m pip install x", "python3.12 -m pip install --user x", "uv pip install x",
    "winget install Git.Git", "choco install nodejs", "scoop install jq", "brew install x", "apt-get install x",
    "npx playwright install chromium", "playwright install", "npx -y some-package", "npx --yes some-package",
    "cargo install ripgrep", "go install example.com/x@latest", "dotnet tool install -g x", "Install-Module Pester", "cd foo && npm install zod && npm test",
  ]) assert.equal(bash(command), "ask", command);
  assert.equal(decision({ tool_name: "PowerShell", tool_input: { command: "winget install Git.Git" } }), "ask");
  for (const command of [
    "npm ci", "npm run build", "npm test", "npm run proof:expiry", "npx tsc --noEmit", "npx vite dev --host 127.0.0.1", "node scripts/run-src-tests.mjs",
    "pip list", "python -m unittest xray.test_plan_trace", "git commit -m 'npm install is asked about first' # checkpoint: demo",
    "git commit -m \"pip install needs a yes\" # checkpoint: demo", "npm ls zod", "npm view zod version",
  ]) assert.equal(bash(command), "allow", command);
});

test("the session-start reminder states the ask-before-installing rule", () => {
  assert.match(hook("session-start", {}).hookSpecificOutput.additionalContext, /ask Daniel before installing/i);
});
