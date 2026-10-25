import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ASSISTANT_SETTINGS_SECTIONS, ESTIMATE_SECTIONS } from "./sectionJumpTargets.ts";

// A jump list that names a section the screen does not have is a dead button. Each target is checked against the real component.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const pricing = readdirSync(new URL("./pricing/", import.meta.url)).filter(f => f.endsWith(".tsx")).map(f => read("./pricing/" + f)).join("\n");

test("every Estimate jump target is a section the pricing screen really renders", () => {
  for (const target of ESTIMATE_SECTIONS) {
    const label = /aria-label="([^"]+)"/.exec(target.selector)![1];
    assert.ok(pricing.includes(`aria-label="${label}"`), `${target.label}: no component carries aria-label "${label}"`);
  }
  assert.equal(new Set(ESTIMATE_SECTIONS.map(t => t.label)).size, ESTIMATE_SECTIONS.length, "labels are unique");
});

test("every assistant settings jump target exists and the list is mounted at the top of the settings drawer", () => {
  const settings = read("./assistant/ExecutionSettings.tsx"), assistant = read("./LiveAssistant.tsx"), voice = read("./LiveAssistantVoice.tsx");
  assert.match(settings, /className="assistant-execution-settings"/);
  assert.match(settings, /aria-label="Cost reporting"/);
  assert.match(assistant, /id="assistant-provider-status"/);
  assert.match(voice, /aria-label="Deepgram voice"/);
  assert.match(assistant, /<div className="assistant-connection-settings">\s*<SectionJump scope="\.assistant-connection-settings" targets=\{ASSISTANT_SETTINGS_SECTIONS\} \/>/);
  assert.equal(ASSISTANT_SETTINGS_SECTIONS.length, 4);
});

test("the priced worksheet tab has the jump list directly under the priced lines, ahead of the sections it jumps to", () => {
  const panel = read("./pricing/PriceBookPanel.tsx");
  assert.match(panel, /\{tab === "worksheet" && <>\s*<section className="price-lines" aria-label="Priced lines">/);
  assert.match(panel, /<\/section>\s*\{notice && <p className="price-notice" role="status" data-testid="price-notice-below-lines">\{notice\}<\/p>\}\s*\{saveState\?\.kind !== "failed" && statusNodes\}\s*<SectionJump scope="section" targets=\{ESTIMATE_SECTIONS\} \/>/);
});
