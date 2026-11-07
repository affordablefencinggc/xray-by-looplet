// The deliberate single breaks of the expected-red runs. Each one edits ONE place in the product source, is applied from the bytes read first, and is
// restored from those same bytes (SHA-256 compared, `git diff -- src` empty). Nothing is ever left applied.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

export const BREAKS = {
  "no-caps": {
    file: "src/studio/architect/Architect3D.tsx",
    says: "the viewer builds no cap surfaces at all (clipping still works)",
    find: "for (const surface of sectionCapSurfaces(positions, indices, sectionData)) {",
    replace: "for (const surface of sectionCapSurfaces(positions, indices, sectionData).slice(0, 0)) {",
  },
  "clipping-ignored": {
    file: "src/studio/architect/Architect3D.tsx",
    says: "the clipping planes are never given to the solids' materials (caps are still built)",
    find: "for (const material of materials) { material.clippingPlanes = clipping; material.needsUpdate = true; }",
    replace: "for (const material of materials) { material.clippingPlanes = []; material.needsUpdate = true; }",
  },
  "cap-colour-wrong": {
    file: "src/studio/architect/Architect3D.tsx",
    says: "each cap is painted magenta instead of its solid's material colour",
    find: "const material = sourceMaterial.clone();",
    replace: "const material = sourceMaterial.clone(); (material as unknown as { color: { set: (value: string) => void } }).color.set(\"#d02070\");",
  },
  "cap-over-notch": {
    file: "src/studio/modelSection.ts",
    says: "a cap is triangulated from the convex hull of its outline, so a concave cut face is filled across its notch",
    find: "const contour = [...projected[outer]!];",
    replace: "const contour = (() => { const pts = [...projected[outer]!].sort((a, b) => a.x - b.x || a.y - b.y); const cr = (o: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); const lower: THREE.Vector2[] = []; for (const p of pts) { while (lower.length >= 2 && cr(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop(); lower.push(p); } const upper: THREE.Vector2[] = []; for (const p of [...pts].reverse()) { while (upper.length >= 2 && cr(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop(); upper.push(p); } return [...lower.slice(0, -1), ...upper.slice(0, -1)]; })();",
  },
  "box-drag-ignored": {
    file: "src/studio/ModelSectionControls.tsx",
    says: "dragging a section-box face handle changes nothing (the number fields still work)",
    find: "disabled={disabled || !value.box.enabled || high <= low} onChange={(event) => updateFace(index, face, Number(event.target.value))}",
    replace: "disabled={disabled || !value.box.enabled || high <= low} onChange={() => {}}",
  },
  "hole-filled": {
    file: "src/studio/modelSection.ts",
    says: "a hole inside a cut face is no longer collected, so the cap is triangulated over it",
    find: "for (let hole = 0; hole < loops.length; hole++) if (parents[hole] === outer && depth(hole) % 2 === 1) {",
    replace: "for (let hole = 0; hole < loops.length; hole++) if (false && parents[hole] === outer && depth(hole) % 2 === 1) {",
  },
};

/** Apply one break; returns { restore(), diff, hashBefore, hashBroken }. Throws if the text to replace is not found exactly once. */
export function applyBreak(repoRoot, name) {
  const spec = BREAKS[name];
  if (!spec) throw new Error("unknown break " + name);
  const path = join(repoRoot, spec.file);
  const original = readFileSync(path);
  const text = original.toString("utf8");
  const first = text.indexOf(spec.find);
  if (first < 0 || text.indexOf(spec.find, first + 1) >= 0) throw new Error(`break ${name}: the text to replace is not found exactly once in ${spec.file}`);
  const broken = Buffer.from(text.slice(0, first) + spec.replace + text.slice(first + spec.find.length), "utf8");
  writeFileSync(path, broken);
  const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
  const diff = git(["diff", "--stat", "--", spec.file]).trim();
  return {
    spec, hashBefore: sha256(original), hashBroken: sha256(broken), diff,
    restore() {
      writeFileSync(path, original);
      const after = sha256(readFileSync(path));
      if (after !== sha256(original)) throw new Error("restore mismatch for " + spec.file);
      const left = git(["diff", "--stat", "--", "src"]).trim();
      if (left) throw new Error("git diff -- src is not empty after restore: " + left);
      return { hashAfter: after, srcDiffEmpty: true };
    },
  };
}
