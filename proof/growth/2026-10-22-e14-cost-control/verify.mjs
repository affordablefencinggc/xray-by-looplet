// Commit-pinned verification for E-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b11d1dcdf51c73aaa89593167765e1623b1204ee
// H1 (proof): 2b7822690401459b0e8d4f782f27d5fc3825ae94
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-14"], h0: "b11d1dcdf51c73aaa89593167765e1623b1204ee", h1: "2b7822690401459b0e8d4f782f27d5fc3825ae94" });
