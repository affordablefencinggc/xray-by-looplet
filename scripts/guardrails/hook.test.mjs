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

test("the existing rules still hold: a commit without a checkpoint asks, with one it passes, git add -A is denied", () => {
  assert.equal(bash("git commit -m x"), "ask");
  assert.equal(bash("git commit -m x # checkpoint: demo"), "allow");
  assert.equal(bash("git add -A"), "deny");
  assert.equal(bash("git add src/a.ts"), "allow");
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
