// Commit-pinned verification for U-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): 421423b697054cfe999c476807ab2bc8e8dfc9ff
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-02"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "421423b697054cfe999c476807ab2bc8e8dfc9ff" });
