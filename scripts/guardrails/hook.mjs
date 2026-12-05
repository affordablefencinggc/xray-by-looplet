#!/usr/bin/env node
// X-Ray skill guardrails — harness-enforced rules from .agents/skills/{ledger,xray-engine,fast-cdp-testing}.
// Runs as a Claude Code hook (see .claude/settings.json). Model-independent: the harness applies it to any model.
// Usage: node scripts/guardrails/hook.mjs <session-start|pre-tool|stop>   (hook JSON on stdin)
import fs from 'node:fs';
import path from 'node:path';

const event = process.argv[2];
const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const input = readStdin();

const RULES = [
  'Never `git add -A`, `git add .` or `git add --all`; stage explicit paths only (ledger skill).',
  'Name your own checkpoint: end destructive git commands (rebase, stash, reset --hard, checkout -- .) with `# checkpoint: <name>` (a label you choose).',
  'GitHub pushes (Daniel, 2026-12-05): NEVER run `git push` without Daniel\'s explicit "push" + a pre-push malware (`check-banned-dependencies.mjs`, `check-build-bootstrap-integrity.mjs`), config-integrity, and secret diff audit.',
  'NO WORKTREES, at all (Daniel, 2026-10-24): never `git worktree add|move|lock|repair`, never EnterWorktree, never an agent with isolation "worktree". Work on a feature branch; to work in parallel use a separate `git clone`.',
  'Before editing, read the coordination board (`node scripts/coord/board.mjs status`) and claim your files; if another chat has claimed a file you need, stop and wait for their message (see CLAUDE.md, Working rules for chats).',
  'Package installs (Daniel, 2026-12-05): ask Daniel before downloading, installing, adding or upgrading any package or tool (npm/pnpm/yarn/bun install/ci/add/update, bare npx without --no-install, pip/uv/cargo/go/deno/winget/choco/scoop/brew, browser downloads, curl|sh, irm|iex). Say what, from where and why, and wait for his yes.',
  'Never kill a process you do not own; stop owned processes only through an identity-checked cleanup script (AGENTS.project.md 10-minute rule).',
  'Nothing is done without a code diff plus executed/inspected proof (runner report + screenshot under proof/growth or screenshots/growth).',
  'LATEST-VERIFIED-BUILD.md changes only after every gate including native shutdown passes.',
];

if (event === 'session-start') {
  const skills = ['ledger', 'xray-engine', 'fast-cdp-testing']
    .map(name => path.join(root, '.agents', 'skills', name, 'SKILL.md'))
    .filter(p => fs.existsSync(p))
    .map(p => path.relative(root, p).replace(/\\/g, '/'));
  out({
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext:
        `X-Ray guardrails (harness-enforced, apply to every model):\n- ${RULES.join('\n- ')}\nRepo skills to read before building: ${skills.join(', ')}. Ledger: AZ-WAVE3-LEDGER.md; proof ledger: walkthrough.md.`,
    },
  });
}

if (event === 'pre-tool') {
  const tool = input.tool_name || '';
  const ti = input.tool_input || {};
  if (tool === 'Bash' || tool === 'PowerShell') {
    const cmd = String(ti.command || '');
    const checkpoint = /#\s*checkpoint:\s*\S+/i.test(cmd);
    if (/\bgit\s+(add\s+(-A\b|--all\b|\.(\s|$))|add\s+.*\s-A\b)/.test(cmd)) {
      deny(`Blocked by X-Ray guardrails: "git add -A/." stages the shared tree. Stage explicit paths (ledger skill).`);
    }
    if (/\bgit\b[^\n;&|]*\bworktree\s+(add|move|lock|unlock|repair)\b/.test(withoutCommitMessages(cmd))) {
      deny(`Blocked by X-Ray guardrails: no worktrees, at all (Daniel, 2026-10-24). Work on a feature branch in a normal checkout, or use a separate git clone. Removing an existing worktree (git worktree remove) is allowed.`);
    }
    if (installsPackage(cmd)) {
      ask(`X-Ray guardrails: downloading, installing, or adding any package or tool (including npm ci and bare npx without --no-install) needs Daniel's explicit yes first (2026-12-05 standing security order). Say what, from where and why, then wait.`);
    }
    if (/\bgit\b[^\n;&|]*\bpush\b/.test(withoutCommitMessages(cmd))) {
      ask(`X-Ray guardrails: git push requires Daniel's explicit "push" AND a pre-push malware (check-banned-dependencies.mjs, check-build-bootstrap-integrity.mjs), config-integrity, and secret diff audit (2026-12-05 standing security order).`);
    }
    // commit and merge are local branch work; destructive commands that can lose work or rewrite history still need a checkpoint label.
    if (/\bgit\s+(rebase|stash|reset\s+--hard|checkout\s+--\s+\.(\s|$))/.test(cmd) && !checkpoint) {
      ask(`X-Ray guardrails: this can lose work or rewrite shared history. Add "# checkpoint: <name>" to the command (you name it) once you are sure.`);
    }
    if (/\b(taskkill|Stop-Process|kill\s+(-9|-KILL|-TERM)?\s*\d+|pkill|killall)\b/i.test(cmd) && !/cleanup[\w-]*\.(ps1|mjs|sh)/i.test(cmd)) {
      ask(`X-Ray guardrails: process termination must go through an identity-checked cleanup script (e.g. proof/growth/<stage>/cleanup-owned.ps1); never kill processes you do not own.`);
    }
  }
  if (tool === 'EnterWorktree' || (tool === 'Agent' && String(ti.isolation || '') === 'worktree')) {
    deny(`Blocked by X-Ray guardrails: no worktrees, at all (Daniel, 2026-10-24). Use a feature branch in a normal checkout or a separate git clone.`);
  }
  if ((tool === 'Write' || tool === 'Edit') && /LATEST-VERIFIED-BUILD\.md$/i.test(String(ti.file_path || ''))) {
    ask(`X-Ray guardrails: LATEST-VERIFIED-BUILD.md changes only after every gate including native graceful shutdown passed. Confirm the shutdown evidence path before proceeding.`);
  }
  out({});
}

