// H0 discipline for U-14, Z-11, Z-08: break each fix on purpose in the committed code (supportReport.ts, supportTickets.ts), run the suite,
// record which tests went red, and restore the committed file from git after each break. Run from a clean tree: node break-fixes.mjs > break-fixes.json
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const repo = join(import.meta.dirname, "..", "..", "..", ".."), report = "src/studio/supportReport.ts", tickets = "src/studio/supportTickets.ts";
const breaks = [
  ["person-not-cleaned", report, String.raw`person: { whatHappened: clean(snapshot.person.whatHappened.trim()) ?? "", steps: clean(snapshot.person.steps.trim()) ?? "" },`,
    String.raw`person: { whatHappened: redactCredentialShapes(snapshot.person.whatHappened.trim()), steps: redactCredentialShapes(snapshot.person.steps.trim()) },`],
  ["escape-blind-word-edge", report, String.raw`"(?<!(?<!\\\\)[\\p{L}\\p{N}])"`, String.raw`"(?<![\\p{L}\\p{N}])"`],
  ["no-json-escaped-spelling", report, String.raw`, JSON.stringify(piece).slice(1, -1)]`, "]"],
  ["no-redacted-spelling", report, "if (redacted !== raw) add(redacted);", "void redacted;"],
  ["case-sensitive", report, `"giu"`, `"gu"`],
  ["no-url-encoded-spelling", report, String.raw`encodeURIComponent(piece), encodeURIComponent(piece).replaceAll("%20", "+"), `, ""],
  ["unchecked-chat-not-withheld", report, "chatChecked ? clean(value) : WITHHELD_UNCHECKED", "clean(value)"],
  ["seal-hashes-other-bytes", report, String.raw`crypto.subtle.digest("SHA-256", data)`, String.raw`crypto.subtle.digest("SHA-256", new TextEncoder().encode(text.trimEnd()))`],
  ["prefilter-drops-a-present-piece", report, "present.text.includes(whole)", `present.text.includes(whole + " ")`],
  ["no-credential-redaction", report, "let out = redactCredentialShapes(text);", "let out = text;"],
  ["registry-names-not-private", report, "...projectNames];", "];"],
  ["tickets-added-over-unreadable-bytes", tickets, "const checked = ticketSchema.parse(ticket), current = readSupportTickets(storage);\n  if (!current.readable) return { ok: false as const, reason: current.reason };",
    "const checked = ticketSchema.parse(ticket), current = readSupportTickets(storage);\n  if (!current.readable) return write(storage, [checked]);"],
  ["tickets-read-throws", tickets, `} catch { return { readable: false, reason: "The support ticket list on this device could not be read; it was left as it is." }; }`, "} catch (error) { throw error; }"],
  ["tickets-not-validated-on-read", tickets, "const parsed = listSchema.safeParse(JSON.parse(raw));", "const parsed = { success: true as const, data: JSON.parse(raw) };"],
];
const results = [];
for (const [id, file, find, replace] of breaks) {
  const path = join(repo, file), source = readFileSync(path, "utf8");
  const count = source.split(find).length - 1;
  if (count !== 1) { results.push({ id, file, error: `find string occurs ${count} times` }); continue; }
  writeFileSync(path, source.replace(find, replace));
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/supportReport.test.ts"], { cwd: repo, encoding: "utf8" });
  execFileSync("git", ["checkout", "--", file], { cwd: repo });
  const red = run.stdout.split(/\r?\n/).filter((l) => /^not ok/.test(l)).map((l) => l.slice(0, 120));
  const pass = /# pass (\d+)/.exec(run.stdout)?.[1], fail = /# fail (\d+)/.exec(run.stdout)?.[1];
  results.push({ id, file, pass: Number(pass), fail: Number(fail), red });
}
const restored = execFileSync("git", ["status", "--porcelain", "--", report, tickets], { cwd: repo, encoding: "utf8" }) === "";
console.log(JSON.stringify({ commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(), results, everyBreakWentRed: results.every((r) => r.fail > 0), restored }, null, 2));
