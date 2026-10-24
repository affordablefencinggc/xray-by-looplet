// Commit-pinned verification for Q-12. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): d6db10f2921023f208fd5c8a55d46a220b10f540
// H1 (proof): 41fa16bc4ec5fd7ed660c9c6f54d163cc5ac117a
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Q-12"], h0: "d6db10f2921023f208fd5c8a55d46a220b10f540", h1: "41fa16bc4ec5fd7ed660c9c6f54d163cc5ac117a" });
