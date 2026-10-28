# R-02 current-code reproof

This package refreshes R-02 after the current viewer changes. The green browser JSON records code commit `006b19edc6de9f0427574385adebaa573a90bd64`; H1 and H2 commits are recorded in `verification.log`.

The green Chromium journey uses the built-in Courtyard studio demonstration at desktop 1280x800 and tablet 834x1112. It records 4 viewport/navigation walks, 106 checks, 38 captures and zero browser errors. The test uses the visible Ground FFL control, Fly and Walk-through controls, pointer placement on the walk plan, held movement keys and visible navigation telemetry. It verifies direction, floor height, collision stopping distance, doors, windows, slab support and the second level.

The expected-red control temporarily reduces the walk capsule radius from 0.27 m to 0.001 m, runs both viewport cases, and restores `walkCollision.ts` byte-for-byte. Each red run fails the wall-clearance assertion; reports, logs and screenshots are retained.

All 48 captures were opened and inspected. The proof is limited to the built-in synthetic demonstration in the local browser. It makes no customer-model, production, native or hardware claim; the row should remain partial pending walks on additional model types.
