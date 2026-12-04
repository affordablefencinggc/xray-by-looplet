# REG-01 Three partial updates

The chief's 11 November Part 2 order in `C:/repos/xray-coordination/CODEX-COMMS.md` assigns S-02, S-03 and S-13 to Codex after S-05 through S-12. The shared register records S-02, S-03 and S-13 as unchecked partials. Each proposed update preserves that state. Accepting all three would add no verified row or change any state count. A separate earlier proposal concerns eight gap rows.

The normal worksheet wiring and production code are pinned to `fd717fb507fea7c480a4ab88ce6b0cfd23072ec9`. The H1 collection `01f15c1ba936fa234dd22be0a2e9c72791065be7` includes all three named step proofs. The whole source folder and source suite manifest are byte-identical between those pins.

Run `python proof/growth/2026-12-04-structural-milestone-two-register/verify.py`. The check reads the pinned authoritative Markdown register and generated CSV, compares the local proposals against the three-row handoff, validates each final README Pin line, and checks every source citation and relative evidence link in each packet. The S-13 drawing host is pinned to its actual integration commit. This step checked text and Git objects.

The replay exited 0. All three local proposals matched their packet paragraph, all 12 source citations matched the pinned code, and all 37 relative link occurrences resolved to tracked evidence. The register retained 102 verified, 107 partial, 146 gaps, 19 dependency-blocked and one failed row.
