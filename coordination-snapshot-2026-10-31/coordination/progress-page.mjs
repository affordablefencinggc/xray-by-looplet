// Overall progress page. Run: node progress-page.mjs [--loop]
// Writes C:\repos\xray-coordination\progress.html from the A to Z register on the integration branch and its git history.
// With --loop it rewrites the page every 5 minutes; the page reloads itself every 5 minutes.
import { execFileSync } from "node:child_process";
import { writeFileSync, renameSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const COORD = "C:\\repos\\xray-coordination";
const REPO = "C:\\repos\\xray-engine";
const BRANCH = "codex/automatic-live-plan-trace-20261017";
const EXTRA_PROOF_PACKAGES = [
  { name: "2026-10-30-chrome-audit-wave14-queue", root: "C:\\repos\\xray-engine-codex-chrome\\proof\\growth", preferred: "runs/first-screen/01-desktop-1280x800.png" },
  { name: "2026-10-30-chrome-audit-wave15-queue", root: "C:\\repos\\xray-engine-codex-chrome\\proof\\growth", preferred: "runs/first-screen/01-desktop-1280x800.png" },
  { name: "2026-10-30-chrome-audit-7683fbe5", root: "C:\\repos\\xray-engine-codex-chrome\\proof\\growth", preferred: "runs/progress-gallery/evidence-overview.png" },
];
const REG = "PROFESSIONAL-A-Z-CHECKLIST.md";
const LAUNCH = new Set("B C D E F H I N P Q R S T U X Z".split(" "));
const STATES = ["verified", "partial", "gap", "dependency-blocked", "planned", "failed", "in-progress", "not-assessed"];
const git = (args) => execFileSync("git", args, { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function parse(md) {
  const rows = [];
  for (const m of md.matchAll(/^- \[([ x])\] \*\*([A-Z]{1,2})-(\d{2}) ([^*]+)\*\*[^\n]*?State: ([a-z-]+)/gm)) rows.push({ ticked: m[1] === "x", cat: m[2], id: `${m[2]}-${m[3]}`, title: m[4].trim(), state: m[5] });
  const cats = new Map();
  for (const m of md.matchAll(/^### ([A-Z]{1,2}) [—-] ([^\n]+)$/gm)) cats.set(m[1], m[2].trim());
  return { rows, cats };
}
const count = (rows) => { const c = Object.fromEntries(STATES.map((s) => [s, 0])); for (const r of rows) c[r.state] = (c[r.state] || 0) + 1; return c; };

function history() {
  // The last register commit of each day on the integration branch's first-parent line.
  const lines = git(["log", "--first-parent", "--format=%H %ad", "--date=short", BRANCH, "--", REG]).split(/\r?\n/).filter(Boolean);
  const byDay = new Map();
  for (const l of lines) { const [sha, day] = l.split(" "); if (!byDay.has(day)) byDay.set(day, sha); }
  return [...byDay.entries()].sort().slice(-21).map(([day, sha]) => {
    const c = count(parse(git(["show", `${sha}:${REG}`])).rows);
    return { day, verified: c.verified, partial: c.partial, gap: c.gap };
  });
}

// Photo timeline: one entry per proof package under integration plus explicitly selected lane proof folders.
function timeline(cats) {
  const root = join(REPO, "proof", "growth");
  const packages = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^2026-(09|10|11)-\d\d-/.test(d.name))
    .map((d) => [d.name, join(root, d.name)]);
  const known = new Set(packages.map(([name]) => name));
  for (const proof of EXTRA_PROOF_PACKAGES) {
    if (!known.has(proof.name)) packages.push([proof.name, join(proof.root, proof.name)]);
  }
  const extraPriority = (name) => EXTRA_PROOF_PACKAGES.findIndex((proof) => proof.name === name);
  packages.sort(([a], [b]) => {
    const ai = extraPriority(a), bi = extraPriority(b);
    if (ai >= 0 || bi >= 0) return ai < 0 ? 1 : bi < 0 ? -1 : bi - ai;
    return b.localeCompare(a);
  });
  const out = [];
  for (const [name, dir] of packages.slice(0, 162)) {
    let files = [];
    try { files = readdirSync(dir, { recursive: true }).map(String); } catch { continue; }
    const pngs = files.filter((f) => /\.png$/i.test(f) && !/red|contact|sheet-\d|crop/i.test(f));
    const preferred = EXTRA_PROOF_PACKAGES.find((p) => p.name === name)?.preferred;
    const pick = (preferred && pngs.find((f) => f.replace(/\\/g, "/") === preferred)) ?? pngs.find((f) => /desktop/i.test(f)) ?? pngs[0];
    if (!pick) continue;
    let readme = "";
    const rm = files.find((f) => /^README\.md$/i.test(f));
    if (rm) { try { readme = readFileSync(join(dir, rm), "utf8").slice(0, 1500); } catch {} }
    const ids = [...new Set([...(name.toUpperCase().match(/\b[A-Z]{1,2}-?\d{2}\b/g) ?? []).map((x) => x.replace(/^([A-Z]{1,2})-?(\d{2})$/, "$1-$2")), ...(readme.match(/\b[A-Z]{1,2}-\d{2}\b/g) ?? [])])].filter((x) => cats.has(x.split("-")[0])).slice(0, 6);
    const title = (readme.match(/^#\s+(.+)$/m)?.[1] ?? name.slice(11).replace(/-/g, " ")).replace(/[`*]/g, "").slice(0, 90);
    const cat = ids[0]?.split("-")[0] ?? "other";
    out.push({ name, day: name.slice(0, 10), ids, title, cat, img: "file:///" + join(dir, pick).replace(/\\/g, "/") });
  }
  return out;
}

function render() {
  const { rows, cats } = parse(git(["show", `${BRANCH}:${REG}`]));
  const tip = git(["rev-parse", "--short=8", BRANCH]);
  const c = count(rows);
  const total = rows.length, verified = c.verified, coverage = c.verified + c.partial;
  const launch = rows.filter((r) => LAUNCH.has(r.cat)), launchC = count(launch);
  const hist = history();
  const stamp = new Date().toLocaleString("en-AU", { timeZone: "Australia/Brisbane", dateStyle: "medium", timeStyle: "short" });
  const pct = (n, d) => (d ? ((n / d) * 100).toFixed(1) : "0.0");
  const catRows = [...new Set(rows.map((r) => r.cat))].map((k) => { const rs = rows.filter((r) => r.cat === k); return { k, name: cats.get(k) ?? k, n: rs.length, c: count(rs), launch: LAUNCH.has(k) }; });
  const maxV = Math.max(...hist.map((h) => h.verified + h.partial), 1);
  const W = 640, H = 180, step = hist.length > 1 ? W / (hist.length - 1) : W;
  const line = (key) => hist.map((h, i) => `${(i * step).toFixed(1)},${(H - (h[key] / maxV) * H).toFixed(1)}`).join(" ");
  const tl = timeline(cats);
  const card = (t) => `<a class="tl-item" href="${esc(t.img)}" target="_blank" rel="noopener" data-img="${esc(t.img)}" data-title="${esc(t.title)}" data-day="${esc(t.day)}" data-ids="${esc(t.ids.join(" "))}" data-pkg="${esc(t.name)}"><img loading="lazy" src="${esc(t.img)}" alt="${esc(t.title)}"><span class="tl-meta"><b>${esc(t.day.slice(5))}</b> ${t.ids.map((x) => `<span class="tag">${esc(x)}</span>`).join(" ")}</span><span class="tl-title">${esc(t.title)}</span></a>`;
  const byDay = [...new Set(tl.map((t) => t.day))].map((d) => `<h3>${esc(d)}</h3>${tl.filter((t) => t.day === d).map(card).join("")}`).join("");
  const topicKeys = [...new Set(tl.map((t) => t.cat))].sort();
  const byTopic = topicKeys.map((k) => `<h3>${esc(k === "other" ? "Other and cross-cutting" : `${k} ${cats.get(k) ?? ""}`)}${LAUNCH.has(k) ? ' <span class="tag">launch</span>' : ""}</h3>${tl.filter((t) => t.cat === k).map(card).join("")}`).join("");
  const stack = (cc, n) => ["verified", "partial", "gap", "dependency-blocked"].map((s) => `<i class="s-${s}" style="width:${pct(cc[s], n)}%" title="${s} ${cc[s]}"></i>`).join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="300">
<title>X-Ray Overall Progress</title>
<style>
:root{--bg:#f6f4ef;--card:#fffdf8;--ink:#1d1c1a;--muted:#6b6862;--line:#e3dfd6;--ver:#2f7d4f;--par:#c48a1a;--gap:#cfc9bd;--blk:#9a5bb0}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--card:#1e1d1b;--ink:#ece9e2;--muted:#a19d95;--line:#33312d;--ver:#6fc28f;--par:#e0a54a;--gap:#4a4740;--blk:#c08ad4}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:1100px;margin:0 auto;padding:20px 16px 40px}h1{font-size:24px;margin:0}h2{font-size:15px;margin:0 0 10px}
.sub{color:var(--muted);margin:4px 0 18px}.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;margin-bottom:14px}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}.big{font-size:30px;font-weight:650}.label{color:var(--muted);font-size:12px}
.bar{display:flex;height:14px;border-radius:7px;overflow:hidden;background:var(--line)}.bar i{display:block;height:100%}
.s-verified{background:var(--ver)}.s-partial{background:var(--par)}.s-gap{background:var(--gap)}.s-dependency-blocked{background:var(--blk)}
.legend span{display:inline-flex;align-items:center;gap:6px;margin-right:14px;font-size:12px;color:var(--muted)}.legend b{width:10px;height:10px;border-radius:2px;display:inline-block}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 8px;border-top:1px solid var(--line);vertical-align:middle}th{color:var(--muted);font-weight:500;font-size:12px}
td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.wrap{overflow-x:auto}.tag{font-size:11px;color:var(--muted);border:1px solid var(--line);border-radius:4px;padding:0 4px}
svg{width:100%;height:auto;display:block}svg text{fill:var(--muted);font-size:11px}
.layout{display:grid;grid-template-columns:330px minmax(0,1fr);gap:0;max-width:1440px;margin:0 auto}
aside{position:sticky;top:0;height:100vh;overflow-y:auto;border-right:1px solid var(--line);padding:16px 12px 40px;background:var(--card)}
aside h2{font-size:15px;margin:0 0 8px}aside h3{font-size:12px;color:var(--muted);margin:16px 0 6px;text-transform:uppercase;letter-spacing:.04em}
.tl-switch{display:flex;gap:6px;margin-bottom:6px}.tl-switch button{flex:1;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);cursor:pointer;font:inherit;font-size:12px}
.tl-switch button[aria-pressed="true"]{background:var(--ink);color:var(--bg)}
.tl-item{display:block;color:inherit;text-decoration:none;border:1px solid var(--line);border-radius:8px;overflow:hidden;margin-bottom:10px;background:var(--bg)}
.tl-item img{display:block;width:100%;height:150px;object-fit:cover;object-position:top;background:var(--line)}
.tl-meta{display:block;padding:6px 8px 0;font-size:12px}.tl-title{display:block;padding:2px 8px 8px;font-size:12px;color:var(--muted)}
.tl-view[hidden]{display:none}
.lb{position:fixed;inset:0;z-index:50;display:grid;grid-template-rows:auto minmax(0,1fr) auto;background:#121211;color:#ece9e2}
.lb[hidden]{display:none}
.lb-top{display:flex;align-items:flex-start;gap:12px;padding:12px 16px}
.lb-cap{background:#2a2926;border-radius:10px;padding:8px 12px;max-width:min(640px,70vw)}
.lb-kicker{display:block;font-size:11px;letter-spacing:.08em;color:#a19d95}.lb-title{display:block;font-weight:600}.lb-sub{display:block;font-size:12px;color:#a19d95}
.lb-count{margin-left:auto;background:#2a2926;border-radius:10px;padding:8px 12px;font-weight:600;white-space:nowrap}
.lb-close,.lb-open{background:#2a2926;color:#ece9e2;border:0;border-radius:10px;padding:8px 12px;cursor:pointer;font:inherit;text-decoration:none}
.lb-stage{position:relative;display:flex;align-items:center;justify-content:center;min-height:0;padding:0 84px}
.lb-img{max-width:100%;max-height:100%;object-fit:contain;border-radius:6px;background:#fff}
.lb-prev,.lb-next{position:absolute;top:50%;transform:translateY(-50%);width:56px;height:72px;border:0;border-radius:12px;background:#f2f0ea;color:#1d1c1a;font-size:34px;line-height:1;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)}
.lb-prev{left:16px}.lb-next{right:16px}.lb-prev:disabled,.lb-next:disabled{opacity:.3;cursor:default}
.lb-strip{display:flex;gap:10px;overflow-x:auto;padding:12px 16px 16px;scroll-behavior:smooth;scrollbar-width:thin}
.lb-thumb{flex:0 0 auto;width:150px;height:100px;border:2px solid transparent;border-radius:8px;padding:0;overflow:hidden;background:#2a2926;cursor:pointer;position:relative;opacity:.65}
.lb-thumb img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.lb-thumb[aria-current="true"]{border-color:#5b8def;opacity:1;width:190px;height:120px}
.lb-thumb span{position:absolute;right:4px;bottom:4px;background:rgba(0,0,0,.7);color:#fff;font-size:10px;border-radius:4px;padding:0 4px}
@media (max-width:700px){.lb-stage{padding:0 8px}.lb-prev,.lb-next{width:44px;height:56px;font-size:26px}.lb-thumb{width:110px;height:74px}.lb-thumb[aria-current="true"]{width:130px;height:88px}}
@media (max-width:900px){.layout{grid-template-columns:1fr}aside{position:static;height:auto;max-height:70vh;border-right:0;border-bottom:1px solid var(--line)}}
</style></head><body><div class="layout">
<aside aria-label="Photo timeline"><h2>Photo timeline (${tl.length} proof packages)</h2>
<div class="tl-switch" role="group" aria-label="Group the timeline"><button type="button" data-view="day" aria-pressed="true">By date</button><button type="button" data-view="topic" aria-pressed="false">By topic and industry</button></div>
<p class="label" style="margin:0 0 4px">A capture from each delivered proof package; click to open it full size.</p>
<div class="tl-view" data-view="day">${byDay}</div><div class="tl-view" data-view="topic" hidden>${byTopic}</div>
</aside>
<main>
<h1>X-Ray overall progress</h1>
<p class="sub">The A to Z register (${total} requirements) on the integration branch at ${esc(tip)}. Updated ${esc(stamp)} Brisbane; rebuilt every 5 minutes. A row counts as done only when it is verified with browser proof at desktop and tablet and its proof is current.</p>

<div class="card"><div class="grid">
<div><div class="big">${verified} / ${total}</div><div class="label">verified (${pct(verified, total)}%)</div></div>
<div><div class="big">${c.partial}</div><div class="label">partial: built, with a named gap left</div></div>
<div><div class="big">${c.gap}</div><div class="label">gap: not built yet</div></div>
<div><div class="big">${c["dependency-blocked"]}</div><div class="label">waiting on a decision or service</div></div>
<div><div class="big">${pct(coverage, total)}%</div><div class="label">verified or partial</div></div>
</div>
<div style="margin-top:12px" class="bar">${stack(c, total)}</div>
<p class="legend" style="margin:8px 0 0"><span><b class="s-verified"></b>verified</span><span><b class="s-partial"></b>partial</span><span><b class="s-gap"></b>gap</span><span><b class="s-dependency-blocked"></b>blocked</span></p>
</div>

<div class="card"><h2>Launch scope (residential, commercial, architecture, engineering, electrical: ${[...LAUNCH].join(" ")})</h2>
<div class="grid">
<div><div class="big">${launchC.verified} / ${launch.length}</div><div class="label">verified (${pct(launchC.verified, launch.length)}%)</div></div>
<div><div class="big">${launchC.partial}</div><div class="label">partial</div></div>
<div><div class="big">${launchC.gap}</div><div class="label">gap</div></div>
<div><div class="big">${launch.length - launchC.verified}</div><div class="label">launch rows to go</div></div>
</div>
<div style="margin-top:12px" class="bar">${stack(launchC, launch.length)}</div></div>

<div class="card"><h2>Over time (last register state of each day)</h2>
<svg viewBox="-30 -10 ${W + 60} ${H + 40}" role="img" aria-label="Verified and partial rows by day">
<line x1="0" y1="${H}" x2="${W}" y2="${H}" stroke="currentColor" opacity=".2"/>
<polyline fill="none" stroke="var(--par)" stroke-width="2" points="${line("partial")}"/>
<polyline fill="none" stroke="var(--ver)" stroke-width="2.5" points="${line("verified")}"/>
${hist.map((h, i) => `<text x="${(i * step).toFixed(1)}" y="${H + 16}" text-anchor="middle">${h.day.slice(5)}</text>`).filter((_, i) => i % Math.max(1, Math.ceil(hist.length / 8)) === 0 || i === hist.length - 1).join("")}
<text x="-6" y="${H - (hist.at(-1)?.verified ?? 0) / maxV * H}" text-anchor="end">${hist.at(-1)?.verified ?? ""}</text>
</svg>
<div class="wrap"><table><tr><th>Day</th><th class="n">Verified</th><th class="n">Partial</th><th class="n">Gap</th></tr>
${hist.slice().reverse().slice(0, 10).map((h) => `<tr><td>${esc(h.day)}</td><td class="n">${h.verified}</td><td class="n">${h.partial}</td><td class="n">${h.gap}</td></tr>`).join("")}
</table></div></div>

<div class="card"><h2>By category</h2><div class="wrap"><table>
<tr><th>Category</th><th style="width:40%">Progress</th><th class="n">Verified</th><th class="n">Partial</th><th class="n">Gap</th><th class="n">Blocked</th></tr>
${catRows.map((r) => `<tr><td><b>${esc(r.k)}</b> ${esc(r.name)} ${r.launch ? '<span class="tag">launch</span>' : ""}</td><td><div class="bar">${stack(r.c, r.n)}</div></td><td class="n">${r.c.verified} / ${r.n}</td><td class="n">${r.c.partial}</td><td class="n">${r.c.gap}</td><td class="n">${r.c["dependency-blocked"]}</td></tr>`).join("")}
</table></div></div>

<div class="card"><h2>Verified rows (${verified})</h2><p>${rows.filter((r) => r.ticked).map((r) => `<span class="tag" title="${esc(r.title)}">${esc(r.id)}</span>`).join(" ")}</p></div>
<p class="label">Source: ${esc(REG)} in C:\\repos\\xray-engine. Plan and lanes: C:\\repos\\xray-coordination\\FINISH-LINE.md. Live team status: status.html. Jev review is pending; nothing here claims approval.</p>
</main></div>
<div class="lb" hidden role="dialog" aria-modal="true" aria-label="Photo viewer">
<div class="lb-top"><div class="lb-cap"><span class="lb-kicker">PROOF CAPTURE</span><span class="lb-title"></span><span class="lb-sub"></span></div><span class="lb-count" aria-live="polite"></span><a class="lb-open" target="_blank" rel="noopener">Full size</a><button type="button" class="lb-close" aria-label="Close the viewer">Close</button></div>
<div class="lb-stage"><button type="button" class="lb-prev" aria-label="Previous photo">&lsaquo;</button><img class="lb-img" alt=""><button type="button" class="lb-next" aria-label="Next photo">&rsaquo;</button></div>
<div class="lb-strip" aria-label="All photos in this view"></div>
</div>
<script>
(() => {
  // Photo viewer: the photos of the timeline view that is showing, in its order, with previous and next and a filmstrip.
  const lb = document.querySelector(".lb"), img = lb.querySelector(".lb-img"), strip = lb.querySelector(".lb-strip");
  let items = [], at = 0, opener = null;
  const go = (i) => {
    at = Math.max(0, Math.min(items.length - 1, i));
    const t = items[at].dataset;
    img.src = t.img; img.alt = t.title;
    lb.querySelector(".lb-title").textContent = t.title;
    lb.querySelector(".lb-sub").textContent = t.day + (t.ids ? "  |  " + t.ids : "") + "  |  " + t.pkg;
    lb.querySelector(".lb-count").textContent = (at + 1) + " / " + items.length;
    lb.querySelector(".lb-open").href = t.img;
    lb.querySelector(".lb-prev").disabled = at === 0;
    lb.querySelector(".lb-next").disabled = at === items.length - 1;
    strip.querySelectorAll(".lb-thumb").forEach((b, j) => b.setAttribute("aria-current", String(j === at)));
    strip.children[at]?.scrollIntoView({ block: "nearest", inline: "center" });
  };
  const open = (a) => {
    const view = a.closest(".tl-view");
    items = [...view.querySelectorAll(".tl-item")];
    strip.innerHTML = "";
    items.forEach((it, j) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lb-thumb"; b.setAttribute("aria-label", "Photo " + (j + 1) + ": " + it.dataset.title);
      b.innerHTML = '<img loading="lazy" alt=""><span></span>';
      b.querySelector("img").src = it.dataset.img; b.querySelector("span").textContent = String(j + 1);
      b.addEventListener("click", () => go(j));
      strip.appendChild(b);
    });
    opener = a; lb.hidden = false; document.body.style.overflow = "hidden";
    go(items.indexOf(a));
    lb.querySelector(".lb-next").focus();
  };
  const close = () => { lb.hidden = true; document.body.style.overflow = ""; opener?.focus(); };
  document.querySelectorAll(".tl-item").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); open(a); }));
  lb.querySelector(".lb-prev").addEventListener("click", () => go(at - 1));
  lb.querySelector(".lb-next").addEventListener("click", () => go(at + 1));
  lb.querySelector(".lb-close").addEventListener("click", close);
  lb.addEventListener("click", (e) => { if (e.target === lb.querySelector(".lb-stage")) close(); });
  document.addEventListener("keydown", (e) => {
    if (lb.hidden) return;
    if (e.key === "ArrowRight") { e.preventDefault(); go(at + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(at - 1); }
    else if (e.key === "Home") { e.preventDefault(); go(0); }
    else if (e.key === "End") { e.preventDefault(); go(items.length - 1); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
  });
})();
(() => {
  let saved = "day";
  try { saved = localStorage.getItem("xray-progress-timeline") || "day"; } catch {}
  const show = (v) => {
    document.querySelectorAll(".tl-view").forEach((el) => { el.hidden = el.dataset.view !== v; });
    document.querySelectorAll(".tl-switch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
    try { localStorage.setItem("xray-progress-timeline", v); } catch {}
  };
  document.querySelectorAll(".tl-switch button").forEach((b) => b.addEventListener("click", () => show(b.dataset.view)));
  show(saved === "topic" ? "topic" : "day");
})();
</script></body></html>`;
}

function writeOnce() { const out = join(COORD, "progress.html"); writeFileSync(out + ".tmp", render()); renameSync(out + ".tmp", out); }
writeOnce();
if (process.argv.includes("--loop")) setInterval(() => { try { writeOnce(); } catch (e) { console.error(e.message); } }, 300_000);


