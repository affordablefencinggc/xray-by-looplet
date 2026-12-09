import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INDUSTRY_CHOICE_KEY, INDUSTRY_WORKSHEETS, OPEN_WORKSHEET_EVENT, readIndustryChoice, requestWorksheet, writeIndustryChoice } from "./industries/industryChoice.ts";
import { industryDraftIds } from "./industries/draftStorage.ts";
import { PALETTE_COMMANDS, filterCommands } from "./paletteCommands.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const fakeStorage = (initial: Record<string, string> = {}) => { const map = new Map(Object.entries(initial)); return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } }; };

test("the command list finds every industry worksheet by name, electrical first for 'electrical'", () => {
  assert.deepEqual(INDUSTRY_WORKSHEETS.map((w) => w.id).sort(), [...industryDraftIds].sort(), "every worksheet the section offers has a command");
  for (const worksheet of INDUSTRY_WORKSHEETS) {
    const found = filterCommands(worksheet.label.toLowerCase().split(" ")[0]!);
    assert.ok(found.some((c) => c.id === `worksheet-${worksheet.id}`), `${worksheet.label} is found by its own name`);
  }
  assert.equal(filterCommands("electrical")[0]?.id, "worksheet-electrical");
  assert.equal(filterCommands("electrician")[0]?.id, "worksheet-electrical", "the trade as well as the discipline");
  assert.equal(filterCommands("plumbing")[0]?.id, "worksheet-plumbing");
  const command = PALETTE_COMMANDS.find((c) => c.id === "worksheet-electrical");
  assert.deepEqual(command?.action, { type: "worksheet", industry: "electrical" });
  assert.match(command?.label ?? "", /^Estimate: Electrical worksheet$/);
});

test("the last worksheet and whether its section was open are remembered; damaged values are ignored", () => {
  const storage = fakeStorage();
  assert.equal(readIndustryChoice(storage), null);
  assert.equal(writeIndustryChoice(storage, { industry: "electrical", open: true }), true);
  assert.deepEqual(readIndustryChoice(storage), { industry: "electrical", open: true });
  storage.map.set(INDUSTRY_CHOICE_KEY, "{damaged");
  assert.equal(readIndustryChoice(storage), null);
  storage.map.set(INDUSTRY_CHOICE_KEY, JSON.stringify({ industry: "not-a-trade", open: true }));
  assert.equal(readIndustryChoice(storage), null);
  storage.map.set(INDUSTRY_CHOICE_KEY, JSON.stringify({ industry: "fire", open: "yes" }));
  assert.deepEqual(readIndustryChoice(storage), { industry: "fire", open: false }, "only true means open");
  assert.equal(writeIndustryChoice(storage, { industry: "x" as never, open: true }), false);
  assert.equal(readIndustryChoice({ getItem: () => { throw Error("blocked"); } }), null);
});

test("asking for a worksheet saves the choice, so a section not on screen yet opens on it, and tells one that is", () => {
  const storage = fakeStorage(), events: { type: string; detail: unknown }[] = [];
  const target = { dispatchEvent: (event: Event) => { events.push({ type: event.type, detail: (event as CustomEvent).detail }); return true; } };
  requestWorksheet("electrical", storage, target);
  assert.deepEqual(readIndustryChoice(storage), { industry: "electrical", open: true });
  assert.deepEqual(events, [{ type: OPEN_WORKSHEET_EVENT, detail: { industry: "electrical" } }]);
  assert.doesNotThrow(() => requestWorksheet("fire", undefined, undefined));
});

test("the section opens on the remembered worksheet, remembers each change, and the Studio sends the command to it", () => {
  const workbench = read("./industries/IndustryDraftWorkbench.tsx");
  assert.match(workbench, /useState<IndustryDraftId>\(\(\) => \{[\s\S]*?readSelectedTrade\(\)[\s\S]*?choice\?\.industry[\s\S]*?return 'roofing';/);
  assert.match(workbench, /useState\(choice\?\.open \?\? false\)/);
  assert.match(workbench, /<details ref=\{section\} open=\{open\} onToggle=/);
  assert.match(workbench, /remember\(\{ industry: next, open \}\)/);
  assert.match(workbench, /window\.addEventListener\(OPEN_WORKSHEET_EVENT, asked\)/);
  assert.match(read("./Studio.tsx"), /action\.type === "worksheet"\) \{ requestWorksheet\(action\.industry, window\.localStorage, window\); s\.setPane\("cost"\); \}/);
});
