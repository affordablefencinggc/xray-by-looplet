// Commit-pinned verification for E-05. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d3b1da55937ef62801208d72e007d1cec5860c40
// H1 (proof): 2da13c0aff3f8fa64dfe6aa7bdc16d50e4a1bca8
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-05"], h0: "d3b1da55937ef62801208d72e007d1cec5860c40", h1: "2da13c0aff3f8fa64dfe6aa7bdc16d50e4a1bca8" });
