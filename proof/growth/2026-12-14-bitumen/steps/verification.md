# Web build, controls and packaging

Implementation abd3a1cf9 and comparison sheet in this proof commit. The local patch at `test-results/Street-Effects/study-ground.patch` passed git apply --check --reverse. No dependencies, native installer, remote push or code deployment.

[Playwright and CDP](../audit.mjs) used the shared multi-view-audit injection with both device frames on the same desktop. [Board harness](../board.mjs) supplied its embedded images in memory and checked the highlight switch. The model and offline sheet had zero page or console errors and zero document horizontal overflow on these screens. A single cancelled document navigation on frame setup is recorded in [the browser log](../after-study.json). No save or export was exercised. Devices used the secondary-window guard. Sliders were exercised on desktop. Bounds, split, panels and close controls were inspected in the frames.

| Screen | Live comparison | Street effects | Sheet |
| --- | --- | --- | --- |
| Desktop 1440 × 900 | [Split](../after-study-split-desktop.png) | [Panel](../after-study-effects-desktop.png) | [Board](../board-desktop.png) |
| Tablet 820 × 1180 | [Split](../after-study-split-tablet.png) | [Panel](../after-study-effects-tablet.png) | [Board](../board-tablet.png) |
| Phone 390 × 844 | [Split](../after-study-split-phone.png) | [Panel](../after-study-effects-phone.png) | [Board](../board-phone.png) |

The final npx tsc --noEmit with auth unset exited 0. Banned dependency and bootstrap integrity checks passed. [19 batches](../tests.txt) recorded 7,243 passes, zero failures and zero skips with the bridge enabled. [Web build](../build.json) exited 0 under a 20% Windows Job cap. Warnings included Node deprecation, large chunks and externalised browser dependencies. The existing listener on 127.0.0.1:8080 was retained. Use [the local entry](http://127.0.0.1:8080/studio.html?pane=model) regenerated for index-CvuI10h4.js because / still uses old bundle references.

Local processes on DANIELS for codex-bitumen ran node scripts/with-app-env.mjs node .studio-local/preview.mjs on 8146. Development launcher 16532 started at 21:05:55 Brisbane and was stopped during the pause. Launcher 27768 and child Vite 59940 ran from 21:10:51 to 21:16:28 for the development checks. The first connection raced startup, then WebGL rejected a reserved shader identifier. Renaming it fixed compilation. Both development and final builds passed the subsequent rendering checks. All task browsers closed, both launchers and the listener exited. Build wrapper 64404 started 11:16:38 UTC with zero final descendants. The reused helper retained the previous campaign owner label. Raw files are in `.codex/studio-dec14/road-build`.

The standalone comparison is in `test-results/Street-Effects/Street-Effects.html`. The ZIP has six items, 15,497,765 bytes, SHA-256 69b26f204550787e4d9064a03c6ea84d4db542e99ce7bba9858bf710eafcd2dc. It passed ZIP integrity checks and the JSON matches the prior hillside model by SHA-256. The look-only proof contains no uploaded photo.
