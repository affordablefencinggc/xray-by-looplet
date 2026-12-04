# Structural register handoff

The [candidate text](REGISTER-TEXT.md) covers two four-row lots on code commit `c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74`. The [register and ownership check](steps/REG-01.md) preserves the measured states and the arithmetic for a possible move to partial. The [planning and proof-expiry results](steps/GATE-01.md) record the strict flags and current checked proofs. The [H1 packet check](steps/H1-01.md) covers the register wording, final pins and links.

Run `node proof/growth/2026-12-04-structural-register-audit/verify.mjs` from the repository root. It reads the committed register and CSV, checks both four-row lots, resolves every named step at the combined code commit and compares each cited source blob with its row's code pin. This is a read-only governance check. The row evidence records its own arithmetic and engineering scope. Browser, build and release evidence belong to the combined product handoff.

Pin: Code commit c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74. Code: scripts/register-status.mjs; scripts/proof-expiry.mjs; planning/professional-coverage/assessment.mjs. Re-proof: proof/growth/2026-12-04-structural-register-audit/README.md
