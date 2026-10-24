// Commit-pinned verification for C-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 7795299a964d78dea4f6f6ea6d81a6895dd73be8
// H1 (proof): 11d2a4625832b0cce2633c8cc48293d359c29865
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["C-13"], h0: "7795299a964d78dea4f6f6ea6d81a6895dd73be8", h1: "11d2a4625832b0cce2633c8cc48293d359c29865" });
