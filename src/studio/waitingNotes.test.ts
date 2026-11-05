import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { elapsedLabel, waitingNote, LONG_WAIT_AFTER_SECONDS, STILL_WORKING_AFTER_SECONDS } from "./waitingNotes.ts";

/**
 * A wait that looked frozen (Visualise > Existing building visualisation, owner report 2026-11-05): static words and one 30 px logo in a far corner. A wait now shows a clock that keeps
 * counting, a bar that moves and, once it runs long, a note; and the parts list is closed so the 3D model is on the first screen. The words are tested here; the screen is walked in the browser journey.
 */
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the clock reads seconds under a minute and minutes with two-digit seconds after, never negative, never NaN", () => {
  assert.equal(elapsedLabel(0), "0 s");
  assert.equal(elapsedLabel(7.9), "7 s");
  assert.equal(elapsedLabel(59), "59 s");
  assert.equal(elapsedLabel(60), "1 min 00 s");
  assert.equal(elapsedLabel(125), "2 min 05 s");
  assert.equal(elapsedLabel(3600), "60 min 00 s");
  assert.equal(elapsedLabel(-4), "0 s");
  assert.equal(elapsedLabel(Number.NaN), "0 s");
});

test("a short wait says nothing extra; then it says it is still working; then that a large set can take a minute or two", () => {
  assert.equal(waitingNote(0), null);
  assert.equal(waitingNote(STILL_WORKING_AFTER_SECONDS - 1), null);
  assert.match(waitingNote(STILL_WORKING_AFTER_SECONDS)!, /Still working.*clock keeps counting.*if it stops, the page has stopped/);
  assert.match(waitingNote(LONG_WAIT_AFTER_SECONDS - 1)!, /clock keeps counting/);
  assert.match(waitingNote(LONG_WAIT_AFTER_SECONDS)!, /minute or two/);
  assert.match(waitingNote(500)!, /minute or two/, "with no limit the long note stands");
});

test("near the time the server allows (120 s for one trace) the note says what happens when it runs out, and never before the minute-or-two note", () => {
  assert.match(waitingNote(89, 120)!, /minute or two/);
  const near = waitingNote(90, 120)!;
  assert.match(near, /close to the time allowed \(2 min 00 s\)/);
  assert.match(near, /nothing is changed/);
  assert.match(near, /Source page/);
  assert.equal(waitingNote(119, 120), near);
  assert.match(waitingNote(10, 20)!, /clock keeps counting/, "a short limit does not pre-empt the earlier notes");
});

test("the trace panel shows the wait (not the old corner logo), and the 120 s it quotes is the server's own", () => {
  const viewer = read("./LiveWireframeViewer.tsx");
  assert.match(viewer, /\{running && <WaitingStatus limitSeconds=\{120\} \/>\}/);
  assert.doesNotMatch(viewer, /live-wireframe-loading-mark/);
  assert.match(read("../lib/planTrace.server.ts"), /120_000/, "the limit quoted on screen must be the one the server enforces");
});

test("the wait component shows a counting clock that a screen reader is not read every second, and a progress bar with a name", () => {
  const source = read("./WaitingStatus.tsx");
  assert.match(source, /Working for \{elapsedLabel\(seconds\)\}/);
  assert.match(source, /aria-live="off"[^>]*data-testid="waiting-clock"/);
  assert.match(source, /role="progressbar" aria-label="[^"]+"/);
  assert.match(source, /Date\.now\(\) - started/, "the clock is read from the time, so a tab that was in the background shows the true time");
});

test("the bar moves, and a system set to reduce motion gets a still bar", () => {
  const css = read("./waitingStatus.css");
  assert.match(css, /\.waiting-bar > span \{[^}]*animation: waiting-slide/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.waiting-bar > span \{ animation: none/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.waiting-bar > span \{[^}]*repeating-linear-gradient/, "a still bar is striped, so that it does not read as a full bar (done)");
});

test("the parts list is closed by default, holds every chip, and the 'hidden' line stays outside it so a closed list still says something is hidden", () => {
  const source = read("./ModelVisibilityControls.tsx");
  const open = source.indexOf("<details");
  const close = source.indexOf("</details>");
  assert.ok(open > 0 && close > open);
  assert.doesNotMatch(source.slice(open, source.indexOf(">", open)), /\bopen\b/, "the details element is not open by default");
  const chip = source.indexOf("data-visibility-facet");
  assert.ok(chip > open && chip < close, "the chips are inside the closed list");
  const hiddenLine = source.indexOf('data-testid="model-visibility-hidden"');
  assert.ok(hiddenLine > close, "the hidden line is outside the closed list");
  assert.match(source, /Show or hide parts/);
});

test("the two closed rows (parts, section box) sit under the 3D canvas and above the footer, and the viewer's title line may shrink so its buttons stay on one row", () => {
  const source = read("./SourceModelViewer.tsx");
  const canvas = source.indexOf("ref={hostRef}"), parts = source.indexOf("<ModelVisibilityControls"), section = source.indexOf("<ModelSectionControls"), footer = source.indexOf('<footer className="grid gap-2 border-t');
  assert.ok(canvas > 0 && parts > canvas && section > parts && footer > section, `canvas ${canvas}, parts row ${parts}, section row ${section}, footer ${footer}: the rows come after the canvas, before the footer`);
  const css = read("./liveWireframe.css");
  assert.match(css, /@media \(min-width: 640px\) \{ \.live-wireframe-model > section > header > div:first-child \{ flex: 1 1 12rem; \} \}/);
  assert.match(css, /\.live-wireframe-model > section > header \{ padding-top: 6px; padding-bottom: 6px; row-gap: 4px; \}/, "the viewer header is tightened so the model gets its first-screen share back");
  assert.match(css, /framing-role-legend"\] \{ padding-top: 0; \}/);
  assert.match(css, /\.live-wireframe-heading \{[^}]*padding: 8px 20px;/);
});
