// Commit-pinned verification for E-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): 162b19f88a7bc1f2f24d36ee7f4216ad43ce8340
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-13"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "162b19f88a7bc1f2f24d36ee7f4216ad43ce8340" });
