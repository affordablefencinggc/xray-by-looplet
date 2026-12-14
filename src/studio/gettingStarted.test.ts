import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GETTING_STARTED_STEPS } from "./gettingStartedSteps.ts";

// U-13: a project with no drawing says it is empty and names the order of work, so nothing reads as an example standing in for the person's plan.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the getting-started steps run in the order a job goes in and every later step points at a real pane", () => {
  assert.deepEqual(GETTING_STARTED_STEPS.map(s => s.id), ["open", "see", "scale", "measure", "price", "check"]);
  assert.equal(GETTING_STARTED_STEPS[0].pane, null, "the first step is the one on this screen");
  const store = read("./store.ts");
  for (const step of GETTING_STARTED_STEPS) if (step.pane) assert.match(store, new RegExp(`["']${step.pane}["']`), step.pane + " is a pane");
  for (const step of GETTING_STARTED_STEPS) assert.ok(step.title.length > 0 && step.detail.endsWith("."), step.id + " has plain text");
});

test("the card says the project starts empty, and Studio shows it only in the no-drawing branch of the sheets pane", () => {
  const card = read("./GettingStarted.tsx");
  assert.match(card, /This project starts empty\. Nothing you see is an example/);
  const studio = read("./Studio.tsx");
  const at = studio.indexOf("<GettingStarted onGo={s.setPane} />");
  assert.ok(at > 0, "Studio renders the card");
  const branch = studio.lastIndexOf(") : (", at);
  assert.ok(studio.slice(branch, at).includes("source-ingest"), "the card sits in the branch that shows the empty ingest");
});

// U-13 (Chrome checker, 2026-10-28): at 1280x800 only steps 1, 2 and part of 3 were above the fold,
// PageDown with nothing focused did not move the guide, and on a tablet the Live assistant bar
// covered the bottom of the plan. One layout fixes each, with no new mode.
import { pageKeyScrollTop, installPageKeyScroll } from "./pageKeyScroll.ts";
test("PageUp, PageDown, Home and End move the main panel by a screen, to the top and to the end, within its bounds", () => {
  const box = { scrollTop: 100, clientHeight: 600, scrollHeight: 2000 };
  assert.equal(pageKeyScrollTop("PageDown", box), 100 + 540);
  assert.equal(pageKeyScrollTop("PageUp", box), 0);
  assert.equal(pageKeyScrollTop("Home", box), 0);
  assert.equal(pageKeyScrollTop("End", box), 1400);
  assert.equal(pageKeyScrollTop("PageDown", { ...box, scrollTop: 1300 }), 1400);
  assert.equal(pageKeyScrollTop("ArrowDown", box), null);
});
test("the keys act only when nothing has focus, and never when a modifier is held or the event was handled", () => {
  const listeners: ((event: unknown) => void)[] = [];
  const panel = { scrollTop: 0, clientHeight: 500, scrollHeight: 1500 };
  const doc = { body: {}, activeElement: null as unknown, addEventListener: (_: string, listener: (event: unknown) => void) => listeners.push(listener), removeEventListener: () => {} };
  doc.activeElement = doc.body;
  const remove = installPageKeyScroll(doc as never, () => panel as never);
  const press = (over: Record<string, unknown> = {}) => { let prevented = false; listeners[0]({ key: "PageDown", altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, defaultPrevented: false, preventDefault: () => { prevented = true; }, ...over }); return prevented; };
  assert.equal(press(), true); assert.equal(panel.scrollTop, 450);
  assert.equal(press({ ctrlKey: true }), false); assert.equal(panel.scrollTop, 450);
  assert.equal(press({ defaultPrevented: true }), false); assert.equal(panel.scrollTop, 450);
  doc.activeElement = { tagName: "INPUT" };
  assert.equal(press(), false); assert.equal(panel.scrollTop, 450);
  assert.equal(typeof remove, "function");
});
test("Studio installs the page keys, pairs the open card with the guide, and the guide sits beside it on a wide screen", () => {
  const studio = read("./Studio.tsx");
  assert.match(studio, /installPageKeyScroll\(document, \(\) => document\.querySelector\("\.workspace-central-content"\)\)/);
  const pair = studio.indexOf('<div className="first-screen-pair">');
  assert.ok(pair > 0 && studio.indexOf('className="source-ingest"', pair) > pair && studio.indexOf("<GettingStarted onGo={s.setPane} />", pair) > pair, "the open card and the guide share one container");
  const css = read("./gettingStarted.css");
  assert.match(css, /@media \(min-width: 1180px\)[^}]*\.first-screen-pair:has\(> \.getting-started\) \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});
