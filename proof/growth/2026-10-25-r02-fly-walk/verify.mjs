// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): 8b35841606b594b0f5322bba6a71fb9aeba9b15c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "8b35841606b594b0f5322bba6a71fb9aeba9b15c" });
