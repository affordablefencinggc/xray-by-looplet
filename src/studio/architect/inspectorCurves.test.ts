import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { demonstration, validateProject, type ArchitectProject, type Point } from "./model.ts";
import * as curves from "./draftingCurves.ts";

/**
 * C-01 and C-02, the polyline and spline editor moves into the right-hand inspector. It was a section of the drawing column, under the Layers and Coordinates panels, while the inspector beside the plan
 * said "Design settings" for a selected polyline or spline: two places for one job. These tests hold what the editor shows (rendered to markup), how the inspector finds and names the selected curve, and
 * where it is mounted. The browser journey (proof/growth/2026-10-30-inspector-curves) holds the same at desktop and tablet with real clicks.
 */

const here = dirname(fileURLToPath(import.meta.url));
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SQUARE: Point[] = [[500, -1100], [3500, -1100], [3500, -400], [500, -400]];
const WAVE: Point[] = [[12000, 2500], [13000, 1700], [14300, 2900], [15700, 1800], [17100, 2800], [18500, 2000]];
const POLY = uid(1), SPLINE = uid(2), LONG = uid(3);

function fixture() {
  let d = validateProject(demonstration("inspector-curves"));
  const level = d.levels[0].id;
  d = curves.addPolyline(d, level, SQUARE, true, () => POLY).draft;
  d = curves.addSpline(d, level, WAVE, 1, () => SPLINE).draft;
  const many: Point[] = Array.from({ length: 45 }, (_, i) => [i * 100, (i % 5) * 50]);
  d = curves.addPolyline(d, level, many, false, () => LONG).draft;
  return { design: validateProject(d), wall: d.walls[0].id };
}

type EditorProps = { project: ArchitectProject; selected: string | null; onChange: (next: ArchitectProject) => boolean; disabled?: boolean };
/**
 * The editor is a React component and node cannot load JSX as it stands: this one file is transpiled (the curve maths it uses is loaded from source, as it stands) and rendered to markup. It lives inside
 * node_modules so that react resolves from it. Nothing here needs a browser or the store.
 */
