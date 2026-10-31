// Commit-pinned verification for X-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 04a3164820f917098790e02630f04ec106963edb
// H1 (proof): 17742920752496b05ffdf3b23451924f8c111fe8
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-07"], h0: "04a3164820f917098790e02630f04ec106963edb", h1: "17742920752496b05ffdf3b23451924f8c111fe8" });
