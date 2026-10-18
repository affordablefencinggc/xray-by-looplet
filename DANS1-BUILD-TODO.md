# Dans1 build worker

Authorized 2026-09-07: user “we have a another pc for you to use. use ssh - look for Dans1”.
Use the existing trusted SSH alias `tonys-test-pc`, which resolves to `192.168.1.113`; authenticated hostname is `dans1`.

No further full local builds. Preserve the independent build-responsiveness changes already present in this workspace. X-Ray remains standalone; no CRM code changes.

- [x] 2026-09-07 | Dans1 resource allocation updated at user request: High-priority Windows Job Object for the build process tree, all 16 logical processors, no artificial memory quota. Actual Node launcher/child priority and worker environment verified; four local resource tests pass. New worker installed on Dans1; prior build records preserved. Optional local build assistance remains unused and requires a 20% aggregate CPU cap. Proof and source: proof/audit/IW-DANS1-ALLOCATION/completion.md. No CRM changes, commit, merge, push or app installation.
Document status: closed
