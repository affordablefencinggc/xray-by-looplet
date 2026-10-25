// Commit-pinned verification for X-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c1741321cdd1c3245bae1adb3f3833b8a74a3d6b
// H1 (proof): 5362e619adf6b1b2fda7bbe3cbf1947f9d17601a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-07"], h0: "c1741321cdd1c3245bae1adb3f3833b8a74a3d6b", h1: "5362e619adf6b1b2fda7bbe3cbf1947f9d17601a" });
