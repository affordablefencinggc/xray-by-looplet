---
name: project-owner-decisions-2026-10-28
description: "Daniel's eight finish-line decisions of 2026-10-28 05:25 (free self-hosted sign-in, no search credential, no OCR install, re-pin the 41 not-current ticked rows, Jev model receipt is not approval, no imperial scales, no doors in unbroken walls, roof unchanged)"
metadata:
  node_type: memory
  type: project
  originSessionId: bc361688-47f6-4778-b8f3-d5d0329fd4be
  modified: 2026-10-27T19:23:27.355Z
---

Decided by Daniel in chat on 2026-10-28 05:25 when the chief split the finish line (C:\repos\xray-coordination\FINISH-LINE.md; page https://claude.ai/artifact/PYqC3g3tKRv8yk2MYtiyeJ):

1. Sign-in and teams: "something free". The chief chose the self-hosted, open-source sign-in already in the project: better-auth (~1.6.30) with the embedded local Postgres @electric-sql/pglite and pg for a real database later (src/lib/auth). No new package, no paid service. The account-service-blocked rows in A, V and Z are therefore buildable, not blocked.
2. Live search credential for supplier price research: none; those P and X rows stay dependency-blocked.
3. OCR engine (D-11): no install; D-11 stays partial.
4. The 41 ticked rows not proven current (16 expired, 25 with no code pin, per `node scripts/proof-expiry.mjs --register`): re-run and re-pin them this week; any that fail go back to partial.
5. A Jev model review receipt (for example codex-b's jev-1.14.0 r3 "approve") does not count as Jev approval; the register keeps "Jev review pending".
6. Imperial scales (Caroline, Thornton sets): not supported; those sheets ask for a scale.
7. Scheduled doors in walls drawn without a gap (the public shed plan): not placed; the model says so.
8. Roof fitted to the real footprint: unchanged.

**Why:** these were the open owner questions blocking lanes; written down so no later chat asks again.

**How to apply:** treat 2, 3, 5, 6, 7 and 8 as settled; plan A, V and Z account rows on better-auth (ask before adding any package); run the honesty pass (4) as chief work. Related: [[project-team-chief-codex]], [[project-topic4-plan-to-3d]].
