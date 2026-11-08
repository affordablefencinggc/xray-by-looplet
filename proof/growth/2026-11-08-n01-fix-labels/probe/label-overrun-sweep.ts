// N-01 analysis (2026-11-08), probe 4: how often does a diagram label run past its node, for ordinary circuit ids?
// The cited Walk 38 journey (label fit) failed on the tip with 3 text-area overruns (the unlisted-circuit source label, 8 px at desktop and 6.8 px at tablet), and the adoption journey
// (register-adoption) found one more ("Load not supplied - SYNTH-PUMP-1", 1.7 px). This probe asks whether those are odd labels or a general gap. It builds the application's own
// diagram (buildElectricalSingleLineDiagram) for two sets of invented circuit ids:
//   short  276 ids (C1 to C99, L1 to L24, X-1 to X-20, GPO-1 to GPO-10, A1 to A12, 1 to 99, SW1 to SW12)
//   medium  85 ids of 5 to 14 characters (LGT-1 to LGT-20, PWR-1 to PWR-20, KITCHEN-GPO-1 to 8, SYNTH-LGT-1 to 5, AC-LIVING, SYNTH-PUMP-1 ...)
// in five record configurations that decide which label each node carries:
//   listed        in the circuit list, with a way and a load            unlisted   only in the way and load records (the source label says "not listed")
//   no-load       listed, a way, no load  ("Load not supplied - id")      no-way     listed, a load, no way ("Way not assigned - id")
//   two-ways      listed, two ways on two boards, a load ("Ways DB-1 1, DB-2 2 - id")
// Each SVG is rendered at its natural 1100 unit width in headless Chromium and every text is measured against the clip rectangle that cuts it (the visible limit). The same strings are
// also measured in regular and in bold weight to show where the gap comes from. No standard value is used; ids are invented.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n01-analysis/probe/label-overrun-sweep.ts      writes label-overrun-sweep.out.txt
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { buildElectricalSingleLineDiagram } from "../../../../src/studio/industries/electrical/singleLineDiagram.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const range = (n: number, from = 1) => Array.from({ length: n }, (_, i) => i + from);

const shortIds = [
  ...range(99).map((i) => "C" + i), ...range(24).map((i) => "L" + i), ...range(20).map((i) => "X-" + i), ...range(10).map((i) => "GPO-" + i),
  ...range(12).map((i) => "A" + i), ...range(99).map(String), ...range(12).map((i) => "SW" + i),
];
const mediumIds = [
  ...range(20).map((i) => "LGT-" + i), ...range(20).map((i) => "PWR-" + i), ...range(8).map((i) => "KITCHEN-GPO-" + i), ...range(5).map((i) => "SYNTH-LGT-" + i),
  "AC-LIVING", "AC-BED-1", "AC-BED-2", "HWS-1", "COOKTOP", "OVEN-1", "SYNTH-PUMP-1", "SYNTH-PUMP-2", "POOL-PUMP-1", "GARAGE-DOOR", "EV-CHARGER-1", "SUBMAIN-A", "SUBMAIN-B",
  "LAUNDRY-GPO", "OUTDOOR-GPO", "SMOKE-ALARMS", "DATA-RACK-1", "ROOF-FAN-1", "BORE-PUMP", "SPARE-1", "SPARE-2", "SPARE-3", "SPARE-4",
];

type Config = "listed" | "unlisted" | "no-load" | "no-way" | "two-ways";
const configs: Config[] = ["listed", "unlisted", "no-load", "no-way", "two-ways"];
function build(config: Config, ids: string[]) {
  const registered = config !== "unlisted";
  const circuits = registered
    ? ids.map((circuitId) => ({ circuitId, boardId: "DB-1", description: "Synthetic circuit", sourceReference: "SYNTHETIC register row" }))
    : [{ circuitId: "ANCHOR-1", boardId: "DB-1", description: "Synthetic anchor so the registry is not empty", sourceReference: "SYNTHETIC register row" }];
  const way = (circuitId: string, boardId: string, wayNumber: number) => ({ boardId, circuitId, wayNumber, phase: "L1" as const, sourceReference: "SYNTHETIC way note" });
  const assignments = config === "no-way" ? [] : config === "two-ways"
    ? ids.flatMap((circuitId, index) => [way(circuitId, "DB-1", index + 1), way(circuitId, "DB-2", index + 1)])
    : ids.map((circuitId, index) => way(circuitId, "DB-1", index + 1));
  const loads = config === "no-load" ? [] : ids.map((circuitId) => ({ circuitId, boardId: "DB-1", connectedKw: 1, phase: "L1" as const, sourceReference: "SYNTHETIC load note" }));
  const boards = ["DB-1", "DB-2"].map((boardId) => ({ boardId, totalWays: 1000, sourceReference: "SYNTHETIC board note", feedType: "not stated" as const, feedFromBoardId: "" }));
  return buildElectricalSingleLineDiagram({ circuits, boards, assignments, loads });
}

