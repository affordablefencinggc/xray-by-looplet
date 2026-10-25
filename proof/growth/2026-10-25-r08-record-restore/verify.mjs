// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1fce1dfd1479cc59c4bd0f605b97dc20167fc1e7
// H1 (proof): 4c3d013312ec22285dce7a111c8db33bfdefe5d6
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "1fce1dfd1479cc59c4bd0f605b97dc20167fc1e7", h1: "4c3d013312ec22285dce7a111c8db33bfdefe5d6" });
