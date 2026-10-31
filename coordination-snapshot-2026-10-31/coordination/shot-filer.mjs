// Files proof screenshots into Daniel's screenshot library, organised, never duplicated (project rule, 2026-10-31).
//   node shot-filer.mjs <folder-or-image>... --row C-11 [--label parameters] [--apply]
// Library: C:\Users\danie\Pictures\xray\xray\<category letter>\<row>\<yyyy-mm-dd>\<label>-<desktop|tablet|other>-<red|green>-<name>.png
// Without --apply it only lists what it would copy. A capture whose bytes (SHA-256) already exist anywhere in the library is skipped.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, mkdirSync, copyFileSync, existsSync, writeFileSync } from "node:fs";
import { join, extname, basename, sep } from "node:path";

const LIB = "C:/Users/danie/Pictures/xray/xray";
const INDEX = join(LIB, ".hash-index.json");
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const row = flag("--row"); const label = flag("--label");
const apply = args.includes("--apply"); if (apply) args.splice(args.indexOf("--apply"), 1);
if (!row || !/^[A-Z]{1,2}-\d{2}$/.test(row) || !args.length) { console.error("usage: node shot-filer.mjs <folder-or-image>... --row C-11 [--label name] [--apply]"); process.exit(2); }
const IMG = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const walk = (p, out = []) => { const s = statSync(p); if (s.isDirectory()) { for (const n of readdirSync(p)) { if (n.startsWith(".")) continue; walk(join(p, n), out); } } else if (IMG.has(extname(p).toLowerCase())) out.push(p); return out; };

// Hash index of everything already in the library (cached by path, size and mtime).
mkdirSync(LIB, { recursive: true });
let idx = {}; try { idx = JSON.parse(readFileSync(INDEX, "utf8")); } catch { /* first run */ }
const seen = new Set(); const next = {};
for (const f of walk(LIB)) { const s = statSync(f); const k = f.replace(/\\/g, "/"); const c = idx[k]; const h = c && c.size === s.size && c.mtime === s.mtimeMs ? c.hash : sha(f); next[k] = { size: s.size, mtime: s.mtimeMs, hash: h }; seen.add(h); }

const cat = row.split("-")[0];
let copied = 0, dup = 0;
for (const f of args.flatMap((a) => walk(a))) {
  const h = sha(f);
  if (seen.has(h)) { dup++; continue; }
  const s = statSync(f); const d = new Date(s.mtimeMs); const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parts = f.split(sep).join("/");
  const size = /desktop/i.test(parts) ? "desktop" : /tablet/i.test(parts) ? "tablet" : "other";
  const kind = /runs-red|\/red\b|-red-/i.test(parts) ? "red" : "green";
  const dir = join(LIB, cat, row, date);
  const name = [label, size, kind, basename(f)].filter(Boolean).join("-");
  const to = join(dir, name);
  console.log(`${apply ? "copy" : "would copy"}  ${f}  ->  ${to}`);
  if (apply) { mkdirSync(dir, { recursive: true }); copyFileSync(f, to); next[to.replace(/\\/g, "/")] = { size: s.size, mtime: statSync(to).mtimeMs, hash: h }; }
  seen.add(h); copied++;
}
if (apply) writeFileSync(INDEX, JSON.stringify(next));
console.log(`${apply ? "copied" : "would copy"} ${copied}, skipped ${dup} duplicates`);