if (event === 'stop') {
  if (input.stop_hook_active) out({});
  const text = lastAssistantText(input.transcript_path);
  const claimsDone = /\b(marked|mark(?:ing)?|is|now|slice|SC-\d+)\s*(?:\[?done\]?|complete[d]?|finished|verified|accepted|passed)\b/i.test(text);
  const hasProof = /(proof\/growth\/|screenshots\/growth\/|proof\/growth\/runner\/|\.png\b|tests?\s+\d+.*pass\s+\d+|exit\s*(code)?\s*0)/i.test(text);
  if (claimsDone && !hasProof) {
    out({
      decision: 'block',
      reason: 'X-Ray proof standard: the reply claims completion but cites no proof (runner report, screenshot path or executed test output). Add the evidence paths or mark the item open/blocked.',
    });
  }
  out({});
}

out({});

/** Whether a command downloads, installs, adds or upgrades a package or tool (2026-12-05 standing security order). Includes `npm ci` and bare `npx` without `--no-install`. */
function installsPackage(command) {
  // Only a commit's own message is set aside (it may talk about installing); `python -m pip` has an -m that is not a message, so other commands are read whole.
  const cmd = /\bgit\b[^\n;&|]*\bcommit\b/.test(command) ? withoutCommitMessages(command) : command;
  if (/\bnpx\b/.test(cmd) && !/\bnpx\b[^\n;&|]*--no-install\b/.test(cmd)) {
    return true;
  }
  return [
    /\b(npm|pnpm|yarn|bun)\s+(install|i|ci|add|update|upgrade|up)\b/,
    /\bpip3?\s+(install|download)\b/, /\bpython[0-9.]*\s+-m\s+pip\s+(install|download)\b/, /\buv\s+(pip\s+install|add|tool\s+install)\b/, /\buvx\b/,
    /\b(winget|choco|scoop|brew)\s+install\b/, /\bapt(-get)?\s+install\b/,
    /\bplaywright\s+install\b/,
    /\bcargo\s+(install|fetch|update)\b/, /\bgo\s+install\b/, /\bdeno\s+cache\b/,
    /\bdotnet\s+tool\s+install\b/, /\bInstall-(Module|Package|Script)\b/i,
    /\b(curl|wget)\b[^\n|]*\|\s*(ba)?sh\b/, /\b(irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b[^\n|]*\|\s*(iex|Invoke-Expression)\b/i,
  ].some((pattern) => pattern.test(cmd));
}

/** A commit message may talk about worktrees; only the command itself counts. Drops heredoc bodies and the text of -m / --message. */
function withoutCommitMessages(cmd) {
  return cmd
    .replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2\b/g, ' ')
    .replace(/(?:\s-m|\s--message)(?:\s+|=)(?:"(?:[^"\\]|\\.)*"|'[^']*'|\S+)/g, ' ');
}
function readStdin() {
  try { const raw = fs.readFileSync(0, 'utf8'); return raw.trim() ? JSON.parse(raw) : {}; } catch { return {}; }
}
function out(obj) { process.stdout.write(JSON.stringify(obj)); process.exit(0); }
function deny(reason) { out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }); }
function ask(reason) { out({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason } }); }
function lastAssistantText(transcriptPath) {
  try {
    const lines = fs.readFileSync(transcriptPath, 'utf8').split('\n').filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      let rec; try { rec = JSON.parse(lines[i]); } catch { continue; }
      const msg = rec.message || rec;
      if ((rec.type === 'assistant' || msg.role === 'assistant') && Array.isArray(msg.content)) {
        const t = msg.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
        if (t.trim()) return t;
      }
    }
  } catch { /* no transcript: never block */ }
  return '';
}