test("on a narrow screen the closed Live assistant shares the bottom row with Diagnostics instead of floating over the plan", () => {
  const css = read("./assistantPanel.css");
  assert.doesNotMatch(css, /bottom: 24px !important/);
  assert.match(css, /@media \(max-width: 940px\) \{\s*\.live-assistant:not\(\.is-open\) \{[^}]*left: 50% !important;[^}]*bottom: 0 !important;/);
  assert.match(read("./workspace-shell.css"), /@media \(max-width: 940px\) \{[^}]*\.workspace-diagnostics-bar \{[^}]*padding-right: 50%/);
});

// U-05 (focus walk 2026-10-29): the closed Live assistant launcher drew its focus outline 2px outside
// itself, inside a bar with overflow hidden, so keyboard focus on it could not be seen. It is drawn
// inside, in the assistant's dark ink (contrast well over 3:1 on the bar).
test("the closed Live assistant launcher draws its keyboard focus inside itself, in dark ink", () => {
  const css = read("./assistantPanel.css");
  assert.match(css, /\.live-assistant:not\(\.is-open\) \.live-assistant-launcher:focus-visible \{[^}]*outline: 2px solid var\(--assistant-ink\);[^}]*outline-offset: -4px;/);
});
test("the open assistant's message frame shows a dark ring while its box has keyboard focus", () => {
  assert.match(read("./assistantPanel.css"), /\.live-assistant-composer:has\(textarea:focus-visible\) \{[^}]*outline: 2px solid var\(--assistant-ink\);/);
});

// K-13 (2026-10-29): once a drawing is in, the getting-started card goes and the "What next" card is the guide. It listed three of the
// steps and dropped Check and export, and the guide's last step did not say where anything is exported.
import { NEXT_STEPS } from "./nextSteps.ts";
test("the What next card keeps the guide's order after the drawing is in, through Check and export", () => {
  assert.deepEqual(NEXT_STEPS.map((s) => s.id), GETTING_STARTED_STEPS.filter((s) => s.id !== "open" && s.id !== "scale").map((s) => s.id));
  const check = NEXT_STEPS.find((s) => s.id === "check");
  assert.equal(check?.action, "Check and export");
  assert.equal(check?.pane, "review");
});
test("the guide and the card say where the quote and the takeoff are exported", () => {
  const guide = GETTING_STARTED_STEPS.find((s) => s.id === "check")!.detail;
  const card = NEXT_STEPS.find((s) => s.id === "check")!.detail;
  for (const text of [guide, card]) {
    assert.match(text, /Estimate > Costs & pricing/, "the draft quote PDF lives in Estimate");
    assert.match(text, /draft quote PDF/);
  }
  assert.match(guide, /Takeoff > Measure/, "the takeoff CSVs live under Takeoff items on Measure");
});

test("#35: GettingStarted and empty workspaces expose the 4-card First-Run & Empty-State action hub", () => {
  const card = read("./GettingStarted.tsx");
  assert.match(card, /Upload a plan \(PDF\/DXF\/IFC\)/);
  assert.match(card, /Draw from blank/);
  assert.match(card, /Start from a template/);
  assert.match(card, /Open a prepared sample/);
  assert.match(card, /<EmptyStateActionCards onGo=\{onGo\} \/>/);
  const studio = read("./Studio.tsx");
  assert.match(studio, /xray:trigger-open-plan/);
  assert.match(studio, /xray:open-starter-templates/);
  assert.match(studio, /xray:open-prepared-sample/);
  assert.match(studio, /<EmptyStateActionCards onGo=\{s\.setPane\} compact \/>/);
});
