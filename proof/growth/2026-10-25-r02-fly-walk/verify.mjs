// Commit-pinned verification for R-02. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 9e76fe5a5b460d90df50a31d3dfe1177a2377e8f
// H1 (proof): e8fa6d96b447b3d20ec52fe37adeb394a0f22432
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-02"], h0: "9e76fe5a5b460d90df50a31d3dfe1177a2377e8f", h1: "e8fa6d96b447b3d20ec52fe37adeb394a0f22432" });
