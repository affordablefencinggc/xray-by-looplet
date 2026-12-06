#!/usr/bin/env node
/**
 * X-Ray by Looplet pre-push secret and forbidden-file scanner.
 * Reads git pre-push stdin lines (<localRef> <localSha> <remoteRef> <remoteSha>)
 * and scans every outgoing commit range for committed .env/key files and leaked
 * credentials/tokens before allowing a push.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ZERO_SHA = "0".repeat(40);

const FORBIDDEN_PATH_PATTERNS = [
  { label: "dotenv file", re: /(^|\/)\.env($|\.(?!example$|sample$|template$).+)/i },
  { label: "private key file", re: /(^|\/)(id_rsa|id_ed25519|id_ecdsa)(\.pub)?$|(^|\/)[^/]+\.(pem|p12|pfx|key)$/i },
  { label: "service-account credentials", re: /(^|\/)(service-account[^/]*\.json|credentials\.json)$/i },
];

const SECRET_LINE_PATTERNS = [
  { label: "OpenAI/Anthropic sk- key", re: /(?<![A-Za-z0-9_-])sk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/ },
  { label: "GitHub classic PAT", re: /(?<![A-Za-z0-9_-])ghp_[A-Za-z0-9]{20,}/ },
  { label: "GitHub fine-grained PAT", re: /(?<![A-Za-z0-9_-])github_pat_[A-Za-z0-9_]{20,}/ },
  { label: "Google API key", re: /(?<![A-Za-z0-9_-])AIza[0-9A-Za-z_-]{35}/ },
  { label: "Firecrawl API key", re: /(?<![A-Za-z0-9_-])fc-[0-9a-f]{24,}/ },
  { label: "xAI API key", re: /(?<![A-Za-z0-9_-])xai-[A-Za-z0-9]{20,}/ },
  { label: "PEM private key block", re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
  {
    label: "hardcoded provider secret assignment",
    re: /\b(?:SUPABASE_SERVICE_ROLE_KEY|FIRECRAWL_API_KEY|ANTHROPIC_API_KEY|OPENAI_API_KEY|XAI_API_KEY|OPENROUTER_API_KEY)\s*=\s*["']?[A-Za-z0-9._-]{16,}["']?/,
  },
];

export function parsePushLines(stdinText) {
  const refs = [];
  for (const rawLine of String(stdinText ?? "").split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 4) continue;
    const [localRef, localSha, remoteRef, remoteSha] = parts;
    if (localSha === ZERO_SHA) continue;
    refs.push({ localRef, localSha, remoteRef, remoteSha });
  }
  return refs;
}

export function scanChangedPathsForForbiddenFiles(paths) {
  const findings = [];
  for (const filePath of paths) {
    const normalized = String(filePath).replaceAll("\\", "/").trim();
    if (!normalized) continue;
    for (const rule of FORBIDDEN_PATH_PATTERNS) {
      if (rule.re.test(normalized)) {
        findings.push({ file: normalized, label: rule.label });
        break;
      }
    }
  }
  return findings;
}

export function scanDiffForSecrets(diffText) {
  const findings = [];
  let currentFile = "(unknown)";
  for (const line of String(diffText ?? "").split(/\r?\n/)) {
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice(6).trim();
      continue;
    }
    if (!line.startsWith("+") || line.startsWith("+++")) continue;
    // Skip synthetic test fixtures asserting secret detection itself
    if (currentFile === "scripts/pre-push-security.test.mjs") continue;
    const added = line.slice(1);
    for (const rule of SECRET_LINE_PATTERNS) {
      if (rule.re.test(added)) {
        findings.push({
          file: currentFile,
          label: rule.label,
          preview: added.trim().slice(0, 60),
        });
        break;
      }
    }
  }
  return findings;
}

function runGit(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

function resolveDiffArgs(ref, cwd) {
  if (ref.remoteSha && ref.remoteSha !== ZERO_SHA) {
    try {
      runGit(["cat-file", "-e", `${ref.remoteSha}^{commit}`], cwd);
      return [`${ref.remoteSha}..${ref.localSha}`];
    } catch {
      // Fall through if remoteSha is not locally fetched
    }
  }
  // Brand-new branch: diff from merge-base against existing remote heads if possible, else root commit
  const revList = runGit(["rev-list", "--max-count=200", ref.localSha, "--not", "--remotes"], cwd)
    .split(/\r?\n/)
    .filter(Boolean);
  if (revList.length === 0) return null;
  const oldest = revList[revList.length - 1];
  try {
    const parent = runGit(["rev-parse", `${oldest}^`], cwd).trim();
    return [`${parent}..${ref.localSha}`];
  } catch {
    return ["--root", ref.localSha];
  }
}

export function runPrePushSecurityCheck({ pushLines, cwd = process.cwd() }) {
  const refs = parsePushLines(pushLines);
  const forbiddenFiles = [];
  const secretFindings = [];

  for (const ref of refs) {
    const diffRange = resolveDiffArgs(ref, cwd);
    if (!diffRange) continue;

    const changedPaths = runGit(["diff", "--name-only", "--diff-filter=AM", ...diffRange], cwd)
      .split(/\r?\n/)
      .filter(Boolean);
    forbiddenFiles.push(...scanChangedPathsForForbiddenFiles(changedPaths));

    const diffText = runGit(["diff", "--unified=0", ...diffRange, "--", ".", ":!*.png", ":!*.jpg", ":!*.pdf", ":!*.zip"], cwd);
    secretFindings.push(...scanDiffForSecrets(diffText));
  }

  return {
    ok: forbiddenFiles.length === 0 && secretFindings.length === 0,
    checkedRefs: refs.length,
    forbiddenFiles,
    secretFindings,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const stdinText = fs.readFileSync(0, "utf8");
  const result = runPrePushSecurityCheck({ pushLines: stdinText, cwd: process.cwd() });
  if (!result.ok) {
    for (const f of result.forbiddenFiles) {
      console.error(`  [FORBIDDEN FILE] ${f.file} (${f.label})`);
    }
    for (const s of result.secretFindings) {
      console.error(`  [SECRET MATCH] ${s.file}: ${s.label}`);
    }
    process.exit(1);
  }
  console.log(`Pre-push secret & file scan passed (${result.checkedRefs} ref(s) scanned, 0 findings).`);
}
