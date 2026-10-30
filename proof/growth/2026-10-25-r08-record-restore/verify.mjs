// Commit-pinned verification for R-07 and R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): f18496c0a53e7103ae7909b0d87e7c788c4b959c
// H1 (proof): d0cfb22038791ff12a64414c074a96caa9e2e7ba
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-07","R-08"], h0: "f18496c0a53e7103ae7909b0d87e7c788c4b959c", h1: "d0cfb22038791ff12a64414c074a96caa9e2e7ba" });
