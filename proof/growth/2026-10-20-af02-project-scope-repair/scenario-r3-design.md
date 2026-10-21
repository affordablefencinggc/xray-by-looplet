# AF-02 browser scenario r3 — real project-switch boundary

This scenario runs only in Fast CDP's newly created browser profile. It refuses
to start if that profile contains an imported plan or active plan bytes. Every
project name, document ID, SHA-256, SVG byte sequence, assistant message,
component note, evidence label and material direction is synthetic.

## Exercise path

1. It turns the blank profile's current project into **AF-02 Synthetic Project
   A**. It writes a synthetic SVG document into the real persisted Project A
   record, then records Project-A-only assistant draft and review, scoped CAD
   evidence, a component location, a camera snapshot, material direction and a
   Magic Pencil controller.
2. It opens **Live assistant → Add to assistant → Projects → New project** with
   actual Fast CDP controls. It names the real new project **AF-02 Synthetic
   Project B** and persists the *same* synthetic document ID and SHA-256 in B.
   The scenario reads the active record and A's shelf record to prove both
   separate project records carry that deliberate identity collision.
3. While B is current, it proves A's draft/review, recorded camera, render
   direction, component location, evidence highlight and Magic Pencil
   controller cannot resolve or be invoked. It writes a B component location
   and B material direction, then confirms the A location was not mutated.
4. It injects a copied **A-owned** synthetic `PlanBinary` while Project B is
   current. Although B has the same document ID and SHA-256, it opens
   **Model → Existing building visualisation** and requires the source-empty
   status surface: no live-model section or canvas may mount. It then attaches
   a separately cloned **B-owned** binary, with the same document ID and SHA,
   and requires the live-model surface to mount with B's project ID. This is
   the adversarial owner-mismatch regression check.
5. It types a B-only assistant draft, opens the project drawer again, and uses
   the actual **Open AF-02 Synthetic Project A** control to return.
6. It verifies Project A's source metadata, draft/review, component annotation,
   evidence selection and controller remain in A; B's component annotation
   remains separate; B's draft/material and any B-owned raw bytes cannot show
   in A. It captures A-before, B-blocked, B-owned, B-isolated, A-returned and
   A-mobile checkpoints, then checks browser errors.

## Retention and isolation contract

The composer draft and review are required to return with Project A from
project-keyed assistant state. Component locations and evidence selections are
required to remain in their own project namespaces, even when document ID and
SHA-256 are deliberately identical.

Camera snapshots and render-material directions are transient by design during
a project switch. The switch invalidates a camera snapshot and resets material
direction rather than restoring them. The scenario therefore proves neither
crosses the boundary; it does not claim either survives an A → B → A round
trip.

## Runner notes

The scenario is proof-only. It does not persist synthetic bytes to PlanStore or
IndexedDB and leaves no real plan, customer name or customer document in the
fixture. The Fast CDP runner produces the screenshots and browser-error report
when the root task runs it; this design file records the intended assertions
before that execution.