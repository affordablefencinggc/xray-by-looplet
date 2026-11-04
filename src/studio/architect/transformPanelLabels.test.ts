import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * C-08: the "Copy as" select of the Transform panel sits in the narrow inspector column, where a select's text area at 834 px is about 120 px: the longest option text there was 144 px ("Copies round the point above") and
 * was cut off. An option text is kept to 22 characters (about 105 px at the panel's size), which fits, and says what the choice is.
 */
const source = readFileSync(new URL("./TransformPanel.tsx", import.meta.url), "utf8");
const select = source.slice(source.indexOf('aria-label="Copy as"'), source.indexOf("</select>", source.indexOf('aria-label="Copy as"')));
const options = [...select.matchAll(/<option value="([a-z]+)">([^<]+)<\/option>/g)].map((m) => ({ value: m[1]!, text: m[2]! }));

test("the Copy as select offers its four modes and each option text is short enough for a 120 px text area", () => {
  assert.deepEqual(options.map((o) => o.value), ["row", "grid", "round", "level"]);
  for (const o of options) assert.ok(o.text.length <= 22, `${o.value}: "${o.text}" is ${o.text.length} characters`);
});

test("the options still say what each mode is", () => {
  const text = Object.fromEntries(options.map((o) => [o.value, o.text]));
  assert.match(text.row!, /row/i);
  assert.match(text.grid!, /array/i);
  assert.match(text.round!, /round the point/i);
  assert.match(text.level!, /another level/i);
});
