import assert from "node:assert/strict";
import test from "node:test";
import { FRAMING_ROLE_COLORS, FRAMING_ROLE_LEGEND, framingRoleColor } from "./framingPalette.ts";

test("top framing layers and staggered noggings have distinct visible role colors", () => {
  const roles = FRAMING_ROLE_LEGEND.map(({ type }) => ({ type, color: framingRoleColor(type) }));
  assert.deepEqual(roles.map(({ color }) => color), [
    FRAMING_ROLE_COLORS["frame-bottom-plate"],
    FRAMING_ROLE_COLORS["frame-top-plate"],
    FRAMING_ROLE_COLORS["frame-ribbon-plate"],
    FRAMING_ROLE_COLORS["frame-noggin"],
  ]);
  assert.equal(new Set(roles.map(({ color }) => color)).size, roles.length);
  assert.equal(framingRoleColor("frame-stud"), undefined);
  assert.equal(FRAMING_ROLE_LEGEND.find(({ type }) => type === "frame-ribbon-plate")?.label, "Ribbon plate");
});