type Measured = { kind: string; id: string; cls: string; text: string; width: number; overrun: number; hasTextLength: boolean };
async function measure(page: import("playwright").Page, svg: string): Promise<Measured[]> {
  await page.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`);
  return page.evaluate(() => {
    const out: Measured[] = [];
    for (const g of Array.from(document.querySelectorAll("g[data-node-kind]"))) {
      const kind = g.getAttribute("data-node-kind") ?? "";
      const id = g.getAttribute("data-circuit-id") ?? g.getAttribute("data-board-id") ?? "";
      for (const t of Array.from(g.querySelectorAll("text"))) {
        const match = /url\(#([^)]+)\)/.exec(t.getAttribute("clip-path") ?? "");
        const rect = match ? document.getElementById(match[1])?.querySelector("rect") : null;
        const b = (t as SVGGraphicsElement).getBBox();
        const clipRight = rect ? Number(rect.getAttribute("x")) + Number(rect.getAttribute("width")) : Infinity;
        out.push({ kind, id, cls: t.getAttribute("class") ?? "", text: t.textContent ?? "", width: b.width, overrun: b.x + b.width - clipRight, hasTextLength: t.hasAttribute("textLength") });
      }
    }
    return out;
  });
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
say("N-01 probe 4: diagram labels against their clip rectangle, for ordinary circuit ids");
say(`${shortIds.length} short ids and ${mediumIds.length} medium ids, five record configurations; the SVG is rendered at its natural 1100 unit width. A text is "cut" when it reaches more than 0.1 unit past the clip rectangle that cuts it.`);
const cutAll: Array<Measured & { config: Config; set: string }> = [];
for (const [setName, ids] of [["short", shortIds], ["medium", mediumIds]] as const) {
  for (const config of configs) {
    const result = build(config, [...ids]);
    if (result.status !== "ready") { say(`${setName}/${config}: diagram not ready: ${result.message}`); continue; }
    const measured = await measure(page, result.svg);
    const cut = measured.filter((m) => m.overrun > 0.1);
    for (const m of cut) cutAll.push({ ...m, config, set: setName });
    const byLine = new Map<string, { n: number; cut: number; worst: number }>();
    for (const m of measured) {
      const k = `${m.kind}/${m.cls.replace("node-", "")}`;
      const e = byLine.get(k) ?? { n: 0, cut: 0, worst: 0 };
      e.n += 1; if (m.overrun > 0.1) { e.cut += 1; e.worst = Math.max(e.worst, m.overrun); }
      byLine.set(k, e);
    }
    const parts = [...byLine].filter(([, e]) => e.cut > 0).map(([k, e]) => `${k} ${e.cut}/${e.n} (worst ${e.worst.toFixed(1)} px)`);
    say(`  ${setName.padEnd(6)} ${config.padEnd(9)} ${String(result.rowCount).padStart(3)} rows, ${String(measured.length).padStart(4)} lines: ${parts.length ? "CUT: " + parts.join("; ") : "no line is cut"}`);
  }
}
say();
say(`Lines cut in all ${configs.length * 2} diagrams: ${cutAll.length}.`);
const byLabelKind = new Map<string, Array<(typeof cutAll)[number]>>();
for (const m of cutAll) { const k = m.text.replace(m.id.length > 0 ? m.id : "~", "<id>").replace(/\d+/g, "N").slice(0, 60); byLabelKind.set(`${m.kind}: ${k}`, [...(byLabelKind.get(`${m.kind}: ${k}`) ?? []), m]); }
for (const [k, list] of [...byLabelKind].sort((a, b) => b[1].length - a[1].length).slice(0, 8)) {
  const worst = list.reduce((a, b) => (b.overrun > a.overrun ? b : a));
  say(`  ${String(list.length).padStart(3)} x  ${k}   worst ${worst.overrun.toFixed(1)} px, for example id ${worst.id} ("${worst.text}", ${worst.width.toFixed(1)} units wide)`);
}
const idLengths = new Map<number, number>();
for (const m of cutAll) idLengths.set(m.id.length, (idLengths.get(m.id.length) ?? 0) + 1);
say("  cut lines by id length in characters: " + [...idLengths].sort((a, b) => a[0] - b[0]).map(([len, n]) => `${len}: ${n}`).join(", "));

// Where the gap comes from: the same strings in regular and in bold weight (the node label rule in the SVG style is bold, 12 px, Arial).
say();
say("Regular against bold weight, Arial 12 px, the same strings (the label rule in the SVG style is font-weight 700; the code's width table is the regular Helvetica one):");
const strings = ["Source reference not listed - X-9", "Source reference - C12", "Way 12 on DB-1 - C12", "Circuit C12", "7.5 kW on DB-1 - C12", "Load not supplied - SYNTH-PUMP-1", "Way not assigned - SYNTH-PUMP-1"];
const widths = await page.evaluate((list) => {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  document.body.appendChild(svg);
  return list.map((text) => {
    const m = (weight: string) => { const t = document.createElementNS(ns, "text"); t.setAttribute("font-family", "Arial,sans-serif"); t.setAttribute("font-size", "12"); t.setAttribute("font-weight", weight); t.textContent = text; svg.appendChild(t); const w = t.getComputedTextLength(); svg.removeChild(t); return w; };
    return { text, regular: m("400"), bold: m("700") };
  });
}, strings);
for (const w of widths) say(`  ${w.text.padEnd(36)} regular ${w.regular.toFixed(1).padStart(6)}   bold ${w.bold.toFixed(1).padStart(6)}   bold is ${(100 * (w.bold / w.regular - 1)).toFixed(1)} percent wider`);
await browser.close();
writeFileSync(join(here, "label-overrun-sweep.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