async function loadEditor() {
  const source = readFileSync(join(here, "DraftingEditor.tsx"), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX }, fileName: "DraftingEditor.tsx" }).outputText
    .replace(/import "\.\/[A-Za-z]+\.css";?/g, "")
    .replace(/from "\.\/([A-Za-z]+)(\.ts)?"/g, (_match, name: string) => `from "${pathToFileURL(join(here, name + ".ts")).href}"`);
  const cache = resolve("node_modules/.cache");
  mkdirSync(cache, { recursive: true });
  const file = join(mkdtempSync(join(cache, "inspector-curves-test-")), "DraftingEditor.mjs");
  writeFileSync(file, js);
  return (await import(pathToFileURL(file).href)) as { DraftingEditor: (props: EditorProps) => React.ReactElement | null };
}
const render = async (props: Partial<EditorProps> & { project: ArchitectProject; selected: string | null }) => {
  const { DraftingEditor } = await loadEditor();
  return renderToStaticMarkup(React.createElement(DraftingEditor, { onChange: () => true, ...props }));
};
const text = (markup: string) => markup.replace(/<[^>]*>/g, " ").replace(/&middot;|&#x27;/g, "·").replace(/\s+/g, " ").trim();

test("the inspector finds the selected polyline or spline by its id and names it, and finds nothing for anything else", () => {
  const { design, wall } = fixture();
  const poly = curves.curveOf(design, POLY), spline = curves.curveOf(design, SPLINE);
  assert.equal(poly?.kind, "polyline");
  assert.equal(poly?.heading, "Polyline");
  assert.equal(poly?.object.id, POLY);
  assert.equal(spline?.kind, "spline");
  assert.equal(spline?.heading, "Spline");
  assert.equal(spline?.object.id, SPLINE);
  assert.equal(curves.curveOf(design, wall), null, "a wall is not a curve");
  assert.equal(curves.curveOf(design, null), null, "nothing selected");
  assert.equal(curves.curveOf({ ...design, polylines: undefined, splines: undefined }, POLY), null, "a design with none");
});

test("the editor shows a closed polyline: its count, length and state, a Closed box, and each point's two fields, with no heading of its own (the inspector's heading names it)", async () => {
  const { design } = fixture();
  const markup = await render({ project: design, selected: POLY });
  assert.match(markup, /aria-label="Selected polyline"/);
  assert.match(markup, /data-kind="polyline"/);
  assert.doesNotMatch(markup, /<h3/, "the heading above the panel is the inspector's");
  assert.match(text(markup), /4 points · 7,400 mm long · closed/);
  assert.match(markup, /<input type="checkbox" checked=""/, "the Closed box is ticked");
  assert.match(text(markup), /Closed \(the last point joins the first\)/);
  for (const [i, [x, y]] of SQUARE.entries()) {
    assert.match(markup, new RegExp(`aria-label="Point ${i + 1} X mm"[^>]*value="${x}"|value="${x}"[^>]*aria-label="Point ${i + 1} X mm"`), `Point ${i + 1} X`);
    assert.match(markup, new RegExp(`aria-label="Point ${i + 1} Y mm"[^>]*value="${y}"|value="${y}"[^>]*aria-label="Point ${i + 1} Y mm"`), `Point ${i + 1} Y`);
  }
  assert.match(markup, /aria-label="Add a point after Point 2"/);
  assert.match(markup, /aria-label="Remove Point 4"/);
});

test("the editor shows a spline: its control points, its length, cubic and the tolerance with its limits", async () => {
  const { design } = fixture();
  const markup = await render({ project: design, selected: SPLINE });
  assert.match(markup, /aria-label="Selected spline"/);
  assert.match(text(markup), /6 control points · [\d,.]+ mm long · cubic, within 1 mm/);
  assert.match(text(markup), /Tolerance mm \(0\.01 to 100\)/);
  assert.match(markup, /aria-label="Control point 6 Y mm"/);
  assert.doesNotMatch(markup, /type="checkbox"/, "a spline has no Closed box");
  assert.match(markup, /Set tolerance/);
});

test("the editor shows nothing when nothing, or something that is not a polyline or a spline, is selected", async () => {
  const { design, wall } = fixture();
  assert.equal(await render({ project: design, selected: null }), "");
  assert.equal(await render({ project: design, selected: wall }), "");
  assert.equal(await render({ project: design, selected: uid(999) }), "");
});

test("a long polyline is shown forty points at a time, with the range and the paging buttons", async () => {
  const { design } = fixture();
  const markup = await render({ project: design, selected: LONG });
  assert.match(markup, /aria-label="Point 40 X mm"/);
  assert.doesNotMatch(markup, /aria-label="Point 41 X mm"/, "the forty-first point is on the next page");
  assert.match(text(markup), /Points 1 to 40 of 45/);
  assert.match(markup, /Earlier points/);
  assert.match(markup, /Later points/);
});

test("a change that is not allowed (the editor is disabled while the design is blocked) leaves every field and button disabled", async () => {
  const { design } = fixture();
  const markup = await render({ project: design, selected: POLY, disabled: true });
  const controls = markup.match(/<(input|button)\b[^>]*>/g) ?? [];
  assert.ok(controls.length >= 10, "the panel has its fields and buttons");
  assert.ok(controls.every((tag) => /\bdisabled=""/.test(tag)), controls.filter((tag) => !/\bdisabled=""/.test(tag)).join(" "));
});

test("the right-hand inspector mounts the editor for a selected polyline or spline and names it, and the old place in the drawing column shows nothing", () => {
  const read = (file: string) => readFileSync(join(here, file), "utf8");
  const inspector = read("ArchitectInspector.tsx"), old = read("DraftingInspector.tsx"), workspace = read("ArchitectWorkspace.tsx");
  assert.match(inspector, /import \{ DraftingEditor \} from "\.\/DraftingEditor";/);
  assert.match(inspector, /import \{ curveOf \} from "\.\/draftingCurves\.ts";/);
  assert.match(inspector, /curve = curveOf\(p, selected\)/);
  assert.match(inspector, /\(curve\?\.heading \?\?/, "the heading names the curve instead of saying Design settings");
  assert.match(inspector, /<DraftingEditor project=\{p\} selected=\{selected\} onChange=\{onChange\} \/>/);
  assert.match(inspector, /entity = [^;]*curve\?\.object/, "a curve gets the revision and stable id line and the delete button every other object has");
  assert.match(old, /export function DraftingInspector\(/);
  assert.match(old, /return null;/, "the component the workspace mounts in the drawing column shows nothing now");
  assert.doesNotMatch(old, /<section|<input|<button/, "and holds no editor of its own");
  assert.match(workspace, /<DraftingInspector project=\{p\} selected=\{selected\} onChange=\{commit\}/, "the workspace is not edited: it is listed by six ticked rows, so its empty mount waits for the next edit of that file");
});

test("a refusal is shown above the points, in a message that stays at the top of the inspector while it is scrolled: in a narrow column a point is tall, and a message under the list would be out of sight", () => {
  const editor = readFileSync(join(here, "DraftingEditor.tsx"), "utf8"), css = readFileSync(join(here, "draftingEditor.css"), "utf8");
  const message = editor.indexOf('role="alert"'), list = editor.indexOf("<ol");
  assert.ok(message > 0 && list > 0, "the editor has its message and its list of points");
  assert.ok(message < list, "the message comes before the list of points, not after it");
  assert.match(editor, /message && message\.revision === project\.revision && <p role="alert"/, "and it is still shown only while the design is the revision it was made against");
  const rule = css.match(/\.arch-drafting-message \{[^}]*\}/)?.[0] ?? "";
  assert.match(rule, /position: sticky;/, "it sticks to the top of the inspector's own scroll");
  assert.match(rule, /top: 0;/);
});

test("a point's two coordinate fields sit side by side and its two buttons under them, so a point is a short block in the narrow column and not a tall stack", () => {
  const css = readFileSync(join(here, "draftingEditor.css"), "utf8");
  const row = css.match(/\.arch-drafting-points li \{[^}]*\}/)?.[0] ?? "", index = css.match(/\.arch-drafting-index \{[^}]*\}/)?.[0] ?? "";
  assert.match(row, /display: grid;/);
  assert.match(row, /grid-template-columns: 1fr 1fr;/, "two columns: X and Y, then Add after and Remove");
  assert.match(index, /grid-column: 1 \/ -1;/, "the point's name has the whole first row");
});
