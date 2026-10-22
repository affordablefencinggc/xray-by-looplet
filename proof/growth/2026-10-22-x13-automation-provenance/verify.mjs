// Commit-pinned verification for X-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): c3891d98db456610813257c950583d1fa9d59d6a
// H1 (proof): 464e8503fbf890824e8cd2cd2b272b282a16d4ac
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-13"], h0: "c3891d98db456610813257c950583d1fa9d59d6a", h1: "464e8503fbf890824e8cd2cd2b272b282a16d4ac" });
