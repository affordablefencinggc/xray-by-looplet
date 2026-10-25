// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): d481397efeaafcd51c1516091c5d6b8912f082d7
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "d481397efeaafcd51c1516091c5d6b8912f082d7" });
