// Walk 41: send one action to the running driver and print what the screen shows afterwards.
// Usage: node act.mjs <exchangeDir> "<async function body using page, context, browser, h>"
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [dir, body] = process.argv.slice(2);
const ids = readdirSync(dir).filter((f) => /^cmd-\d{3}\.js$/.test(f)).map((f) => +f.slice(4, 7));
const id = String((ids.length ? Math.max(...ids) : 0) + 1).padStart(3, "0");
writeFileSync(join(dir, `cmd-${id}.js`), body);
const res = join(dir, `result-${id}.json`);
const t0 = Date.now();
while (!existsSync(res)) { if (Date.now() - t0 > 240000) { console.log("timeout waiting for", res); process.exit(1); } await new Promise((r) => setTimeout(r, 250)); }
await new Promise((r) => setTimeout(r, 150));
const r = JSON.parse(readFileSync(res, "utf8"));
console.log(`#${id} ${r.ms} ms ${r.error ? "ERROR " + r.error : ""}${r.note ? "\nnote: " + r.note : ""}${r.data ? "\ndata: " + JSON.stringify(r.data).slice(0, 1500) : ""}`);
const s = r.screen ?? {};
console.log(`controls on screen: ${s.controlsOnScreen} | dialogs: ${JSON.stringify(s.dialogs)}`);
console.log("headings: " + (s.headings ?? []).join(" | "));
console.log("messages: " + (s.messages ?? []).join(" | "));
console.log("controls: " + (s.controls ?? []).join(" ; "));
if (r.browserLog?.length) console.log("browser: " + r.browserLog.join(" | "));
console.log(`shot: ${join(dir, `shot-${id}.png`)}`);
