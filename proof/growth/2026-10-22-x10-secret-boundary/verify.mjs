// Commit-pinned verification for X-10. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1f0e5f71ee9c6f04c32e556d3ed6ab7b23695831
// H1 (proof): f35aec4cddccd9f4c6de450094895fd7bc5cab7c
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-10"], h0: "1f0e5f71ee9c6f04c32e556d3ed6ab7b23695831", h1: "f35aec4cddccd9f4c6de450094895fd7bc5cab7c" });
