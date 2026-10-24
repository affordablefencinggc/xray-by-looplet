import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration } from "./model.ts";
import { designQuantities, roofSurface } from "./geometry.ts";
import { designAssemblyBreakdown } from "./assemblyBreakdown.ts";

test("T-05: a pitched roof's sloped area exceeds its projected plan area by the pitch factor", () => {
  const p = demonstration("job");
  assert.ok(p.roofs.length > 0, "the demonstration has a roof");
  for (const roof of p.roofs) {
    const surface = roofSurface(roof);
    assert.ok(surface.faceCount > 0);
    assert.ok(surface.projectedAreaM2 > 0);
    assert.ok(surface.slopedAreaM2 > surface.projectedAreaM2, "a pitched roof is larger on the slope");
    const lo = 1 / Math.cos(((surface.minPitchDeg ?? 0) * Math.PI) / 180);
    const hi = 1 / Math.cos(((surface.maxPitchDeg ?? 0) * Math.PI) / 180);
    const ratio = surface.slopedAreaM2 / surface.projectedAreaM2;
    assert.ok(ratio >= lo - 1e-6 && ratio <= hi + 1e-6, `ratio ${ratio} lies within the pitch factors ${lo} to ${hi}`);
  }
});

test("T-05: a flat roof has the same sloped and projected area", () => {
  const p = demonstration("job");
  for (const roof of p.roofs) for (const edge of roof.edges) edge.pitch = 0;
  for (const roof of p.roofs) {
    const surface = roofSurface(roof);
    assert.ok(Math.abs(surface.slopedAreaM2 - surface.projectedAreaM2) < 1e-9);
  }
});

test("T-05: the register quantity is the sloped area and the breakdown states both bases on the roof line only", () => {
  const p = demonstration("job");
  const rows = designQuantities(p).rows;
  const breakdown = designAssemblyBreakdown(p);
  for (const roof of p.roofs) {
    const surface = roofSurface(roof);
    const row = rows.find((r) => r.id === roof.id)!;
    assert.ok(Math.abs(row.areaM2 - surface.slopedAreaM2) < 1e-9, "the quantity is the sloped surface");
    const line = breakdown.elements.find((e) => e.elementId === roof.id)!.lines.find((l) => l.id === roof.id)!;
    assert.deepEqual(line.areaBasis, surface);
    const text = line.assumptions.join(" ");
    assert.match(text, /Area basis: the quantity is the sloped surface/);
    assert.ok(text.includes(surface.projectedAreaM2.toFixed(3)), "the projected area is stated");
    assert.match(text, /not the quantity/);
  }
  for (const element of breakdown.elements.filter((e) => e.kind !== "roof"))
    for (const line of element.lines) assert.equal(line.areaBasis, undefined, "walls and slabs carry no roof basis");
});
