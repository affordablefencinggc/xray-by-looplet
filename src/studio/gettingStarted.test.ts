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
