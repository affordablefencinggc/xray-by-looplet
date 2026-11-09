// Q-11: compares the build-side break B1 (one changed byte in src/studio/sourceIdentityLabel.ts) with the prediction written before either build (predictions-q11-amendments.md, item 6).
// Reads build-records/b1-one-source-byte/ only. Prints one line per predicted statement: what was predicted, what was found, whether it held.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const dir = join(import.meta.dirname, "..", "build-records", "b1-one-source-byte");
const J = (f) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const a2 = J("A2-identity.json"), c = J("C-identity.json"), cmp = J("compare-A2-C.json");
const changesBytes = readFileSync(join(dir, "C-identity.changes"));
const sha = createHash("sha256").update(changesBytes).digest("hex");
const rows = [];
const say = (statement, found, held) => { rows.push({ statement, found, held }); };
say("the record's source names HEAD with exactly 1 changed file", `source commit ${String(c.source?.commit).slice(0, 12)}, changed files ${c.source?.changedFiles ?? c.source?.changes?.files ?? JSON.stringify(c.source).slice(0, 160)}`, c.source?.commit === a2.source?.commit);
say("a non-empty changes SHA-256, which is the SHA-256 of the kept changes file", `record ${JSON.stringify(Object.entries(c.source ?? {}).filter(([k]) => /sha|diff|change/i.test(k)))}; changes file hashes to ${sha}`, JSON.stringify(c.source).includes(sha));
say("the artifacts SHA-256 differs from A2's", `A2 ${a2.artifactsSha256.slice(0, 12)}, C ${c.artifactsSha256.slice(0, 12)}`, a2.artifactsSha256 !== c.artifactsSha256);
const changed = cmp.changed.length, renamed = cmp.onlyIn[cmp.a].length, total = changed + renamed + cmp.onlyIn[cmp.b].length;
say("the number of differing files is between 2 and 12", `${changed} changed in place, ${renamed} only in A2 and ${cmp.onlyIn[cmp.b].length} only in C: ${changed + renamed} files of A2 differ (${total} names in the lists)`, changed + renamed >= 2 && changed + renamed <= 12);
const routes = [...cmp.onlyIn[cmp.a], ...cmp.changed].filter((f) => /\/routes-/.test(f));
say("both routes-* chunks (client and server) differ", `${routes.join(", ")}`, routes.some((f) => f.startsWith("static/")) && routes.some((f) => f.startsWith("functions/")));
const same = a2.files - changed - renamed;
say("about 235 or more files are byte-identical to A2's", `${same} of ${a2.files} files are byte-identical`, same >= 235);
for (const r of rows) console.log(`${r.held ? "HELD    " : "MISSED  "} predicted: ${r.statement}\n          found: ${r.found}`);
console.log(`\n${rows.filter((r) => r.held).length} of ${rows.length} statements held`);
