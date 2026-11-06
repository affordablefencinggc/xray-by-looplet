// F-09 deliberate source breaks for the expected-red runs. Each break is one small, exact, once-only text replacement.
// A break is applied only while an expected-red run (or the unit-under-breaks run) is in progress, and the original bytes are
// written back afterwards; restoreAndVerify() proves it with `git hash-object` against `git rev-parse HEAD:<path>`.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const ENGINE = "src/studio/industries/construction/deliveryReceiving.ts";
const RESULT = "src/studio/industries/construction/ConstructionDraftResult.tsx";

export const BREAKS = {
  "other-unit-counted": {
    file: ENGINE,
    layer: "engine (deliveryReceiving.ts): a docket line in another unit is still reported but no longer skipped",
    find: 'docketUnit: line.unit });\n        continue;\n',
    replace: 'docketUnit: line.unit });\n',
    served: /docketUnit: line\.unit\s*\}\);\s*\}\s*const running/,
  },
  "rejections-ignored": {
    file: ENGINE,
    layer: "engine (deliveryReceiving.ts): the running rejected total never grows, so accepted equals delivered (the rejection list is untouched)",
    find: "running.rejectedMilli += milli(line.rejectedQty);",
    replace: "running.rejectedMilli += 0;",
    served: /running\.rejectedMilli \+= 0;/,
  },
  "float-drift": {
    file: ENGINE,
    layer: "engine (deliveryReceiving.ts): quantities are multiplied by 1000 without rounding, so sums are no longer exact thousandths",
    find: "const milli = (value: number) => Math.round(value * 1000);",
    replace: "const milli = (value: number) => value * 1000;",
    served: /const milli = \(value\) => value \* 1e3;/,
  },
  "position-from-delivered": {
    file: ENGINE,
    layer: "engine (deliveryReceiving.ts): short, complete or over is decided from what was delivered, not from what was kept",
    find: 'position: keptMilli < line.orderedMilli ? ("short" as const) : keptMilli > line.orderedMilli ? ("over" as const) : ("complete" as const),',
    replace: 'position: got.deliveredMilli < line.orderedMilli ? ("short" as const) : got.deliveredMilli > line.orderedMilli ? ("over" as const) : ("complete" as const),',
    served: /position: got\.deliveredMilli < line\.orderedMilli \? "short" : got\.deliveredMilli > line\.orderedMilli \? "over" : "complete"/,
  },
  "order-units-summed": {
    file: ENGINE,
    layer: "engine (deliveryReceiving.ts): the same item ordered again in another unit is still reported but is added to the first line",
    find: 'otherUnit: line.unit });\n        continue;\n',
    replace: 'otherUnit: line.unit });\n',
    served: /otherUnit: line\.unit\s*\}\);\s*\}\s*lines\.set/,
  },
  "display-over-from-delivered": {
    file: RESULT,
    layer: "display (ConstructionDraftResult.tsx): 'Over by' is printed from delivered minus ordered instead of kept minus ordered (the engine is right)",
    find: "(Math.round(line.keptQty * 1000) - Math.round(line.orderedQty * 1000)) / 1000",
    replace: "(Math.round(line.deliveredQty * 1000) - Math.round(line.orderedQty * 1000)) / 1000",
    served: /Math\.round\(line\.deliveredQty \* 1e3\) - Math\.round\(line\.orderedQty \* 1e3\)/,
  },
};

const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim();
const abs = (rel) => resolve(repoRoot, rel);
const originals = new Map();

export const headBlob = (rel) => git(["rev-parse", `HEAD:${rel}`]);
export const workBlob = (rel) => git(["hash-object", rel]);

/** Fetches the module the dev server is serving right now (transformed), so a break is proven to be what the browser loads. */
export async function servedText(baseUrl, rel) {
  const response = await fetch(new URL(`/${rel}?probe=${Date.now()}`, baseUrl));
  return response.text();
}

export function applyBreak(name) {
  const b = BREAKS[name];
  if (!b) throw new Error(`unknown break ${name}`);
  const original = readFileSync(abs(b.file));
  const text = original.toString("utf8");
  const hits = text.split(b.find).length - 1;
  if (hits !== 1) throw new Error(`break ${name}: expected the target text exactly once in ${b.file}, found ${hits}`);
  if (!originals.has(b.file)) originals.set(b.file, original);
  writeFileSync(abs(b.file), text.replace(b.find, () => b.replace));
  return b;
}

/** Writes the saved original bytes back and checks every touched file is byte-identical to HEAD. Safe to call twice. */
export function restoreAndVerify() {
  const report = [];
  for (const [rel, bytes] of originals) {
    writeFileSync(abs(rel), bytes);
    const work = workBlob(rel), head = headBlob(rel);
    report.push({ file: rel, workBlob: work, headBlob: head, identical: work === head });
  }
  originals.clear();
  return report;
}

/** Last-resort restore if the process is stopped mid-run. */
export function installRestoreOnExit() {
  const once = () => { try { restoreAndVerify(); } catch { /* nothing more to do */ } };
  process.on("exit", once);
  for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(sig, () => { once(); process.exit(130); });
}

/** Waits until the dev server serves (or stops serving) the break text. */
export async function waitForServed(baseUrl, name, shouldMatch, timeoutMs = 45_000) {
  const b = BREAKS[name];
  const start = Date.now();
  let last = "";
  while (Date.now() - start < timeoutMs) {
    last = await servedText(baseUrl, b.file);
    if (b.served.test(last) === shouldMatch) return { waitedMs: Date.now() - start };
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`dev server never ${shouldMatch ? "served" : "stopped serving"} break ${name} (${b.file}) within ${timeoutMs} ms`);
}
