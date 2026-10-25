// Commit-pinned verification for T-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): d755fc05c391921574b28686f5be0512912bafde
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["T-05"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "d755fc05c391921574b28686f5be0512912bafde" });
