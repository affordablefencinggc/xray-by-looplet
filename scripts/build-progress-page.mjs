#!/usr/bin/env node
// Builds planning/progress.html: one plain HTML file for the owner. No account, no login, no internet, no script, no external file.
// It shows the numbers, the journey (walk 37 against walk 45 and the audience walks), what Claude and Codex are on and have landed,
// what changed lately, and the newest pictures the browser checks took. The numbers, the merges, the board and the pictures are read from
// the repository each time; the journey cards come from planning/journey-data.json, which is written by hand after each independent walk.
//
//   node scripts/build-progress-page.mjs --write              writes planning/progress.html (pictures linked from the proof folders)
//   node scripts/build-progress-page.mjs --write --portable   also writes planning/progress-portable.html with every picture inside the file
//   node scripts/build-progress-page.mjs                      prints the page to the terminal
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const escapeHtml = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A merge subject as a reader wants it: no checkpoint tag, no "Merge", no branch name in front. */
export function cleanSubject(subject, limit = 170) {
  let text = String(subject ?? "").replace(/\s*#\s*checkpoint:.*$/i, "").trim();
  text = text.replace(/^Merge\s+(codex\s+)?(feature\/[\w./-]+)?\s*:?\s*/i, "").trim();
  text = text.replace(/^\((.*)\)$/, "$1");
  if (!text) text = String(subject ?? "").trim();
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return text.length > limit ? text.slice(0, limit - 3).trimEnd() + "..." : text;
}
/** Codex's work lands as "Merge codex ..."; everything else on the integration branch is Claude's (including the independent checker's evidence). */
export const whoMade = (subject) => /^Merge\s+codex\b/i.test(String(subject ?? "")) ? "codex" : "claude";
export const isNoise = (subject) => /^Merge\s+(integration\b|branch\s+'codex\/automatic|remote-tracking)/i.test(String(subject ?? "")) || /^Merge\s+(countdown refresh)/i.test(String(subject ?? ""));

/** Reads the countdown text printed by scripts/build-countdown.mjs. */
export function parseCountdown(text) {
  const toGo = /\*\*(\d+) of (\d+) rows to go\*\*\s*\((\d+) verified, ([\d.]+)% complete\)/.exec(text ?? "");
  const measured = /Measured ([^\n]*?) at ([0-9a-f]{7,40})\./.exec(text ?? "");
  return toGo ? { toGo: Number(toGo[1]), total: Number(toGo[2]), verified: Number(toGo[3]), percent: Number(toGo[4]), measuredAt: measured?.[1] ?? null, measuredSha: measured?.[2] ?? null } : null;
}

const run = (cmd, args, cwd) => { const r = spawnSync(cmd, args, { cwd, encoding: "utf8", windowsHide: true, timeout: 120_000 }); return r.status === 0 ? r.stdout : ""; };

export function readMerges(root, count = 60) {
  const out = run("git", ["log", "--first-parent", "--merges", "-n", String(count), "--format=%h%x09%cI%x09%s"], root);
  return out.split("\n").filter(Boolean).map((line) => { const [sha, when, subject] = line.split("\t"); return { sha, when, subject: subject ?? "" }; })
    .filter((m) => !isNoise(m.subject));
}

/** The coordination board lives next to the repository (it is shared by every clone): who holds which files and why. */
export function readBoard(root) {
  const file = resolve(root, "..", "xray-coordination", "board.json");
  if (!existsSync(file)) return [];
  try {
    const board = JSON.parse(readFileSync(file, "utf8"));
    return (board.claims ?? []).map((claim) => ({ chat: String(claim.chat ?? ""), branch: String(claim.branch ?? ""), plan: String(claim.plan ?? ""), since: claim.since ?? null }));
  } catch { return []; }
}
const isCodexChat = (chat) => /^codex/i.test(chat);

/** Newest pictures the browser checks took, with their own captions, desktop size first. Reads the evidence JSON each check writes. */
export function pickCaptures(root, { max = 18, perPackage = 2 } = {}) {
  const growth = join(root, "proof", "growth");
  if (!existsSync(growth)) return [];
  const packages = readdirSync(growth).filter((name) => /^\d{4}-\d{2}-\d{2}-/.test(name)).sort().reverse();
  const picks = [];
  for (const pkg of packages) {
    const browserDir = join(growth, pkg, "browser");
    if (!existsSync(browserDir)) continue;
    const jsons = readdirSync(browserDir).filter((name) => name.endsWith(".json") && !/-red\.json$|red-run|expect-red/i.test(name)).sort();
    let taken = 0;
    for (const name of jsons) {
      let evidence;
      try { evidence = JSON.parse(readFileSync(join(browserDir, name), "utf8")); } catch { continue; }
      const shots = Array.isArray(evidence?.screenshots) ? evidence.screenshots : [];
      for (const shot of shots) {
        if (taken >= perPackage || picks.length >= max) break;
        const file = typeof shot?.file === "string" ? shot.file : "";
        if (!/\.png$/i.test(file) || !/desktop|1280/i.test(file + JSON.stringify(shot.viewport ?? ""))) continue;
        const candidates = [join(root, file), join(growth, pkg, file), join(browserDir, file)];
        const found = candidates.find((candidate) => existsSync(candidate));
        if (!found) continue;
        const tabletCandidate = found.replace(/desktop-1280x800/i, "tablet-834x1112");
        picks.push({ abs: found, rel: relative(root, found).split(sep).join("/"), caption: String(shot.label ?? shot.kind ?? basename(file, ".png")).slice(0, 220), pkg,
          tablet: tabletCandidate !== found && existsSync(tabletCandidate) ? relative(root, tabletCandidate).split(sep).join("/") : null });
        taken += 1;
      }
    }
    if (picks.length >= max) break;
  }
  return picks;
}

const dayOf = (iso) => { const d = new Date(iso); return Number.isNaN(d.valueOf()) ? "Earlier" : d.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" }); };
const timeOf = (iso) => { const d = new Date(iso); return Number.isNaN(d.valueOf()) ? "" : d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }); };

export function renderPage({ generatedAt, tip, counts, merges, journey, captures, board, imageSrc = (rel) => "../" + rel }) {
  const people = journey.people ?? {};
  const nice = (chat) => people[chat] ?? chat;
  const claude = merges.filter((m) => whoMade(m.subject) === "claude"), codex = merges.filter((m) => whoMade(m.subject) === "codex");
  const claims = (codexSide) => board.filter((c) => isCodexChat(c.chat) === codexSide);
  const mergeList = (list, limit) => list.slice(0, limit).map((m) => `<li><span class="when">${escapeHtml(dayOf(m.when))}, ${escapeHtml(timeOf(m.when))}</span> ${escapeHtml(cleanSubject(m.subject))} <code>${escapeHtml(m.sha)}</code></li>`).join("");
  const claimList = (list) => list.length ? list.map((c) => `<li><b>${escapeHtml(nice(c.chat))}</b> on <code>${escapeHtml(c.branch)}</code><br><span class="muted">${escapeHtml(c.plan.length > 190 ? c.plan.slice(0, 187) + "..." : c.plan)}</span></li>`).join("") : `<li class="muted">Nothing claimed right now.</li>`;
  const img = (rel, caption) => `<figure><a href="${escapeHtml(imageSrc(rel))}"><img src="${escapeHtml(imageSrc(rel))}" alt="${escapeHtml(caption)}" loading="lazy"></a><figcaption>${escapeHtml(caption)}</figcaption></figure>`;
  const byDay = new Map();
  for (const m of merges.slice(0, 40)) { const key = dayOf(m.when); (byDay.get(key) ?? byDay.set(key, []).get(key)).push(m); }
  const benchmark = journey.benchmark;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>X-Ray progress</title>
<style>
  :root { --bg: #f4efe6; --card: #fbf8f2; --ink: #1e1b16; --muted: #6a6358; --line: #ddd4c5; --accent: #1f3a5f; --good: #2f6b3a; --warn: #8a5a12; }
  @media (prefers-color-scheme: dark) { :root { --bg: #15171a; --card: #1d2024; --ink: #ece8df; --muted: #a29d92; --line: #30343a; --accent: #8fb4e8; --good: #7fcf8b; --warn: #e0b45a; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1040px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 28px; margin: 0 0 6px; } h2 { font-size: 20px; margin: 36px 0 10px; } h3 { font-size: 16px; margin: 0 0 6px; }
  .muted { color: var(--muted); } code { font: 12px ui-monospace, monospace; color: var(--muted); }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin: 18px 0; }
  .tile, .card { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; }
  .tile b { display: block; font-size: 30px; line-height: 1.1; color: var(--accent); }
  .bar { height: 10px; background: var(--line); border-radius: 5px; overflow: hidden; margin-top: 8px; } .bar > div { height: 100%; background: var(--good); }
  table { width: 100%; border-collapse: collapse; background: var(--card); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
  th, td { text-align: left; padding: 9px 12px; border-bottom: 1px solid var(--line); vertical-align: top; } th { color: var(--muted); font-weight: 600; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
  ul { margin: 6px 0; padding-left: 20px; } li { margin: 6px 0; } ul.plain { list-style: none; padding: 0; }
  .when { color: var(--muted); font-size: 13px; }
  .cards { display: grid; gap: 14px; } .walk h3 { color: var(--accent); }
  .imgs, .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; margin-top: 10px; }
  figure { margin: 0; } figure img { width: 100%; height: auto; border: 1px solid var(--line); border-radius: 8px; display: block; background: #fff; }
  figcaption { font-size: 13px; color: var(--muted); margin-top: 4px; }
  .day { font-weight: 600; margin: 14px 0 2px; }
  .open li { margin: 8px 0; }
  footer { margin-top: 40px; color: var(--muted); font-size: 13px; }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(journey.title ?? "X-Ray by Looplet: how it is going")}</h1>
  <p class="muted">Updated ${escapeHtml(generatedAt)} at <code>${escapeHtml(tip)}</code>.</p>
  <p>${escapeHtml(journey.intro ?? "")}</p>

  <div class="tiles">
    ${counts ? `<div class="tile"><b>${counts.verified}</b>rows proven of ${counts.total}<div class="bar"><div style="width:${counts.percent}%"></div></div></div><div class="tile"><b>${counts.toGo}</b>rows still to go</div><div class="tile"><b>${counts.percent}%</b>of the whole register</div>` : `<div class="tile muted">Row counts were not available when this page was built.</div>`}
    <div class="tile"><b>${merges.filter((m) => Date.now() - new Date(m.when).valueOf() < 864e5).length}</b>pieces of work landed in the last 24 hours</div>
  </div>

  ${benchmark ? `<h2>${escapeHtml(benchmark.title)}</h2><p class="muted">${escapeHtml(benchmark.note)}</p>
  <table><thead><tr>${benchmark.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join("")}</tr></thead><tbody>${benchmark.rows.map((r) => `<tr>${r.map((c, i) => i === 0 ? `<th>${escapeHtml(c)}</th>` : `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : ""}

  <h2>What the independent testers found, audience by audience</h2>
  <p class="muted">A second Claude walks the app as a stranger with no help and writes down every click, every guessed word and every moment of being lost. These are the cards, newest last.</p>
  <div class="cards">${(journey.walks ?? []).map((w) => `<section class="card walk"><h3>${escapeHtml(w.audience)} <span class="when">(${escapeHtml(w.id)}, ${escapeHtml(w.date)})</span></h3><p>${escapeHtml(w.headline)}</p><ul>${(w.found ?? []).map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul><div class="imgs">${(w.images ?? []).filter((i) => !i.file || true).map((i) => img(i.file, i.caption)).join("")}</div></section>`).join("")}</div>

  <h2>Claude's work and Codex's work</h2>
  <div class="two">
    <section class="card"><h3>Claude: working on now</h3><ul class="plain">${claimList(claims(false))}</ul><h3>Claude: landed lately</h3><ul>${mergeList(claude, 12)}</ul></section>
    <section class="card"><h3>Codex: working on now</h3><ul class="plain">${claimList(claims(true))}</ul><h3>Codex: landed lately</h3><ul>${codex.length ? mergeList(codex, 12) : `<li class="muted">Nothing yet.</li>`}</ul></section>
  </div>

  <h2>What changed lately</h2>
  ${[...byDay.entries()].map(([day, list]) => `<div class="day">${escapeHtml(day)}</div><ul>${list.map((m) => `<li>${escapeHtml(cleanSubject(m.subject))} <span class="when">(${whoMade(m.subject) === "codex" ? "Codex" : "Claude"}, ${escapeHtml(timeOf(m.when))})</span></li>`).join("")}</ul>`).join("")}

  <h2>Newest pictures from the checks</h2>
  <p class="muted">Taken by the browser checks at desktop size, newest first. Each caption is what the check was looking at.</p>
  <div class="gallery">${captures.map((c) => img(c.rel, `${c.caption} (${c.pkg})`)).join("") || `<p class="muted">No pictures found.</p>`}</div>

  <h2>Open for you</h2>
  <ul class="open">${(journey.open ?? []).map((o) => `<li>${escapeHtml(o)}</li>`).join("")}</ul>

  <footer>This page is one file in the repository (planning/progress.html). Rebuild it with <code>node scripts/build-progress-page.mjs --write</code>. For a copy with every picture inside the file, add <code>--portable</code>. See also planning/whats-left.html for the live clock. No claim of production, native or hardware readiness is made here, and no reviewer has approved anything yet.</footer>
</main>
</body>
</html>
`;
}

export function toDataUri(abs) {
  const bytes = readFileSync(abs);
  return "data:image/png;base64," + bytes.toString("base64");
}

export function buildPage(root, { portable = false, now = new Date() } = {}) {
  const journey = JSON.parse(readFileSync(join(root, "planning", "journey-data.json"), "utf8"));
  // A picture that is not on disk is left out rather than shown broken.
  for (const walk of journey.walks ?? []) walk.images = (walk.images ?? []).filter((image) => image.file && existsSync(join(root, image.file)));
  const counts = parseCountdown(run("node", ["scripts/build-countdown.mjs"], root));
  const merges = readMerges(root);
  const captures = pickCaptures(root);
  const board = readBoard(root);
  const tip = run("git", ["rev-parse", "--short=8", "HEAD"], root).trim() || "unknown";
  const generatedAt = now.toLocaleString("en-AU", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  const imageSrc = portable ? (rel) => existsSync(join(root, rel)) ? toDataUri(join(root, rel)) : "" : (rel) => "../" + rel;
  return renderPage({ generatedAt, tip, counts, merges, journey, captures, board, imageSrc });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const write = process.argv.includes("--write"), portable = process.argv.includes("--portable");
  const page = buildPage(root);
  if (!write) { process.stdout.write(page); }
  else {
    writeFileSync(join(root, "planning", "progress.html"), page);
    console.log(`planning/progress.html written (${page.length} bytes)`);
    if (portable) { const full = buildPage(root, { portable: true }); writeFileSync(join(root, "planning", "progress-portable.html"), full); console.log(`planning/progress-portable.html written (${(full.length / 1e6).toFixed(1)} MB)`); }
  }
}
void statSync;
