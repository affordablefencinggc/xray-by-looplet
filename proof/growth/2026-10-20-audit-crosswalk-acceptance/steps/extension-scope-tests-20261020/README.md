# A–Z crosswalk extension-scope test correction — 2026-10-20

## Change
Corrected two stale test expectations that incorrectly classified XRAY.EXT.001 as direct coverage for the complete audit findings. The current extension is limited to source-linked wall framing. The registry correctly classifies it as related scope for AF-28, AF-44, and AF-45, while retaining their uncovered foundation, slab, and full foundation-up acceptance.

The tests now assert the actual topic ownership:
- AF-44 is related under RBL.TOP.005 (foundation stages).
- AF-28 and AF-45 are related under RBL.TOP.006 (framing/whole-sequence scope).
- None of those findings or stages claims direct extension coverage.
- The source crosswalk, uncovered statements, A–Z count, and checked status remain unchanged.

## Verification
- node --test planning/professional-coverage/public-assets.test.mjs planning/industry-work/workflows.test.mjs: 21 passed, 0 failed.
- git diff --check: passed.
- Browser evidence from the running app verifies 375/375 A–Z requirements, 68/68 industry profiles, 10 checked and 365 unchecked, zero browser/runtime errors, and no horizontal overflow at 1280×800 and 390×844. The browser run used a fresh isolated context. The app source was unchanged by this test-only correction.
- Screenshots and the browser’s structured count/error report are in browser/.

## Scope limits
This is a test-alignment correction, not proof that the three audit findings are implemented. No A–Z requirement was checked off. No customer document was used.
