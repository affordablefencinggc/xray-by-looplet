# REG-01 Structural status, ownership and evidence

The shared checkout at `2025f4beb2c31ba4068c1ba89d31d4cb9f7cca3e` and the combined code at `c841e8dfdc68ac1f2c88c2a9be5aa05c92a8fd74` contain the same authoritative register and exported CSV. An independent Python read of the Markdown and `csv.DictReader` found 375 unique IDs on both sides. Every row's state agreed. All 14 structural rows agreed on title and acceptance. The committed [verification](../verify.mjs) also compares the checkbox and full assessment using the production readers.

| Register | Verified | Partial | Gap | Dependency-blocked | Failed | Unchecked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Measured | 102 | 107 | 146 | 19 | 1 | 273 |
| If the chief accepts all eight partials | 102 | 115 | 138 | 19 | 1 | 273 |

The [two proposed handoffs](../REGISTER-TEXT.md) are S-05/S-06/S-07/S-12 and S-08/S-09/S-10/S-11. All eight are currently unchecked gaps. Within category S, 9 gaps and 5 partials would become 1 gap and 13 partials. S-04 would remain the gap. All 14 structural rows would remain unchecked.

The 11 November chief order in `C:/repos/xray-coordination/CODEX-COMMS.md` Part 2 assigns S-05 through S-12 to Codex, followed by S-02 materials and sections, S-03 loads and combinations, then S-13 fabrication detailing. Those three milestone 2 rows already have partial assessments. The order assigns S-01, S-14 and S-04 to OpenCode. Its handover lists them as stages 32, 33 and 34. The chief owns register changes and publishing. The repository [November handover](../../../../codex-work/CODEX-HANDOVER-2026-11-09.md) sets the batch size at one to six rows and the engineering limits for CX-A.

`node proof/growth/2026-12-04-structural-register-audit/verify.mjs` exited 0. Each of eight ASCII paragraphs names a full ancestor code commit, the source paths and its own row evidence. All 27 source citations had exactly the same Git blob at the row pin and the combined code commit. All eight step files existed there. A separate walk of their 33 relative Markdown links found 0 missing or untracked targets. This check examined text and Git objects. It produced no screenshots.
