import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { thickWallSentence } from "./traceFraming.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("walls too thick to frame are counted in builder words, with the thickest and the limit, and no internal ids", () => {
  const thick = (t: number) => ({ id: `wall-h-${t}`, what: "wall", reason: `${t} mm thick: thicker than a framed wall` });
  const nine = [212, 212, 212, 212, 212, 212, 230, 212, 212].map(thick);
  const sentence = thickWallSentence(nine);
  assert.equal(sentence, "9 walls are thicker than the framing rules allow (230 mm against a limit of 200 mm), so they were not framed.");
  assert.doesNotMatch(sentence ?? "", /wall-h|\.\.\.|and \d+ more/);
  assert.equal(thickWallSentence([thick(212)]), "1 wall is thicker than the framing rules allow (212 mm against a limit of 200 mm), so it was not framed.");
  assert.equal(thickWallSentence([]), null);
  assert.equal(thickWallSentence([{ id: "opening-1", what: "opening", reason: "212 mm thick: thicker than a framed wall" }]), null, "an opening is not a wall");
  assert.equal(thickWallSentence([{ id: "wall-2", what: "wall", reason: "too short" }]), null);
});

test("the framing notice sits under the 3D model, says the model is fine, and is a status, not an alert", () => {
  const viewer = read("./LiveWireframeViewer.tsx");
  const model = viewer.slice(viewer.indexOf("<SourceModelViewer"), viewer.indexOf("How this model was generated"));
  assert.ok(model.includes('data-testid="live-trace-framing-error"'), "the notice is inside the model block, below the viewer");
  assert.ok(model.indexOf("{framingInfo}") < model.indexOf('data-testid="live-trace-framing-error"'));
  assert.match(model, /Wall framing was not drawn: \{framingError\.replace/);
  assert.match(model, /The 3D plan model above is not affected\./);
  assert.match(model, /<p role="status" className="live-wireframe-notice" data-testid="live-trace-framing-error">/);
  assert.doesNotMatch(viewer, /Wall framing could not be generated:/, "the old line above the model is gone");
});

test("what the trace left out before framing is said as counts, grouped by reason, with no internal ids", async () => {
  const { unframedSummary } = await import("./traceFraming.ts");
  const text = unframedSummary([
    ...Array.from({ length: 8 }, (_, i) => ({ id: `wall-h-${i}`, what: "wall", reason: "212 mm thick: thicker than a framed wall" })),
    { id: "opening-1", what: "opening", reason: "it does not sit in or between wall pieces on one line, so there is no wall to put it in" },
    { id: "opening-2", what: "opening", reason: "it does not sit in or between wall pieces on one line, so there is no wall to put it in" },
    { id: "opening-3", what: "opening", reason: "it overlaps another opening in the same wall" },
  ]);
  assert.equal(text, "8 walls are thicker than the framing rules allow (212 mm against a limit of 200 mm), so they were not framed. 2 openings were not framed: it does not sit in or between wall pieces on one line, so there is no wall to put it in. 1 opening was not framed: it overlaps another opening in the same wall.");
  assert.doesNotMatch(text, /wall-h|opening-\d/);
  assert.equal(unframedSummary([]), "");
});
