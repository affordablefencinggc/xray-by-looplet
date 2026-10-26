# The black roof slope: a double-sided material that stops being transparent is rebuilt

No register row is ticked by this package. It finds the real cause of the black roof slope that the orientation package (`proof/growth/2026-10-27-plan-orientation`) could only work around, and its text there ("why that flip does not rescue it was not found") is answered here.

## Cause

- `setWireframeMode` in `src/studio/SourceModelViewer.tsx` switches every part between transparent (wireframe, and the ghost walls of the framing view) and solid by assigning `material.transparent`.
- three.js draws a double-sided transparent material as two single-sided passes (back faces, then front faces) and compiles its shader for the single-sided case. It compiles a material again only when `material.needsUpdate` is set. A material that went back to solid without it kept the single-sided shader, which has no double-sided normal flip, so the back of a face was lit with the face's own normal. A roof slope whose normal pointed down, seen from above, drew near-black (7117 near-black pixels in one capture).
- How it was found: a standalone scene with the same roof, lights and tone mapping lit both slopes (so three.js's flip works); in the app the same roof drew black, a fresh `MeshStandardMaterial` in its place drew lit, and putting the app's own material back drew black again; setting `needsUpdate` on that one material lit it. The compiled-shader cache keys of the black material and of the rebuilt one differed in exactly two bits, `doubleSided` and `opaque`.
- It does not look like a headless-browser quirk: the bookkeeping is three.js's own, so a person who switches Wireframe on and off, or whose view first opened in the transparent state, should get the same black faces wherever a double-sided mesh is seen from its back (the plan-trace roof, and any imported mesh wound the other way). Only a software renderer was run here; no real graphics card was.

## What changed

- `src/studio/materialTransparency.ts`: `setMaterialTransparency(material, transparent)` asks for a rebuild whenever the value changes and takes the new value; no change asks for nothing.
- `SourceModelViewer.tsx` changes transparency only through it, in both places (the instanced groups and the direct-mesh groups).
- The outward winding added by the orientation package stays: it is right on its own account and means a face seen from outside is lit by its own normal whichever shader it has.

## Proof

- **TypeScript:** `materialTransparency.test.ts` (3 tests): a material that stops being transparent or starts to be is asked to rebuild once and takes the value; one whose transparency does not change is not rebuilt; the viewer has no direct assignment of `transparent` left and calls the helper twice. Source tests 4377 (4376 pass, 0 fail, 1 skipped), `npx tsc --noEmit` clean, `npm run build` ok, planning suites 34/34.
- **Red runs (unit):** 5 rules undone alone, each fails 1 test: the helper never asks for a rebuild; it rebuilds on every call; it does not take the new value; the instanced groups assign directly; the direct groups assign directly (`steps/red-runs.txt`).
- **Browser:** `browser/material-refresh.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(). The third sheet of a synthetic three-storey set in the framing view: the roof as the view opens, in Wireframe, and after Wireframe and back to Solid. Near-black pixels at both sizes at all three points: 0 (a lit roof leaves fewer than 300). Evidence `browser/material-refresh.json` (source commit 598c78ca, clean tree).
- **The causal runs.** With the outward winding switched off (so the roof has slopes that must be lit from the back), `browser/material-refresh-winding-off-rebuild-on.json` passes all 6 checks (0 near-black pixels everywhere), and with the rebuild also switched off `browser/material-refresh-red-winding-off-rebuild-off.json` fails the first check at desktop: 7117 near-black pixels in a 1278x480 canvas. So the rebuild alone keeps the roof lit, and without it the roof draws black. Both ran on commit 598c78ca with the named source file changed (recorded in each file's `source.changes`).
- All 8 captures of the green run and of the winding-off run were opened and read (`runs/`, `runs-winding-off-rebuild-on/`): both slopes lit at both sizes at both points. The red run stops at its first check, so it has no captures. At tablet height the bottom of the canvas is partly under the Live assistant bar (not from this change).

## Limits

- The fix covers the two places this viewer toggles transparency. Another viewer with the same pattern (assigning `transparent` on a double-sided material) was not looked for.
- The wireframe step in the harness checks only that wireframe is not black; it does not prove wireframe hides the roof.
- The tablet and desktop captures are of one synthetic set; no owner plan was used.
- No Jev review, and no production, native or hardware claim.
