# Dappled light on the verge

Source commit abd3a1cf9 from 1afef3774. [Earlier morning view](../../2026-12-14-hillside-light/after-study-facade.png) and [revised morning view](../after-study-facade.png) use identical camera settings and the same Python model. [The detail comparison](../board-comparison.png) shows light openings in the ground shade.

The shader samples the projected canopy at several scales. Shade depth changes the strength of the effect. Sunlight gaps changes the coverage threshold. Receivers on grass, path, kerb and road use one projection. The shape is a seeded approximation of trees beyond the site and does not predict real solar access.

[Pixel check](../verify-effects.mjs) and [output](../surface-test.txt) show zero changed colour channels in the upper half. In a matched 36,665-pixel lawn region the 10th and 90th percentiles of display brightness changed from 70.69 and 126.82 to 57.49 and 136.53 on a 0–255 scale. The reference photograph guided visual assessment only. This measures contrast in the two renders, not accuracy against a measured scene.
