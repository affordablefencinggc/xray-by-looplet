#!/usr/bin/env node
// Shared coordination board for chats working on this repo (Daniel, 2026-10-24: every chat checks the other chats'
// plans and work, and waits for a message if it would collide).
//
// The board lives OUTSIDE the repository, in a folder next to it, so separate clones of the repo share one board and
// nothing here is ever committed:  <repo parent>/xray-coordination/board.json  (override with XRAY_COORD_DIR).
//
//   node scripts/coord/board.mjs status
//   node scripts/coord/board.mjs claim   --chat <name> --paths <a,b,...> --plan "<what and why>" [--branch <feature branch>]
//   node scripts/coord/board.mjs check   --chat <name> --paths <a,b,...>     exit 1 if another chat has claimed any of them
//   node scripts/coord/board.mjs release --chat <name> [--paths <a,b,...>]    release everything, or just these paths
//
// A path is a file or a folder (a trailing slash is optional). A claim on a folder covers everything under it.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const STALE_HOURS = 12;

export const normalise = (p) => String(p).trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");

/** Two paths collide when they are the same or one is a folder that contains the other. */
export function overlaps(a, b) {
  const x = normalise(a), y = normalise(b);
  if (!x || !y) return false;
  return x === y || x.startsWith(y + "/") || y.startsWith(x + "/");
}

export function emptyBoard() { return { claims: [] }; }

/** The claims of OTHER chats that collide with the paths this chat wants. */
export function conflicts(board, chat, paths) {
  const found = [];
  for (const claim of board.claims) {
    if (claim.chat === chat) continue;
    for (const wanted of paths) {
      const hit = claim.paths.find((owned) => overlaps(owned, wanted));
      if (hit) found.push({ chat: claim.chat, owns: hit, wanted: normalise(wanted), plan: claim.plan, branch: claim.branch ?? null, since: claim.since });
    }
  }
  return found;
}

export function claim(board, { chat, paths, plan, branch, now = new Date().toISOString() }) {
  if (!chat) throw new Error("claim needs --chat");
  if (!paths.length) throw new Error("claim needs --paths");
  if (!plan || !String(plan).trim()) throw new Error("claim needs --plan: say what you are doing and why, so the other chats can judge a collision");
  const clash = conflicts(board, chat, paths);
  if (clash.length) return { ok: false, clash, board };
  const mine = board.claims.find((c) => c.chat === chat);
  const wanted = [...new Set(paths.map(normalise))];
  const next = mine
    ? board.claims.map((c) => (c === mine ? { ...c, paths: [...new Set([...c.paths, ...wanted])], plan, branch: branch ?? c.branch ?? null, since: now } : c))
    : [...board.claims, { chat, paths: wanted, plan, branch: branch ?? null, since: now }];
  return { ok: true, clash: [], board: { claims: next } };
}

export function release(board, chat, paths = null) {
  const drop = paths && paths.length ? paths.map(normalise) : null;
  const claims = board.claims
    .map((c) => (c.chat !== chat ? c : drop ? { ...c, paths: c.paths.filter((p) => !drop.includes(normalise(p))) } : { ...c, paths: [] }))
    .filter((c) => c.paths.length > 0);
  return { claims };
}

export function ageHours(since, now = Date.now()) { return (now - Date.parse(since)) / 3_600_000; }

export function describe(board, now = Date.now()) {
  if (!board.claims.length) return "No chat has claimed anything. Claim your files before you edit.";
  return board.claims.map((c) => {
    const stale = ageHours(c.since, now) > STALE_HOURS ? `  (STALE? claimed over ${STALE_HOURS} h ago: message the chat before assuming it is still working)` : "";
    return `${c.chat}${c.branch ? " on " + c.branch : ""}${stale}\n  plan: ${c.plan}\n  files: ${c.paths.join(", ")}`;
  }).join("\n");
}

// ---- command line ----
const here = dirname(fileURLToPath(import.meta.url));
const boardDir = () => process.env.XRAY_COORD_DIR || resolve(here, "..", "..", "..", "xray-coordination");
const boardFile = () => resolve(boardDir(), "board.json");
function load() {
  try { const data = JSON.parse(readFileSync(boardFile(), "utf8")); return Array.isArray(data.claims) ? data : emptyBoard(); } catch { return emptyBoard(); }
}
function save(board) {
  mkdirSync(boardDir(), { recursive: true });
  const tmp = boardFile() + "." + process.pid + ".tmp";
  writeFileSync(tmp, JSON.stringify(board, null, 2) + "\n");
  renameSync(tmp, boardFile());
}
const flag = (name) => { const i = process.argv.indexOf("--" + name); return i < 0 ? null : process.argv[i + 1]; };
const list = (v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  const chat = flag("chat"), paths = list(flag("paths"));
  try {
    if (cmd === "status") {
      console.log(`Board: ${boardFile()}${existsSync(boardFile()) ? "" : " (not created yet)"}\n${describe(load())}`);
    } else if (cmd === "claim") {
      const result = claim(load(), { chat, paths, plan: flag("plan"), branch: flag("branch") });
      if (!result.ok) {
        console.log("WAIT: these files are already claimed by another chat. Do not edit them. Message that chat and wait until it says it is done.");
        for (const c of result.clash) console.log(`  ${c.wanted} is inside ${c.owns}, claimed by ${c.chat}${c.branch ? " on " + c.branch : ""}: ${c.plan}`);
        process.exit(1);
      }
      save(result.board);
      console.log(`Claimed for ${chat}: ${paths.map(normalise).join(", ")}`);
    } else if (cmd === "check") {
      const clash = conflicts(load(), chat, paths);
      if (clash.length) {
        console.log("WAIT: another chat has claimed these. Message it and wait for its reply before editing.");
        for (const c of clash) console.log(`  ${c.wanted} is inside ${c.owns}, claimed by ${c.chat}${c.branch ? " on " + c.branch : ""}: ${c.plan}`);
        process.exit(1);
      }
      console.log("Clear: no other chat has claimed these paths.");
    } else if (cmd === "release") {
      if (!chat) throw new Error("release needs --chat");
      save(release(load(), chat, paths));
      console.log(`Released ${paths.length ? paths.join(", ") : "everything"} for ${chat}.`);
    } else {
      console.log("Usage: board.mjs status | claim --chat C --paths a,b --plan \"...\" [--branch B] | check --chat C --paths a,b | release --chat C [--paths a,b]");
      process.exit(2);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
}
