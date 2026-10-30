import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { framingOpeningsHeading, framingOpeningsItems } from "./framingOpeningsModel.ts";

const notes = [
  { level: "warning" as const, text: "Wall wall-v-21 was not framed: shorter than 100 mm." },
  { level: "warning" as const, text: 'Opening "30-30roller door" (opening-2, 2.822 m wide) in Wall run 2 was not framed through: ...', about: "opening" as const },
  { level: "warning" as const, text: "Another wall meets Wall run 3 at 0.565 m, on the jack and king studs of Opening 1 ...", about: "junction" as const },
  { level: "warning" as const, text: "Wall run 4: the framing rules refused it as drawn, so it was framed without its junctions." },
  { level: "warning" as const, text: 'Opening "30-34roller door" (opening-3, 3.438 m wide) in Wall run 4 was not framed through: ...', about: "opening" as const },
];

test("the summary lists the openings and junctions the framing treated differently, in note order, and none of the other notes", () => {
  const items = framingOpeningsItems(notes);
  assert.deepEqual(items.map((item) => [item.about, item.text.slice(0, 24)]), [
    ["opening", 'Opening "30-30roller doo'], ["junction", "Another wall meets Wall "], ["opening", 'Opening "30-34roller doo'],
  ]);
  assert.deepEqual(framingOpeningsItems([notes[0]!, notes[3]!]), [], "notes that do not name an opening or a junction are not here");
  assert.deepEqual(framingOpeningsItems([]), []);
});

test("the heading counts each kind in plain words", () => {
  const heading = (list: typeof notes) => framingOpeningsHeading(framingOpeningsItems(list));
  assert.equal(heading(notes), "Openings and junctions framed differently from the drawing (3): 2 openings not framed through, 1 junction without junction studs");
  assert.equal(heading([notes[1]!]), "Openings and junctions framed differently from the drawing (1): 1 opening not framed through");
  assert.equal(heading([notes[2]!]), "Openings and junctions framed differently from the drawing (1): 1 junction without junction studs");
});

test("the viewer mounts the summary once, from the framing outcome's notes, and the component draws nothing when there is nothing to say", () => {
  const viewer = readFileSync(new URL("./LiveWireframeViewer.tsx", import.meta.url), "utf8");
  assert.equal(viewer.match(/<FramingOpeningsSummary\b/g)?.length, 1, "one mount");
  assert.match(viewer, /import \{ FramingOpeningsSummary \} from "\.\/FramingOpeningsSummary";/);
  assert.match(viewer, /<FramingOpeningsSummary notes=\{framingOutcome\.notes\} \/>/);
  const component = readFileSync(new URL("./FramingOpeningsSummary.tsx", import.meta.url), "utf8");
  assert.match(component, /if \(items\.length === 0\) return null;/);
  assert.match(component, /data-testid="live-trace-framing-openings"/);
  assert.doesNotMatch(component, /<details/, "always visible, not collapsed");
});
