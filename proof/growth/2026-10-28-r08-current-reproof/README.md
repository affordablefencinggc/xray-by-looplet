# R-08 current-code proof

Code under reproof: `a4e6ae8e46f3615eb0ebc70033324078fd6dcd2b`.

Headless Chromium recorded and restored a Ruffles source-linked view at desktop 1280x800 and tablet 834x1112. Across 48 checks, the walk exercised selection, camera, display settings, a note, reload persistence, PNG export, and the no-record state for another source. It produced 14 green screenshots and two PNG exports. The storage-disabled expected-red run failed at the visible `session snapshot, not saved` warning at both viewport sizes; source was restored byte-for-byte.

All 16 browser captures and both exports were opened and inspected. The focused model snapshot and visibility suite passed 33/33; typecheck passed. The row remains partial: this proof does not cover clean-profile restore, multiple documents or independent view sets, every legacy schema, or backup restore/replace/remove behavior. It makes no production, native or hardware claim.
