# X-Ray by Looplet — Live delivery to-do

**Updated:** 2026-10-20  
**Working branch:** `codex/automatic-live-plan-trace-20261017`  
**Rule:** a topic stays open until its explicit code paths, focused tests, desktop and mobile screenshots, browser-error check, commit, and proof record all exist. A–Z rows are never checked before that point.

## Progress convention

- **Verified application scope: 2.7%** — 10 of the 375 A–Z requirements are presently verified and checked. This is the only app-wide completion percentage used here.
- Every live topic shows **implementation** and **verified-and-committed** progress. Implementation is an engineering estimate; the verified value changes only after its tests, screenshots, proof record, and commit are complete.

## In progress — AF-02a: project-scope collision guard

**Goal:** a copied project must never reveal, operate on, overwrite, or clear another project's data, even where both projects contain a document with the same ID and SHA-256.

**Topic progress: 65% implementation · 0% verified and committed**

- [~] **100% implementation · 0% verified** — Model camera and viewer-session state: source change and A/B synthetic test added; awaiting final combined proof.
- [~] **100% implementation · 0% verified** — Component-location annotations: source change and A/B synthetic test added; awaiting final combined proof.
- [~] **100% implementation · 0% verified** — Assistant draft, review, canvas references, voice and render-direction state: source change and A/B synthetic test added; awaiting final combined proof.
- [~] **100% implementation · 0% verified** — Legacy ownerless plan promotion: unambiguous-owner guard and synthetic collision test added; awaiting final combined proof.
- [~] **80% implementation · 0% verified** — CAD evidence highlight: source scope added; active-plan ownership transition guard is being added before proof.
- [~] **80% implementation · 0% verified** — Magic Pencil controller: source scope added; context-menu scope and post-await guard are being added before proof.
- [ ] **0% implementation · 0% verified** — Fresh isolated browser proof using synthetic-only Project A/B data.
- [ ] **0% implementation · 0% verified** — Inspect and retain one desktop and one mobile screenshot for the checkpoint.
- [ ] **0% implementation · 0% verified** — Commit the verified AF-02a paths with an evidence record.
- [ ] **0% implementation · 0% verified** — Add the committed AF-02a result to the completion record. This does **not** check a broad A–Z row.

## Next residential construction sequence

These steps follow the project-bound sequence already mapped in the delivery ledger. They must be source-bound, evidence-labelled, visually progressive, and committed separately.

- [ ] **0% implementation · 0% verified — AF-41:** Survey, boundary, elevation and set-out: preserve the chosen project’s site/boundary evidence and establish source-backed levels.
- [ ] **0% implementation · 0% verified — AF-42:** Site preparation and excavation: present only evidence-backed cut/fill or excavation work; make absent evidence visible as absent.
- [ ] **0% implementation · 0% verified — AF-43:** Underground services: show and count project-bound under-slab plumbing/electrical paths only where the drawing supports them.
- [ ] **0% implementation · 0% verified — AF-44:** Foundations and slab: build source-linked footing/slab stages, including labelled assumptions where the source omits a detail.
- [ ] **0% implementation · 0% verified — AF-45:** Framing: start from the completed foundation stage and reveal individually identifiable framing members in construction order.
- [ ] **0% implementation · 0% verified — AF-46 onward:** Envelope, roof, services, finishes and handover: take each stage only after its prerequisite evidence and visual proof are complete.

## Ongoing quality rules

- [ ] Never place a customer document, plan image, attachment, material set, assistant draft, viewer camera, component note, or user setting into a different project, industry, or user scope.
- [ ] Use synthetic fixtures for automated tests and screenshots unless a user expressly provides an approved non-private source for the exact test.
- [ ] Capture and inspect fresh desktop and mobile screenshots for every completed UI topic; keep the screenshot paths in that topic's proof packet.
- [ ] Keep temporary failed runs out of completion claims. Preserve them for diagnosis without staging them as passing evidence.
- [ ] Stage only the files owned by the current topic; commit immediately after its proof gates pass.

## Navigation

- Broader A–Z target inventory: [`PROFESSIONAL-A-Z-CHECKLIST.md`](./PROFESSIONAL-A-Z-CHECKLIST.md)
- A–Z mapping and acceptance coverage: [`XRAY-FEATURE-ACCEPTANCE-CROSSWALK.md`](./XRAY-FEATURE-ACCEPTANCE-CROSSWALK.md)
- Existing completion history: [`COMPLETE-CHECKLIST.md`](./COMPLETE-CHECKLIST.md)
- Construction work context: [`REAL-DRAWING-CONSTRUCTION-TODO.md`](./REAL-DRAWING-CONSTRUCTION-TODO.md)
