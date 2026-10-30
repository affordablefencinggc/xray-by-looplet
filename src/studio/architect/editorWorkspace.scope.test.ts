import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * C-06, C-05, C-01 and C-02 in the workspace: the places where ArchitectWorkspace.tsx hands the work to the modules that carry it. The behaviour of each module is tested where it is; these hold the
 * wiring (what a tool stamps, what a lock does not stop, what the snaps and the status bar read) so a later edit of the workspace cannot drop one unseen.
 */
const here = dirname(fileURLToPath(import.meta.url));
const workspace = readFileSync(join(here, "ArchitectWorkspace.tsx"), "utf8");
const after = (marker: string, length = 900) => {
  const at = workspace.indexOf(marker);
  assert.ok(at >= 0, `ArchitectWorkspace.tsx has ${marker}`);
  return workspace.slice(at, at + length);
};

test("C-06: what a tool draws goes on the current layer, and undo, redo, a restore, an import and the demonstration are not refused by a lock", () => {
  assert.match(after("function apply(fn"), /return commit\(placeOnCurrentLayer\(p, next, currentLayerOf\(p, currentLayerId\)\)\)/, "apply stamps the new objects with the current layer");
  assert.match(after("function commit("), /revise\(currentSession\.value, draft, \{ ignoreLocks: !history \|\| recovery \|\| replace \}\)/, "undo and redo (history false), a restore (recovery) and a replacement are not edits of a locked object");
  assert.match(workspace, /commit\(q, true, false, true\)/, "the demonstration replaces the whole design");
  assert.match(workspace, /commit\(result\.project, true, false, true\)/, "so does a CAD import");
  assert.match(workspace, /commit\(q, true, true\)/, "and so does a restore");
  assert.match(workspace, /setCurrentLayerId\(DEFAULT_LAYER_ID\);\s*setReadoutOriginId\(""\)/, "a project switch puts the current layer and the readout back");
});

test("C-06: deleting an object on a locked layer says so instead of rejecting unseen, and a fillet arc is on the layer of the line it rounds", () => {
  const body = after("async function deleteSelected()", 700);
  assert.match(body, /try \{\s*next = removeEntity\(p, id\);\s*\} catch \(failure\) \{\s*setError\(describeDesignError\(failure, p\)\);\s*return;\s*\}/);
  assert.match(after("q.arcs.push({", 400), /\.\.\.\(source\.layerId \? \{ layerId: source\.layerId \} : \{\}\)/);
});

test("C-06, C-01, C-02: the snaps read the design without what is hidden, with a polyline's segments and a spline's ends", () => {
  assert.match(after("function resolved("), /snapPoint\(raw, snapSource\(p\), levelId/);
});

test("C-01, C-02: the Polyline and Spline tools pick points, finish with Enter, a second click or the button, close a polyline, and draw the object on the current layer", () => {
  assert.match(workspace, /polyline: "Polyline",\s*spline: "Spline",/);
  const curve = after("function completeCurve(", 800);
  assert.match(curve, /tool === "spline" \? addSpline\(p, levelId, points\) : addPolyline\(p, levelId, points, closed\)/);
  assert.match(curve, /commit\(placeOnCurrentLayer\(p, made\.draft, currentLayerOf\(p, currentLayerId\)\)\)/);
  assert.match(workspace, /else if \(e\.key === "Enter" && \(tool === "polyline" \|\| tool === "spline"\)\) completeCurve\(false\);/);
  assert.match(workspace, /Close polyline \(\{points\.length\}\)/);
  assert.match(workspace, /distance\(pt, points\[points\.length - 1\]\) < 50/, "a second click on the last point finishes");
  assert.match(workspace, /tool === "polyline" && points\.length >= 3 && distance\(pt, points\[0\]\) < 100/, "a click on the first point closes a polyline");
  assert.match(workspace, /tool !== "polyline" && tool !== "spline" && \(\s*<line/, "the dashed rubber line is only for the tools that have no points list");
});

test("C-06, C-05, C-01, C-02: the Layers and Coordinates panels are mounted in the drawing column (the polyline and spline mount there shows nothing now: the editor is in the right-hand inspector), and the status bar reads the cursor in every system that applies", () => {
  assert.match(workspace, /<LayerPanel project=\{p\} selection=\{selection\} currentLayerId=\{currentLayerId\} onCurrentLayer=\{setCurrentLayerId\} onChange=\{commit\}/);
  assert.match(workspace, /<CoordinatesPanel project=\{p\} cursor=\{cursor\} localId=\{readoutOriginId\} onLocalId=\{setReadoutOriginId\} onChange=\{commit\}/);
  assert.match(workspace, /<DraftingInspector project=\{p\} selected=\{selected\} onChange=\{commit\}/);
  assert.match(workspace, /<CursorReadout project=\{p\} cursor=\{cursor\} localId=\{readoutOriginId\} \/>/);
  assert.doesNotMatch(workspace, /X \{cursor\[0\]\.toFixed\(1\)\}/, "the status bar's own X and Y line is the readout's first line now");
  assert.match(workspace, /currentLayerId, setCurrentLayerId\] = useState\(DEFAULT_LAYER_ID\)/);
});

test("C-06: what is on a hidden layer does not stay selected, and what is on a locked layer does", () => {
  const effect = after("const hiddenNow = useMemo(", 400);
  assert.match(effect, /hiddenNow = useMemo\(\(\) => hiddenIds\(p\), \[p\]\)/);
  assert.match(effect, /setSelection\(\(current\) => \(current\.some\(\(id\) => hiddenNow\.has\(id\)\) \? current\.filter\(\(id\) => !hiddenNow\.has\(id\)\) : current\)\)/);
  assert.doesNotMatch(effect, /lockedIds/, "a locked object is drawn and can be selected");
});

test("C-06, C-05, C-01, C-02: a panel's last message is shown only while the design is the revision it was made against, so an Undo or an import leaves no message that is no longer true", () => {
  const read = (file: string) => readFileSync(join(here, file), "utf8");
  const layers = read("LayerPanel.tsx"), origins = read("CoordinatesPanel.tsx"), curves = read("DraftingEditor.tsx");
  assert.match(layers, /\{message && message\.revision === project\.revision && <p role=\{message\.kind === "error" \? "alert" : "status"\}/, "the Layers panel");
  assert.match(origins, /\{message && message\.revision === project\.revision && <p role=\{message\.kind === "error" \? "alert" : "status"\}/, "the Coordinates panel");
  assert.match(curves, /\{message && message\.revision === project\.revision && <p role="alert"/, "the polyline and spline inspector");
  for (const [name, source] of [["Layers", layers], ["Coordinates", origins]] as const) {
    assert.match(source, /setMessage\(\{ kind: "ok", text: done, revision: project\.revision \+ 1 \}\)/, `${name}: a change that was made is the next revision of the design`);
    assert.match(source, /kind: "error", text: failure instanceof Error \? failure\.message : String\(failure\), revision: project\.revision \}/, `${name}: a refusal is of the revision it was refused against`);
  }
});
