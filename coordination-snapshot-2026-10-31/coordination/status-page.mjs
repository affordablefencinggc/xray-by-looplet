// Live finish-line page. Run: node status-page.mjs [--loop]
// Writes C:\repos\xray-coordination\status.html from the register, git, the board, the outbox and the Chrome findings.
// The page reloads itself every 60 seconds; with --loop this script rewrites it every 60 seconds.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";

const COORD = "C:\\repos\\xray-coordination";
const REPO = "C:\\repos\\xray-engine";
const BRANCH = "codex/automatic-live-plan-trace-20261017";
const CLONES = [
  ["Codex A (electrical)", "xray-engine-codex-t2"], ["Codex B (3D review)", "xray-engine-codex-b"], ["Chrome checker", "xray-engine-codex-chrome"],
  ["w-editor", "xray-engine-w-editor"], ["w-plan", "xray-engine-w-plan"], ["w-services", "xray-engine-w-services"], ["w-reprove", "xray-engine-w-reprove"],
  ["w-assistant", "xray-engine-w-assistant"], ["w-lifecycle", "xray-engine-w-lifecycle"], ["w-quality", "xray-engine-w-quality"], ["w-ux", "xray-engine-w-ux"], ["w-storage", "xray-engine-w-storage"],
];
const sh = (cmd, args, cwd = REPO) => { try { return execFileSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const git = (args, cwd = REPO) => sh("git", args, cwd);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ago = (unix) => { const m = Math.round((Date.now() / 1000 - unix) / 60); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min ago` : `${Math.floor(m / 1440)} d ago`; };

function register() {
  const md = readFileSync(join(REPO, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8");
  const rows = [...md.matchAll(/^- \[([ x])\] \*\*([A-Z]{1,2})-(\d{2}) [^\n]*?State: ([a-z-]+)/gm)];
  const states = {}, cats = {};
  let ticked = 0;
  for (const [, x, cat, , state] of rows) {
    states[state] = (states[state] || 0) + 1;
    cats[cat] ??= { total: 0, done: 0 };
    cats[cat].total++;
    if (x === "x") { ticked++; cats[cat].done++; }
  }
  return { total: rows.length, ticked, states, cats };
}

function expiry() {
  try {
    const out = JSON.parse(execFileSync("node", ["scripts/proof-expiry.mjs", "--register", "--json"], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] }));
    return { pricing: out.summary, reg: out.register.summary, expired: out.register.results.filter((r) => r.status === "expired").map((r) => r.id) };
  } catch (e) {
    try { const out = JSON.parse(e.stdout); return { pricing: out.summary, reg: out.register.summary, expired: out.register.results.filter((r) => r.status === "expired").map((r) => r.id) }; } catch { return null; }
  }
}

function clones() {
  return CLONES.map(([name, dir]) => {
    const p = join("C:\\repos", dir);
    if (!existsSync(p)) return { name, missing: true };
    const [sha, unix, subject] = git(["log", "-1", "--format=%h%x09%ct%x09%s"], p).split("\t");
    const status = git(["status", "--porcelain"], p).split(/\r?\n/).filter(Boolean);
    return { name, branch: git(["branch", "--show-current"], p), sha, unix: Number(unix), subject, changed: status.filter((l) => !l.startsWith("??")).length, untracked: status.filter((l) => l.startsWith("??")).length };
  });
}

function board() {
  const text = sh("node", ["scripts/coord/board.mjs", "status"]);
  const claims = [];
  for (const block of text.split(/\r?\n(?=\S+ on )/)) {
    const head = block.match(/^(\S+) on (\S+)/m);
    if (!head) continue;
    claims.push({ chat: head[1], branch: head[2], plan: block.match(/plan: (.*)/)?.[1] ?? "", stale: /STALE/.test(block) });
  }
  return claims;
}

const lastLines = (file, n, filter = () => true) => existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim() && filter(l)).slice(-n) : [];

function render() {
  const now = new Date();
  const stamp = now.toLocaleString("en-AU", { timeZone: "Australia/Brisbane", dateStyle: "medium", timeStyle: "short" });
  const reg = register(), exp = expiry(), cl = clones(), claims = board();
  const tip = git(["log", "-1", "--format=%h %ct", BRANCH]).split(" ");
  const remote = git(["ls-remote", "github", BRANCH]).slice(0, 8);
  const commits = git(["log", "--first-parent", "-12", "--format=%h%x09%ct%x09%s", BRANCH]).split(/\r?\n/).filter(Boolean).map((l) => l.split("\t"));
  const outbox = lastLines(join(COORD, "codex-outbox.md"), 8, (l) => /^\d{4}-\d\d-\d\d/.test(l));
  const findings = lastLines(join(COORD, "chrome-findings.md"), 12, (l) => /^\d{4}-\d\d-\d\d \d\d:\d\d \|/.test(l));
  const inbox = lastLines(join(COORD, "codex-inbox.md"), 5, (l) => /^\d{4}-\d\d-\d\d/.test(l));
  const open = reg.total - reg.ticked;
  const pct = ((reg.ticked / reg.total) * 100).toFixed(1);
  const stateOrder = ["verified", "partial", "gap", "dependency-blocked", "planned", "failed", "in-progress", "not-assessed"];
  const cutoff = (s, n) => (s.length > n ? s.slice(0, n - 1) + "..." : s);

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="60">
<title>X-Ray Finish Line</title>
<style>
:root{--bg:#f6f4ef;--card:#fffdf8;--ink:#1d1c1a;--muted:#6b6862;--line:#e3dfd6;--ok:#2f7d4f;--warn:#b26b00;--bad:#b3261e;--bar:#1d1c1a}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--card:#1e1d1b;--ink:#ece9e2;--muted:#a19d95;--line:#33312d;--ok:#6fc28f;--warn:#e0a54a;--bad:#ee7b72;--bar:#ece9e2}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:1100px;margin:0 auto;padding:20px 16px 40px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:0 0 10px}
.sub{color:var(--muted);margin:4px 0 18px}.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;margin-bottom:14px}
.big{font-size:28px;font-weight:650}.label{color:var(--muted);font-size:12px}
.bar{height:10px;background:var(--line);border-radius:5px;overflow:hidden;margin:10px 0 4px}.bar>i{display:block;height:100%;background:var(--bar)}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 8px;border-top:1px solid var(--line);vertical-align:top}th{color:var(--muted);font-weight:500;font-size:12px}
.mono{font-family:ui-monospace,Consolas,monospace;font-size:12px}.ok{color:var(--ok)}.warn{color:var(--warn)}.bad{color:var(--bad)}
.cats{display:grid;gap:6px;grid-template-columns:repeat(auto-fill,minmax(90px,1fr))}.cat{border:1px solid var(--line);border-radius:6px;padding:6px 8px}
.wrap{overflow-x:auto}ul{margin:0;padding-left:18px}li{margin:3px 0}
</style></head><body><main>
<h1>X-Ray finish line</h1>
<p class="sub">Updated ${esc(stamp)} Brisbane. This page rewrites itself every minute from the register, git, the coordination board and the reports.</p>

<div class="card"><div class="grid">
<div><div class="big">${reg.ticked} / ${reg.total}</div><div class="label">rows verified and ticked (${pct}%)</div></div>
<div><div class="big">${open}</div><div class="label">rows to go</div></div>
${stateOrder.filter((s) => reg.states[s]).map((s) => `<div><div class="big">${reg.states[s]}</div><div class="label">${esc(s)}</div></div>`).join("")}
</div><div class="bar"><i style="width:${pct}%"></i></div></div>

<div class="card"><h2>Is the proof current?</h2>
${exp ? `<p>Pricing package: <b class="${exp.pricing.expired || exp.pricing.unpinned ? "bad" : "ok"}">${exp.pricing.current} of ${exp.pricing.verified} verified rows current</b>, ${exp.pricing.expired} expired, ${exp.pricing.unpinned} unpinned.<br>
Other ticked rows: <b>${exp.reg.current} of ${exp.reg.ticked} current</b>, <span class="${exp.reg.expired ? "warn" : ""}">${exp.reg.expired} expired${exp.expired.length ? " (" + esc(exp.expired.join(", ")) + ")" : ""}</span>, ${exp.reg.noPin} name no code commit yet (being re-run and pinned).</p>` : `<p class="warn">The expiry check did not run this minute.</p>`}
</div>

<div class="card"><h2>Integration</h2>
<p class="mono">${esc(tip[0])} (${tip[1] ? esc(ago(Number(tip[1]))) : ""}) ${remote && tip[0] && remote.startsWith(tip[0].slice(0, 7)) ? '<span class="ok">pushed</span>' : '<span class="warn">not yet pushed</span>'}</p>
<div class="wrap"><table><tr><th>Commit</th><th>When</th><th>What</th></tr>
${commits.map(([h, t, s]) => `<tr><td class="mono">${esc(h)}</td><td>${esc(ago(Number(t)))}</td><td>${esc(cutoff(s, 140))}</td></tr>`).join("")}
</table></div></div>

<div class="card"><h2>The chats</h2><div class="wrap"><table><tr><th>Chat</th><th>Branch</th><th>Last commit</th><th>Changed</th></tr>
${cl.map((c) => c.missing ? "" : `<tr><td>${esc(c.name)}</td><td class="mono">${esc(c.branch)}</td><td><span class="${Date.now() / 1000 - c.unix > 4 * 3600 ? "warn" : ""}">${esc(ago(c.unix))}</span><br><span class="label">${esc(cutoff(c.subject || "", 90))}</span></td><td>${c.changed} edited, ${c.untracked} new</td></tr>`).join("")}
</table></div></div>

<div class="card"><h2>Claimed work (coordination board)</h2><ul>
${claims.map((c) => `<li><b>${esc(c.chat)}</b> <span class="mono">${esc(c.branch)}</span>${c.stale ? ' <span class="warn">STALE</span>' : ""}<br><span class="label">${esc(cutoff(c.plan, 200))}</span></li>`).join("") || "<li>No claims.</li>"}
</ul></div>

<div class="card"><h2>Rows left by category</h2><div class="cats">
${Object.entries(reg.cats).map(([k, v]) => `<div class="cat"><b>${esc(k)}</b> ${v.total - v.done}/${v.total}</div>`).join("")}
</div></div>

<div class="card"><h2>Latest merges and deliveries</h2><ul>
${outbox.reverse().map((l) => `<li>${esc(cutoff(l, 420))}</li>`).join("")}
</ul></div>

<div class="card"><h2>Independent Chrome checks (newest first)</h2><div class="wrap"><table><tr><th>When</th><th>Target</th><th>Result</th><th>What happened</th></tr>
${findings.reverse().map((l) => { const [when, target, result, , what] = l.split(" | "); const cls = /PASS/.test(result) ? "ok" : /FAIL|DEFECT/.test(result) ? "bad" : "warn"; return `<tr><td class="mono">${esc((when || "").slice(11))}</td><td>${esc(target)}</td><td class="${cls}">${esc(result)}</td><td>${esc(cutoff(what || "", 260))}</td></tr>`; }).join("")}
</table></div></div>

<div class="card"><h2>Latest directions from the chief</h2><ul>
${inbox.reverse().map((l) => `<li>${esc(cutoff(l, 360))}</li>`).join("")}
</ul></div>
<p class="label">Plan: C:\\repos\\xray-coordination\\FINISH-LINE.md. Jev review is pending; nothing here claims approval.</p>
</main></body></html>`;
}

function writeOnce() {
  const out = join(COORD, "status.html");
  writeFileSync(out + ".tmp", render());
  renameSync(out + ".tmp", out);
}

writeOnce();
if (process.argv.includes("--loop")) setInterval(() => { try { writeOnce(); } catch (e) { console.error(e.message); } }, 60_000);
