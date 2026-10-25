// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e
// H1 (proof): 7c48b38554df195304b7babf9e337eca23ffaa18
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "f0fca75bbd281642cd6a653c5bbb7f1d5ce0da8e", h1: "7c48b38554df195304b7babf9e337eca23ffaa18" });
