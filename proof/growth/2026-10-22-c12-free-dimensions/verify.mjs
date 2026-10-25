// Commit-pinned verification for C-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): fcf61fb7f2dc9c2c0575727e48e62a309e99ca52
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-12"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "fcf61fb7f2dc9c2c0575727e48e62a309e99ca52" });
