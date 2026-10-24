// Commit-pinned verification for X-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): dc7c64b2e285ba4df3462314070e93e8d94797f5
// H1 (proof): 2b4a98ae784ea73e555b548dc4bdc0500357b254
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-07"], h0: "dc7c64b2e285ba4df3462314070e93e8d94797f5", h1: "2b4a98ae784ea73e555b548dc4bdc0500357b254" });
